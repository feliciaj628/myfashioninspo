/* The ids of the style aesthetics and occasions, apart from their data in styleData.ts. Saved
 * profiles are migrated (storage.ts) on every page, the home page included, and only need to know
 * which ids exist; styleData.ts pulls in the styling rules and garment traits, which only the
 * generator needs, so keeping these lists here keeps all of that out of the home page's download.
 * styleData.ts builds STYLES and OCCASIONS from these lists, in this order (the pickers' order). */

export const STYLE_IDS = [
  'old-money',
  'dark-academia',
  'cottagecore',
  'coastal',
  'y2k',
  'streetwear',
  'minimalist',
  'grunge',
  'boho',
  'preppy',
  'athleisure',
  'feminine',
] as const;
export type StyleId = (typeof STYLE_IDS)[number];

export const OCCASION_IDS = ['everyday', 'work', 'date', 'event', 'weekend'] as const;
export type OccasionId = (typeof OCCASION_IDS)[number];

/** Old style ids (before aesthetics) → closest aesthetic, for saved profiles. */
export const LEGACY_STYLE_IDS: Record<string, StyleId> = {
  classic: 'old-money',
  sporty: 'athleisure',
  edgy: 'grunge',
  bohemian: 'boho',
  romantic: 'feminine',
  vintage: 'dark-academia',
  chic: 'minimalist',
};
