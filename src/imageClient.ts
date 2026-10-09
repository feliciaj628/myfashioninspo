// Browser side of /api/outfit-image. The outfit's pieces are POSTed once to get a signed image
// link; the link is a plain URL the <img> tag loads, so the browser and Cloudflare's edge cache the
// picture and Google Lens can open it. Links are kept for the session, so switching model size
// back and forth reuses them instead of asking again.

import type { ImageRequest } from './outfitImage.js';

/** Keep a few recent links; older ones are dropped */
const KEEP = 12;
const links = new Map<string, Promise<string>>();

/** No images left: today's free ones are used up and there are no bought ones (`free`), the
 * site's daily cap is hit (`site`), or limits can't be checked right now (`unavailable`). */
export class DailyLimitError extends Error {
  readonly limit: 'free' | 'site' | 'unavailable';
  constructor(message: string, limit: DailyLimitError['limit']) {
    super(message);
    this.limit = limit;
  }
}

async function requestLink(body: string): Promise<string> {
  const res = await fetch('/api/outfit-image', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
  if (res.status === 429 || res.status === 503) {
    const { error, limit } = (await res.json().catch(() => ({}))) as { error?: string; limit?: DailyLimitError['limit'] };
    throw new DailyLimitError(error ?? 'Images are paused right now. Please try again later.', limit ?? 'unavailable');
  }
  if (!res.ok) throw new Error(`Image link request failed (${res.status})`);
  const { src } = (await res.json()) as { src: string };
  return src;
}

/** The signed image path for one look ("/api/outfit-image?o=…&sig=…"). */
export function outfitImageLink(request: ImageRequest): Promise<string> {
  const key = JSON.stringify(request);
  let pending = links.get(key);
  if (!pending) {
    pending = requestLink(key);
    // A failed request isn't kept, so "Try again" asks afresh
    pending.catch(() => links.delete(key));
    links.set(key, pending);
    if (links.size > KEEP) links.delete(links.keys().next().value!);
  }
  return pending;
}

/** Google Lens "find similar" for a rendered image. Lens fetches the image from the public site,
 * so on localhost (which Lens can't reach) there's no link. */
export function lensUrl(imagePath: string): string | null {
  if (/^(localhost|127\.|\[::1\])/.test(location.hostname)) return null;
  return `https://lens.google.com/upload?url=${encodeURIComponent(new URL(imagePath, location.origin).href)}`;
}
