// Image credits on an account: the free images a new account starts with (see auth.ts), birthday
// images (see routes/account.ts) and packs bought through Stripe. Each image past the free daily
// allowance takes one (see quota.ts). Credits don't expire.

import type { Redis } from './redis.js';

export const creditKey = (userId: string) => `credits:${userId}`;

// SET NX succeeds only for the first caller; the credits are added in the same atomic script
const ADD_ONCE = `
if redis.call('SET', KEYS[1], ARGV[2], 'NX') then
  redis.call('INCRBY', KEYS[2], ARGV[1])
  return 1
end
return 0`;

/** Adds credits exactly once per `onceKey` (e.g. `paid:<checkout session>`): Stripe can deliver the
 * same payment event more than once, or at the same time as the buyer's return to the site, and
 * /api/me can be asked for in parallel on a birthday. Returns true if this call added them. */
export async function addCreditsOnce(db: Redis, onceKey: string, userId: string, images: number): Promise<boolean> {
  return Number(await db.command('EVAL', ADD_ONCE, 2, onceKey, creditKey(userId), images, userId)) === 1;
}

/** addCreditsOnce for many at once, in one Redis round trip instead of one each (the daily birthday
 * cron): each script still runs atomically on its own. Returns, in the same order, whether each was
 * added by this call. */
export async function addCreditsOnceMany(db: Redis, grants: { onceKey: string; userId: string; images: number }[]): Promise<boolean[]> {
  if (!grants.length) return [];
  const added = await db.pipeline(grants.map((g) => ['EVAL', ADD_ONCE, 2, g.onceKey, creditKey(g.userId), g.images, g.userId]));
  return added.map((n) => Number(n) === 1);
}

/** What one Stripe payment credited, kept so a refund or dispute can take the credits back. */
interface Purchase {
  userId: string;
  images: number;
  /** credits already taken back by refunds or a dispute */
  takenBack: number;
}

const purchaseKey = (paymentIntent: string) => `purchase:${paymentIntent}`;

/** Remembers which account a payment credited and how many images, for takeBackCredits. */
export async function recordPurchase(db: Redis, paymentIntent: string, userId: string, images: number): Promise<void> {
  const purchase: Purchase = { userId, images, takenBack: 0 };
  await db.command('SET', purchaseKey(paymentIntent), JSON.stringify(purchase), 'NX');
}

// Raises a purchase's taken-back total to ARGV[1] and removes the difference from the credits,
// never below 0 (images already spent stay spent). Atomic and safe to repeat: a redelivered event
// asks for the same total and takes nothing more. Returns the credits removed.
const TAKE_BACK = `
local p = cjson.decode(redis.call('GET', KEYS[1]))
local target = math.min(tonumber(ARGV[1]), p.images)
if target <= p.takenBack then return 0 end
local take = math.min(target - p.takenBack, tonumber(redis.call('GET', KEYS[2]) or '0'))
if take > 0 then redis.call('DECRBY', KEYS[2], take) end
p.takenBack = target
redis.call('SET', KEYS[1], cjson.encode(p))
return take`;

/** Takes back a payment's credits after a refund or dispute: `share` is the part of the payment
 * returned (0-1), so a half refund takes back half the images. Returns the credits removed; 0 for
 * payments made before purchases were recorded. */
export async function takeBackCredits(db: Redis, paymentIntent: string, share: number): Promise<number> {
  const raw = await db.command('GET', purchaseKey(paymentIntent));
  if (typeof raw !== 'string') return 0;
  const { userId, images } = JSON.parse(raw) as Purchase;
  const target = Math.ceil(images * Math.min(1, Math.max(0, share)));
  return Number(await db.command('EVAL', TAKE_BACK, 2, purchaseKey(paymentIntent), creditKey(userId), target));
}
