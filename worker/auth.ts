// Accounts: sign in with an email address and a 6-digit code sent to it; the first sign-in
// creates the account and gives it SIGNUP_FREE_IMAGES image credits, once per real inbox (see
// inboxKey). No passwords are stored. A session is a random token kept in an HttpOnly cookie (the
// page's own scripts can't read it) and looked up in Redis.
//
// Abuse limits: a code expires after 10 minutes and allows 5 wrong guesses, and an email allows
// MAX_DAILY_FAILURES wrong guesses a day across all its codes; codes can be sent at most once a
// minute and 5 times an hour per email, 10 times an hour per connection (IPv6 /64), and
// SITE_SENDS_PER_HOUR times an hour across the whole site.

import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import { SIGNUP_FREE_IMAGES } from '../src/shared/packs.js';
import { creditKey } from './credits.js';
import { visitorAddress } from './env.js';
import type { Redis } from './redis.js';

const CODE_TTL_SECONDS = 10 * 60;
const MAX_CODE_ATTEMPTS = 5;
/** Wrong guesses per email per day, across codes: 15 in a million-code space keeps a targeted
 * guessing attack hopeless while a real person mistyping a few times is never stopped */
const MAX_DAILY_FAILURES = 15;
const SESSION_TTL_SECONDS = 60 * 24 * 60 * 60; // 60 days
const SEND_LIMITS = { perEmailPerMinute: 1, perEmailPerHour: 5, perIpPerHour: 10 };
/** Sign-in emails per hour for the whole site: a ceiling on email volume (and the Resend quota)
 * whatever addresses or connections the requests come from */
const SITE_SENDS_PER_HOUR = 300;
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

/** The inbox an address delivers to: '+tag' removed everywhere, and dots too for Gmail (which
 * ignores them), so "me+1@gmail.com" and "m.e@googlemail.com" are the same inbox as
 * "me@gmail.com". Only used to give the sign-up images once per inbox; accounts stay per address. */
export function inboxKey(email: string): string {
  const at = email.lastIndexOf('@');
  let local = email.slice(0, at).split('+')[0];
  let domain = email.slice(at + 1);
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    local = local.replace(/\./g, '');
    domain = 'gmail.com';
  }
  return `${local}@${domain}`;
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('base64url');
/** Account ids are a keyed hash of the email: stable, and the email itself isn't the key */
const userIdFor = (email: string, secret: string) => createHmac('sha256', secret).update(`user:${email}`).digest('base64url').slice(0, 24);

export type Failure = { ok: false; error: string; status: number };

// Counts a code request against each send limit in turn and, if none is exceeded, stores the new
// code, all in one step. KEYS[1..4] are the counters (per email a minute, per email an hour, per
// connection an hour, the whole site this hour), ARGV[1..4] their limits and ARGV[5..8] their
// lifetimes: each expires that long after its first increment. It stops at the first limit
// exceeded, leaving the later counters untouched, and returns that counter's number; on success it
// stores the code entry (ARGV[9]) at KEYS[5] for ARGV[10] seconds and returns 0.
const SEND = `
for i = 1, 4 do
  local n = redis.call('INCR', KEYS[i])
  redis.call('EXPIRE', KEYS[i], ARGV[4 + i], 'NX')
  if n > tonumber(ARGV[i]) then return i end
end
redis.call('SET', KEYS[5], ARGV[9], 'EX', ARGV[10])
return 0`;

const TOO_MANY = 'Too many codes requested. Please wait a bit and try again.';
/** What to say when SEND stops at each counter */
const SEND_FAILURES: Record<number, Failure> = {
  1: { ok: false, error: 'A code was just sent. Please wait a minute before asking for another.', status: 429 },
  2: { ok: false, error: TOO_MANY, status: 429 },
  3: { ok: false, error: TOO_MANY, status: 429 },
  4: { ok: false, error: 'Lots of people are signing in right now. Please try again in a few minutes.', status: 503 },
};

/** Creates a fresh code for this email (replacing any earlier one) if the send limits allow it.
 * The caller emails it; only a hash of the code is stored. */
