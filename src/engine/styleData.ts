import type { StyleOption, Swatch } from '../shared/types.js';
import { traitsOf, type Vibe } from './garments.js';
import type { AxisLimits } from './styleProfile.js';
import { AVOID_EXTRA, ESSENCE_RULES, KIBBE_RULES, OCCASION_PREFER, OCCASION_RULES, STYLE_RULES } from './stylingRules.js';
import { OCCASION_IDS, STYLE_IDS, type OccasionId, type StyleId } from '../lib/styleIds.js';

/** Build a case-insensitive word-phrase regex: "pencil skirt" → matches "a pencil skirt". */
const wordsRx = (words: string[] | undefined): RegExp | undefined => {
  if (!words?.length) return undefined;
  const parts = words.map((w) => w.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[- ]/g, '[ -]'));
  return new RegExp(`\\b(${parts.join('|')})`, 'i');
};

/* ------------------------------------------------------------------ */
/* Color seasons (12-season analysis).                                 */
/* ------------------------------------------------------------------ */

export interface Season extends StyleOption {
  /** wearable base colors: bottoms, outerwear, most tops */
  neutrals: Swatch[];
  /** statement colors; an outfit uses at most one */
  accents: Swatch[];
  /** shoes, bags, belts and leather pieces: the colors a look picks from, first is the most typical */
  leathers: Swatch[];
  /** jewelry metal that flatters this season */
  metal: 'gold' | 'silver';
  /** colors/styles that read badly on this season — used for avoidance notes */
  avoid: string[];
}

