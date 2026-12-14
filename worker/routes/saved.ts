// Saved outfits and pieces, for signed-in accounts ("Save" and the ♡ beside a piece; the /saved page):
//   GET  /api/saved                                 — { looks }, newest first
//   POST /api/saved           { look, src?, image? } — saves one look, replacing an earlier save of it
//   POST /api/saved/delete    { id }                 — removes one
//   GET  /api/saved/image?id=…                      — a saved look's picture
//   GET  /api/saved/pieces                          — { pieces }
//   POST /api/saved/pieces    { piece, from, savedAt? } — saves one piece (see below)
//   POST /api/saved/pieces/delete { key }            — removes one
//
// Looks are JSON entries in one Redis hash per account (saved:<userId>). Pictures are copied into
// the SAVED_IMAGES R2 bucket (saved/<userId>/<id>) when the look is saved (see pictureCopy.ts), so
// the saved page never renders anything or takes an image from the allowance; a picture is only
// ever shown back to the same account.
//
// Pieces are a shopping list: text only, in a second hash (savedpieces:<userId>), one entry per
// piece as it reads on screen (pieceKey), so saving the same piece from another outfit adds that
// outfit to its `from` list (earliest first, capped) instead of a new entry. `savedAt` puts back a
// piece unsaved by mistake in its old place.

import { createHash } from 'node:crypto';
import { MAX_PIECE_SOURCES, MAX_SAVED, pieceKey, type LookToSave, type SavedLook, type SavedPiece, type SavedPieceEntry } from '../../src/client/saved.js';
import { MODEL_SIZES, SLOT_ORDER } from '../../src/shared/types.js';
import { currentUser, type User } from '../auth.js';
import type { Env } from '../env.js';
import { picture, pictureMissing, shownImage, type Picture } from '../pictureCopy.js';
import { redis, type Redis } from '../redis.js';

const LIMITS = { name: 120, description: 400, occasion: 20, notes: 12, note: 600, pieces: 8, label: 160, query: 300, color: 40, fabric: 60, cut: 6, cutText: 60, total: 12_000, pieceKey: 1_000 };
/** Saved pictures never change under their id, so browsers keep them; private keeps them out of
 * shared caches, since each is one account's */
const KEEP_PRIVATE = 'private, max-age=31536000, immutable';

const listKey = (userId: string) => `saved:${userId}`;
const piecesKey = (userId: string) => `savedpieces:${userId}`;
const imageKey = (userId: string, id: string) => `saved/${userId}/${id}`;
const validId = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{16}$/.test(v);
const OUTFIT_ID = /^outfit-\d{1,12}-\d{1,3}$/;
/** A piece's hash field: a fixed-size digest of its on-screen identity */
const pieceField = (key: string) => createHash('sha256').update(key).digest('base64url').slice(0, 16);

/** The signed-in account's Redis client and user, or null when signed out. */
async function account(env: Env, request: Request): Promise<{ db: Redis; user: User } | null> {
  const db = redis(env);
  const user = await currentUser(db, request);
  return db && user ? { db, user } : null;
}

const signedOut = () => Response.json({ error: 'Sign in to save outfits and pieces.' }, { status: 401 });

const str = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v : null);
const strList = (v: unknown, maxItems: number, maxLen: number) =>
  Array.isArray(v) && v.length <= maxItems && v.every((x) => typeof x === 'string' && x.length <= maxLen) ? (v as string[]) : null;

/** One piece as the card listed it, or null. Only these fields are kept. */
function parsePiece(raw: unknown): SavedPiece | null {
  const i = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const c = (i.color && typeof i.color === 'object' ? i.color : {}) as Record<string, unknown>;
  const slot = SLOT_ORDER.find((s) => s === i.slot);
  const hex = typeof c.hex === 'string' && /^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex : null;
  const piece = { slot, label: str(i.label, LIMITS.label), query: str(i.query, LIMITS.query), color: { name: str(c.name, LIMITS.color), hex }, ownColor: i.ownColor, fabric: i.fabric === null ? null : str(i.fabric, LIMITS.fabric), cut: strList(i.cut, LIMITS.cut, LIMITS.cutText) };
  if (!slot || !piece.label || !piece.query || !piece.color.name || !hex || typeof piece.ownColor !== 'boolean' || (i.fabric !== null && !piece.fabric) || !piece.cut) return null;
  return piece as SavedPiece;
}

