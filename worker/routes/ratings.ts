// Private outfit ratings, for tuning the outfit scorer. Only accounts on RATER_EMAILS can use these;
// everyone else gets 404, so the page doesn't advertise itself.
//   GET  /api/ratings          — this rater's counts and the outfit ids already rated (to skip them)
//   POST /api/ratings          { outfit, question, answer, reasons?, profile } — saves one rating
//   POST /api/ratings/undo     — removes this rater's most recent rating
//   GET  /api/ratings?export=1 — every rating by this rater, as JSON (a file download)
//
// Each rating is one JSON entry in a Redis list per rater, newest last. Ratings never expire. The
// outfit is stored as its pieces (labels, colors, fabric, cut), so a rating stays readable even after
// recipes change.

import { currentUser, type User } from '../auth.js';
import { onEmailList, type Env } from '../env.js';
import { redis, type Redis } from '../redis.js';

export const ANSWERS = ['works', 'okay', 'no', 'unsure'] as const;
export const QUESTIONS = ['cohesion', 'type-fit'] as const;
export const REASONS = ['shoes', 'bag', 'colors', 'color-season', 'pieces-clash', 'too-dressy', 'too-casual', 'season', 'proportions', 'unflattering', 'too-busy', 'not-aesthetic', 'not-my-type', 'photo-wrong'] as const;

const LIMITS = { pieces: 8, text: 160, notes: 400, total: 20_000 };
const listKey = (userId: string) => `ratings:${userId}`;

const notFound = () => Response.json({ error: 'Not found' }, { status: 404 });

/** The signed-in rater, or null when signed out or not on RATER_EMAILS. */
async function rater(env: Env, request: Request): Promise<{ db: Redis; user: User } | null> {
  const db = redis(env);
  const user = await currentUser(db, request);
  if (!db || !user || !onEmailList(env, 'RATER_EMAILS', user.email)) return null;
  return { db, user };
}

const str = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v : null);
const strList = (v: unknown, maxItems: number, maxLen: number) =>
  Array.isArray(v) && v.length <= maxItems && v.every((x) => typeof x === 'string' && x.length <= maxLen) ? (v as string[]) : null;

/** The stored shape of one rating; anything else in the request is dropped. */
interface Rating {
  at: string;
  outfitId: string;
  formulaId: string;
  style: string | null;
  occasion: string;
  question: (typeof QUESTIONS)[number];
  answer: (typeof ANSWERS)[number];
  reasons: string[];
  /** the profile the outfit was built for: aesthetic, Kibbe, essence, season */
  profile: { styles: string[]; kibbe: string[]; essences: string[]; seasons: string[] };
  pieces: { slot: string; label: string; color: string; fabric: string | null; cut: string[] }[];
}

function parseRating(body: unknown): Rating | string {
  if (!body || typeof body !== 'object') return 'Rating must be a JSON object';
  const b = body as Record<string, unknown>;
  const outfit = b.outfit as Record<string, unknown> | undefined;
  if (!outfit || typeof outfit !== 'object') return 'Missing outfit';
  const outfitId = str(outfit.id, 40);
  const formulaId = str(outfit.formulaId, 60);
  const occasion = str(outfit.occasion, 20);
  const style = outfit.style === null ? null : str(outfit.style, 40);
  if (!outfitId || !formulaId || !occasion || (outfit.style !== null && !style)) return 'Invalid outfit';
  const question = QUESTIONS.find((q) => q === b.question);
  const answer = ANSWERS.find((a) => a === b.answer);
  if (!question || !answer) return 'Invalid question or answer';
  const reasons = strList(b.reasons ?? [], REASONS.length, 20);
  if (!reasons || reasons.some((r) => !REASONS.includes(r as (typeof REASONS)[number]))) return 'Invalid reasons';
  const p = b.profile as Record<string, unknown> | undefined;
  const profile = {
    styles: strList(p?.styles ?? [], 12, 40),
    kibbe: strList(p?.kibbe ?? [], 13, 40),
    essences: strList(p?.essences ?? [], 7, 40),
    seasons: strList(p?.seasons ?? [], 12, 40),
  };
  if (Object.values(profile).some((v) => !v)) return 'Invalid profile';
  const items = outfit.items;
  if (!Array.isArray(items) || !items.length || items.length > LIMITS.pieces) return 'Invalid pieces';
  const pieces: Rating['pieces'] = [];
  for (const raw of items) {
    const i = raw as Record<string, unknown>;
    const color = (i.color as Record<string, unknown> | undefined)?.name;
    const piece = { slot: str(i.slot, 20), label: str(i.label, LIMITS.text), color: str(color, 40), fabric: i.fabric === null ? null : str(i.fabric, 60), cut: strList(i.cut ?? [], 6, 60) };
    if (!piece.slot || !piece.label || !piece.color || (i.fabric !== null && !piece.fabric) || !piece.cut) return 'Invalid piece';
    pieces.push(piece as Rating['pieces'][number]);
  }
  return {
    at: new Date().toISOString(),
    outfitId,
    formulaId,
    style,
    occasion,
    question,
    answer,
    reasons: answer === 'no' ? reasons : [],
    profile: profile as Rating['profile'],
    pieces,
  };
}

export async function getRatings(request: Request, env: Env): Promise<Response> {
  const r = await rater(env, request);
  if (!r) return notFound();
  const raw = (await r.db.command('LRANGE', listKey(r.user.id), 0, -1)) as string[];
  const ratings = raw.map((x) => JSON.parse(x) as Rating);
  if (new URL(request.url).searchParams.has('export')) {
    return new Response(JSON.stringify(ratings, null, 2), {
      headers: {
        'content-type': 'application/json',
        'content-disposition': `attachment; filename="ratings-${new Date().toISOString().slice(0, 10)}.json"`,
        'cache-control': 'no-store',
      },
    });
  }
  // The rating queue builds each outfit from a fixed seed, so its id names it; ids already rated
  // are skipped when the page reloads or opens on another device
  const done = [...new Set(ratings.map((x) => x.outfitId))];
  const counts = Object.fromEntries(ANSWERS.map((a) => [a, ratings.filter((x) => x.answer === a).length]));
  return Response.json({ total: ratings.length, counts, done }, { headers: { 'cache-control': 'no-store' } });
}

export async function postRating(request: Request, env: Env): Promise<Response> {
  const r = await rater(env, request);
  if (!r) return notFound();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Rating must be JSON' }, { status: 400 });
  }
  const rating = parseRating(body);
  if (typeof rating === 'string') return Response.json({ error: rating }, { status: 400 });
  const total = Number(await r.db.command('LLEN', listKey(r.user.id)));
  if (total >= LIMITS.total) return Response.json({ error: 'Rating limit reached' }, { status: 429 });
  await r.db.command('RPUSH', listKey(r.user.id), JSON.stringify(rating));
  return Response.json({ total: total + 1 });
}

/** Removes this rater's most recent rating (the "Undo" button). */
export async function postUndoRating(request: Request, env: Env): Promise<Response> {
  const r = await rater(env, request);
  if (!r) return notFound();
  // One round trip: the pipeline runs in order, so the count is taken after the removal
  const [last, total] = (await r.db.pipeline([['RPOP', listKey(r.user.id)], ['LLEN', listKey(r.user.id)]])) as [string | null, number];
  return Response.json({ undone: last ? (JSON.parse(last) as Rating).outfitId : null, total: Number(total) });
}