export const SEASONS: Season[] = [
  {
    id: 'bright-spring',
    label: 'Bright Spring',
    keywords: ['vivid', 'saturated', 'glossy', 'contrast'],
    note: 'High-chroma warm-cool mixes; crisp contrast beats muted tones.',
    avoid: ['dusty', 'muddy earth tones', 'heavily muted shades'],
    neutrals: [
      { name: 'Clear White', hex: '#ffffff' },
      { name: 'Black', hex: '#141414' },
      { name: 'Warm Navy', hex: '#263a66' },
      { name: 'Light Camel', hex: '#c9a06a' },
      { name: 'Ivory', hex: '#fdf6e3' },
      { name: 'Charcoal', hex: '#3a3a3e' },
    ],
    accents: [
      { name: 'True Red', hex: '#e33429' },
      { name: 'Hot Coral', hex: '#ff5e5b' },
      { name: 'Bright Aqua', hex: '#14c4b5' },
      { name: 'Kelly Green', hex: '#1aa14f' },
      { name: 'Sunny Yellow', hex: '#ffd23e' },
      { name: 'Vivid Violet', hex: '#7b3fe4' },
      { name: 'Hot Pink', hex: '#ff3d8b' },
      { name: 'Tangerine', hex: '#ff8a2a' },
      { name: 'Cobalt Blue', hex: '#1f5fd1' },
      { name: 'Lime Green', hex: '#7ccf2e' },
    ],
    leathers: [{ name: 'Cognac', hex: '#9a5a2e' }, { name: 'Warm Navy', hex: '#263a66' }, { name: 'Light Camel', hex: '#c9a06a' }, { name: 'Black', hex: '#141414' }, { name: 'Clear White', hex: '#ffffff' }, { name: 'True Red', hex: '#e33429' }],
    metal: 'gold',
  },
  {
    id: 'true-spring',
    label: 'True Spring',
    keywords: ['warm', 'bright', 'fresh', 'golden'],
    note: 'Warm, light, clear colors — nothing cool, dark, or dusty.',
    avoid: ['black', 'burgundy', 'cool gray', 'dusty rose'],
    neutrals: [
      { name: 'Ivory', hex: '#fdf6e3' },
      { name: 'Camel', hex: '#c08a56' },
      { name: 'Warm Brown', hex: '#7a4a2b' },
      { name: 'Warm Navy', hex: '#2f4870' },
      { name: 'Golden Beige', hex: '#dcc29a' },
      { name: 'Warm Gray', hex: '#a69b8c' },
    ],
    accents: [
      { name: 'Golden Yellow', hex: '#f5b83d' },
      { name: 'Warm Coral', hex: '#ff7f66' },
      { name: 'Peach', hex: '#ffb59a' },
      { name: 'Warm Green', hex: '#7fb35a' },
      { name: 'Turquoise', hex: '#3ec1c0' },
      { name: 'Poppy Red', hex: '#f0503a' },
      { name: 'Kelly Green', hex: '#2fa04f' },
      { name: 'Warm Teal', hex: '#2a9d8f' },
      { name: 'Periwinkle Blue', hex: '#7a8ee0' },
      { name: 'Warm Pink', hex: '#f2879b' },
    ],
    leathers: [{ name: 'Cognac', hex: '#a8683a' }, { name: 'Camel', hex: '#c08a56' }, { name: 'Warm Brown', hex: '#7a4a2b' }, { name: 'Warm Navy', hex: '#2f4870' }, { name: 'Tan', hex: '#c49a6c' }, { name: 'Ivory', hex: '#fdf6e3' }],
    metal: 'gold',
  },
  {
    id: 'light-spring',
    label: 'Light Spring',
    keywords: ['light', 'warm', 'airy', 'delicate'],
    note: 'Light warm pastels and soft brights; heavy darks overwhelm.',
    avoid: ['black', 'heavy dark colors', 'very muted shades'],
    neutrals: [
      { name: 'Ivory', hex: '#fdf6e3' },
      { name: 'Light Tan', hex: '#d9bfa0' },
      { name: 'Light Warm Gray', hex: '#c9c0b4' },
      // "Light Navy" rendered as light blue on 4 of 4 images; "Slate Navy" gives this muted mid navy
      { name: 'Slate Navy', hex: '#4a5a7a' },
      { name: 'Light Camel', hex: '#d1a97a' },
      { name: 'Stone', hex: '#bdb3a3' },
    ],
    accents: [
      { name: 'Peach', hex: '#ffc9a8' },
      { name: 'Butter Yellow', hex: '#f9e39a' },
      { name: 'Mint', hex: '#a8e0c2' },
      { name: 'Light Coral', hex: '#ff9d8a' },
      { name: 'Sky Blue', hex: '#9fd4ee' },
      { name: 'Periwinkle', hex: '#a8b8ea' },
      { name: 'Aqua', hex: '#7fd8d0' },
      { name: 'Warm Pink', hex: '#f7a6b0' },
      { name: 'Spring Green', hex: '#9ed97a' },
    ],
    leathers: [{ name: 'Tan', hex: '#c49a6c' }, { name: 'Light Tan', hex: '#d9bfa0' }, { name: 'Light Warm Gray', hex: '#c9c0b4' }, { name: 'Slate Navy', hex: '#4a5a7a' }, { name: 'Light Camel', hex: '#d1a97a' }, { name: 'Ivory', hex: '#fdf6e3' }],
    metal: 'gold',
  },
  {
    id: 'light-summer',
    label: 'Light Summer',
    keywords: ['light', 'cool', 'soft', 'pastel'],
    note: 'Cool light pastels; avoid warm oranges and heavy black.',
    avoid: ['orange', 'rust', 'black', 'golden yellow'],
    neutrals: [
      { name: 'Soft White', hex: '#f8f6f0' },
      { name: 'Light Gray', hex: '#d4d6da' },
      { name: 'Rose Beige', hex: '#e3c9c0' },
      { name: 'Gray Navy', hex: '#5a6780' },
      { name: 'Pewter', hex: '#9a9ca2' },
      { name: 'Light Taupe', hex: '#cbbfb4' },
    ],
    accents: [
      { name: 'Powder Pink', hex: '#f4c6d0' },
      { name: 'Lavender', hex: '#c8b8dd' },
      { name: 'Light Blue', hex: '#a8cdea' },
      { name: 'Seafoam', hex: '#b8e0d2' },
      { name: 'Soft Lemon', hex: '#f2e9b8' },
      { name: 'Periwinkle', hex: '#b0b8e8' },
      { name: 'Rose Pink', hex: '#e898b0' },
      { name: 'Soft Teal', hex: '#88bcb8' },
      { name: 'Orchid', hex: '#d4a5d0' },
    ],
    leathers: [{ name: 'Taupe', hex: '#a89a8c' }, { name: 'Light Gray', hex: '#d4d6da' }, { name: 'Gray Navy', hex: '#5a6780' }, { name: 'Soft White', hex: '#f8f6f0' }, { name: 'Rose Beige', hex: '#e3c9c0' }, { name: 'Pewter', hex: '#9a9ca2' }],
    metal: 'silver',
  },
  {
    id: 'true-summer',
    label: 'True Summer',
    keywords: ['cool', 'soft', 'muted', 'powdery'],
    note: 'Cool muted tones; steer away from warm brights and stark white.',
    avoid: ['orange', 'warm camel', 'neon', 'bright white'],
    neutrals: [
      { name: 'Soft White', hex: '#f8f6f0' },
      { name: 'Charcoal', hex: '#4a4d52' },
      { name: 'Soft Navy', hex: '#46607e' },
      { name: 'Blue-Gray', hex: '#7e93a8' },
      { name: 'Light Gray', hex: '#c8cacf' },
      { name: 'Gray Taupe', hex: '#8a8580' },
    ],
    accents: [
      { name: 'Rose', hex: '#d68aa0' },
      { name: 'Mauve', hex: '#a8788c' },
      { name: 'Sage', hex: '#9db8a4' },
      { name: 'Plum', hex: '#7e5878' },
      { name: 'Raspberry', hex: '#c0446e' },
      { name: 'Powder Blue', hex: '#a8c4e0' },
      // Plain "Cornflower Blue" rendered as a bright saturated blue; "Muted" keeps it summer-soft
      { name: 'Muted Cornflower Blue', hex: '#7a96c8' },
      { name: 'Soft Teal', hex: '#5e9a9a' },
      { name: 'Lavender', hex: '#b0a0cc' },
      { name: 'Soft Lemon', hex: '#f2e9b8' },
    ],
    leathers: [{ name: 'Gray Taupe', hex: '#8a8580' }, { name: 'Charcoal', hex: '#4a4d52' }, { name: 'Soft Navy', hex: '#46607e' }, { name: 'Plum', hex: '#7e5878' }, { name: 'Soft White', hex: '#f8f6f0' }],
    metal: 'silver',
  },
  {
    id: 'soft-summer',
    label: 'Soft Summer',
    keywords: ['muted', 'cool-neutral', 'dusty', 'blended'],
    note: 'Dusty, blended tones; anything too bright or stark jars.',
    avoid: ['neon', 'stark black-and-white', 'orange', 'very saturated colors'],
    neutrals: [
      { name: 'Oatmeal', hex: '#e0d8c8' },
      { name: 'Greige', hex: '#b8b0a4' },
      { name: 'Mushroom', hex: '#b0a496' },
      { name: 'Soft Navy', hex: '#5a6a7e' },
      { name: 'Pewter', hex: '#8e9094' },
      { name: 'Rose Taupe', hex: '#a58f8a' },
      { name: 'Soft Charcoal', hex: '#55575c' },
    ],
    accents: [
      { name: 'Dusty Rose', hex: '#c49aa0' },
      { name: 'Slate Blue', hex: '#7e8ea0' },
      { name: 'Dusty Teal', hex: '#7ea4a0' },
      { name: 'Soft Plum', hex: '#8e7088' },
      { name: 'Sage', hex: '#9aab98' },
      { name: 'Dusty Lavender', hex: '#a69cb8' },
      { name: 'Soft Raspberry', hex: '#b0687e' },
      { name: 'Mauve', hex: '#a07e8c' },
    ],
    leathers: [{ name: 'Taupe', hex: '#9a8c80' }, { name: 'Soft Navy', hex: '#5a6a7e' }, { name: 'Greige', hex: '#b8b0a4' }, { name: 'Soft Plum', hex: '#8e7088' }, { name: 'Pewter', hex: '#8e9094' }, { name: 'Rose Taupe', hex: '#a58f8a' }],
    metal: 'silver',
  },
  {
    id: 'soft-autumn',
    label: 'Soft Autumn',
    keywords: ['muted', 'warm-neutral', 'earthy', 'soft'],
    note: 'Warm-muted earth tones; high contrast and icy colors fight it.',
    avoid: ['icy pastels', 'neon', 'stark white', 'fuchsia'],
    neutrals: [
      { name: 'Cream', hex: '#f2ead8' },
      { name: 'Warm Taupe', hex: '#a8947c' },
      { name: 'Warm Brown', hex: '#7a5a40' },
      { name: 'Khaki', hex: '#b5a77e' },
      { name: 'Camel', hex: '#bb956c' },
      { name: 'Stone', hex: '#c9bca5' },
    ],
    accents: [
      { name: 'Olive', hex: '#8a8a54' },
      { name: 'Terracotta', hex: '#c47a56' },
      { name: 'Soft Mustard', hex: '#d4b464' },
      { name: 'Dusty Teal', hex: '#6e948c' },
      { name: 'Brick', hex: '#a8574a' },
      { name: 'Sage Green', hex: '#a3a984' },
      { name: 'Soft Salmon', hex: '#d99c82' },
      { name: 'Rose Brown', hex: '#a6716b' },
      { name: 'Dusty Blue', hex: '#7d97a8' },
    ],
    leathers: [{ name: 'Cognac', hex: '#9a6a44' }, { name: 'Warm Brown', hex: '#7a5a40' }, { name: 'Warm Taupe', hex: '#a8947c' }, { name: 'Olive', hex: '#8a8a54' }, { name: 'Camel', hex: '#bb956c' }],
    metal: 'gold',
  },
  {
    id: 'true-autumn',
    label: 'True Autumn',
    keywords: ['warm', 'rich', 'earthy', 'golden'],
    note: 'Rich warm earth tones; cool pastels and icy shades wash it out.',
    avoid: ['cool pastels', 'icy pink', 'fuchsia', 'stark white'],
    neutrals: [
      { name: 'Cream', hex: '#f2ead8' },
      { name: 'Camel', hex: '#b8875a' },
      { name: 'Chocolate', hex: '#5a3a22' },
      { name: 'Khaki', hex: '#a89a6a' },
      { name: 'Warm Beige', hex: '#d6bf98' },
      { name: 'Warm Taupe', hex: '#a08a6e' },
    ],
    accents: [
      { name: 'Rust', hex: '#b0552e' },
      { name: 'Olive', hex: '#7a7a3a' },
      { name: 'Mustard', hex: '#d4a22e' },
      { name: 'Teal', hex: '#2e7a74' },
      { name: 'Pumpkin', hex: '#d4702e' },
      { name: 'Forest Green', hex: '#3a5a32' },
      { name: 'Brick Red', hex: '#a0402e' },
      { name: 'Terracotta', hex: '#c06a48' },
      { name: 'Salmon', hex: '#e08a6a' },
      { name: 'Eggplant', hex: '#5a3a52' },
    ],
    leathers: [{ name: 'Cognac', hex: '#8a4f2a' }, { name: 'Chocolate', hex: '#5a3a22' }, { name: 'Camel', hex: '#b8875a' }, { name: 'Rust', hex: '#b0552e' }, { name: 'Olive', hex: '#7a7a3a' }],
    metal: 'gold',
  },
  {
    id: 'deep-autumn',
    label: 'Deep Autumn',
    keywords: ['deep', 'warm', 'rich', 'dark'],
    note: 'Deep saturated warm tones; light pastels disappear next to it.',
    avoid: ['pale pastels', 'icy shades', 'washed-out colors'],
    neutrals: [
      { name: 'Warm Ivory', hex: '#f2e6ce' },
      { name: 'Espresso', hex: '#3a2418' },
      { name: 'Camel', hex: '#a87a4a' },
      { name: 'Charcoal Brown', hex: '#4a3f38' },
      { name: 'Khaki', hex: '#9a8a5e' },
      { name: 'Coffee', hex: '#6a4630' },
      { name: 'Warm Beige', hex: '#d4bc94' },
    ],
    accents: [
      { name: 'Deep Teal', hex: '#1e5a56' },
      { name: 'Burgundy', hex: '#6e2436' },
      { name: 'Deep Olive', hex: '#4a4a24' },
      { name: 'Burnt Orange', hex: '#b54a1e' },
      { name: 'Antique Gold', hex: '#b08a2e' },
      { name: 'Aubergine', hex: '#4a2e44' },
      { name: 'Forest Green', hex: '#2e4a2a' },
      { name: 'Tomato Red', hex: '#b8341e' },
      { name: 'Terracotta', hex: '#b0603e' },
    ],
    leathers: [{ name: 'Espresso', hex: '#3a2418' }, { name: 'Camel', hex: '#a87a4a' }, { name: 'Burgundy', hex: '#6e2436' }, { name: 'Charcoal Brown', hex: '#4a3f38' }, { name: 'Cognac', hex: '#8a4f2a' }],
    metal: 'gold',
  },
  {
    id: 'deep-winter',
    label: 'Deep Winter',
    keywords: ['deep', 'cool', 'saturated', 'dramatic'],
    note: 'Deep, cool, high-contrast; muted dusty tones drain it.',
    avoid: ['dusty muted tones', 'warm beige', 'orange', 'pastels'],
    neutrals: [
      { name: 'Black', hex: '#141414' },
      { name: 'Pure White', hex: '#ffffff' },
      { name: 'Charcoal', hex: '#2e3034' },
      { name: 'Navy', hex: '#1c2440' },
      { name: 'Cool Gray', hex: '#8e9198' },
      { name: 'Icy Gray', hex: '#e0e4e8' },
    ],
    accents: [
      { name: 'Deep Red', hex: '#8a1222' },
      { name: 'Royal Blue', hex: '#24388a' },
      { name: 'Emerald', hex: '#0e5a3c' },
      { name: 'Icy Pink', hex: '#e8c8d8' },
      { name: 'Deep Purple', hex: '#3c2060' },
      { name: 'Deep Teal', hex: '#0e4e5a' },
      { name: 'Magenta', hex: '#a01e6e' },
      { name: 'Icy Blue', hex: '#c8dcee' },
      { name: 'True Red', hex: '#c8102e' },
    ],
    leathers: [{ name: 'Black', hex: '#141414' }, { name: 'Deep Red', hex: '#8a1222' }, { name: 'Navy', hex: '#1c2440' }, { name: 'Pure White', hex: '#ffffff' }, { name: 'Charcoal', hex: '#2e3034' }, { name: 'Burgundy', hex: '#6e1430' }],
    metal: 'silver',
  },
  {
    id: 'true-winter',
    label: 'True Winter',
    keywords: ['cool', 'bold', 'crisp', 'high-contrast'],
    note: 'Pure cool brights and black/white contrast; warm earth tones clash.',
    avoid: ['camel', 'rust', 'olive', 'warm beige'],
    neutrals: [
      { name: 'Black', hex: '#141414' },
      { name: 'Pure White', hex: '#ffffff' },
      { name: 'Charcoal Gray', hex: '#4a4d55' },
      { name: 'Navy', hex: '#1e2a4a' },
      { name: 'Cool Gray', hex: '#8e9198' },
      { name: 'Icy Gray', hex: '#e0e4e8' },
    ],
    accents: [
      { name: 'True Red', hex: '#c8102e' },
      { name: 'Royal Blue', hex: '#1e3a9e' },
      { name: 'Fuchsia', hex: '#c8107a' },
      { name: 'Emerald', hex: '#0e6e46' },
      { name: 'Icy Blue', hex: '#b8d8ee' },
      { name: 'Icy Pink', hex: '#e8c8d8' },
      { name: 'Icy Lavender', hex: '#d8d0ee' },
      { name: 'Violet', hex: '#5a2ea0' },
      { name: 'Turquoise', hex: '#00a8b8' },
      { name: 'Lemon Yellow', hex: '#f5e83a' },
    ],
    leathers: [{ name: 'Black', hex: '#141414' }, { name: 'True Red', hex: '#c8102e' }, { name: 'Navy', hex: '#1e2a4a' }, { name: 'Pure White', hex: '#ffffff' }, { name: 'Charcoal Gray', hex: '#4a4d55' }],
    metal: 'silver',
  },
  {
    id: 'bright-winter',
    label: 'Bright Winter',
    keywords: ['vivid', 'cool', 'dramatic', 'glossy'],
    note: 'Electric cool colors with sharp contrast; muted blends look dull.',
    avoid: ['muted earth tones', 'dusty rose', 'warm beige', 'low contrast'],
    neutrals: [
      { name: 'Black', hex: '#141414' },
      { name: 'Pure White', hex: '#ffffff' },
      { name: 'Charcoal', hex: '#33363b' },
      { name: 'Navy', hex: '#1a2440' },
      { name: 'Cool Gray', hex: '#8e9198' },
      { name: 'Icy Gray', hex: '#e0e4e8' },
    ],
    accents: [
      { name: 'Fuchsia', hex: '#d40e8a' },
      { name: 'Electric Blue', hex: '#1e50d4' },
      { name: 'Icy Aqua', hex: '#8ee0e0' },
      { name: 'Emerald', hex: '#0e8a56' },
      { name: 'Bright Purple', hex: '#7a20c8' },
      { name: 'Crimson', hex: '#d4102e' },
      { name: 'Lemon Yellow', hex: '#f5e83a' },
      { name: 'Icy Pink', hex: '#e8c8d8' },
      { name: 'Turquoise', hex: '#00a8b8' },
      { name: 'Icy Lavender', hex: '#d8d0ee' },
    ],
    leathers: [{ name: 'Black', hex: '#141414' }, { name: 'Crimson', hex: '#d4102e' }, { name: 'Navy', hex: '#1a2440' }, { name: 'Pure White', hex: '#ffffff' }, { name: 'Charcoal', hex: '#33363b' }],
    metal: 'silver',
  },
];

