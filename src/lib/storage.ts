import { EMPTY_PROFILE, MODEL_SIZES, type Profile } from '../shared/types.js';
// Only the id lists, not styleData.ts: every page loads the saved profile, and styleData would bring
// the styling rules and garment traits into the home page's download (see styleIds.ts)
import { LEGACY_STYLE_IDS, OCCASION_IDS, STYLE_IDS } from './styleIds.js';

const PROFILE_KEY = 'sg-profile';

function load(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** The profile saved in this browser. */
export const loadProfile = (): Profile => migrateProfile(load(PROFILE_KEY));

/** Brings a saved profile (this browser's, or the account's from /api/profile) up to the current
 * shape; anything that isn't an object becomes the empty profile. */
export function migrateProfile(saved: unknown): Profile {
  const loaded = { ...EMPTY_PROFILE, ...(saved && typeof saved === 'object' ? saved : {}) };
  // Migration: if old profile had bodyMatrix as array, it was never meaningfully set
  if (Array.isArray((loaded as Profile).bodyMatrix)) {
    (loaded as Profile).bodyMatrix = '';
  }
  // Migration: if old profile is missing kibbe/essences (added back), add empty arrays
  if (!('kibbe' in loaded)) {
    (loaded as Profile).kibbe = [];
  }
  if (!('essences' in loaded)) {
    (loaded as Profile).essences = [];
  }
  // Migration: Body size became Model size, defaulting to Thin. The old field's saved value was
  // almost always the old Midsize default, so everyone starts on the new default instead.
  delete (loaded as Partial<Record<'bodySize', unknown>>).bodySize;
  if (!MODEL_SIZES.some(([id]) => id === (loaded as Profile).modelSize)) {
    (loaded as Profile).modelSize = 'thin';
  }
  // Migration: if old profile is missing styles (added), default to empty array
  if (!('styles' in loaded)) {
    (loaded as Profile).styles = [];
  }
  // Migration: old style ids (classic, edgy…) map to their closest aesthetic; unknown ids drop
  const known = new Set<string>(STYLE_IDS);
  (loaded as Profile).styles = [
    ...new Set((loaded as Profile).styles.map((id) => LEGACY_STYLE_IDS[id] ?? id).filter((id) => known.has(id))),
  ];
  // Migration: Travel was removed as an occasion; anyone who had it picked gets Everyday casual
  if (!OCCASION_IDS.some((id) => id === (loaded as Profile).occasion)) {
    (loaded as Profile).occasion = 'everyday';
  }
  // Migration: if old profile had aesthetics (removed field), reset to defaults
  const legacyKeys = ['aesthetics', 'notes'] as const;
  const hasLegacy = legacyKeys.some((key) => key in loaded);
  if (hasLegacy) {
    return EMPTY_PROFILE;
  }
  return loaded as Profile;
}

export function saveProfile(p: Profile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {
    /* quota — ignore */
  }
}
