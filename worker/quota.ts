// Image allowance. Every new render is paid for from, in order:
//   1. the free daily allowance — per connection (IP address, stored only as a keyed hash; IPv6
//      grouped by /64, since one connection can rotate inside it) and, for signed-in users, per
//      account too, so neither signing out nor switching networks starts a fresh allowance.
//   2. image credits on the signed-in account: its sign-up images and packs (see credits.ts).
// The whole site also has a daily cap on free images, so nobody can drain the budget. Paid
// credits are outside that cap: the buyer has already paid for them. Counts reset at midnight UTC.
// Accounts listed in UNLIMITED_IMAGE_EMAILS (the owner's, for testing) skip all of this: their
// renders take nothing and count towards nothing.

import { createHmac } from 'node:crypto';
import type { User } from './auth.js';
import { creditKey } from './credits.js';
import { isProduction, onEmailList, visitorAddress, type Env } from './env.js';
import { redis, type RedisArg } from './redis.js';

/** Defaults; override with DAILY_IMAGE_LIMIT_PER_VISITOR / DAILY_IMAGE_LIMIT_SITE */
const DEFAULT_LIMITS = { visitor: 15, site: 200 };
/** Counters outlive their day by a day, then Redis deletes them */
const KEY_TTL_SECONDS = 2 * 24 * 60 * 60;

export { QUOTA_MESSAGES, type QuotaBlock } from '../src/shared/packs.js';
import type { QuotaBlock } from '../src/shared/packs.js';

/** What the visitor has left; sent to the browser for the header and the buy prompt. */
export interface Allowance {
  freeLeft: number;
  freePerDay: number;
  credits: number;
  /** the account is on UNLIMITED_IMAGE_EMAILS: no limits apply */
  unlimited: boolean;
}

function limits(env: Env) {
  const num = (raw: string | undefined, fallback: number) => {
    const n = Number(raw?.trim());
    return raw?.trim() && Number.isInteger(n) && n >= 0 ? n : fallback;
  };
  return { visitor: num(env.DAILY_IMAGE_LIMIT_PER_VISITOR, DEFAULT_LIMITS.visitor), site: num(env.DAILY_IMAGE_LIMIT_SITE, DEFAULT_LIMITS.site) };
}

/** True for a signed-in account listed in UNLIMITED_IMAGE_EMAILS (comma-separated). */
function isUnlimited(env: Env, user: User | null): boolean {
  return onEmailList(env, 'UNLIMITED_IMAGE_EMAILS', user?.email);
}

/** Today's counter keys: the connection, the account (when signed in), the site, credits. */
function keys(request: Request, secret: string, userId: string | null) {
  const day = new Date().toISOString().slice(0, 10);
  const hash = (s: string) => createHmac('sha256', secret).update(s).digest('base64url').slice(0, 22);
  return {
    ip: `img:${day}:v:${hash(visitorAddress(request))}`,
    user: userId ? `img:${day}:u:${userId}` : null,
    site: `img:${day}:site`,
    credits: userId ? creditKey(userId) : null,
  };
}

/** What `allowance` found out. */
export interface AllowanceCheck {
  /** How much the visitor has left today; null when it can't be checked. */
  allowance: Allowance | null;
  /** The whole site has given out today's free images (false when unknown). */
  siteFull: boolean;
  /** The results of the caller's `extra` commands, in order; null when they couldn't be run. */
  extra: unknown[] | null;
}

/** How much the visitor has left today, without using any. `extra` commands (say, reading the
 * account's details for /api/me) run in the same Redis round trip, since each one costs a request
 * across the network; their results come back in `extra`. A null `secret` (the site isn't set up)
 * reads as "can't be checked", but the extra commands still run. */