/* ------------------------------------------------------------------ */
/* Kibbe image identities (13 classic IDs incl. pure C/N/G).           */
/* ------------------------------------------------------------------ */

/** Fabrics per garment family, weight/hand adjective included ("crisp cotton poplin"). */
export interface FabricSet {
  /** woven tops: blouses, shirts, camisoles */
  shirt: string[];
  /** jersey tops: tees, tanks, bodysuits */
  jersey: string[];
  /** sweaters and cardigans */
  knit: string[];
  /** trousers, and skirts when `skirt` isn't set */
  bottom: string[];
  /** skirts, when they need a different hand from trousers (Naturals: twill trousers, but
   * skirts in soft fabrics that move) */
  skirt?: string[];
  dress: string[];
  /** blazers, coats, jackets */
  outer: string[];
}

/** How jeans are cut and made for a Kibbe type. Every type wears jeans; the engine replaces
 * the formula's generic cut ("baggy jeans") with one of these. */
export interface JeansSpec {
  /** leg shapes that echo the type's lines ("long straight-leg", "cropped skinny") */
  cuts: string[];
  /** denim weight and hand ("rigid dark denim", "soft stretch denim") */
  denim: string[];
  /** wash names that suit the type's contrast and texture */
  washes: string[];
}

/** Kibbe fabric guidance. The top-level families are the dressier materials (work, date,
 * event); `casual` holds same-hand everyday materials for everyday/weekend looks. */