/** The look as the card described it, or an error message. Only these fields are kept. */
function parseLook(v: unknown): LookToSave | string {
  if (!v || typeof v !== 'object') return 'Invalid look';
  const b = v as Record<string, unknown>;
  const outfitId = typeof b.outfitId === 'string' && OUTFIT_ID.test(b.outfitId) ? b.outfitId : null;
  const modelSize = MODEL_SIZES.find(([id]) => id === b.modelSize)?.[0];
  const name = str(b.name, LIMITS.name);
  const description = str(b.description, LIMITS.description);
  const occasion = str(b.occasion, LIMITS.occasion);
  const notes = strList(b.notes, LIMITS.notes, LIMITS.note);
  if (!outfitId || !modelSize || !name || description === null || !occasion || !notes) return 'Invalid look';
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > LIMITS.pieces) return 'Invalid pieces';
  const items = (b.items as unknown[]).map(parsePiece);
  if (items.some((p) => !p)) return 'Invalid piece';
  return { outfitId, modelSize, name, description, occasion, notes, items: items as SavedPiece[] };
}

export async function getSaved(request: Request, env: Env): Promise<Response> {
  const a = await account(env, request);
  if (!a) return signedOut();
  // HGETALL answers [id, look, id, look, …]
  const raw = (await a.db.command('HGETALL', listKey(a.user.id))) as string[];
  const looks = raw.filter((_, i) => i % 2 === 1).map((x) => JSON.parse(x) as SavedLook);
  looks.sort((x, y) => y.savedAt.localeCompare(x.savedAt));
  return Response.json({ looks }, { headers: { 'cache-control': 'no-store' } });
}

export async function postSaved(request: Request, env: Env): Promise<Response> {
  const a = await account(env, request);
  if (!a) return signedOut();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const look = parseLook(body?.look);
  if (typeof look === 'string') return Response.json({ error: look }, { status: 400 });

  // One id per look and model size, so saving the same picture again replaces the earlier save
  const id = createHash('sha256').update(`${look.outfitId}:${look.modelSize}`).digest('base64url').slice(0, 16);
  const key = listKey(a.user.id);
  const [earlierRaw, count] = await a.db.pipeline([['HGET', key, id], ['HLEN', key]]);
  const earlier = typeof earlierRaw === 'string' ? (JSON.parse(earlierRaw) as SavedLook) : null;
  if (!earlier && Number(count) >= MAX_SAVED) return Response.json({ error: `You've saved ${MAX_SAVED} outfits. Remove some to save more.` }, { status: 409 });

  let pictureToStore: Picture | null = null;
  if (body?.src !== undefined) {
    const shown = shownImage(request, env, body.src);
    // The link must be this look's picture, in this model size
    if (!shown || shown.shown.outfitId !== look.outfitId || shown.shown.modelSize !== look.modelSize) {
      return Response.json({ error: 'Invalid image link' }, { status: 400 });
    }
    pictureToStore = await picture(shown.link, body.image);
    // Gone from the edge cache: ask the browser for the copy it's showing
    if (!pictureToStore) return pictureMissing(body.image);
  }

  // Saving again without the picture keeps one saved earlier
  const saved: SavedLook = { ...look, id, savedAt: new Date().toISOString(), image: !!pictureToStore || !!earlier?.image };
  const json = JSON.stringify(saved);
  if (json.length > LIMITS.total) return Response.json({ error: 'Invalid look' }, { status: 400 });
  if (pictureToStore) await env.SAVED_IMAGES.put(imageKey(a.user.id, id), pictureToStore.bytes, { httpMetadata: { contentType: pictureToStore.type } });
  await a.db.command('HSET', key, id, json);
  return Response.json({ look: saved });
}

