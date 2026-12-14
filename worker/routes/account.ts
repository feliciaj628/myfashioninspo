// Account routes:
//   POST /api/auth/send-code   { email }        — emails a 6-digit sign-in code
//   POST /api/auth/verify      { email, code }  — signs in (creating the account the first time)
//   POST /api/auth/sign-out                     — ends this browser's session
//   GET  /api/me                                — who's signed in (with name and birthday), and today's image allowance;
//                                                 on the account's birthday, adds its birthday images and emails it first (see birthday.ts)
//   POST /api/account/details  { name, birthday } — sets the name ('' clears it) and, once, the birthday ('' leaves it as is)

import { createSignInCode, currentUser, endSession, normalizeEmail, sessionCookie, verifySignInCode } from '../auth.js';
import { birthdayIndexKey, celebrateBirthday } from '../birthday.js';
import { sendSignInCode } from '../email.js';
import { onEmailList, setting, type Env } from '../env.js';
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

const NAME_MAX = 60;

/** Trimmed name with inner whitespace collapsed; null when too long or it has control characters. */
function parseName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().replace(/\s+/g, ' ');
  return name.length <= NAME_MAX && !/\p{Cc}/u.test(name) ? name : null;
}

/** '' (no birthday given) or a real YYYY-MM-DD date between 1900 and today; null otherwise. */
function parseBirthday(raw: unknown): string | null {
  if (raw === '' || raw === undefined) return '';
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const d = new Date(`${raw}T00:00:00Z`);
  const real = !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === raw;
  return real && raw >= '1900-01-01' && d.getTime() <= Date.now() ? raw : null;
}

// Saves the profile details in one atomic step. The birthday (ARGV[1], '' when none was sent) is
// set once and then locked, so it can't be moved around for birthday images: HSETNX means of two
// racing first saves only one sets it. When it's newly set, the same step records when
// (birthdaySetAt, ARGV[2]: birthday images start BIRTHDAY_WAIT_DAYS later) and adds the account
// (ARGV[4]) to the day's index the daily cron reads (KEYS[2], see birthday.ts); as one script, a
// request that dies halfway can't leave a locked birthday that never gets its images. A different
// birthday than the stored one changes nothing, the name included. Otherwise the name (ARGV[3]) is
// set, or removed when ''. Returns { the stored birthday or '', 1 when the sent one conflicted }.
const SAVE_DETAILS = `
if ARGV[1] ~= '' and redis.call('HSETNX', KEYS[1], 'birthday', ARGV[1]) == 1 then
  redis.call('HSET', KEYS[1], 'birthdaySetAt', ARGV[2])
  redis.call('SADD', KEYS[2], ARGV[4])
end
local stored = redis.call('HGET', KEYS[1], 'birthday') or ''
if ARGV[1] ~= '' and stored ~= ARGV[1] then return {stored, 1} end
if ARGV[3] ~= '' then redis.call('HSET', KEYS[1], 'name', ARGV[3]) else redis.call('HDEL', KEYS[1], 'name') end
return {stored, 0}`;

export async function postAccountDetails(request: Request, env: Env): Promise<Response> {
  const db = redis(env);
  const user = await currentUser(db, request);
  if (!db || !user) return Response.json({ error: 'Sign in to edit your details.' }, { status: 401 });
  const body = await jsonBody(request);
  const name = parseName(body?.name);
  if (name === null) return Response.json({ error: `Names can be up to ${NAME_MAX} characters.` }, { status: 400 });
  const birthday = parseBirthday(body?.birthday);
  if (birthday === null) return Response.json({ error: 'Enter a real birthday, or leave it empty.' }, { status: 400 });
  // No birthday sent: no index key either (the script never touches it then), as TAKE does in quota.ts
  const indexKey = birthday ? birthdayIndexKey(birthday.slice(5)) : '';
  const [stored, conflict] = (await db.command('EVAL', SAVE_DETAILS, 2, `user:${user.id}`, indexKey, birthday, new Date().toISOString(), name, user.id)) as [string, number];
  if (conflict) return Response.json({ error: "Your birthday can't be changed once it's added." }, { status: 409 });
  return Response.json({ name, birthday: stored });
}

export async function postSignOut(request: Request, env: Env): Promise<Response> {
  await endSession(redis(env), request);
  return Response.json({ ok: true }, { headers: { 'set-cookie': sessionCookie(request, null) } });
}

export async function getMe(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const secret = setting(env, 'IMAGE_LINK_SECRET');
  const db = redis(env);
  const user = await currentUser(db, request);
  // The account's details are read in the allowance's Redis round trip. They're extras: when they
  // can't be read, the account shows without them rather than failing /api/me.
  const { allowance: a, extra } = await allowance(env, request, secret, user, user ? [['HMGET', `user:${user.id}`, 'name', 'birthday', 'birthdaySetAt']] : []);
  const [name, birthday, birthdaySetAt] = (extra?.[0] as (string | null)[] | undefined) ?? [null, null, null];
  // Before the daily cron gets to it: the images (and their email) the moment they open the site
  const birthdayGift =
    db && user && birthday
      ? await celebrateBirthday(env, db, { ...user, name: name ?? '' }, birthday, birthdaySetAt, new Date(), (p) => ctx.waitUntil(p)).catch(() => 0)
      : 0;
  if (a && birthdayGift) a.credits += birthdayGift;
  return Response.json(
    {
      user: user ? { email: user.email, name: name ?? '', birthday: birthday ?? '', birthdayGift } : null,
      allowance: a,
      // Whether the site can take sign-ins and sell packs, so the page can hide what isn't set up
      accounts: !!db,
      payments: !!db && !!setting(env, 'STRIPE_SECRET_KEY') && !!setting(env, 'STRIPE_WEBHOOK_SECRET'),
      // On RATER_EMAILS: the header links to the private /rate page
      rater: onEmailList(env, 'RATER_EMAILS', user?.email),
      // On HOME_PHOTO_EMAILS: outfit cards offer "Use on home page"
      homePhotos: onEmailList(env, 'HOME_PHOTO_EMAILS', user?.email),
      // On ADMIN_EMAILS: the profile panel offers style presets
      admin: onEmailList(env, 'ADMIN_EMAILS', user?.email),
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}