export interface FabricGuide extends FabricSet {
  casual: FabricSet;
  jeans: JeansSpec;
  /** overall weight and hand, shown in notes */
  hand: string;
  avoid: string[];
  /** Kibbe silhouette targets and recut rules live in styleProfile.ts; garments aren't banned by type */
}

export interface KibbeType extends StyleOption {
  fabric: FabricGuide;
}

export const KIBBE: KibbeType[] = [
  {
    id: 'dramatic',
    label: 'Dramatic',
    keywords: ['sharp', 'structured', 'sleek', 'elongated', 'angular'],
    note: 'Long sharp vertical lines, structured tailoring, sleek geometry.',
    fabric: {
      hand: 'crisp, firm, smooth fabrics that hold a sharp line',
      avoid: ['fuzzy or nubby textures', 'flimsy sheers', 'ruffles'],
      shirt: ['crisp cotton poplin', 'heavy silk crepe'],
      jersey: ['sleek matte jersey'],
      knit: ['fine-gauge merino', 'sleek ribbed wool'],
      bottom: ['wool gabardine', 'firm crepe'],
      dress: ['heavy matte jersey', 'firm wool crepe'],
      outer: ['firm wool gabardine', 'structured double-faced wool'],
      casual: {
        shirt: ['crisp cotton poplin', 'smooth cotton twill'],
        jersey: ['sleek matte jersey', 'heavy cotton jersey'],
        knit: ['fine-gauge merino', 'smooth ribbed cotton'],
        bottom: ['structured cotton twill', 'firm stretch twill'],
        dress: ['heavy matte jersey', 'structured cotton poplin'],
        outer: ['firm cotton gabardine', 'sleek wool-blend'],
      },
      jeans: { cuts: ['long straight-leg', 'sleek high-rise flared', 'long wide-leg'], denim: ['rigid dark denim', 'smooth stretch denim'], washes: ['Dark-Wash', 'Black'] },
    },
  },
  {
    id: 'soft-dramatic',
    label: 'Soft Dramatic',
    keywords: ['sharp', 'draped', 'bold', 'statement', 'fluid'],
    note: 'Sharp shapes softened by bold drape — structure plus drama.',
    fabric: {
      hand: 'soft, fluid fabrics with weight and luxurious drape',
      avoid: ['stiff crisp cottons', 'small busy textures', 'flimsy lightweight cloth'],
      shirt: ['silk charmeuse', 'fluid crepe de chine'],
      jersey: ['heavy drapey jersey'],
      knit: ['soft cashmere', 'drapey merino'],
      bottom: ['fluid wool crepe', 'heavy satin'],
      dress: ['heavy matte jersey', 'silk charmeuse', 'velvet'],
      outer: ['soft draped wool', 'plush velvet'],
      casual: {
        shirt: ['fluid viscose', 'drapey cupro'],
        jersey: ['heavy drapey jersey', 'soft modal jersey'],
        knit: ['drapey merino', 'soft wool-blend knit'],
        bottom: ['fluid viscose twill', 'drapey crepe'],
        dress: ['heavy matte jersey', 'fluid viscose'],
        outer: ['soft draped wool-blend', 'drapey trench twill'],
      },
      jeans: { cuts: ['high-rise flared', 'long wide-leg', 'high-rise bootcut'], denim: ['soft drapey stretch denim', 'fluid TENCEL denim'], washes: ['Dark-Wash', 'Black'] },
    },
  },
  {
    id: 'flamboyant-natural',
    label: 'Flamboyant Natural',
    keywords: ['oversized', 'relaxed', 'draped', 'unconstructed', 'elongated'],
    note: 'Long relaxed lines, unconstructed layers, generous fabric.',
    fabric: {
      hand: 'soft-to-firm matte fabrics with texture and relaxed drape',
      avoid: ['shiny stiff fabrics', 'delicate sheers', 'precise crisp tailoring'],
      shirt: ['raw silk', 'washed linen'],
      jersey: ['slub cotton jersey'],
      knit: ['chunky wool', 'brushed mohair'],
      bottom: ['washed linen', 'soft wool flannel'],
      skirt: ['washed linen gauze', 'soft draped viscose'],
      dress: ['washed linen', 'matte jersey'],
      outer: ['boiled wool', 'unstructured tweed'],
      casual: {
        shirt: ['washed linen', 'slubby cotton'],
        jersey: ['slub cotton jersey', 'washed cotton jersey'],
        knit: ['chunky cotton knit', 'loose-gauge wool'],
        bottom: ['washed linen', 'soft cotton twill'],
        skirt: ['washed linen gauze', 'soft rayon crepe'],
        dress: ['washed linen', 'matte cotton jersey'],
        outer: ['washed cotton canvas', 'boiled wool'],
      },
      jeans: { cuts: ['relaxed wide-leg', 'long straight-leg', 'loose barrel-leg'], denim: ['washed medium-weight denim', 'soft lived-in denim'], washes: ['Mid-Wash', 'Light-Wash', 'Dark-Wash'] },
    },
  },
  {
    id: 'natural',
    label: 'Natural',
    keywords: ['relaxed', 'casual', 'textured', 'unconstructed'],
    note: 'Easy casual shapes, natural textures, minimal tailoring.',
    fabric: {
      hand: 'matte, textured natural fibers with an easy hand',
      avoid: ['slick shiny fabrics', 'stiff crisp tailoring', 'delicate frilly fabrics'],
      shirt: ['washed linen', 'cotton chambray'],
      jersey: ['slub cotton'],
      knit: ['chunky cotton knit', 'nubby wool'],
      bottom: ['cotton twill', 'washed linen'],
      skirt: ['washed linen', 'cotton gauze', 'soft brushed cotton'],
      dress: ['washed linen', 'cotton gauze'],
      outer: ['soft tweed', 'cotton canvas'],
      casual: {
        shirt: ['washed linen', 'cotton chambray'],
        jersey: ['slub cotton', 'washed cotton jersey'],
        knit: ['chunky cotton knit', 'nubby wool'],
        bottom: ['cotton twill', 'washed linen'],
        skirt: ['washed linen', 'cotton gauze', 'soft brushed cotton'],
        dress: ['washed linen', 'cotton gauze'],
        outer: ['cotton canvas', 'soft suede'],
      },
      jeans: { cuts: ['relaxed straight-leg', 'loose boyfriend', 'relaxed wide-leg'], denim: ['washed rigid cotton denim', 'slubby lived-in denim'], washes: ['Mid-Wash', 'Light-Wash'] },
    },
  },
  {
    id: 'soft-natural',
    label: 'Soft Natural',
    keywords: ['relaxed', 'soft', 'draped', 'casual', 'rounded'],
    note: 'Relaxed shapes with soft rounded edges and gentle drape.',
    fabric: {
      hand: 'soft, drapey fabrics with gentle texture and movement',
      avoid: ['stiff crisp fabrics', 'heavy rigid tweeds', 'harsh shiny surfaces'],
      shirt: ['washed silk', 'soft cotton voile'],
      jersey: ['soft modal jersey'],
      knit: ['cashmere', 'soft brushed wool'],
      bottom: ['fluid crepe', 'soft washed linen'],
      skirt: ['fluid crepe', 'soft draped viscose'],
      dress: ['matte jersey', 'washed silk'],
      outer: ['soft brushed wool', 'light unstructured wool'],
      casual: {
        shirt: ['soft cotton voile', 'washed viscose'],
        jersey: ['soft modal jersey', 'slub cotton jersey'],
        knit: ['soft brushed cotton knit', 'soft wool-blend knit'],
        bottom: ['soft washed linen', 'fluid viscose'],
        // Linen holds a crisp A-line; gauze and viscose move
        skirt: ['fluid viscose', 'soft cotton gauze'],
        dress: ['soft cotton jersey', 'washed viscose'],
        outer: ['soft brushed wool-blend', 'light unstructured cotton'],
      },
      jeans: { cuts: ['relaxed straight-leg', 'soft wide-leg', 'high-rise flared'], denim: ['soft washed denim', 'lightweight stretch denim'], washes: ['Mid-Wash', 'Light-Wash'] },
    },
  },
  {
    id: 'dramatic-classic',
    label: 'Dramatic Classic',
    keywords: ['tailored', 'balanced', 'crisp', 'structured', 'sleek'],
    note: 'Symmetrical tailoring with a subtle sharp edge.',
    fabric: {
      hand: 'smooth, crisp, medium-weight fabrics that tailor cleanly',
      avoid: ['nubby or chunky textures', 'flimsy sheers', 'frills'],
      shirt: ['crisp cotton poplin', 'silk crepe de chine'],
      jersey: ['smooth matte jersey'],
      knit: ['fine-gauge merino'],
      bottom: ['wool gabardine', 'smooth wool crepe'],
      dress: ['smooth wool crepe', 'matte jersey'],
      outer: ['wool gabardine', 'crisp double-faced wool'],
      casual: {
        shirt: ['crisp cotton poplin', 'smooth cotton sateen'],
        jersey: ['smooth matte jersey', 'fine pima cotton'],
        knit: ['fine-gauge merino', 'fine cotton knit'],
        bottom: ['smooth cotton twill', 'stretch twill'],
        dress: ['smooth ponte', 'crisp cotton poplin'],
        outer: ['cotton gabardine', 'smooth wool-blend'],
      },
      jeans: { cuts: ['straight-leg', 'slim straight', 'high-rise bootcut'], denim: ['smooth dark stretch denim', 'clean rigid denim'], washes: ['Dark-Wash', 'Black'] },
    },
  },
  {
    id: 'classic',
    label: 'Classic',
    keywords: ['classic', 'tailored', 'symmetrical', 'understated', 'refined'],
    note: 'Clean symmetrical lines — nothing too sharp or too draped.',
    fabric: {
      hand: 'smooth, medium-weight fabrics with moderate drape',
      avoid: ['very stiff or very flimsy fabrics', 'heavy texture', 'high shine'],
      shirt: ['silk crepe de chine', 'fine cotton sateen'],
      jersey: ['fine pima cotton jersey'],
      knit: ['fine merino', 'cashmere'],
      bottom: ['wool crepe', 'fine wool suiting'],
      dress: ['wool crepe', 'silk crepe de chine'],
      outer: ['smooth wool', 'fine wool suiting'],
      casual: {
        shirt: ['fine cotton sateen', 'smooth cotton poplin'],
        jersey: ['fine pima cotton jersey', 'smooth modal jersey'],
        knit: ['fine merino', 'fine cotton knit'],
        bottom: ['smooth cotton twill', 'fine stretch twill'],
        dress: ['smooth ponte', 'fine cotton jersey'],
        outer: ['smooth cotton gabardine', 'fine wool-blend'],
      },
      jeans: { cuts: ['straight-leg', 'slim straight', 'subtle bootcut'], denim: ['smooth medium-weight denim', 'clean stretch denim'], washes: ['Dark-Wash', 'Mid-Wash'] },
    },
  },
  {
    id: 'soft-classic',
    label: 'Soft Classic',
    keywords: ['soft', 'tailored', 'balanced', 'flowing', 'gentle'],
    note: 'Balanced tailoring softened with gentle flow and drape.',
    fabric: {
      hand: 'soft, smooth, fluid fabrics of light-to-medium weight',
      avoid: ['stiff crisp fabrics', 'heavy chunky textures', 'rough fabrics'],
      shirt: ['silk charmeuse', 'soft crepe de chine'],
      jersey: ['soft fine jersey'],
      knit: ['cashmere', 'soft fine merino'],
      bottom: ['soft wool crepe', 'fluid crepe'],
      dress: ['silk crepe de chine', 'soft matte jersey'],
      outer: ['soft wool crepe', 'light cashmere-wool'],
      casual: {
        shirt: ['soft viscose', 'fine cotton voile'],
        jersey: ['soft fine jersey', 'soft modal jersey'],
        knit: ['soft fine merino', 'soft cotton-cashmere knit'],
        bottom: ['fluid viscose twill', 'soft stretch crepe'],
        dress: ['soft matte jersey', 'fluid viscose'],
        outer: ['soft wool-blend', 'fluid trench twill'],
      },
      jeans: { cuts: ['straight-leg', 'soft wide-leg', 'subtle bootcut'], denim: ['soft stretch denim', 'smooth drapey denim'], washes: ['Mid-Wash', 'Dark-Wash'] },
    },
  },
  {
    id: 'romantic',
    label: 'Romantic',
    keywords: ['draped', 'rounded', 'soft', 'feminine', 'curved'],
    note: 'Rounded curves, soft drape, ornate or delicate detail.',
    fabric: {
      hand: 'soft, luxurious, fluid fabrics with a gentle sheen',
      avoid: ['stiff crisp fabrics', 'rough or nubby textures', 'heavy rigid cloth'],
      shirt: ['silk charmeuse', 'silk chiffon'],
      jersey: ['soft silky jersey'],
      knit: ['soft cashmere', 'fluffy mohair blend'],
      bottom: ['silk satin', 'fluid crepe'],
      dress: ['silk charmeuse', 'velvet', 'silk chiffon'],
      outer: ['plush velvet', 'soft cashmere-wool'],
      casual: {
        shirt: ['soft viscose', 'fluid cotton voile'],
        jersey: ['soft modal jersey', 'soft brushed jersey'],
        knit: ['soft fluffy knit', 'soft cotton-cashmere knit'],
        bottom: ['fluid viscose', 'soft draped crepe'],
        dress: ['soft cotton jersey', 'fluid viscose', 'soft ditsy-floral rayon'],
        outer: ['soft brushed wool-blend', 'soft cropped knit'],
      },
      jeans: { cuts: ['high-rise fitted flared', 'high-rise skinny', 'high-rise bootcut'], denim: ['soft stretch denim', 'fluid lightweight denim'], washes: ['Dark-Wash', 'Mid-Wash'] },
    },
  },
  {
    id: 'theatrical-romantic',
    label: 'Theatrical Romantic',
    keywords: ['draped', 'delicate', 'sharp detail', 'ornate', 'fitted'],
    note: 'Romantic shapes with small crisp, ornate detail.',
    fabric: {
      hand: 'lightweight, luxurious fabrics with sheen and delicate detail',
      avoid: ['heavy bulky fabrics', 'stiff rough textures', 'oversized slouchy cloth'],
      shirt: ['silk chiffon', 'crepe de chine'],
      jersey: ['fine silky jersey'],
      knit: ['fine cashmere', 'delicate fine-gauge knit'],
      bottom: ['silk satin', 'fine crepe'],
      dress: ['silk chiffon', 'velvet', 'lace-overlay silk'],
      outer: ['fine velvet', 'lightweight wool crepe'],
      casual: {
        shirt: ['fine soft viscose', 'light cotton voile'],
        jersey: ['fine soft jersey', 'light modal jersey'],
        knit: ['fine soft knit', 'delicate fine-gauge cotton'],
        bottom: ['fluid viscose', 'light stretch crepe'],
        dress: ['fine soft jersey', 'light floral rayon'],
        outer: ['light soft wool-blend', 'fine cropped knit'],
      },
      jeans: { cuts: ['high-rise skinny', 'fitted cropped flare', 'high-rise slim'], denim: ['fine soft stretch denim', 'lightweight sateen denim'], washes: ['Dark-Wash', 'Black'] },
    },
  },
  {
    id: 'flamboyant-gamine',
    label: 'Flamboyant Gamine',
    keywords: ['cropped', 'boxy', 'graphic', 'playful', 'contrast'],
    note: 'Broken-up cropped shapes, bold graphic contrast, playful energy.',
    fabric: {
      hand: 'crisp, light-to-medium-weight fabrics with clean edges',
      avoid: ['heavy drapey fabrics', 'floaty sheers', 'bulky chunky knits'],
      shirt: ['crisp cotton poplin', 'stiff taffeta'],
      jersey: ['crisp cotton jersey'],
      knit: ['fine-gauge cotton knit', 'crisp merino'],
      bottom: ['crisp wool', 'cotton sateen'],
      dress: ['crisp cotton poplin', 'structured ponte'],
      outer: ['crisp wool', 'sharp bonded crepe'],
      casual: {
        shirt: ['crisp cotton poplin', 'cotton oxford'],
        jersey: ['crisp cotton jersey', 'striped cotton jersey'],
        knit: ['fine-gauge cotton knit', 'crisp merino'],
        bottom: ['crisp cotton twill', 'cotton sateen'],
        dress: ['crisp cotton poplin', 'structured ponte'],
        outer: ['crisp cotton twill', 'structured wool-blend'],
      },
      jeans: { cuts: ['cropped straight-leg', 'cuffed slim', 'cropped wide-leg'], denim: ['crisp rigid denim', 'structured stretch denim'], washes: ['Dark-Wash', 'Black', 'Light-Wash'] },
    },
  },
  {
    id: 'gamine',
    label: 'Gamine',
    keywords: ['fitted', 'cropped', 'compact', 'graphic', 'petite-scale'],
    note: 'Compact fitted shapes with crisp graphic accents.',
    fabric: {
      hand: 'crisp, smooth, light-to-medium-weight fabrics',
      avoid: ['heavy bulky fabrics', 'long floaty drape', 'oversized slouchy cloth'],
      shirt: ['crisp cotton poplin', 'light oxford cotton'],
      jersey: ['fine cotton jersey'],
      knit: ['fine-gauge merino', 'light cotton knit'],
      bottom: ['crisp wool', 'structured ponte'],
      dress: ['structured ponte', 'crisp cotton poplin'],
      outer: ['crisp wool', 'light cotton twill'],
      casual: {
        shirt: ['crisp cotton poplin', 'light oxford cotton'],
        jersey: ['fine cotton jersey', 'striped cotton jersey'],
        knit: ['fine-gauge merino', 'light cotton knit'],
        bottom: ['crisp cotton twill', 'structured ponte'],
        dress: ['structured ponte', 'crisp cotton poplin'],
        outer: ['light cotton twill', 'crisp wool-blend'],
      },
      jeans: { cuts: ['cropped skinny', 'cuffed slim straight', 'ankle-length slim'], denim: ['crisp stretch denim', 'light rigid denim'], washes: ['Dark-Wash', 'Black'] },
    },
  },
  {
    id: 'soft-gamine',
    label: 'Soft Gamine',
    keywords: ['cropped', 'soft', 'playful', 'fitted', 'cute'],
    note: 'Small-scale soft shapes with playful broken lines.',
    fabric: {
      hand: 'light fabrics with a soft-crisp hand and a little sheen',
      avoid: ['heavy rigid fabrics', 'bulky chunky knits', 'long heavy drape'],
      shirt: ['soft cotton poplin', 'light silk blend'],
      jersey: ['soft fine jersey'],
      knit: ['fine cashmere', 'soft fine-gauge knit'],
      bottom: ['light wool', 'soft ponte'],
      dress: ['soft ponte', 'light silk blend'],
      outer: ['light boucle', 'soft wool'],
      casual: {
        shirt: ['soft cotton poplin', 'light cotton voile'],
        jersey: ['soft fine jersey', 'soft cotton jersey'],
        knit: ['soft fine-gauge knit', 'soft cotton knit'],
        bottom: ['soft cotton twill', 'soft ponte'],
        dress: ['soft ponte', 'soft cotton jersey'],
        outer: ['light boucle', 'soft cotton twill'],
      },
      jeans: { cuts: ['cropped skinny', 'cuffed straight-leg', 'cropped flare'], denim: ['soft stretch denim', 'lightweight denim'], washes: ['Mid-Wash', 'Dark-Wash'] },
    },
  },
];

