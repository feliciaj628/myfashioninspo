// The Cloudflare Worker: serves /api/* and, for every other path, the built React site from
// static assets.

import type { Env } from './env.js';
import { getMe, postAccountDetails, postSendCode, postSignOut, postVerify } from './routes/account.js';
import { celebrateTodaysBirthdays } from './birthday.js';
import { redis } from './redis.js';
import { sameSitePost, serveSite } from './site.js';
import { postCheckout, postCheckoutConfirm, postStripeWebhook } from './routes/billing.js';
import { getHomePhotoImage, getHomePhotos, getShareBanner, postHomePhoto } from './routes/homePhotos.js';
import { getOutfitImage, postOutfitImage } from './routes/outfitImage.js';
import { postReportImage } from './routes/reportImage.js';
import { getPresets, postDeletePreset, postPreset } from './routes/presets.js';
import { getProfile, postProfile } from './routes/profile.js';
import { getRatings, postRating, postUndoRating } from './routes/ratings.js';
import { getSaved, getSavedImage, getSavedPieces, postDeleteSaved, postDeleteSavedPiece, postSaved, postSavedPiece } from './routes/saved.js';

type Handler = (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>;

const ROUTES: Record<string, Partial<Record<'GET' | 'POST', Handler>>> = {
  '/api/outfit-image': { GET: getOutfitImage, POST: postOutfitImage },
  '/api/report-image': { POST: postReportImage },
  '/api/auth/send-code': { POST: postSendCode },
  '/api/auth/verify': { POST: postVerify },
  '/api/auth/sign-out': { POST: postSignOut },
  '/api/me': { GET: getMe },
  '/api/account/details': { POST: postAccountDetails },
  '/api/profile': { GET: getProfile, POST: postProfile },
  '/api/presets': { GET: getPresets, POST: postPreset },
  '/api/presets/delete': { POST: postDeletePreset },
  '/api/checkout': { POST: postCheckout },
  '/api/checkout/confirm': { POST: postCheckoutConfirm },
  '/api/stripe-webhook': { POST: postStripeWebhook },
  '/api/ratings': { GET: getRatings, POST: postRating },
  '/api/ratings/undo': { POST: postUndoRating },
  '/api/saved': { GET: getSaved, POST: postSaved },
  '/api/saved/delete': { POST: postDeleteSaved },
  '/api/saved/image': { GET: getSavedImage },
  '/api/saved/pieces': { GET: getSavedPieces, POST: postSavedPiece },
  '/api/saved/pieces/delete': { POST: postDeleteSavedPiece },
  '/api/home-photos': { GET: getHomePhotos, POST: postHomePhoto },
  '/api/home-photos/image': { GET: getHomePhotoImage },
  '/api/home-photos/share': { GET: getShareBanner },
};

export default {
  // Daily (wrangler.jsonc triggers): birthday images and emails for today's birthdays
  async scheduled(controller, env, ctx): Promise<void> {
    const db = redis(env);
    if (!db) return;
    ctx.waitUntil(celebrateTodaysBirthdays(env, db, new Date(controller.scheduledTime)).then((n) => console.log(`Birthdays celebrated: ${n}`)));
  },

  async fetch(request, env, ctx): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith('/api/')) return serveSite(request, env);
    // Another site's page can't post to the API (login CSRF: a hidden form signing the visitor into
    // the attacker's account, which then receives their style profile). The body is read first, like
    // every early answer below, so the connection stays usable.
    if (!sameSitePost(request, pathname)) {
      await request.arrayBuffer().catch(() => {});
      return Response.json({ error: 'Cross-site request refused' }, { status: 403 });
    }
    const route = ROUTES[pathname];
    if (!route) return Response.json({ error: 'Not found' }, { status: 404 });
    const handler = route[request.method as 'GET' | 'POST'];
    if (!handler) return new Response('Method not allowed', { status: 405, headers: { allow: Object.keys(route).join(', ') } });
    try {
      return await handler(request, env, ctx);
    } catch (e) {
      console.error(`${request.method} ${pathname} failed`, e);
      return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
    } finally {
      // Routes that answer early (not set up, signed out, ...) leave the body unread. Finish reading
      // it, since an unread body can break the next request on the same connection (seen locally).
      if (request.body && !request.bodyUsed) await request.arrayBuffer().catch(() => {});
    }
  },
} satisfies ExportedHandler<Env>;
