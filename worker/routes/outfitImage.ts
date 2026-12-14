// Outfit photos, in two steps so the prompt never appears in a URL:
//   POST /api/outfit-image  — the browser sends the outfit's pieces; they're checked against the
//                             site's catalog and a signed image link comes back.
//   GET  /api/outfit-image?o=…&sig=… — the signed link. The signature is verified, the prompt is
//                             written here and the image rendered.
// Finished images are kept in Cloudflare's cache and the browser's for a year, so repeat views
// and reloads are free. Each new render takes one image from the visitor's allowance (free daily
// images first, then paid credits); unsigned or edited links are rejected before anything is
// rendered, so the Pollinations key can only ever draw this site's outfits.

import { buildPrompt, IMAGE_MODEL, IMAGE_SIZE } from '../../src/engine/catalog.js';
import { parseImageRequest } from '../../src/shared/outfitImage.js';
import { currentUser } from '../auth.js';
import { setting, type Env } from '../env.js';
import { readImageLink, signedImagePath } from '../imageLink.js';
import { QUOTA_MESSAGES, quotaBlock, takeImage, type QuotaBlock } from '../quota.js';
import { redis } from '../redis.js';

const UPSTREAM = 'https://gen.pollinations.ai/image';
/** Image renders take 10-40s; give up after this long */
const UPSTREAM_TIMEOUT_MS = 55_000;
/** Same link, same picture: successful renders are kept a year by browsers and the edge */
const CACHE_FOREVER = 'public, max-age=31536000, immutable';
const NO_STORE = { 'cache-control': 'no-store' };

const blockStatus = (block: QuotaBlock) => (block === 'unavailable' ? 503 : 429);

export async function postOutfitImage(request: Request, env: Env): Promise<Response> {
  const secret = setting(env, 'IMAGE_LINK_SECRET');
  if (!secret) return Response.json({ error: 'IMAGE_LINK_SECRET is not set on this site' }, { status: 500 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Request must be JSON' }, { status: 400 });
  }
  const outfit = parseImageRequest(body);
  if (typeof outfit === 'string') return Response.json({ error: outfit }, { status: 400 });
  // Nothing left today: say so now, rather than handing out a link that would fail to load
  const user = await currentUser(redis(env), request);
  const block = await quotaBlock(env, request, secret, user);
  if (block) return Response.json({ error: QUOTA_MESSAGES[block], limit: block, signedIn: !!user }, { status: blockStatus(block) });
  return Response.json({ src: signedImagePath(outfit, secret) });
}

export async function getOutfitImage(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const secret = setting(env, 'IMAGE_LINK_SECRET');
  const key = setting(env, 'POLLINATIONS_KEY');
  if (!secret || !key) return new Response('Image generation is not set up on this site', { status: 500 });
  const outfit = readImageLink(new URL(request.url).searchParams, secret);
  if (typeof outfit === 'string') return new Response(outfit, { status: 403 });

  // Already rendered: serve the stored copy, free. The cache key is the signed URL alone (no
  // cookies or headers), so everyone who opens this link gets the same stored image.
  const cache = caches.default;
  const cacheKey = new Request(new URL(request.url).toString(), { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  // A new render: take one image from the allowance right before paying for it
  const user = await currentUser(redis(env), request);
  const quota = await takeImage(env, request, secret, user);
  if ('block' in quota) return new Response(QUOTA_MESSAGES[quota.block], { status: blockStatus(quota.block), headers: NO_STORE });

  const { prompt, seed } = buildPrompt(outfit);
  // Pollinations takes the prompt in its path; this call runs server to server with the key in a
  // header, so the prompt never reaches the visitor's URL bar, history or the site's logs
  const params = new URLSearchParams({ model: IMAGE_MODEL, width: String(IMAGE_SIZE.width), height: String(IMAGE_SIZE.height), seed: String(seed), nologo: 'true' });
  // The render, its refund on failure and the cache copy run as one task kept alive with waitUntil:
  // if the visitor leaves or clicks Generate again mid-render, the Worker would otherwise stop with
  // the image taken but neither delivered, cached nor refunded. The bytes are read in full so the
  // copy can be stored even if nobody is left to stream them to.
  const render = (async (): Promise<Response> => {
    let upstream: Response;
    try {
      upstream = await fetch(`${UPSTREAM}/${encodeURIComponent(prompt)}?${params}`, {
        headers: { authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
    } catch {
      await quota.refund();
      return new Response('The image generator took too long', { status: 504, headers: NO_STORE });
    }
    if (!upstream.ok) {
      // A failed render doesn't use up the visitor's allowance
      await quota.refund();
      // Status only: the upstream body can echo the prompt back
      console.error('Pollinations image failed', upstream.status);
      return new Response('The image generator returned an error', { status: upstream.status === 402 || upstream.status === 429 ? upstream.status : 502, headers: NO_STORE });
    }
    const bytes = await upstream.arrayBuffer().catch(() => null);
    if (!bytes) {
      await quota.refund();
      return new Response('The image generator returned an error', { status: 502, headers: NO_STORE });
    }
    // Only images are served or cached for a year, whatever the upstream says
    const type = upstream.headers.get('content-type') ?? '';
    const headers = { 'content-type': type.startsWith('image/') ? type : 'image/jpeg', 'cache-control': CACHE_FOREVER, 'x-content-type-options': 'nosniff' };
    // Stored for next time without making this visitor wait; waitUntil keeps it running
    ctx.waitUntil(cache.put(cacheKey, new Response(bytes, { headers })));
    return new Response(bytes, { headers });
  })();
  ctx.waitUntil(render);
  return render;
}
