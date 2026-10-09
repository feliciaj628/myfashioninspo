// Account routes:
//   POST /api/auth/send-code   { email }        — emails a 6-digit sign-in code
//   POST /api/auth/verify      { email, code }  — signs in (creating the account the first time)
//   POST /api/auth/sign-out                     — ends this browser's session
//   GET  /api/me                                — who's signed in, and today's image allowance

import { createSignInCode, currentUser, endSession, normalizeEmail, sessionCookie, verifySignInCode } from '../auth.js';
import { sendSignInCode } from '../email.js';
import { setting, type Env } from '../env.js';
import { allowance } from '../quota.js';
import { redis } from '../redis.js';

const notSetUp = () => Response.json({ error: 'Accounts are not set up on this site yet.' }, { status: 503 });

async function jsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function postSendCode(request: Request, env: Env): Promise<Response> {
  const db = redis(env);
  const secret = setting(env, 'IMAGE_LINK_SECRET');
  if (!db || !secret) return notSetUp();
  const email = normalizeEmail((await jsonBody(request))?.email);
  if (!email) return Response.json({ error: 'Enter a valid email address.' }, { status: 400 });
  const created = await createSignInCode(db, request, email, secret);
  if (!created.ok) return Response.json({ error: created.error }, { status: created.status });
  const sent = await sendSignInCode(env, email, created.code);
  if (!sent.ok) return Response.json({ error: sent.error }, { status: 502 });
  return Response.json({ ok: true });
}

export async function postVerify(request: Request, env: Env): Promise<Response> {
  const db = redis(env);
  const secret = setting(env, 'IMAGE_LINK_SECRET');
  if (!db || !secret) return notSetUp();
  const body = await jsonBody(request);
  const email = normalizeEmail(body?.email);
  if (!email) return Response.json({ error: 'Enter a valid email address.' }, { status: 400 });
  const result = await verifySignInCode(db, email, String(body?.code ?? '').trim(), secret);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ user: { email: result.user.email } }, { headers: { 'set-cookie': sessionCookie(request, result.token) } });
}

export async function postSignOut(request: Request, env: Env): Promise<Response> {
  await endSession(redis(env), request);
  return Response.json({ ok: true }, { headers: { 'set-cookie': sessionCookie(request, null) } });
}

export async function getMe(request: Request, env: Env): Promise<Response> {
  const secret = setting(env, 'IMAGE_LINK_SECRET');
  const db = redis(env);
  console.log('[debug] env keys present:', Object.keys(env).filter((k) => /UPSTASH|IMAGE_LINK|POLLINATIONS|RESEND|STRIPE|GITHUB|EMAIL|ENVIRONMENT/.test(k)).join(','));
  const user = await currentUser(db, request);
  const a = secret ? await allowance(env, request, secret, user) : null;
  return Response.json(
    {
      user: user ? { email: user.email } : null,
      allowance: a,
      // Whether the site can take sign-ins and sell packs, so the page can hide what isn't set up
      accounts: !!db,
      payments: !!db && !!setting(env, 'STRIPE_SECRET_KEY') && !!setting(env, 'STRIPE_WEBHOOK_SECRET'),
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}
