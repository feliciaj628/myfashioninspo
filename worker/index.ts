// The Cloudflare Worker: serves /api/* and, for every other path, the built React site from
// static assets.

import type { Env } from './env.js';
import { getMe, postSendCode, postSignOut, postVerify } from './routes/account.js';
import { postCheckout, postCheckoutConfirm, postStripeWebhook } from './routes/billing.js';
import { getOutfitImage, postOutfitImage } from './routes/outfitImage.js';
import { postReportImage } from './routes/reportImage.js';
import { getProfile, postProfile } from './routes/profile.js';
import { getRatings, postRating, postUndoRating } from './routes/ratings.js';

type Handler = (request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>;

const ROUTES: Record<string, Partial<Record<'GET' | 'POST', Handler>>> = {
  '/api/outfit-image': { GET: getOutfitImage, POST: postOutfitImage },
  '/api/report-image': { POST: postReportImage },
  '/api/auth/send-code': { POST: postSendCode },
  '/api/auth/verify': { POST: postVerify },
  '/api/auth/sign-out': { POST: postSignOut },
  '/api/me': { GET: getMe },
  '/api/profile': { GET: getProfile, POST: postProfile },
  '/api/checkout': { POST: postCheckout },
  '/api/checkout/confirm': { POST: postCheckoutConfirm },
  '/api/stripe-webhook': { POST: postStripeWebhook },
  '/api/ratings': { GET: getRatings, POST: postRating },
  '/api/ratings/undo': { POST: postUndoRating },
};

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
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