export async function allowance(env: Env, request: Request, secret: string | null, user: User | null, extra: RedisArg[][] = []): Promise<AllowanceCheck> {
  const db = redis(env);
  const lim = limits(env);
  const unlimited = isUnlimited(env, user);
  // Unlimited accounts have nothing to count, so only the caller's commands go to Redis
  const k = secret && db && !unlimited ? keys(request, secret, user?.id ?? null) : null;
  const reads: RedisArg[][] = k ? [['GET', k.ip], ['GET', k.user ?? k.ip], ['GET', k.site], ['GET', k.credits ?? k.site]] : [];
  const commands = [...reads, ...extra];
  let results: unknown[] | null = null;
  if (db && commands.length) {
    try {
      results = await db.pipeline(commands);
    } catch (e) {
      console.error('Allowance check failed', e);
    }
  }
  const check = { siteFull: false, extra: results ? results.slice(reads.length) : null };
  if (!secret) return { ...check, allowance: null };
  if (unlimited) return { ...check, allowance: { freeLeft: lim.visitor, freePerDay: lim.visitor, credits: 0, unlimited: true } };
  if (!db) return { ...check, allowance: isProduction(env) ? null : { freeLeft: lim.visitor, freePerDay: lim.visitor, credits: 0, unlimited: false } };
  if (!results || !k) return { ...check, allowance: null };
  const [ip, account, site, credits] = results.slice(0, reads.length).map((v) => Number(v ?? 0));
  const used = Math.max(ip, k.user ? account : 0);
  return {
    ...check,
    siteFull: site >= lim.site,
    allowance: { freeLeft: site >= lim.site ? 0 : Math.max(0, lim.visitor - used), freePerDay: lim.visitor, credits: k.credits ? credits : 0, unlimited: false },
  };
}

/** Why images are blocked right now, or null if the visitor can make one. Read-only. */
export async function quotaBlock(env: Env, request: Request, secret: string, user: User | null): Promise<QuotaBlock | null> {
  const { allowance: a, siteFull } = await allowance(env, request, secret, user);
  if (!a) return 'unavailable';
  if (a.unlimited || a.freeLeft > 0 || a.credits > 0) return null;
  if (a.freePerDay === 0) return 'paid-only';
  return siteFull ? 'site' : 'free';
}

// Takes one free image if any is left today (counted on the connection, the account and the site),
// else one paid credit. Atomic, so two renders at once can't both take the last image.
// Returns 1 = free, 2 = credit; when nothing is left, why (see TAKE_BLOCKS), in the same order of
// precedence as quotaBlock, so a blocked render costs no second trip to Redis to find out.
const TAKE = `
local ip, site = tonumber(redis.call('GET', KEYS[1]) or '0'), tonumber(redis.call('GET', KEYS[3]) or '0')
local user = 0
if KEYS[2] ~= '' then user = tonumber(redis.call('GET', KEYS[2]) or '0') end
if math.max(ip, user) < tonumber(ARGV[1]) and site < tonumber(ARGV[2]) then
  for _, k in ipairs({KEYS[1], KEYS[2], KEYS[3]}) do
    if k ~= '' then redis.call('INCR', k); redis.call('EXPIRE', k, ARGV[3]) end
  end
  return 1
end
if KEYS[4] ~= '' and tonumber(redis.call('GET', KEYS[4]) or '0') > 0 then
  redis.call('DECR', KEYS[4])
  return 2
end
if tonumber(ARGV[1]) == 0 then return -2 end
if site >= tonumber(ARGV[2]) then return -1 end
return 0`;

/** TAKE's answers when nothing is left: no free images on this site at all (the per-visitor limit
 * is 0), the site-wide cap reached, or this visitor's own free images used up. */
const TAKE_BLOCKS: Record<number, QuotaBlock> = { [-2]: 'paid-only', [-1]: 'site', 0: 'free' };

/** Takes one image from the allowance right before a render is paid for. Returns a block reason,
 * or a `refund` to call if the render then fails, so a failed image costs the visitor nothing. */
export async function takeImage(env: Env, request: Request, secret: string, user: User | null): Promise<{ block: QuotaBlock } | { refund: () => Promise<void> }> {
  if (isUnlimited(env, user)) return { refund: async () => {} };
  const db = redis(env);
  if (!db) return isProduction(env) ? { block: 'unavailable' } : { refund: async () => {} };
  const k = keys(request, secret, user?.id ?? null);
  const lim = limits(env);
  let taken: number;
  try {
    taken = Number(await db.command('EVAL', TAKE, 4, k.ip, k.user ?? '', k.site, k.credits ?? '', lim.visitor, lim.site, KEY_TTL_SECONDS));
  } catch (e) {
    console.error('Allowance count failed', e);
    return { block: 'unavailable' };
  }
  const block = TAKE_BLOCKS[taken];
  if (block) return { block };
  const refund = async () => {
    try {
      if (taken === 2) await db.command('INCR', k.credits!);
      else await db.pipeline([['DECR', k.ip], ...(k.user ? [['DECR', k.user]] : []), ['DECR', k.site]]);
    } catch (e) {
      console.error('Allowance refund failed', e);
    }
  };
  return { refund };
}