/* ------------------------------------------------------------------ */
/* Kitchener essences                                                  */
/* ------------------------------------------------------------------ */

export const ESSENCES: StyleOption[] = [
  { id: 'dramatic-essence', label: 'Dramatic', keywords: ['bold', 'sharp', 'avant-garde', 'structured'], note: 'Commanding presence: bold geometry, strong silhouettes.' },
  { id: 'gamine-essence', label: 'Gamine', keywords: ['playful', 'cropped', 'quirky', 'graphic'], note: 'Boyish playful energy: short lines, quirky detail.' },
  { id: 'natural-essence', label: 'Natural', keywords: ['relaxed', 'effortless', 'textured', 'organic'], note: 'Laid-back ease: texture, movement, unfussy shapes.' },
  { id: 'romantic-essence', label: 'Romantic', keywords: ['lush', 'sensual', 'draped', 'feminine'], note: 'Soft glamour: curve, drape, lush fabric.' },
  { id: 'classic-essence', label: 'Classic', keywords: ['polished', 'refined', 'elegant', 'timeless'], note: 'Polished symmetry: quiet, refined, never costume-y.' },
  { id: 'ingenue-essence', label: 'Ingenue', keywords: ['dainty', 'sweet', 'delicate', 'youthful'], note: 'Delicate sweetness: small-scale detail, softness.' },
  { id: 'ethereal-essence', label: 'Ethereal', keywords: ['airy', 'floaty', 'sheer', 'delicate', 'flowing'], note: 'Floaty, weightless fabrics and soft-edged lines.' },
];

