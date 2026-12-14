// Style presets (admins only): named snapshots of the style profile. Shared by the profile panel
// and worker/routes/presets.ts.

export const PRESET_NAME_MAX = 40;
export const PRESETS_MAX = 50;

export interface Preset {
  name: string;
  /** a saved Profile, unchecked: run it through migrateProfile before use */
  profile: unknown;
  savedAt: string;
}
