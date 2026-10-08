import { EMPTY_PROFILE, type Profile } from './types';
import { LEGACY_STYLE_IDS, OCCASIONS, STYLES } from './styleData';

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
  // Migration: if old profile is missing bodySize (added), default to midsize
  if (!('bodySize' in loaded)) {
    (loaded as Profile).bodySize = 'midsize';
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