/* ------------------------------------------------------------------ */
/* Body Matrix by Ellie-Jean — 3-factor silhouette system              */
/* Width × Length × Shape = 27 combinations                            */
/* ------------------------------------------------------------------ */

/** Concrete garment details one Body Matrix axis contributes, per garment kind.
 * Every list is a pool of interchangeable phrasings; one is picked per garment. */
export interface MatrixDetails {
  /** neckline phrase for tops and dresses ("wide boat neckline") */
  neckline?: string[];
  /** sleeve phrase for tops, dresses and layers */
  sleeve?: string[];
  /** leg/skirt shape for bottoms ("wide-leg", "a-line") */
  bottomShape?: string[];
  /** hem length for skirts and dresses ("knee-length") */
  hem?: string[];
  /** jacket/coat length ("cropped", "hip-length") */
  layerLength?: string[];
  /** how a top sits ("cropped", "tucked-in") */
  topLength?: string[];
  /** surface/structure ("crisp structured", "soft draped") applied to clothing */
  structure?: string[];
  /** print or detail scale ("small-scale", "bold large-scale") */
  scale?: string[];
  /** shoe and bag shape ("pointed-toe", "round-toe") */
  shoeShape?: string[];
  bagShape?: string[];
}

export interface BodyMatrixType {
  id: string; // e.g., 'narrow-short-round' (NSR)
  width: 'narrow' | 'medium' | 'wide';
  length: 'short' | 'medium' | 'long';
  shape: 'straight' | 'medium' | 'round';
  label: string;
  keywords: string[];
  /** merged garment details from all three axes */
  details: MatrixDetails;
  note: string;
}

