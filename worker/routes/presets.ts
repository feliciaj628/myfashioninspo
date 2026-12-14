// Style presets, for admins (ADMIN_EMAILS): named snapshots of the style profile, so settings can be
// switched to test other styles and back in one click. Anyone else gets 404, so the routes don't
// advertise themselves.
//   GET  /api/presets                      — { presets }: name, profile and savedAt, by name
//   POST /api/presets { name, profile }    — saves the profile under the name (replacing one with it)
//   POST /api/presets/delete { name }      — deletes one
//
// One Redis hash per account (presets:<userId>: name → { profile, savedAt }); presets never expire.
// Profiles are checked like the account's own (routes/profile.ts); the browser migrates them on use.

import { PRESET_NAME_MAX, PRESETS_MAX, type Preset } from '../../src/client/presets.js';
import { currentUser } from '../auth.js';
import { onEmailList, type Env } from '../env.js';
import { redis, type Redis } from '../redis.js';
import { parseProfile } from './profile.js';

const notFound = () => Response.json({ error: 'Not found' }, { status: 404 });

/** The signed-in admin's Redis client and presets key, or null for anyone else. */
async function admin(env: Env, request: Request): Promise<{ db: Redis; key: string } | null> {
  const db = redis(env);
  const user = await currentUser(db, request);
  return db && user && onEmailList(env, 'ADMIN_EMAILS', user.email) ? { db, key: `presets:${user.id}` } : null;
}

/** Trimmed name with inner whitespace collapsed; null when empty, too long or it has control characters. */
function presetName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const name = v.trim().replace(/\s+/g, ' ');
  return name && name.length <= PRESET_NAME_MAX && !/\p{Cc}/u.test(name) ? name : null;
}

async function body(request: Request): Promise<Record<string, unknown> | null> {
  const b: unknown = await request.json().catch(() => null);
  return b && typeof b === 'object' ? (b as Record<string, unknown>) : null;
}

async function list(db: Redis, key: string): Promise<Preset[]> {
  // HGETALL answers [field, value, field, value, …]
  const raw = (await db.command('HGETALL', key)) as string[];
  const presets: Preset[] = [];
  for (let i = 0; i < raw.length; i += 2) {
    const { profile, savedAt } = JSON.parse(raw[i + 1]) as Omit<Preset, 'name'>;
    presets.push({ name: raw[i], profile, savedAt });
  }
  return presets.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getPresets(request: Request, env: Env): Promise<Response> {
  const a = await admin(env, request);
  if (!a) return notFound();
  return Response.json({ presets: await list(a.db, a.key) }, { headers: { 'cache-control': 'no-store' } });
}

export async function postPreset(request: Request, env: Env): Promise<Response> {
  const a = await admin(env, request);
  if (!a) return notFound();
  const b = await body(request);
  const name = presetName(b?.name);
  if (!name) return Response.json({ error: `Give the preset a name (up to ${PRESET_NAME_MAX} characters).` }, { status: 400 });
  const profile = parseProfile(b?.profile);
  if (!profile) return Response.json({ error: "That profile couldn't be saved." }, { status: 400 });
  const [exists, count] = (await a.db.pipeline([['HEXISTS', a.key, name], ['HLEN', a.key]])) as number[];
  if (!exists && count >= PRESETS_MAX) return Response.json({ error: `You can keep up to ${PRESETS_MAX} presets. Delete one first.` }, { status: 400 });
  const preset: Preset = { name, profile: JSON.parse(profile), savedAt: new Date().toISOString() };
  await a.db.command('HSET', a.key, name, JSON.stringify({ profile: preset.profile, savedAt: preset.savedAt }));
  return Response.json({ preset });
}

export async function postDeletePreset(request: Request, env: Env): Promise<Response> {
  const a = await admin(env, request);
  if (!a) return notFound();
  const name = presetName((await body(request))?.name);
  if (name) await a.db.command('HDEL', a.key, name);
  return Response.json({ ok: true });
}