export async function postDeleteSaved(request: Request, env: Env): Promise<Response> {
  const a = await account(env, request);
  if (!a) return signedOut();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!validId(body?.id)) return Response.json({ error: 'Invalid id' }, { status: 400 });
  await a.db.command('HDEL', listKey(a.user.id), body.id);
  await env.SAVED_IMAGES.delete(imageKey(a.user.id, body.id));
  return Response.json({ ok: true });
}

export async function getSavedImage(request: Request, env: Env): Promise<Response> {
  const a = await account(env, request);
  if (!a) return new Response('Sign in to see saved outfits', { status: 401, headers: { 'cache-control': 'no-store' } });
  const id = new URL(request.url).searchParams.get('id');
  const object = validId(id) ? await env.SAVED_IMAGES.get(imageKey(a.user.id, id)) : null;
  if (!object) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  return new Response(object.body, { headers: { 'content-type': object.httpMetadata?.contentType ?? 'image/jpeg', 'cache-control': KEEP_PRIVATE } });
}

export async function getSavedPieces(request: Request, env: Env): Promise<Response> {
  const a = await account(env, request);
  if (!a) return signedOut();
  // HGETALL answers [field, entry, field, entry, …]
  const raw = (await a.db.command('HGETALL', piecesKey(a.user.id))) as string[];
  const pieces = raw.filter((_, i) => i % 2 === 1).map((x) => JSON.parse(x) as SavedPieceEntry);
  return Response.json({ pieces }, { headers: { 'cache-control': 'no-store' } });
}

export async function postSavedPiece(request: Request, env: Env): Promise<Response> {
  const a = await account(env, request);
  if (!a) return signedOut();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const piece = parsePiece(body?.piece);
  const from = strList(body?.from, MAX_PIECE_SOURCES, 30);
  if (!piece || !from || !from.length || from.some((id) => !OUTFIT_ID.test(id))) return Response.json({ error: 'Invalid piece' }, { status: 400 });
  // A restored piece keeps its old date, so it goes back to its place in the list
  const restoredAt = typeof body?.savedAt === 'string' && body.savedAt.length <= 30 ? Date.parse(body.savedAt) : NaN;
  const savedAt = new Date(restoredAt <= Date.now() ? restoredAt : Date.now()).toISOString();

  const key = pieceKey(piece);
  if (key.length > LIMITS.pieceKey) return Response.json({ error: 'Invalid piece' }, { status: 400 });
  const field = pieceField(key);
  const hash = piecesKey(a.user.id);
  const [earlierRaw, count] = await a.db.pipeline([['HGET', hash, field], ['HLEN', hash]]);
  const earlier = typeof earlierRaw === 'string' ? (JSON.parse(earlierRaw) as SavedPieceEntry) : null;
  if (!earlier && Number(count) >= MAX_SAVED) return Response.json({ error: `You've saved ${MAX_SAVED} pieces. Remove some to save more.` }, { status: 409 });

  // Already saved: only the outfits it came from grow (earliest kept first)
  const entry: SavedPieceEntry = earlier
    ? { ...earlier, from: [...new Set([...earlier.from, ...from])].slice(0, MAX_PIECE_SOURCES) }
    : { key, piece, savedAt, from: [...new Set(from)] };
  await a.db.command('HSET', hash, field, JSON.stringify(entry));
  return Response.json({ entry });
}

export async function postDeleteSavedPiece(request: Request, env: Env): Promise<Response> {
  const a = await account(env, request);
  if (!a) return signedOut();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const key = str(body?.key, LIMITS.pieceKey);
  if (!key) return Response.json({ error: 'Invalid piece' }, { status: 400 });
  await a.db.command('HDEL', piecesKey(a.user.id), pieceField(key));
  return Response.json({ ok: true });
}