const WIDTH_KEYWORDS: Record<string, string[]> = {
  narrow: ['narrow', 'closed', 'sharp', 'cinched', 'fitted', 'skinny', 'slim'],
  medium: ['moderate', 'balanced', 'even', 'simple', 'classic'],
  wide: ['wide', 'flared', 'open', 'flowing', 'chunky', 'oversized', 'billowy'],
};

const LENGTH_KEYWORDS: Record<string, string[]> = {
  short: ['short', 'small', 'cropped', 'mini', 'petite', 'compact'],
  medium: ['medium', 'regular', 'standard', 'mid'],
  long: ['long', 'large', 'maxi', 'tall', 'elongated', 'dramatic'],
};

const SHAPE_KEYWORDS: Record<string, string[]> = {
  straight: ['straight', 'structured', 'stiff', 'geometric', 'pointed', 'angular', 'clean'],
  medium: ['moderate', 'balanced', 'simple', 'classic', 'neutral'],
  round: ['round', 'soft', 'curved', 'lush', 'curvy', 'hourglass', 'draped'],
};

/* Width echoes horizontal frame: necklines, sleeve volume, leg and skirt width. */
const WIDTH_DETAILS: Record<BodyMatrixType['width'], MatrixDetails> = {
  narrow: {
    neckline: ['high crew neckline', 'narrow v-neckline', 'mock neckline', 'small collar'],
    sleeve: ['slim fitted sleeves', 'narrow set-in sleeves'],
    bottomShape: ['slim', 'straight narrow', 'pencil'],
  },
  medium: {
    neckline: ['crew neckline', 'scoop neckline', 'v-neckline', 'classic collar'],
    sleeve: ['regular set-in sleeves', 'three-quarter sleeves'],
    bottomShape: ['straight', 'slightly flared', 'a-line'],
  },
  wide: {
    neckline: ['wide boat neckline', 'square neckline', 'wide scoop neckline', 'wide open collar', 'off-the-shoulder neckline'],
    sleeve: ['wide sleeves', 'dropped-shoulder sleeves', 'bell sleeves'],
    bottomShape: ['wide-leg', 'full a-line', 'flared'],
  },
};

/* Length echoes vertical frame: how long hems, jackets and tops run. */
const LENGTH_DETAILS: Record<BodyMatrixType['length'], MatrixDetails> = {
  short: {
    hem: ['mini', 'above-the-knee', 'knee-length'],
    layerLength: ['cropped', 'waist-length', 'short boxy'],
    topLength: ['cropped', 'tucked-in', 'waist-length'],
    scale: ['small-scale', 'delicate'],
  },
  medium: {
    hem: ['knee-length', 'midi'],
    layerLength: ['hip-length', 'mid-thigh'],
    topLength: ['hip-length', 'half-tucked'],
    scale: ['medium-scale'],
  },
  long: {
    hem: ['midi', 'ankle-length maxi', 'long'],
    layerLength: ['longline', 'knee-length', 'long'],
    topLength: ['longline', 'untucked hip-length'],
    scale: ['large-scale', 'bold'],
  },
};

/* Shape echoes contour: crisp straight lines vs soft curves, in cloth and accessories. */
const SHAPE_DETAILS: Record<BodyMatrixType['shape'], MatrixDetails> = {
  straight: {
    structure: ['crisp structured', 'clean-lined', 'sharp tailored'],
    shoeShape: ['pointed-toe', 'square-toe'],
    bagShape: ['structured boxy', 'rectangular', 'crisp-edged', 'squared-off'],
  },
  medium: {
    structure: ['softly tailored', 'clean'],
    shoeShape: ['almond-toe', 'softly pointed'],
    bagShape: ['softly structured', 'gently shaped', 'soft-sided', 'lightly structured'],
  },
  round: {
    structure: ['soft draped', 'gently curved', 'softly gathered'],
    shoeShape: ['round-toe', 'rounded almond-toe'],
    bagShape: ['rounded', 'slouchy half-moon', 'curved', 'soft crescent'],
  },
};

export const BODY_MATRIX_TYPES: BodyMatrixType[] = [];

/** Body Matrix is hidden for now: its section isn't shown and outfits ignore any saved value.
 * The saved choice and all the matrix logic are kept; set to true to bring it back. */
export const BODY_MATRIX_ENABLED = false;

// Generate all 27 combinations
const WIDTHS: BodyMatrixType['width'][] = ['narrow', 'medium', 'wide'];
const LENGTHS: BodyMatrixType['length'][] = ['short', 'medium', 'long'];
const SHAPES: BodyMatrixType['shape'][] = ['straight', 'medium', 'round'];

const WIDTH_NOTE = { narrow: 'high or narrow necklines and slim legs', medium: 'classic necklines and straight legs', wide: 'wide necklines (boat, square, scoop) and wide or flared legs' };
const LENGTH_NOTE = { short: 'cropped jackets, tucked or cropped tops, and above-knee to knee hems', medium: 'hip-length layers and knee-to-midi hems', long: 'longline layers and midi-to-maxi hems' };
const SHAPE_NOTE = { straight: 'crisp structure and pointed or square toes', medium: 'soft tailoring and almond toes', round: 'soft drape, curves, and round toes' };

for (const w of WIDTHS) {
  for (const l of LENGTHS) {
    for (const s of SHAPES) {
      const id = `${w}-${l}-${s}`;
      const label = `${w.charAt(0).toUpperCase() + w.slice(1)} × ${l.charAt(0).toUpperCase() + l.slice(1)} × ${s.charAt(0).toUpperCase() + s.slice(1)}`;
      const keywords = [...WIDTH_KEYWORDS[w], ...LENGTH_KEYWORDS[l], ...SHAPE_KEYWORDS[s]];
      const details = { ...WIDTH_DETAILS[w], ...LENGTH_DETAILS[l], ...SHAPE_DETAILS[s] };
      const note = `Width: ${WIDTH_NOTE[w]}. Length: ${LENGTH_NOTE[l]}. Shape: ${SHAPE_NOTE[s]}.`;
      BODY_MATRIX_TYPES.push({ id, width: w, length: l, shape: s, label, keywords, details, note });
    }
  }
}

