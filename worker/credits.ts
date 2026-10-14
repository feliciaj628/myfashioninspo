// Image credits on an account: the free images a new account starts with (see auth.ts) plus packs
// bought through Stripe. Each image past the free daily allowance takes one (see quota.ts).
// Credits don't expire.

import type { Redis } from './redis.js';

export const creditKey = (userId: string) => `credits:${userId}`;
/** Marks a Stripe Checkout Session as already credited, so a repeated event adds nothing */
const fulfilledKey = (sessionId: string) => `paid:${sessionId}`;

// SET NX succeeds only for the first caller; the credits are added in the same atomic script
const ADD_ONCE = `
if redis.call('SET', KEYS[1], ARGV[2], 'NX') then
  redis.call('INCRBY', KEYS[2], ARGV[1])
  return 1
end
return 0`;

/** Adds a pack's credits for one completed checkout, exactly once: Stripe can deliver the same
 * payment event more than once, or at the same time as the buyer's return to the site. Returns
 * true if this call added them. */
export async function addCreditsOnce(db: Redis, sessionId: string, userId: string, images: number): Promise<boolean> {
  return Number(await db.command('EVAL', ADD_ONCE, 2, fulfilledKey(sessionId), creditKey(userId), images, userId)) === 1;
}
