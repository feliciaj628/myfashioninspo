// Copying the picture an outfit card is showing, for routes that keep it (saved outfits, the home
// page's photos). `src` is the signed link the card showed: its signature proves the visitor was
// given that picture, and the picture is taken from the edge cache under that link. If Cloudflare
// has already dropped it there, the browser's copy (base64) is used instead, after checking it's a
// JPEG, PNG or WebP.

import { setting, type Env } from './env.js';
import { IMAGE_ROUTE, readImageLink } from './imageLink.js';
import type { ImageRequest } from '../src/shared/outfitImage.js';

/** Pictures are about 100 KB; anything far bigger isn't one of this site's */
export const MAX_IMAGE_BYTES = 2_000_000;

export interface Picture {
  bytes: ArrayBuffer | Uint8Array;
  type: string;
}

/** JPEG, PNG or WebP by their first bytes; null for anything else. */
export function imageType(b: Uint8Array): string | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** Bytes sent as base64 in a JSON body, or null when missing or over `maxBytes`. */
export function base64Bytes(v: unknown, maxBytes = MAX_IMAGE_BYTES): Uint8Array | null {
  if (typeof v !== 'string' || v.length > Math.ceil(maxBytes / 3) * 4) return null;
  return Buffer.from(v, 'base64');
}

/** The signed link a card showed and the look inside it, or null when `src` isn't one. */
export function shownImage(request: Request, env: Env, src: unknown): { link: URL; shown: ImageRequest } | null {
  const secret = setting(env, 'IMAGE_LINK_SECRET');
  if (!secret || typeof src !== 'string' || !src.startsWith(`${IMAGE_ROUTE}?`)) return null;
  const link = new URL(src, new URL(request.url).origin);
  const shown = readImageLink(link.searchParams, secret);
  return typeof shown === 'string' ? null : { link, shown };
}

/** The picture behind a signed link: the render in the edge cache, else the browser's copy. */
export async function picture(link: URL, browserCopy: unknown): Promise<Picture | null> {
  // Same key the image route stores renders under: the signed URL alone
  const cached = await caches.default.match(new Request(link.toString(), { method: 'GET' }));
  if (cached?.ok) return { bytes: await cached.arrayBuffer(), type: cached.headers.get('content-type') ?? 'image/jpeg' };
  const bytes = base64Bytes(browserCopy);
  const type = bytes && imageType(bytes);
  return bytes && type ? { bytes, type } : null;
}

/** No picture found: asks the browser for the copy it's showing, or gives up if it sent one. */
export const pictureMissing = (browserCopy: unknown) =>
  browserCopy === undefined
    ? Response.json({ error: "The picture couldn't be saved. Please try again.", needsPicture: true }, { status: 409 })
    : Response.json({ error: "The picture couldn't be saved. Please try again." }, { status: 422 });
