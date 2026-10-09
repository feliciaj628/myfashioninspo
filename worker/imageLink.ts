// Signed image links. After an image request passes validation, it's packed into a compact token
// and signed with IMAGE_LINK_SECRET. The image is then served at /api/outfit-image?o=<token>&sig=<sig>:
// a plain GET URL that browsers and Cloudflare's cache keep and Google Lens can fetch. The token
// carries the outfit data (compressed), never the prompt; without the secret nobody can make a
// valid link, so the URL can't be edited into a custom image either.

import { createHmac, timingSafeEqual } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { parseImageRequest, type ImageRequest } from '../src/outfitImage.js';

export const IMAGE_ROUTE = '/api/outfit-image';
/** Tokens over this size are rejected before decompressing (real ones are ~400 characters) */
const MAX_TOKEN_CHARS = 3000;
/** Decompressed JSON over this size is rejected (guards against a compression bomb) */
const MAX_JSON_BYTES = 16_000;

const sign = (token: string, secret: string) => createHmac('sha256', secret).update(token).digest('base64url');

/** The signed path for one validated request. */
export function signedImagePath(request: ImageRequest, secret: string): string {
  const token = deflateRawSync(Buffer.from(JSON.stringify(request))).toString('base64url');
  return `${IMAGE_ROUTE}?o=${token}&sig=${sign(token, secret)}`;
}

/** The request inside a signed link, or an error message. The signature is checked first, in
 * constant time, so unsigned input is never decompressed; the contents are then re-validated, so a
 * link signed before a catalog change can't render something the catalog no longer allows.
 * Only `o` and `sig` are accepted: any extra parameter would give the same image a new cache key,
 * letting one link be re-rendered (and paid for) again and again. */
export function readImageLink(params: URLSearchParams, secret: string): ImageRequest | string {
  if ([...params.keys()].some((k) => k !== 'o' && k !== 'sig') || params.getAll('o').length !== 1 || params.getAll('sig').length !== 1) return 'Invalid image link';
  const token = params.get('o');
  const sig = params.get('sig');
  if (!token || !sig || token.length > MAX_TOKEN_CHARS || !/^[\w-]+$/.test(token)) return 'Invalid image link';
  const expected = Buffer.from(sign(token, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return 'Invalid image link';
  let body: unknown;
  try {
    body = JSON.parse(inflateRawSync(Buffer.from(token, 'base64url'), { maxOutputLength: MAX_JSON_BYTES }).toString());
  } catch {
    return 'Invalid image link';
  }
  return parseImageRequest(body);
}