export async function createSignInCode(db: Redis, request: Request, email: string, secret: string): Promise<{ ok: true; code: string } | Failure> {
  const emailKey = sha256(email);
  const ipKey = createHmac('sha256', secret).update(visitorAddress(request)).digest('base64url').slice(0, 22);
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const entry = JSON.stringify({ hash: sha256(`${email}:${code}`), attempts: 0 });
  const tripped = Number(
    await db.command(
      'EVAL', SEND, 5,
      `auth:send:min:${emailKey}`, `auth:send:hr:${emailKey}`, `auth:send:ip:${ipKey}`, `auth:send:site:${new Date().toISOString().slice(0, 13)}`, `auth:code:${emailKey}`,
      SEND_LIMITS.perEmailPerMinute, SEND_LIMITS.perEmailPerHour, SEND_LIMITS.perIpPerHour, SITE_SENDS_PER_HOUR,
      60, 3600, 3600, 3600,
      entry, CODE_TTL_SECONDS,
    ),
  );
  return SEND_FAILURES[tripped] ?? { ok: true, code };
}

// Checks a code atomically: a wrong guess counts towards the code's limit and towards the email's
// daily limit across codes (KEYS[2], so asking for fresh codes doesn't reset the guessing), and the
// right one is used up so it can't be replayed. Returns 1 = correct, 0 = wrong, -1 = no code /
// expired / too many guesses on this code, -2 = too many wrong guesses on this email today.
const CHECK = `
if tonumber(redis.call('GET', KEYS[2]) or '0') >= tonumber(ARGV[3]) then return -2 end
local raw = redis.call('GET', KEYS[1])
if not raw then return -1 end
local entry = cjson.decode(raw)
if entry.attempts >= tonumber(ARGV[2]) then redis.call('DEL', KEYS[1]); return -1 end
if entry.hash == ARGV[1] then redis.call('DEL', KEYS[1]); return 1 end
entry.attempts = entry.attempts + 1
redis.call('SET', KEYS[1], cjson.encode(entry), 'KEEPTTL')
redis.call('INCR', KEYS[2])
redis.call('EXPIRE', KEYS[2], ARGV[4], 'NX')
return 0`;

// Records the account on first sign-in and, in the same step, adds its free images, so they're
// given exactly once even if two sign-ins race. The images go to the first account of each inbox
// only (KEYS[3], see inboxKey): aliases of an inbox that already got them start with none. Later
// sign-ins change nothing.
const CREATE = `
if redis.call('HSETNX', KEYS[1], 'createdAt', ARGV[1]) == 1 and redis.call('SET', KEYS[3], ARGV[3], 'NX') then
  redis.call('INCRBY', KEYS[2], ARGV[2])
end
return 0`;

/** Checks the code and, if right, signs the email in: creates the account (with its free images)
 * on first sign-in and starts a session. Returns the session token for the cookie. */
export async function verifySignInCode(db: Redis, email: string, code: string, secret: string): Promise<{ ok: true; token: string; user: User } | Failure> {
  if (!/^\d{6}$/.test(code)) return { ok: false, error: 'Enter the 6-digit code from the email.', status: 400 };
  const result = Number(await db.command('EVAL', CHECK, 2, `auth:code:${sha256(email)}`, `auth:fail:${sha256(email)}`, sha256(`${email}:${code}`), MAX_CODE_ATTEMPTS, MAX_DAILY_FAILURES, 86_400));
  if (result === -2) return { ok: false, error: 'Too many wrong codes for this email. Please try again tomorrow.', status: 429 };
  if (result === -1) return { ok: false, error: 'That code has expired. Request a new one.', status: 400 };
  if (result === 0) return { ok: false, error: "That code isn't right. Check the email and try again.", status: 400 };

  const user: User = { id: userIdFor(email, secret), email };
  const token = randomBytes(32).toString('base64url');
  await db.pipeline([
    ['EVAL', CREATE, 3, `user:${user.id}`, creditKey(user.id), `signup:${sha256(inboxKey(email))}`, new Date().toISOString(), SIGNUP_FREE_IMAGES, user.id],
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
