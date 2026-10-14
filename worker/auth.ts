// Accounts: sign in with an email address and a 6-digit code sent to it; the first sign-in
// creates the account and gives it SIGNUP_FREE_IMAGES image credits. No passwords are stored. A
// session is a random token kept in an HttpOnly cookie (the page's own scripts can't read it) and
// looked up in Redis.
//
// Abuse limits: a code expires after 10 minutes and allows 5 wrong guesses; codes can be sent at
// most once a minute and 5 times an hour per email, and 10 times an hour per IP address.

import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import { SIGNUP_FREE_IMAGES } from '../src/packs.js';
import { creditKey } from './credits.js';
import { clientIp } from './env.js';
import type { Redis } from './redis.js';

const CODE_TTL_SECONDS = 10 * 60;
const MAX_CODE_ATTEMPTS = 5;
const SESSION_TTL_SECONDS = 60 * 24 * 60 * 60; // 60 days
const SEND_LIMITS = { perEmailPerMinute: 1, perEmailPerHour: 5, perIpPerHour: 10 };
const SESSION_COOKIE = 'mfi_session';

export interface User {
  id: string;
  email: string;
}

/** Lowercased and trimmed; null when it isn't a plausible address. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : null;
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('base64url');
/** Account ids are a keyed hash of the email: stable, and the email itself isn't the key */
const userIdFor = (email: string, secret: string) => createHmac('sha256', secret).update(`user:${email}`).digest('base64url').slice(0, 24);

/** Increments a counter that expires `ttl` seconds after its first increment; returns the count. */
async function bump(db: Redis, key: string, ttl: number): Promise<number> {
  const [n] = await db.pipeline([['INCR', key], ['EXPIRE', key, ttl, 'NX']]);
  return Number(n);
}

export type Failure = { ok: false; error: string; status: number };

/** Creates a fresh code for this email (replacing any earlier one) if the send limits allow it.
 * The caller emails it; only a hash of the code is stored. */
export async function createSignInCode(db: Redis, request: Request, email: string, secret: string): Promise<{ ok: true; code: string } | Failure> {
  const emailKey = sha256(email);
  const ipKey = createHmac('sha256', secret).update(clientIp(request)).digest('base64url').slice(0, 22);
  const tooMany: Failure = { ok: false, error: 'Too many codes requested. Please wait a bit and try again.', status: 429 };
  if ((await bump(db, `auth:send:min:${emailKey}`, 60)) > SEND_LIMITS.perEmailPerMinute) return { ...tooMany, error: 'A code was just sent. Please wait a minute before asking for another.' };
  if ((await bump(db, `auth:send:hr:${emailKey}`, 3600)) > SEND_LIMITS.perEmailPerHour) return tooMany;
  if ((await bump(db, `auth:send:ip:${ipKey}`, 3600)) > SEND_LIMITS.perIpPerHour) return tooMany;

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await db.command('SET', `auth:code:${emailKey}`, JSON.stringify({ hash: sha256(`${email}:${code}`), attempts: 0 }), 'EX', CODE_TTL_SECONDS);
  return { ok: true, code };
}

// Checks a code atomically: a wrong guess counts towards the limit, the right one is used up so
// it can't be replayed. Returns 1 = correct, 0 = wrong, -1 = no code / expired / too many guesses.
const CHECK = `
local raw = redis.call('GET', KEYS[1])
if not raw then return -1 end
local entry = cjson.decode(raw)
if entry.attempts >= tonumber(ARGV[2]) then redis.call('DEL', KEYS[1]); return -1 end
if entry.hash == ARGV[1] then redis.call('DEL', KEYS[1]); return 1 end
entry.attempts = entry.attempts + 1
redis.call('SET', KEYS[1], cjson.encode(entry), 'KEEPTTL')
return 0`;

// Records the account on first sign-in and, in the same step, adds its free images, so they're
// given exactly once even if two sign-ins race. Later sign-ins change nothing.
const CREATE = `
if redis.call('HSETNX', KEYS[1], 'createdAt', ARGV[1]) == 1 then
  redis.call('INCRBY', KEYS[2], ARGV[2])
end
return 0`;

/** Checks the code and, if right, signs the email in: creates the account (with its free images)
 * on first sign-in and starts a session. Returns the session token for the cookie. */
export async function verifySignInCode(db: Redis, email: string, code: string, secret: string): Promise<{ ok: true; token: string; user: User } | Failure> {
  if (!/^\d{6}$/.test(code)) return { ok: false, error: 'Enter the 6-digit code from the email.', status: 400 };
  const result = Number(await db.command('EVAL', CHECK, 1, `auth:code:${sha256(email)}`, sha256(`${email}:${code}`), MAX_CODE_ATTEMPTS));
  if (result === -1) return { ok: false, error: 'That code has expired. Request a new one.', status: 400 };
  if (result === 0) return { ok: false, error: "That code isn't right. Check the email and try again.", status: 400 };

  const user: User = { id: userIdFor(email, secret), email };
  const token = randomBytes(32).toString('base64url');
  await db.pipeline([
    ['EVAL', CREATE, 2, `user:${user.id}`, creditKey(user.id), new Date().toISOString(), SIGNUP_FREE_IMAGES],
    ['HSET', `user:${user.id}`, 'email', email],
    ['SET', `session:${sha256(token)}`, JSON.stringify(user), 'EX', SESSION_TTL_SECONDS],
  ]);
  return { ok: true, token, user };
}

function sessionToken(request: Request): string | null {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === SESSION_COOKIE) {
      const token = v.join('=');
      return /^[\w-]{43}$/.test(token) ? token : null;
    }
  }
  return null;
}

/** The signed-in user for this request, or null. Never throws: a Redis hiccup reads as signed out. */
export async function currentUser(db: Redis | null, request: Request): Promise<User | null> {
  const token = sessionToken(request);
  if (!token || !db) return null;
  try {
    const raw = await db.command('GET', `session:${sha256(token)}`);
    return typeof raw === 'string' ? (JSON.parse(raw) as User) : null;
  } catch (e) {
    console.error('Session lookup failed', e);
    return null;
  }
}

/** Ends this browser's session. */
export async function endSession(db: Redis | null, request: Request): Promise<void> {
  const token = sessionToken(request);
  if (token && db) await db.command('DEL', `session:${sha256(token)}`).catch(() => {});
}

/** The Set-Cookie header for a session (or to clear it). Secure on https; SameSite=Lax so the
 * cookie comes along when Stripe sends the buyer back to the site. */
export function sessionCookie(request: Request, token: string | null): string {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return token
    ? `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secure}`
    : `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}
