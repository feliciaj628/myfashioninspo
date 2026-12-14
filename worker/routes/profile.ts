// The signed-in account's style profile, so it follows the account across browsers and devices.
//   GET  /api/profile             — { profile } (null when this account hasn't saved one yet)
//   POST /api/profile { profile } — replaces it
//
// Stored as one JSON string per account under profile:<userId>; it never expires. The browser owns
// the shape (and its migrations, see src/storage.ts), so here it's only checked to be small and made
// of strings and string lists.

import { currentUser } from '../auth.js';
import { redis, type Redis } from '../redis.js';
import type { Env } from '../env.js';

const LIMITS = { fields: 20, items: 50, text: 200, total: 8_000 };

/** The signed-in account's Redis client and profile key, or null when signed out. */
async function account(env: Env, request: Request): Promise<{ db: Redis; key: string } | null> {
  const db = redis(env);
  const user = await currentUser(db, request);
  return db && user ? { db, key: `profile:${user.id}` } : null;
}

/** The profile as JSON when it's a small object of strings and string lists; null otherwise. Also
 * checks style presets (routes/presets.ts), which are saved profiles. */
export function parseProfile(v: unknown): string | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const entries = Object.entries(v);
  if (entries.length > LIMITS.fields) return null;
  const ok = entries.every(([, x]) => {
    const list: unknown[] = Array.isArray(x) ? x : [x];
    return list.length <= LIMITS.items && list.every((s) => typeof s === 'string' && s.length <= LIMITS.text);
  });
  if (!ok) return null;
  const json = JSON.stringify(v);
  return json.length <= LIMITS.total ? json : null;
}

export async function getProfile(request: Request, env: Env): Promise<Response> {
  const a = await account(env, request);
  if (!a) return Response.json({ error: 'Sign in to load your profile.' }, { status: 401 });
  const raw = await a.db.command('GET', a.key);
  return Response.json({ profile: typeof raw === 'string' ? JSON.parse(raw) : null }, { headers: { 'cache-control': 'no-store' } });
}

export async function postProfile(request: Request, env: Env): Promise<Response> {
  const a = await account(env, request);
  if (!a) return Response.json({ error: 'Sign in to save your profile.' }, { status: 401 });
  const body: unknown = await request.json().catch(() => null);
  const json = body && typeof body === 'object' && 'profile' in body ? parseProfile(body.profile) : null;
  if (!json) return Response.json({ error: "That profile couldn't be saved." }, { status: 400 });
  await a.db.command('SET', a.key, json);
  return Response.json({ ok: true });
}
