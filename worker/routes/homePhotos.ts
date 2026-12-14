// The home page's photos (see src/homePhotos.ts):
//   GET  /api/home-photos                — { photos }: the spots filled so far (public)
//   GET  /api/home-photos/image?id=…     — one photo (public)
//   GET  /api/home-photos/share          — the share banner (index.html's og:image), or the built-in one
//   POST /api/home-photos { slot, src, image?, caption, alt, share? } — fills one spot
//
// Only accounts on HOME_PHOTO_EMAILS can fill a spot; anyone else gets 404, so the route doesn't
// advertise itself. The photo is copied from the card the owner is looking at, like a saved outfit's
// (see pictureCopy.ts). `share` is the banner the browser drew with the new photo in it (a JPEG,
// base64), sent when the spot is on it. Spots are one Redis hash (homephotos: slot → entry, plus
// "share"); the pictures go in the SAVED_IMAGES bucket under home/<id>, a new id per save, so each
// URL can be cached for good (by browsers and Cloudflare's edge cache), and the replaced picture is
// deleted.

import { CAPTION_MAX, ALT_MAX, HOME_SLOTS, type HomePhoto } from '../../src/shared/homePhotos.js';
import { currentUser } from '../auth.js';
import { onEmailList, type Env } from '../env.js';
import { base64Bytes, imageType, picture, pictureMissing, shownImage } from '../pictureCopy.js';
import { redis, type Redis } from '../redis.js';

const KEY = 'homephotos';
const SHARE_FIELD = 'share';
const imageKey = (id: string) => `home/${id}`;
const validId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{16}$/.test(v);
const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);
/** A photo's URL never changes what it shows */
const KEEP_PUBLIC = 'public, max-age=31536000, immutable';

interface Entry {
  slot: number;
  caption: string;
  alt: string;
  id: string;
  savedAt: string;
}

const notFound = () => Response.json({ error: 'Not found' }, { status: 404 });
const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null);

/** Every filled spot, and the banner's id; empty when Redis isn't set up. */
async function entries(db: Redis | null): Promise<{ photos: Entry[]; share: string | null }> {
  if (!db) return { photos: [], share: null };
  // HGETALL answers [field, value, field, value, …]
  const raw = (await db.command('HGETALL', KEY)) as string[];
  const photos: Entry[] = [];
  let share: string | null = null;
  for (let i = 0; i < raw.length; i += 2) {
    if (raw[i] === SHARE_FIELD) share = raw[i + 1];
    else photos.push(JSON.parse(raw[i + 1]) as Entry);
  }
  return { photos: photos.sort((a, b) => a.slot - b.slot), share };
}

export async function getHomePhotos(_request: Request, env: Env): Promise<Response> {
  const { photos } = await entries(redis(env));
  // Entries saved before outfit names were dropped still carry one; only these fields go out
  const body: HomePhoto[] = photos.map(({ slot, caption, alt, id }) => ({ slot, caption, alt, src: `/api/home-photos/image?id=${id}` }));
  // Cached for a minute at the browser and edge, so the home page usually knows its photos at once;
  // a new photo shows within a minute (the pictures themselves are cached for good)
  return Response.json({ photos: body }, { headers: { 'cache-control': 'public, max-age=60, stale-while-revalidate=600' } });
}

/**
 * The picture stored under `id` (a photo or a banner), from Cloudflare's edge cache when it's there,
 * else from the bucket (and then stored in the cache); null when there's no such picture.
 * Worker responses only reach the edge cache through the Cache API: without it every new visitor
 * meant a bucket read and a Worker run per home page photo, whatever the cache-control said.
 * The key is the photo's own URL, built from the id alone (no cookies, headers or extra query
 * parameters), so everyone shares one copy, and the banner route below finds the same copy as the
 * image route. Ids are new on every save, so a stored copy never goes stale.
 */