/* ------------------------------------------------------------------ */
/* Occasions + style aesthetics                                        */
/* ------------------------------------------------------------------ */

/** Occasion data by id; OCCASIONS lists them in styleIds.ts's order, which is the picker's. Keyed
 * by OccasionId so an id added there without its data here (or the other way) won't compile. */
const OCCASION_DATA: Record<OccasionId, Omit<StyleOption, 'id'>> = {
  everyday: { label: 'Everyday casual', keywords: ['casual'] },
  work: { label: 'Work / office', keywords: ['workwear', 'office'] },
  date: { label: 'Date / evening', keywords: ['evening'] },
  event: { label: 'Event / formal', keywords: ['formal', 'occasionwear'] },
  weekend: { label: 'Weekend / off-duty', keywords: ['weekend', 'relaxed'] },
};
export const OCCASIONS: StyleOption[] = OCCASION_IDS.map((id) => ({ id, ...OCCASION_DATA[id] }));

/** Style aesthetic: how the user likes to dress. `note` (filled from STYLE_RULES) is the
 * card's styling rule; `blurb` is the one-line description shown in the picker. */
export interface Aesthetic extends StyleOption {
  blurb: string;
  /** The aesthetic's basic silhouette, on garments.ts's axes: at least one clothing piece sits
   * inside each limit, and Kibbe targets and recuts are clamped to it (see withinAesthetic). */
  silhouette?: AxisLimits;
  /** Vibes of the aesthetic's own signature pieces (its prefer words); filled from STYLE_RULES */
  vibes?: Vibe[];
  /** Vibes its avoid words carry that its prefer words don't: worlds it stays out of */
  avoidVibes?: Vibe[];
  /** Needs darkness: base and second colors come from the darkest of the user's palette (see
   * planColors in engine.ts), with charcoal or black off-palette when the season has nothing dark */
  wantsDark?: boolean;
}

/* Silhouette limits: streetwear and grunge need one relaxed piece (volume 0.4+: a hoodie is 0.5,
 * baggy jeans 1); old money, dark academia and preppy one tailored or firm piece (structure 0.3+,
 * old money 0.4+); minimalist one clean straight line (line 0.3+); boho, cottagecore and feminine one
 * soft curved line (line -0.3 or lower); athleisure one soft stretch piece (structure 0 or lower:
 * leggings, joggers, jersey), since it's sleek rather than oversized. Coastal and Y2K mix both. */
const STYLE_DATA: Record<StyleId, Omit<Aesthetic, 'id'>> = {
  'old-money': { label: 'Old money', blurb: 'Tailored neutrals, cashmere, loafers', keywords: ['quiet luxury', 'polished', 'refined'], silhouette: { structure: { min: 0.4 } } },
  'dark-academia': { label: 'Dark academia', blurb: 'Tweed, turtlenecks, plaid, oxfords', keywords: ['scholarly', 'vintage', 'moody'], silhouette: { structure: { min: 0.3 } }, wantsDark: true },
  cottagecore: { label: 'Cottagecore', blurb: 'Florals, puff sleeves, gingham', keywords: ['pastoral', 'romantic', 'soft'], silhouette: { line: { max: -0.3 } } },
  coastal: { label: 'Coastal', blurb: 'Linen, stripes, espadrilles', keywords: ['breezy', 'relaxed', 'airy'] },
  y2k: { label: 'Y2K', blurb: 'Baby tees, low-rise, platforms', keywords: ['playful', 'early-2000s', 'fun'] },
  streetwear: { label: 'Streetwear', blurb: 'Oversized, graphic, sneakers', keywords: ['urban', 'oversized', 'casual'], silhouette: { volume: { min: 0.4 } } },
  minimalist: { label: 'Minimalist', blurb: 'Clean lines, tonal neutrals', keywords: ['clean', 'understated', 'simple'], silhouette: { line: { min: 0.3 } } },
  grunge: { label: 'Grunge', blurb: 'Flannel, band tees, combat boots', keywords: ['90s', 'undone', 'moody'], silhouette: { volume: { min: 0.4 } }, wantsDark: true },
  boho: { label: 'Boho', blurb: 'Flowy maxis, crochet, suede', keywords: ['flowy', 'earthy', 'free-spirited'], silhouette: { line: { max: -0.3 } } },
  preppy: { label: 'Preppy', blurb: 'Polos, cable knits, pleats', keywords: ['collegiate', 'crisp', 'polished'], silhouette: { structure: { min: 0.3 } } },
  athleisure: { label: 'Athleisure', blurb: 'Matching sets, leggings, sneakers', keywords: ['sporty', 'sleek', 'comfortable'], silhouette: { structure: { max: 0 } } },
  feminine: { label: 'Feminine', blurb: 'Satin, ruffles, florals, bows', keywords: ['soft', 'romantic', 'delicate'], silhouette: { line: { max: -0.3 } } },
};
/** The aesthetics in styleIds.ts's order (the picker's), each with its data from STYLE_DATA */
export const STYLES: Aesthetic[] = STYLE_IDS.map((id) => ({ id, ...STYLE_DATA[id] }));

/* ------------------------------------------------------------------ */
/* Apply researched styling rules to the data above.                  */
/* `rules` becomes the note shown to the user. For aesthetics and     */
/* occasions, prefer/avoid become regexes that rank formula options.  */
/* Kibbe and essence are scored on garment traits instead (see        */
/* styleProfile.ts), so only their notes are applied here.            */
/* ------------------------------------------------------------------ */

const applyRule = <T extends StyleOption>(option: T, rule: { rules: string; prefer: string[]; avoid: string[] } | undefined, preferExtra: Record<string, string[]>) => {
  if (!rule) return;
  option.note = rule.rules;
  option.prefer = wordsRx([...rule.prefer, ...(preferExtra[option.id] ?? [])]);
  option.avoidGarments = wordsRx([...rule.avoid, ...(AVOID_EXTRA[option.id] ?? [])]);
};

for (const k of KIBBE) if (KIBBE_RULES[k.id]) k.note = KIBBE_RULES[k.id].rules;
for (const e of ESSENCES) if (ESSENCE_RULES[e.id]) e.note = ESSENCE_RULES[e.id].rules;
for (const s of STYLES) applyRule(s, STYLE_RULES[s.id], {});
// An aesthetic's own vibes and the ones it stays out of, read off its prefer and avoid words with the
// same traits every garment gets: grunge prefers band tees and slip dresses (edgy and sweet both
// its own), dark academia avoids straw and flip-flops (beach), streetwear pearls and ruffles (sweet)
const vibesOf = (words: string[]) => new Set(words.flatMap((w) => [...traitsOf('Top', w).vibes]));
for (const s of STYLES) {
  const rule = STYLE_RULES[s.id];
  if (!rule) continue;
  const own = vibesOf(rule.prefer);
  s.vibes = [...own];
  s.avoidVibes = [...vibesOf(rule.avoid)].filter((v) => !own.has(v));
}
for (const o of OCCASIONS) applyRule(o, OCCASION_RULES[o.id], OCCASION_PREFER);
