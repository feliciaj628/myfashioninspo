// Free images on the birthday in an account's profile details, once a year, with an email saying
// so. The birthday counts while it's that date anywhere on Earth (UTC-12 to UTC+14); 29 February
// counts on 28 February in other years. A birthday can't be changed once added (routes/account.ts),
// and a new account can't add today's date for instant images: it has to have been on the account
// for BIRTHDAY_WAIT_DAYS first.
//
// Two ways in, whichever comes first adds the images and sends the email (the other finds them
// given): the daily cron at 12:00 UTC (wrangler.jsonc) for everyone in today's birthday index, and
// /api/me when the visitor opens the site earlier on their birthday.

import { BIRTHDAY_FREE_IMAGES, BIRTHDAY_WAIT_DAYS } from '../src/shared/packs.js';
import { addCreditsOnce, addCreditsOnceMany } from './credits.js';
import { birthdayEmail, sendEmail, sendEmails } from './email.js';
import type { Env } from './env.js';
import type { Redis } from './redis.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Redis set of the user ids whose birthday falls on `monthDay` ("10-15"), for the daily cron. */
export const birthdayIndexKey = (monthDay: string) => `birthdays:${monthDay}`;

const isLeap = (year: number) => new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;

/** The year whose birthday is being celebrated at `now`, or null when it isn't the birthday
 * anywhere, or the birthday was set (at `setAt`, an ISO time) less than BIRTHDAY_WAIT_DAYS ago. */
export function birthdayYear(birthday: string, setAt: string | null, now: Date): number | null {
  const set = setAt ? Date.parse(setAt) : NaN;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthday) || !(now.getTime() - set >= BIRTHDAY_WAIT_DAYS * DAY)) return null;
  const monthDay = birthday.slice(5);
  // The dates it is right now in the earliest and latest time zones, plus UTC between them
  for (const offset of [-12 * HOUR, 0, 14 * HOUR]) {
    const local = new Date(now.getTime() + offset);
    const year = local.getUTCFullYear();
    const celebrated = monthDay === '02-29' && !isLeap(year) ? '02-28' : monthDay;
    if (local.toISOString().slice(5, 10) === celebrated) return year;
  }
  return null;
}

/** Adds this year's birthday images if it's the birthday and they haven't been given yet, and
 * emails the account about them. Returns how many were added (0 otherwise). The email is sent in
 * the background when `waitUntil` is given (so /api/me doesn't wait on it); a failed email is only
 * logged, since the images are already there. */
export async function celebrateBirthday(
  env: Env,
  db: Redis,
  user: { id: string; email: string; name: string },
  birthday: string,
  setAt: string | null,
  now: Date,
  waitUntil?: (p: Promise<unknown>) => void,
): Promise<number> {
  const year = birthdayYear(birthday, setAt, now);
  if (year === null || !(await addCreditsOnce(db, `bday:${user.id}:${year}`, user.id, BIRTHDAY_FREE_IMAGES))) return 0;
  const email = sendEmail(env, birthdayEmail(env, user.email, user.name, BIRTHDAY_FREE_IMAGES)).then((sent) => {
    if (!sent.ok) console.error('Birthday email failed', user.id, sent.error);
  });
  if (waitUntil) waitUntil(email);
  else await email;
  return BIRTHDAY_FREE_IMAGES;
}

// How many accounts the cron reads and credits per Redis pipeline: one round trip each way however
// many birthdays there are, while keeping each request a modest size
const CRON_CHUNK = 500;

/** The daily cron: celebrates every account whose birthday is today's UTC date (and, on 28
 * February of a non-leap year, the 29 February ones). Returns how many got their images.
 *
 * Same rules as celebrateBirthday, but in bulk: a Worker invocation only gets 50 subrequests on the
 * Free plan, and three per account (read, credit, email) ran out after ~16 birthdays in a day. So
 * per 500 accounts it's one pipeline reading them all, one pipeline of the credit scripts (each
 * still atomic, so a parallel /api/me can't give the images twice) and Resend's batch endpoint for
 * the emails, 100 a request: about 4 subrequests for 250 birthdays. */
export async function celebrateTodaysBirthdays(env: Env, db: Redis, now: Date): Promise<number> {
  const today = now.toISOString().slice(5, 10);
  const days = today === '02-28' && !isLeap(now.getUTCFullYear()) ? ['02-28', '02-29'] : [today];
  const ids = (await db.pipeline(days.map((d) => ['SMEMBERS', birthdayIndexKey(d)]))).flat() as string[];
  let celebrated = 0;
  for (let i = 0; i < ids.length; i += CRON_CHUNK) {
    const chunk = ids.slice(i, i + CRON_CHUNK);
    try {
      const users = (await db.pipeline(chunk.map((id) => ['HMGET', `user:${id}`, 'email', 'name', 'birthday', 'birthdaySetAt']))) as (string | null)[][];
      const due = chunk.flatMap((id, j) => {
        const [email, name, birthday, setAt] = users[j];
        if (!email || !birthday) return [];
        const year = birthdayYear(birthday, setAt, now);
        return year === null ? [] : [{ id, email, name: name ?? '', year }];
      });
      const added = await addCreditsOnceMany(db, due.map((u) => ({ onceKey: `bday:${u.id}:${u.year}`, userId: u.id, images: BIRTHDAY_FREE_IMAGES })));
      // The ones /api/me already celebrated earlier today got their email then
      const fresh = due.filter((_, j) => added[j]);
      celebrated += fresh.length;
      const sent = await sendEmails(env, fresh.map((u) => birthdayEmail(env, u.email, u.name, BIRTHDAY_FREE_IMAGES)));
      sent.forEach((s, j) => {
        if (!s.ok) console.error('Birthday email failed', fresh[j].id, s.error);
      });
    } catch (e) {
      // One chunk's failure shouldn't stop the rest; its accounts are retried by /api/me if they
      // visit today
      console.error('Birthday failed', chunk.length, 'accounts from', chunk[0], e);
    }
  }
  return celebrated;
}