async function storedPicture(request: Request, env: Env, ctx: ExecutionContext, id: string): Promise<Response | null> {
  const cache = caches.default;
  const cacheKey = new Request(new URL(`/api/home-photos/image?id=${id}`, request.url).toString(), { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) return cached;
  const object = await env.SAVED_IMAGES.get(imageKey(id));
  if (!object) return null;
  const response = new Response(object.body, {
    headers: {
      'content-type': object.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': KEEP_PUBLIC,
      // Browsers must take it as the image type above, never guess it's a page or a script
      'x-content-type-options': 'nosniff',
    },
  });
  ctx.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}

export async function getHomePhotoImage(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const id = new URL(request.url).searchParams.get('id');
  const photo = validId(id) ? await storedPicture(request, env, ctx, id) : null;
  // Not stored in the edge cache either (only found pictures are), so a photo saved later still shows
  return photo ?? new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
}

export async function getShareBanner(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  // This URL is fixed (index.html's og:image) but shows whichever banner was saved last, so it can't
  // be cached for good. The banner's id is read from Redis on every request (one cheap call), and
  // the picture itself comes from the edge cache under that id: a new banner has a new id, so it
  // shows at once, while the bucket is only read the first time each banner is asked for.
  const db = redis(env);
  const share = db ? ((await db.command('HGET', KEY, SHARE_FIELD)) as string | null) : null;
  const banner = share && validId(share) ? await storedPicture(request, env, ctx, share) : null;
  if (!banner) return env.ASSETS.fetch(new Request(new URL('/home/share.jpg', request.url)));
  // Link previews fetch this rarely and keep it; an hour lets a new banner reach them the same day
  const headers = new Headers(banner.headers);
  headers.set('cache-control', 'public, max-age=3600');
  return new Response(banner.body, { headers });
}

export async function postHomePhoto(request: Request, env: Env): Promise<Response> {
  const db = redis(env);
  const user = await currentUser(db, request);
  if (!db || !user || !onEmailList(env, 'HOME_PHOTO_EMAILS', user.email)) return notFound();

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const slot = HOME_SLOTS.find((s) => s === body?.slot);
  const caption = text(body?.caption, CAPTION_MAX);
  const alt = text(body?.alt, ALT_MAX);
  if (!slot || !caption || !alt) return Response.json({ error: 'Pick a spot and fill in the caption.' }, { status: 400 });

  const shown = shownImage(request, env, body?.src);
  if (!shown) return Response.json({ error: 'Invalid image link' }, { status: 400 });
  const photo = await picture(shown.link, body?.image);
  if (!photo) return pictureMissing(body?.image);

  let share: Uint8Array | null = null;
  if (body?.share !== undefined) {
    share = base64Bytes(body.share);
    if (!share || imageType(share) !== 'image/jpeg') return Response.json({ error: "The share picture couldn't be saved. Please try again." }, { status: 400 });
  }

  const { photos, share: oldShare } = await entries(db);
  const old = photos.find((p) => p.slot === slot);
  const entry: Entry = { slot, caption, alt, id: newId(), savedAt: new Date().toISOString() };
  await env.SAVED_IMAGES.put(imageKey(entry.id), photo.bytes, { httpMetadata: { contentType: photo.type } });
  const fields: (string | number)[] = [String(slot), JSON.stringify(entry)];
  const shareId = share ? newId() : null;
  if (share && shareId) {
    await env.SAVED_IMAGES.put(imageKey(shareId), share, { httpMetadata: { contentType: 'image/jpeg' } });
    fields.push(SHARE_FIELD, shareId);
  }
  await db.command('HSET', KEY, ...fields);
  // The replaced pictures: nothing points at them any more
  if (old && validId(old.id)) await env.SAVED_IMAGES.delete(imageKey(old.id));
  if (shareId && oldShare && validId(oldShare)) await env.SAVED_IMAGES.delete(imageKey(oldShare));

  const saved: HomePhoto = { slot, caption, alt, src: `/api/home-photos/image?id=${entry.id}` };
  return Response.json({ photo: saved });
}
