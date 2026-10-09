import { EMPTY_PROFILE, MODEL_SIZES, type Profile } from './types.js';
import { LEGACY_STYLE_IDS, OCCASIONS, STYLES } from './styleData.js';

const PROFILE_KEY = 'sg-profile';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function loadProfile(): Profile {
  const loaded = load(PROFILE_KEY, EMPTY_PROFILE);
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
  const known = new Set(STYLES.map((s) => s.id));
  (loaded as Profile).styles = [
    ...new Set((loaded as Profile).styles.map((id) => LEGACY_STYLE_IDS[id] ?? id).filter((id) => known.has(id))),
  ];
  // Migration: Travel was removed as an occasion; anyone who had it picked gets Everyday casual
  if (!OCCASIONS.some((o) => o.id === (loaded as Profile).occasion)) {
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
