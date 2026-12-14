import type { ItemSpec, Outfit, Profile, StyleOption, Swatch } from '../shared/types.js';
import { BUTTON_FRONT, BUTTON_LAYER, clashesWith, matrixDetails, matrixSleeve, retuneLength, VOLUME_SLEEVE } from './bodyMatrix.js';
import { dislikePatterns, violatesDislikes } from './dislikes.js';
import { fitsTheLook, isLoud, legwearClash, MAX_LOUD, setPairs, shapeIssues, shoeSeasonClash, vibeIssues } from './cohesion.js';
import { traitsOf } from './garments.js';
import { BODY_MATRIX_ENABLED, BODY_MATRIX_TYPES, ESSENCES, KIBBE, OCCASIONS, SEASONS, STYLES, type FabricSet } from './styleData.js';
import { axisFit, breaksLimit, missingSilhouette, pushesPast, recutFor, styleProfile, withinAesthetic } from './styleProfile.js';
import { FORMULAS, type Formula } from './formulas.js';

export interface GeneratedOutfits {
  outfits: Outfit[];
}

/* Seeded RNG so "regenerate" varies results deterministically-ish */
function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, arr: T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

function byId<T extends StyleOption>(list: T[], ids: string[]): T[] {
  return ids.map((id) => list.find((o) => o.id === id)).filter((o): o is T => !!o);
}

function termsFrom(options: StyleOption[]): string[] {
  return options.flatMap((o) => o.keywords);
}

/* Fallback colors when no season is picked: classic wardrobe neutrals + muted accents */
const DEFAULT_NEUTRALS: Swatch[] = [
  { name: 'Black', hex: '#1c1c1e' },
  { name: 'White', hex: '#ffffff' },
  { name: 'Navy', hex: '#1e2a3a' },
  { name: 'Camel', hex: '#c39a6b' },
  { name: 'Gray', hex: '#9a9aa0' },
  { name: 'Olive', hex: '#6e6e48' },
];
const DEFAULT_ACCENTS: Swatch[] = [
  { name: 'Burgundy', hex: '#6e2436' },
  { name: 'Forest Green', hex: '#3a5a32' },
  { name: 'Dusty Blue', hex: '#7e93a8' },
  { name: 'Rust', hex: '#b0552e' },
];
const DEFAULT_LEATHER: Swatch = { name: 'Brown', hex: '#6b4a2e' };
/** Leather colors used when the season's leather color is disliked */
const LEATHER_FALLBACKS: Swatch[] = [DEFAULT_LEATHER, { name: 'Tan', hex: '#b08a5e' }, { name: 'Cognac', hex: '#9a5a2e' }, { name: 'Black', hex: '#141414' }];
const GOLD: Swatch = { name: 'Gold', hex: '#c9a54a' };
const SILVER: Swatch = { name: 'Silver', hex: '#c0c4ca' };
const TORTOISESHELL: Swatch = { name: 'Tortoiseshell', hex: '#5c3a21' };
const NATURAL_STRAW: Swatch = { name: 'Natural Straw', hex: '#d8bf8a' };
const NATURAL: Swatch = { name: 'Natural', hex: '#e6dccb' };
const FELT_BROWN: Swatch = { name: 'Brown', hex: '#6b4f3a' };
/** Sneakers and canvas shoes/bags: white or black, never the season's leather color */
const CANVAS_WHITE: Swatch = { name: 'White', hex: '#f5f5f2' };
const CANVAS_BLACK: Swatch = { name: 'Black', hex: '#1c1c1e' };
/** Off-palette bases for a dark look when the season has nothing dark: charcoal first (softer
 * next to a light season's colors), black if charcoal is disliked */
const DARK_FALLBACKS: Swatch[] = [{ name: 'Charcoal', hex: '#36363a' }, { name: 'Black', hex: '#1c1c1e' }];

/* Garment kind a "like" phrase names, matched against a piece's options. Order matters:
 * outerwear first so "denim jacket" means a jacket, not jeans. */
const GARMENT_SYNONYMS: [RegExp, string][] = [
  [/jacket/i, 'jacket'],
  [/blazer/i, 'blazer'],
  [/coat|trench/i, 'coat'],
  [/cardigan/i, 'cardigan'],
  [/jumpsuit/i, 'jumpsuit'],
  [/dress/i, 'dress'],
  [/skirt/i, 'skirt'],
  [/jean|denim/i, 'jeans'],
  [/trouser|pant/i, 'trousers'],
  [/boot/i, 'boots'],
  [/sneaker|trainer/i, 'sneakers'],
  [/heel|pump/i, 'heels'],
  [/sweater|knit|jumper/i, 'sweater'],
  [/blouse|shirt/i, 'blouse'],
  [/bag|purse|tote|clutch/i, 'bag'],
  [/loafer/i, 'loafers'],
  [/\b(jewel\w*|earrings?|necklaces?|bracelets?|rings?)\b/i, 'earrings'],
  [/\b(scarf|scarves|sunglasses|watches?|belts?)\b/i, 'scarf'],
];

function dedupe<T>(arr: T[], key: (t: T) => string): T[] {
  const seen = new Set<string>();
  return arr.filter((t) => (seen.has(key(t)) ? false : (seen.add(key(t)), true)));
}

/** Short title from the look's anchor pieces: "Wrap midi dress" or "Silk blouse & midi skirt". */
function lookName(items: ItemSpec[]): string {
  const main = items.find((i) => i.slot === 'Main piece');
  const anchors = main ? [main] : items.filter((i) => i.slot === 'Top' || i.slot === 'Bottom');
  const title = anchors.map((i) => i.label).join(' & ') || 'Your look';
  return title.charAt(0).toUpperCase() + title.slice(1);
}

/* Garments whose name already fixes their color; never prefix a palette color.
 * (Jeans get a wash below; leather/suede pieces take the leather color.) */
const SELF_COLORED = /\b(black|white|camel|straw|woven|metallic|beaded|striped|graphic|band|flannel|silver|gold)\b/i;

/** Display swatch for a self-colored piece: the color the name itself implies ("straw tote" is
 * straw-colored). The image prompt keeps the name without a color word, since "striped" or
 * "graphic" already says what the piece looks like. First match wins: leather woven pieces
 * ("woven leather mules") are leather-colored, not straw. */
const SELF_SWATCHES: [RegExp, Swatch][] = [
  [/\bblack\b/i, { name: 'Black', hex: '#1c1c1e' }],
  [/\bwhite\b/i, { name: 'White', hex: '#ffffff' }],
  [/\bcamel\b/i, { name: 'Camel', hex: '#c39a6b' }],
  [/\bsilver\b/i, { name: 'Silver', hex: '#c0c4ca' }],
  [/\bgold\b/i, { name: 'Gold', hex: '#c9a54a' }],
  [/\bwoven leather\b/i, { name: 'Tan', hex: '#b08a5e' }],
  [/\b(straw|woven)\b/i, NATURAL_STRAW],
  [/\bflannel\b/i, { name: 'Plaid', hex: '#8e3b32' }],
  [/\bstriped\b/i, { name: 'Stripe', hex: '#3a4a6b' }],
  [/\b(graphic|band)\b/i, { name: 'Print', hex: '#4a4a4a' }],
];

/** Display swatch for pieces with no palette color: self-colored names, plus
 * jewelry and eyewear that keep their own finish (role "none"). */
function ownSwatch(garment: string, metal: Swatch): Swatch {
  const named = SELF_SWATCHES.find(([re]) => re.test(garment))?.[1];
  if (named) return named;
  if (/\b(metallic|beaded|sequin|chain|earrings?|necklaces?|bracelets?|bangle|rings?|cuff|anklet|hair clips?|watch)\b/i.test(garment)) return metal;
  if (/\b(sunglasses|shades)\b/i.test(garment)) return TORTOISESHELL;
  // Felt, wool and tweed hats aren't straw
  if (/\b(felt|wool|tweed)\b.*\bhat\b|\bberet\b/i.test(garment)) return FELT_BROWN;
  if (/\bhat\b/i.test(garment)) return NATURAL_STRAW;
  return NATURAL;
}

/** Words for a self-colored piece's shopping search: the color it shows on the card when the
 * name doesn't already say it. Swatches that only describe a pattern ("Print", "Plaid",
 * "Stripe") add nothing: the garment name ("band tee", "flannel shirt") is the better search.
 * "Natural" is how the card labels an unnamed finish, not a color anyone shops by. */
const PATTERN_SWATCHES = new Set(['Print', 'Plaid', 'Stripe', 'Natural']);
function ownColorWord(garment: string, swatch: Swatch): string | null {
  if (PATTERN_SWATCHES.has(swatch.name)) return null;
  const word = swatch === NATURAL_STRAW ? 'natural' : swatch.name.toLowerCase();
  return garment.toLowerCase().includes(word) ? null : word;
}
const DENIM = /\b(jeans|denim)\b/i;
/** Anything that reads as denim in a look (jeans, denim jackets/skirts, chambray shirts);
 * used to stop a second denim piece joining an outfit that already has one. */
const DENIM_LOOK = /\b(jeans?|denim|chambray)\b/i;
/** Jeans only (not denim jackets/skirts): these get re-cut for the user's Kibbe type */
const JEANS = /\bjeans\b/i;
const LEATHERY = /\b(leather|suede)\b/i;
/** Sleeved layers cut close to the arm (blazers, coats, jackets): the image model splits their
 * sleeves open over a long-sleeve dress. Cardigans and open shirts are soft enough to sit over it. */
const TAILORED_LAYER = /\b(blazer|coat|trench|jacket|bolero)\b/i;
/** Dresses and gowns that name long sleeves */
const LONG_SLEEVE_DRESS = /\blong-sleeved?\b.*\b(dress|gown)\b/i;
const WASHES: Swatch[] = [
  { name: 'Light-Wash', hex: '#a9bfd6' },
  { name: 'Mid-Wash', hex: '#5a7a9e' },
  { name: 'Dark-Wash', hex: '#2c3e5c' },
  { name: 'Black', hex: '#1f1f22' },
];

/** Every color name the engine can give a piece: season palettes, defaults, leather fallbacks,
 * metals, a dark aesthetic's off-palette charcoal/black, washes and self-colored swatches. The image
 * endpoint accepts only these. */
export const ENGINE_COLORS: ReadonlySet<string> = new Set(
  [
    ...SEASONS.flatMap((s) => [...s.neutrals, ...s.accents, ...s.leathers]),
    ...DEFAULT_NEUTRALS,
    ...DEFAULT_ACCENTS,
    ...LEATHER_FALLBACKS,
    GOLD,
    SILVER,
    ...SELF_SWATCHES.map(([, s]) => s),
    TORTOISESHELL,
    NATURAL_STRAW,
    NATURAL,
    FELT_BROWN,
    ...DARK_FALLBACKS,
    ...WASHES,
  ].map((c) => c.name.toLowerCase()),
);

/* Generic fabric words in formula garments; stripped when a Kibbe type supplies the fabric */
const KIBBE_OVERRIDABLE = /\b(silk|satin|linen|wool|merino|cashmere|velvet|chiffon|fine-knit)\s+/gi;

/* A slip skirt or dress is defined by its sheen: in twill or ponte it's just a plain skirt, so
 * slip pieces keep their own fabric ("satin slip skirt") and Kibbe fabric is never applied */
const SLIP = /\bslip\b/i;

/* Garment names whose material is structural (denim, leather, knitwear, athletic): Kibbe fabric is not applied */
const NAMES_FABRIC = /\b(denim|jeans|leather|suede|knit|cable-knit|canvas|straw|woven|lace|crochet|eyelet|flannel|cotton|corduroy|puffer|fleece|track|leggings|joggers|sweatpants|biker|cargo|chinos|sweatshirt|hoodie|windbreaker|graphic|band|metallic|beaded|sequin|velvet|tweed|plaid|gingham|rugby|polo|varsity|vest|pullover|quarter-zip|half-zip|slip|mesh|fishnet|thermal|pajama|parachute|faux fur|t-shirt)\b/i;

type FabricFamily = 'shirt' | 'jersey' | 'knit' | 'bottom' | 'skirt' | 'dress' | 'outer';

/** Occasions dressed down: Kibbe uses its casual fabric set and dressy style words are dropped. */
const CASUAL_OCCASIONS = new Set(['everyday', 'weekend']);
/** Style words that push a casual look toward evening wear in the image model. */
const DRESSY_WORDS = /^(lush|sensual|glamorous|ornate|luxurious|statement|avant-garde|dramatic|bold|elegant|sophisticated)$/i;

/** Which Kibbe fabric family a garment belongs to, or null for shoes/bags/accessories. */
function fabricFamily(slot: string, garment: string): FabricFamily | null {
  if (/^(Shoes|Bag|Accessory|Legwear)$/.test(slot)) return null;
  const g = garment.toLowerCase();
  if (/dress|gown|jumpsuit|suit/.test(g)) return 'dress';
  // Before outerwear: "wrap skirt" is a skirt, not a wrap
  if (/skirt/.test(g)) return 'skirt';
  if (/blazer|coat|jacket|trench|cape|bolero|wrap|vest/.test(g)) return 'outer';
  if (/sweater|cardigan|turtleneck|crewneck|pullover|knit/.test(g)) return 'knit';
  if (/tee|tank|bodysuit|long-sleeve top|henley/.test(g)) return 'jersey';
  if (/blouse|shirt|camisole|shell|top/.test(g)) return 'shirt';
  if (/trouser|pant|culotte/.test(g)) return 'bottom';
  return null;
}

/** Fabrics a Kibbe type uses for a family. Skirts use the type's own skirt list when it has one
 * (Naturals want skirts that move), otherwise the trouser/skirt `bottom` list. */
function fabricsFor(guide: FabricSet, family: FabricFamily): string[] {
  return family === 'skirt' ? guide.skirt ?? guide.bottom : guide[family];
}

/** Kibbe fabrics that keep the season a recipe's own fabric word set. "Linen shirt jacket" is a
 * summer piece: a Soft Natural's wool outerwear turned it wintry, its coastal recipe's espadrilles
 * and straw bags then clashed with the wool, and the look fell back to knee-high boots. A strongly
 * seasonal word (linen, wool) keeps fabrics on its side of the scale or neutral ones; a neutral word
 * (silk) or no word keeps them all. `named` is the garment before its fabric word was stripped. */
function sameSeason(slot: string, named: string, bare: string, fabrics: string[]): string[] {
  const w = named === bare ? 0 : traitsOf(slot, named).warmth;
  if (Math.abs(w) < 0.5) return fabrics;
  return fabrics.filter((f) => traitsOf(slot, `${f} ${bare}`).warmth * Math.sign(w) >= 0);
}

/** Tights and socks only show under a skirt, shorts or a dress; with trousers the one exception is
 * fishnets under ripped jeans, a grunge staple. `items` is the look so far. */
function legsShow(items: ItemSpec[], legwear: string): boolean {
  const bottom = items.find((i) => i.slot === 'Bottom')?.label ?? '';
  const dress = items.some((i) => i.slot === 'Main piece' && /\b(dress|skirt)\b/i.test(i.label));
  return dress || /\b(skirt|shorts)\b/i.test(bottom) || (/\bripped\b/i.test(bottom) && /\bfishnet\b/i.test(legwear));
}

/** Recently shown looks; the generator steers away from these. */
export interface History {
  /** formula ids, most recent last */
  formulas: string[];
  /** formula option names of recent pieces (before cut/fabric words), most recent last */
  garments: string[];
  /** accent color names, most recent last */
  accents: string[];
  /** clothing color names (neutrals and accents on tops, bottoms, dresses, layers), most recent last */
  colors: string[];
  /** shoe and bag color names, most recent last */
  leathers: string[];
  /** aesthetic id each recent look focused on, most recent last */
  styles: string[];
}

export const EMPTY_HISTORY: History = { formulas: [], garments: [], accents: [], colors: [], leathers: [], styles: [] };

/* Garments cover the last ~10 looks (about 6 pieces each), so a piece isn't shown again until the
 * slot's other suitable options have had a turn; recipes cover the last 6; accents the last 5;
 * clothing colors the last ~3 looks; shoe/bag colors the last 2 */
const HISTORY_LIMIT = { formulas: 6, garments: 60, accents: 5, colors: 7, leathers: 4, styles: 12 };

/** Append a generated look to history, trimming each list to its limit. */
export function remember(history: History, outfit: Outfit): History {
  const keep = <T,>(xs: T[], n: number) => xs.slice(-n);
  return {
    formulas: keep([...history.formulas, outfit.formulaId], HISTORY_LIMIT.formulas),
    garments: keep([...history.garments, ...outfit.items.map((i) => i.option)], HISTORY_LIMIT.garments),
    accents: keep([...history.accents, ...(outfit.accent ? [outfit.accent] : [])], HISTORY_LIMIT.accents),
    colors: keep(
      [...history.colors, ...new Set(outfit.items.filter((i) => /^(Top|Bottom|Main piece|Layer)$/.test(i.slot) && !i.ownColor).map((i) => i.color.name))],
      HISTORY_LIMIT.colors,
    ),
    leathers: keep(
      [...history.leathers, ...outfit.items.filter((i) => /^(Shoes|Bag)$/.test(i.slot) && !i.ownColor).map((i) => i.color.name)],
      HISTORY_LIMIT.leathers,
    ),
    styles: keep([...history.styles, ...(outfit.style ? [outfit.style] : [])], HISTORY_LIMIT.styles),
  };
}

/** With several aesthetics picked, each look focuses on one, cycling in the order picked:
 * the next one after the last focused aesthetic that is still selected. */
function nextStyle<T extends { id: string }>(styles: T[], recentStyles: string[]): T | null {
  if (!styles.length) return null;
  const last = [...recentStyles].reverse().find((id) => styles.some((s) => s.id === id));
  if (!last) return styles[0];
  return styles[(styles.findIndex((s) => s.id === last) + 1) % styles.length];
}

/** Prefer items not seen recently; fall back to the full list when everything is recent. */
function fresh<T>(items: T[], seen: (t: T) => boolean): T[] {
  const unseen = items.filter((t) => !seen(t));
  return unseen.length ? unseen : items;
}

/** Garment allowed by the user's dislikes. Kibbe no longer removes garments; it scores and recuts them. */
type GarmentOk = (garment: string) => boolean;

/** A formula is usable only if its core clothing pieces still have a garment left after filtering. */
function formulaWorks(f: Formula, ok: GarmentOk): boolean {
  return f.pieces
    .filter((p) => p.slot === 'Top' || p.slot === 'Bottom' || p.slot === 'Main piece')
    .every((p) => p.options.some(ok));
}

/** Styling rules from one selected option: prefer boosts a garment, avoid demotes it. */
interface Guide {
  prefer?: RegExp;
  avoid?: RegExp;
}

/** +1 per guide whose prefer words match, −2 per guide whose avoid words match. */
function guideScore(guides: Guide[], text: string): number {
  return guides.reduce((n, g) => n + (g.prefer?.test(text) ? 1 : 0) - (g.avoid?.test(text) ? 2 : 0), 0);
}

/** Recipes a look can be built from: tagged with the focused aesthetic (any when none is picked),
 * workable after dislikes, never the previous recipe when there's another, recent ones last.
 * A recipe's first tag is its home aesthetic; recipes tagged with this aesthetic only as a
 * secondary come in once each, home recipes twice, so a Streetwear look leans on streetwear
 * recipes rather than the grunge ones that also list streetwear. Candidates are drawn from this
 * pool in turn and the whole-outfit score decides among them. */
function formulaPool(formulas: Formula[], styleId: string | null, recent: string[], ok: GarmentOk): Formula[] {
  const workable = formulas.filter((f) => formulaWorks(f, ok));
  const base = workable.length ? workable : formulas;
  const tagged = styleId ? base.filter((f) => f.styles.includes(styleId)) : base;
  const usable = tagged.length ? tagged : base;
  const notLast = usable.length > 1 ? usable.filter((f) => f.id !== recent[recent.length - 1]) : usable;
  const pool = fresh(notLast, (f) => recent.includes(f.id));
  return styleId ? pool.flatMap((f) => (f.styles[0] === styleId ? [f, f] : [f])) : pool;
}

/** Candidate outfits built per look; the best-scoring few are sampled from. */
const CANDIDATES = 24;
/** Most often a look is a dress, per occasion, when the aesthetic also has separates recipes.
 * Casual days are mostly separates. */
const DRESS_SHARE: Record<string, number> = { everyday: 0.1, weekend: 0.1, work: 0.25, date: 0.35, event: 0.5 };
const DRESS = /dress\b|\bgown\b/i;
/** Most often a separates look has a skirt rather than trousers, jeans or shorts, per occasion,
 * when the aesthetic's recipes offer both. Casual days are mostly trousers; occasions not listed
 * leave it to the recipes and scoring. */
const SKIRT_SHARE: Record<string, number> = { everyday: 0.3, weekend: 0.25 };
const SKIRT = /\bskirts?\b/i;
/** Formality band per occasion, 0.5 (lounge) … 5 (black tie), on garments.ts's scale. */
const OCCASION_FORMALITY: Record<string, [number, number]> = {
  everyday: [1, 2.6], weekend: [0.8, 2.4], work: [2.6, 4], date: [2.4, 4.2], event: [3.8, 5],
};
/* Kibbe silhouette in the whole-look score. It used to be 2.5 per axis per piece, uncapped: about
 * −5 to −25 a look, so it swamped every cohesion term (a colour clash is about −1, an extra colour
 * −2) and decided most looks alone. Now one fully mismatched axis on one piece costs 1.2, the same as
 * the worst colour clash (−4 × 0.3), a piece past the type's hard limit 1, and the whole term is
 * capped at −6, the cost of one hard cohesion break, so no Kibbe mismatch outweighs a hard rule. */
const KIBBE_AXIS = 1.2;
const KIBBE_LIMIT = 1;
const KIBBE_CAP = 6;
/* Dark aesthetics' colors (see `dark` in generateOutfits). DARK_BASE: HSL lightness a base must be
 * at or under to read dark (charcoal 0.24, chocolate 0.24, forest green 0.27; Soft Autumn's warm
 * brown at 0.36 is mid). DARK_SECOND: the darker half of a palette, so the second color is never a
 * cream or a pastel (Soft Autumn: warm brown, olive, brick, dusty teal, rose brown, warm taupe). */
const DARK_BASE = 0.3;
const DARK_SECOND = 0.55;
/** Sneakers and canvas shoes aren't leather: they take white or black, not the season's leather color. */
const NON_LEATHER_SHOE = /\b(sneakers|trainers|high-tops|skate shoes|canvas|slip-on)\b/i;
const NON_LEATHER_BAG = /\b(canvas|nylon)\b/i;
/** Bags that look like straw in a photo: rotated as one family, not name by name */
const STRAW_BAG = /\b(straw|woven|wicker|basket|raffia|rattan|macrame|jute|seagrass)\b/i;
/** Western boots read as one boot in a photo whatever the recipe calls them (tall, heeled, ankle).
 * History holds names without slots, so the family is boots only, not a straw cowboy hat. */
const WESTERN_BOOTS = /\b(western|cowboy)\b.*\bboots\b/i;
/** Pieces rotated as a family, not name by name: after one is shown, the slot prefers anything
 * else for the next `looks` looks. Per-name freshness let a boho session show "western boots",
 * "tall western boots" and "heeled western boots" a look or two apart. */
const LOOK_ALIKES: { slot: string; family: RegExp; looks: number }[] = [
  { slot: 'Bag', family: STRAW_BAG, looks: 2 },
  { slot: 'Shoes', family: WESTERN_BOOTS, looks: 9 },
];
/** Pieces one look adds to history, about: LOOK_ALIKES windows count looks in these */
const PIECES_PER_LOOK = 6;

/** True if `garment` belongs to a LOOK_ALIKES family for its slot that was shown within its window. */
function shownLately(slot: string, garment: string, garments: string[]): boolean {
  return LOOK_ALIKES.some((a) => a.slot === slot && a.family.test(garment) && garments.slice(-a.looks * PIECES_PER_LOOK).some((g) => a.family.test(g)));
}

/** Shoe/bag colors that read as a color statement rather than a leather neutral */
const STATEMENT_LEATHER = /\b(red|crimson|plum|burgundy|rust|olive)\b/i;

/** Most distinct colors one look shows, shoes, bag and accessories included */
const MAX_COLORS = 4;
/** Swatches that name a pattern rather than a color (band tee, stripes, flannel): not counted */
const PATTERN_COLORS = /^(Print|Plaid|Stripe)$/;

interface ColorPlan {
  base: Swatch;
  second: Swatch;
  accent: Swatch;
  /** the season's classic leather: leather clothing (jackets, trousers) */
  leather: Swatch;
  shoes: Swatch;
  bag: Swatch;
  metal: Swatch;
}

// Palette colors repeat endlessly while candidates are scored, so each hex is converted once
const hslCache = new Map<string, { h: number; s: number; l: number }>();

function hsl(hex: string): { h: number; s: number; l: number } {
  const hit = hslCache.get(hex);
  if (hit) return hit;
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  let out = { h: 0, s: 0, l };
  if (d) {
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    out = { h: (h * 60 + 360) % 360, s, l };
  }
  hslCache.set(hex, out);
  return out;
}

/** Warm, cool or neutral, from hue and saturation. Near-grays read as neutral. */
function temperature(c: Swatch): 'warm' | 'cool' | 'neutral' {
  const { h, s, l } = hsl(c.hex);
  if (s < 0.12 || l < 0.1 || l > 0.94) return 'neutral';
  return h < 75 || h > 330 ? 'warm' : 'cool';
}

function hueGap(a: Swatch, b: Swatch): number {
  const d = Math.abs(hsl(a.hex).h - hsl(b.hex).h);
  return Math.min(d, 360 - d);
}

/** A color with real hue (not a near-gray, near-black or near-white). Pale warm whites (cream,
 * ivory) count as near-white: HSL rates their faint tint as fully saturated, which made burgundy
 * or terracotta next to cream score as a hue clash and left those accents unused. */
function isChromatic(c: Swatch): boolean {
  const { h, s, l } = hsl(c.hex);
  if (l > 0.85 && h >= 25 && h <= 60) return false;
  return s > 0.22 && l > 0.12 && l < 0.92;
}

/** Two tints of one hue family at nearly the same depth (dusty rose next to rose taupe): an
 * almost-match that reads as one faded color, not a deliberate pairing. Grays, near-black and
 * near-white carry no tint, and `isChromatic` is too strict here: it calls rose taupe a neutral. */
function almostMatch(a: Swatch, b: Swatch): boolean {
  if (a.hex === b.hex) return false;
  const tinted = (c: Swatch) => {
    const { s, l } = hsl(c.hex);
    return s > 0.08 && l > 0.12 && l < 0.9;
  };
  return tinted(a) && tinted(b) && Math.abs(hsl(a.hex).l - hsl(b.hex).l) < 0.15 && hueGap(a, b) <= 30;
}

/**
 * How well two colors sit side by side in one outfit; higher is better, negative is a clash.
 * Rules a stylist would use:
 * - Clear light/dark contrast reads intentional; near-identical lightness in two different
 *   colors (greige next to mushroom) reads muddy.
 * - Two real colors either harmonize (within ~20° of hue, or complementary 140°+) or look like a
 *   near-miss (20–65° apart, e.g. coral next to camel).
 * - Two very dark colors together (navy + black, emerald + navy) disappear into each other.
 * - Match exactly or contrast clearly: an almost-match (see `almostMatch`) reads as a mistake.
 */
function pairScore(a: Swatch, b: Swatch): number {
  if (a.hex === b.hex) return 0;
  if (inPairs(CLASH_PAIRS, a, b)) return -4;
  const la = hsl(a.hex).l, lb = hsl(b.hex).l;
  const contrast = Math.abs(la - lb);
  let score = contrast > 0.35 ? 2 : contrast > 0.2 ? 1 : contrast < 0.08 ? -2 : 0;
  if (la < 0.22 && lb < 0.22) score -= 2;
  if (isChromatic(a) && isChromatic(b)) {
    const gap = hueGap(a, b);
    if (gap > 20 && gap < 65) score -= 3;
    else if (gap <= 20 || gap >= 140) score += 1;
  }
  const ta = temperature(a), tb = temperature(b);
  if (ta !== 'neutral' && tb !== 'neutral' && ta !== tb && isChromatic(a) && isChromatic(b)) score -= 1;
  if (almostMatch(a, b)) score = Math.min(score, -2);
  return score;
}

/** Neutral pairings that are wardrobe staples; preferred over scoring alone when available. */
const CLASSIC_PAIRS: [RegExp, RegExp][] = [
  [/navy/i, /white|ivory|cream|camel|tan|gray|grey/i],
  [/black/i, /white|ivory|cream|camel|gray|grey/i],
  [/camel|tan|khaki/i, /white|ivory|cream|navy|black|chocolate|brown|espresso/i],
  [/charcoal/i, /white|ivory|cream|camel|icy|light/i],
  [/brown|chocolate|espresso/i, /cream|ivory|camel|khaki|white|tan/i],
  [/oatmeal|greige|mushroom|taupe|beige/i, /navy|soft navy|charcoal|white|brown/i],
];

/** Pairings the hue math rates well (light/dark contrast, near-complementary hues) that still look
 * bad together: peach next to navy, reported on Light Spring where it was the most common combo. */
const CLASH_PAIRS: [RegExp, RegExp][] = [[/peach/i, /navy/i]];

const NAVY = /navy/i;

function inPairs(pairs: [RegExp, RegExp][], a: Swatch, b: Swatch): boolean {
  return pairs.some(([x, y]) => (x.test(a.name) && y.test(b.name)) || (x.test(b.name) && y.test(a.name)));
}

/** Dark aesthetics' base and second colors (see darkColors): the base candidates and the colors
 * that can go second with them */
interface DarkColors {
  base: Swatch[];
  second: Swatch[];
}

/**
 * One neutral base, a second neutral that pairs well with it, an accent that suits both, shoe
 * and bag colors from the season's leathers, and the metal. Candidates are scored with
 * `pairScore`; the top tier is sampled so consecutive looks still vary. The accent is chosen
 * before the neutrals, so every accent in the season takes its turn. A dark aesthetic passes
 * `dark`: the base and second then come from the palette's darkest colors instead of the neutrals.
 */
function planColors(
  rng: () => number,
  neutrals: Swatch[],
  accents: Swatch[],
  leathers: Swatch[],
  metal: Swatch,
  minimalist: boolean,
  recent: History,
  dark: DarkColors | null,
): ColorPlan {
  // Keep the base off the classic leather color so shoes/bag don't melt into the clothes
  const leather = leathers[0];
  const ns = neutrals.filter((c) => c.hex !== leather.hex);
  const pool = ns.length >= 2 ? ns : neutrals;
  // Neutral pairs: any pair that sits well together and with the classic leather, not only the
  // single best-scoring few, so every neutral in the season gets worn. Pairs with neither color in
  // the last few looks go first, then pairs with one fresh color, so consecutive looks don't keep
  // landing on the same white-and-navy. A dark aesthetic's pairs are a dark base (always `a`) and
  // a second from the darker half of the palette.
  const scorePair = (a: Swatch, b: Swatch) => ({ a, b, n: pairScore(a, b) + (inPairs(CLASSIC_PAIRS, a, b) ? 2 : 0) + pairScore(a, leather) * 0.25 + pairScore(b, leather) * 0.25 });
  const neutralPairs = dark
    ? dark.base.flatMap((a) => dark.second.filter((b) => b.hex !== a.hex).map((b) => scorePair(a, b)))
    : pool.flatMap((a, i) => pool.slice(i + 1).map((b) => scorePair(a, b)));
  const bestPair = Math.max(...neutralPairs.map((p) => p.n));
  const goodPairs = neutralPairs.filter((p) => p.n >= bestPair - 2.5 && pairScore(p.a, p.b) >= 0);
  const stale = (c: Swatch) => recent.colors.includes(c.name);

  // Accent first, then neutrals that suit it. Picking neutrals first let them decide the accent:
  // an accent that sat well with most neutral pairs won most looks (Butter Yellow, Spring Green
  // and Peach were 72% of Light Spring's accents) and one that suited none of the best pairs never
  // showed. Now each accent that sits well with at least one workable pair gets its turn, recently
  // used ones last; its neutrals come from any workable pair it suits. Limiting those to the
  // top-scoring pairs put light accents on the same one or two neutrals (Gray Navy in half of
  // Light Summer's looks). An accent is never one of the pair's own colors (a dark look's olive).
  const suitsPair = (c: Swatch, p: { a: Swatch; b: Swatch }) => c.hex !== p.a.hex && c.hex !== p.b.hex && Math.min(pairScore(c, p.a), pairScore(c, p.b)) >= 0;
  const workablePairs = neutralPairs.filter((p) => pairScore(p.a, p.b) >= 0);
  const wearable = minimalist ? [] : accents.filter((c) => workablePairs.some((p) => suitsPair(c, p)));
  const chosenAccent = wearable.length ? pick(rng, fresh(wearable, (a) => recent.accents.includes(a.name))) : null;
  const pairs = chosenAccent ? workablePairs.filter((p) => suitsPair(chosenAccent, p)) : goodPairs;
  const pairTiers = [pairs.filter((p) => !stale(p.a) && !stale(p.b)), pairs.filter((p) => !stale(p.a) || !stale(p.b)), pairs];
  const chosen = neutralPairs.length ? pick(rng, pairTiers.find((t) => t.length) ?? neutralPairs) : { a: dark?.base[0] ?? pool[0], b: dark?.base[0] ?? pool[0] };
  // Either neutral can be the base (the larger piece); a recently worn one goes second. A dark
  // look's base is always the dark one.
  const [base, second] = dark
    ? [chosen.a, chosen.b]
    : stale(chosen.a) !== stale(chosen.b) ? (stale(chosen.a) ? [chosen.b, chosen.a] : [chosen.a, chosen.b]) : rng() < 0.5 ? [chosen.a, chosen.b] : [chosen.b, chosen.a];

  let accent = chosenAccent ?? second;
  if (!chosenAccent && !minimalist && accents.length) {
    // No accent suits any workable pair: the one that clashes least with these neutrals
    const scored = accents.map((c) => ({ c, n: Math.min(pairScore(c, base), pairScore(c, second)) }));
    const bestAccent = Math.max(...scored.map((s) => s.n));
    accent = pick(rng, fresh(scored.filter((s) => s.n === bestAccent).map((s) => s.c), (a) => recent.accents.includes(a.name)));
  }

  // Shoes and bag: any season leather that sits well with both neutrals (the classic one always
  // qualifies). A statement leather (red, plum) also has to suit the accent, and only one of
  // shoes/bag takes one. No leather clashes with the accent (navy shoes under a peach top) or
  // almost-matches any clothing color (rose taupe loafers under a dusty rose dress). Colors from
  // the last two looks are rotated out so one color isn't on every pair of shoes.
  const suits = (c: Swatch) =>
    !inPairs(CLASH_PAIRS, c, accent) &&
    ![base, second, accent].some((w) => almostMatch(c, w)) &&
    (c === leather ||
      (Math.min(pairScore(c, base), pairScore(c, second)) >= 0 && (!STATEMENT_LEATHER.test(c.name) || accent === second || pairScore(c, accent) >= 1)));
  const usable = leathers.filter(suits);
  const shoes = pick(rng, fresh(usable.length ? usable : [leather], (c) => recent.leathers.includes(c.name)));
  // About one look in five the bag matches the shoes; otherwise a different leather that sits
  // with them. A matched set every other look read as too coordinated. Tonal pairs (taupe shoes,
  // greige bag) count: muted palettes have few high-contrast leathers, so requiring contrast left
  // Soft Summer matching half the time. Muddy near-same-lightness pairs still score below 0.
  const bagOptions = usable.filter(
    (c) => c !== shoes && (pairScore(c, shoes) >= 0 || inPairs(CLASSIC_PAIRS, c, shoes)) && !(STATEMENT_LEATHER.test(c.name) && STATEMENT_LEATHER.test(shoes.name)),
  );
  const bag = bagOptions.length && rng() < 0.8 ? pick(rng, fresh(bagOptions, (c) => recent.leathers.includes(c.name))) : shoes;
  return { base, second, accent, leather, shoes, bag, metal };
}

/**
 * Build `count` looks. Pass the history of looks already shown so repeated Generate
 * clicks rotate through formulas, garments and accent colors instead of re-rolling blind.
 */
export function generateOutfits(
  profile: Profile,
  seed = 1,
  count = 3,
  history: History = EMPTY_HISTORY,
): GeneratedOutfits {
  const rng = mulberry32(seed * 7919 + 13);
  const banned = dislikePatterns(profile.dislikes);
  const allowedWord = (w: string) => !violatesDislikes(w, banned);
  const seasons = SEASONS.filter((s) => profile.seasons.includes(s.id));
  const kibbe = byId(KIBBE, profile.kibbe);
  const essences = byId(ESSENCES, profile.essences);
  // Unset (or unknown) Body Matrix = not used at all; also off while the feature is hidden
  const bodyMatrix = BODY_MATRIX_ENABLED ? (BODY_MATRIX_TYPES.find((b) => b.id === profile.bodyMatrix) ?? null) : null;
  const occasion = OCCASIONS.find((o) => o.id === profile.occasion) ?? OCCASIONS[0];
  const styles = byId(STYLES, profile.styles);

  const season = seasons[0];
  // Disliked colors ("navy", "black") never make it into the palette
  const seasonNeutrals = season ? dedupe(seasons.flatMap((s) => s.neutrals), (c) => c.hex) : DEFAULT_NEUTRALS;
  const seasonAccents = season ? dedupe(seasons.flatMap((s) => s.accents), (c) => c.hex) : DEFAULT_ACCENTS;
  const keepColors = (cs: Swatch[]) => (cs.filter((c) => allowedWord(c.name)).length ? cs.filter((c) => allowedWord(c.name)) : cs);
  const neutrals = keepColors(seasonNeutrals);
  const accents = seasonAccents.filter((c) => allowedWord(c.name));
  // Shoes/bags pick from the season's leather colors (first = classic, also used for leather
  // clothing). Disliked ones are dropped; if none is left, use the allowed leather-friendly color
  // closest in lightness to the classic one (from the defaults or the season)
  const seasonLeathers = season ? dedupe(seasons.flatMap((s) => s.leathers), (c) => c.hex) : LEATHER_FALLBACKS;
  const allowedLeathers = seasonLeathers.filter((c) => allowedWord(c.name));
  const leatherAlternatives = [...LEATHER_FALLBACKS, ...seasonNeutrals].filter((c) => allowedWord(c.name));
  const classic = seasonLeathers[0];
  const leathers = allowedLeathers.length
    ? allowedLeathers
    : [leatherAlternatives.length
        ? leatherAlternatives.reduce((best, c) => (Math.abs(hsl(c.hex).l - hsl(classic.hex).l) < Math.abs(hsl(best.hex).l - hsl(classic.hex).l) ? c : best))
        : classic];
  const metals = [season?.metal === 'silver' ? SILVER : GOLD, season?.metal === 'silver' ? GOLD : SILVER].filter((c) => allowedWord(c.name));
  const metal = metals[0] ?? (season?.metal === 'silver' ? SILVER : GOLD);
  // Sneakers, canvas shoes and canvas or nylon bags aren't leather: they take white or black,
  // whichever sits better with the base color. A white or black the season doesn't wear and the
  // look doesn't already have is a stray color (a black canvas tote on a cream, sage and cognac
  // Soft Autumn look), so then the other of the two if the palette or the look has it; else the
  // lightest light season neutral already worn, since natural canvas reads as cream or stone; else
  // the season's lightest neutral. A palette white ("Soft White") is used as is, so the canvas
  // shoe and a soft white top count as one color. `worn` is every color already in the look.
  const seasonPalette = [...neutrals, ...accents, ...leathers];
  const lightNeutrals = neutrals.filter((c) => hsl(c.hex).l >= 0.7).sort((a, b) => hsl(b.hex).l - hsl(a.hex).l);
  const canvasColor = (base: Swatch, worn: Swatch[]): Swatch => {
    const preferWhite = pairScore(CANVAS_WHITE, base) >= pairScore(CANVAS_BLACK, base);
    for (const word of preferWhite ? [/\bwhite\b/i, /\bblack\b/i] : [/\bblack\b/i, /\bwhite\b/i]) {
      const match = seasonPalette.find((c) => word.test(c.name)) ?? worn.find((c) => word.test(c.name));
      if (match) return match;
    }
    return lightNeutrals.find((c) => worn.some((w) => w.hex === c.hex)) ?? lightNeutrals[0] ?? (preferWhite ? CANVAS_WHITE : CANVAS_BLACK);
  };

  // Dark aesthetics (grunge, dark academia) wear the darkest colors of the user's palette for base
  // and second: deep brown, olive, charcoal, navy. When the palette has nothing at DARK_BASE or below
  // (Light Spring's darkest is a slate navy, Soft Autumn's a warm brown), charcoal joins as an
  // off-palette base, or black if charcoal is disliked; the second still comes from the palette.
  const darkPalette = [...neutrals, ...accents].sort((a, b) => hsl(a.hex).l - hsl(b.hex).l);
  const paletteDarks = darkPalette.filter((c) => hsl(c.hex).l <= DARK_BASE && c.hex !== leathers[0].hex);
  const darkBase = paletteDarks.length ? paletteDarks : DARK_FALLBACKS.filter((c) => allowedWord(c.name)).slice(0, 1);
  const darkSecond = darkPalette.filter((c) => hsl(c.hex).l <= DARK_SECOND && !darkBase.some((b) => b.hex === c.hex));
  const dark: DarkColors | null = darkBase.length
    ? { base: darkBase, second: darkSecond.length ? darkSecond : darkPalette.filter((c) => !darkBase.some((b) => b.hex === c.hex)).slice(0, 2) }
    : null;

  const kibbeMods = termsFrom(kibbe);
  const essenceMods = termsFrom(essences);

  // Rules shared by every look; the focused aesthetic's rule is added per look
  const baseNotes: string[] = [];
  for (const k of kibbe.slice(0, 2)) {
    if (k.note) baseNotes.push(`${k.label}: ${k.note}`);
    baseNotes.push(`${k.label} fabrics: ${k.fabric.hand}. Avoid ${k.fabric.avoid.join(', ')}.`);
  }
  for (const e of essences.slice(0, 2)) if (e.note) baseNotes.push(`${e.label}: ${e.note}`);
  if (bodyMatrix) baseNotes.push(`Body Matrix: ${bodyMatrix.note}`);
  if (season?.avoid.length) baseNotes.push(`Avoid for ${season.label}: ${season.avoid.join(', ')}.`);
  if (profile.dislikes.length) baseNotes.push(`Excluding: ${profile.dislikes.join(', ')}.`);

  // Aesthetic and occasion still rank options by their garment words (signature pieces, what the
  // occasion calls for). Kibbe and essence no longer do: they score traits (see styleProfile.ts).
  const occasionGuide: Guide = { prefer: occasion.prefer, avoid: occasion.avoidGarments };
  const sp = styleProfile(kibbe.map((k) => k.id), essences.map((e) => e.id));
  const [formalityLow, formalityHigh] = OCCASION_FORMALITY[occasion.id] ?? OCCASION_FORMALITY.everyday;

  const formulas = FORMULAS[occasion.id] ?? FORMULAS.everyday;
  const casual = CASUAL_OCCASIONS.has(occasion.id);
  const outfits: Outfit[] = [];
  let recent = history;
  const garmentOk: GarmentOk = (g) => !violatesDislikes(g, banned);

  for (let n = 0; n < count; n++) {
    // One aesthetic per look, rotating through the user's picks across Generate clicks
    const style = nextStyle(styles, recent.styles);
    const styleGuides: Guide[] = style && (style.prefer || style.avoidGarments) ? [{ prefer: style.prefer, avoid: style.avoidGarments }] : [];
    const guides = [...styleGuides, occasionGuide].filter((g) => g.prefer || g.avoid);
    // The aesthetic sets the basic silhouette and Kibbe works inside it (see withinAesthetic)
    const silhouette = withinAesthetic(sp.silhouette, style?.silhouette);
    // Prefer recipes whose top/dress still has an option that suits the Body Matrix after dislikes;
    // a recipe where every dress is a halter or cowl would force a wrong neckline
    const matrixOk: GarmentOk = (g) => garmentOk(g) && (!bodyMatrix || !clashesWith(bodyMatrix, g));
    const fitting = formulas.filter((f) => formulaWorks(f, matrixOk));
    const base = fitting.length ? fitting : formulas;
    // Most days people wear separates, but some aesthetics (feminine, cottagecore, boho) and
    // occasions are mostly dress recipes. When the aesthetic has both, each look first rolls dress
    // or separates: a dress at most the occasion's DRESS_SHARE, less when it has fewer dress recipes.
    // Separates then roll skirt or trousers at the occasion's SKIRT_SHARE, so casual looks are
    // mostly trousers even where skirt recipes outnumber them; the roll picks the recipe and the
    // recipe's Bottom (ev-preppy offers chinos and skirts). Rolled before formulaPool, so its
    // fresh-recipe rotation can't leave only dresses or skirts to pick from.
    const isDress = (f: Formula) => f.pieces.some((p) => p.slot === 'Main piece' && p.options.some((o) => DRESS.test(o)));
    const tagged = style ? base.filter((f) => f.styles.includes(style.id)) : base;
    const dressCount = tagged.filter(isDress).length;
    const dressShare = Math.min(DRESS_SHARE[occasion.id] ?? DRESS_SHARE.everyday, dressCount / tagged.length);
    const wantDress = dressCount && dressCount < tagged.length ? rng() < dressShare : null;
    const offersBottom = (f: Formula, skirt: boolean) =>
      !isDress(f) && (f.pieces.find((p) => p.slot === 'Bottom')?.options ?? []).some((o) => garmentOk(o) && SKIRT.test(o) === skirt);
    const skirtShare = SKIRT_SHARE[occasion.id];
    const bothBottoms = tagged.some((f) => offersBottom(f, true)) && tagged.some((f) => offersBottom(f, false));
    const wantSkirt = wantDress !== true && skirtShare !== undefined && bothBottoms ? rng() < skirtShare : null;
    const rolled = wantSkirt !== null ? base.filter((f) => offersBottom(f, wantSkirt)) : wantDress === null ? base : base.filter((f) => isDress(f) === wantDress);
    const recipes = formulaPool(rolled, style?.id ?? null, recent.formulas, garmentOk);

    // Styling words: one per source per look, shared by every piece so the look reads as one idea
    // Casual occasions skip words like "lush"/"sensual" that read as evening wear to the image model
    const usable = (mods: string[]) => (casual ? mods.filter((m) => !DRESSY_WORDS.test(m)) : mods);
    const pickMod = (mods: string[]) => (usable(mods).length ? pick(rng, usable(mods)) : null);
    const lookMods = [pickMod(style?.keywords ?? []), pickMod(kibbeMods), pickMod(essenceMods)].filter((m): m is string => !!m);
    const pickFn = <T,>(xs: T[]) => pick(rng, xs);
    // Primary Kibbe type sets fabric weight/hand for every garment it covers
    const kibbeFabric = kibbe[0]?.fabric ?? null;
    // Same hand and weight, but day-wear materials for casual occasions
    const fabricGuide = kibbeFabric && casual ? kibbeFabric.casual : kibbeFabric;
    const jeansSpec = kibbeFabric?.jeans ?? null;
    const washOk = WASHES.filter((w) => allowedWord(w.name));
    const washPool = jeansSpec ? washOk.filter((w) => jeansSpec.washes.includes(w.name)) : washOk.slice(0, 3);

    // Build a candidate look from one recipe, one color plan and one wash. Each slot keeps the
    // options that fit what's already chosen and suit the profile, then picks among the best few;
    // the whole look is scored afterwards and the best candidates win.
    const buildCandidate = (formula: Formula) => {
    const plan = planColors(rng, neutrals, accents, leathers, metal, style?.id === 'minimalist', recent, style?.wantsDark ? dark : null);
    // Shoes and bag have their own leather colors; leather clothing takes the classic one
    const leatherFor = (slot: string) => (slot === 'Shoes' ? plan.shoes : slot === 'Bag' ? plan.bag : plan.leather);
    // One wash per look; with a Kibbe type, only washes that suit it, never a disliked one
    const wash = pick(rng, washPool.length ? washPool : washOk.length ? washOk : WASHES);
    // One fabric season per look, from the occasion and a coin flip: a linen piece never sits next
    // to brushed wool. Kibbe fabrics outside the season are skipped when another fits.
    const lookWarmth = rng() < 0.5 ? 1 : -1;
    const items: ItemSpec[] = [];
    // A layer with real sleeves (not a vest or wrap) sits over the top/dress: what's under it
    // must have slim sleeves. Decided per look from the formula, since layers come after tops.
    const layerPiece = formula.pieces.find((p) => p.slot === 'Layer');
    const underLayer = !!layerPiece && layerPiece.options.some((g) => !/\b(vest|wrap|stole|shawl|scarf)\b/i.test(g));
    // When every sleeved layer in the recipe is tailored (blazer, coat, jacket), the dress under
    // it is one without long sleeves: a long-sleeve silk dress under a tweed blazer rendered with
    // the blazer sleeves split open and the dress sleeve showing through on 3 of 3 renders.
    const sleevedLayers = layerPiece?.options.filter((g) => !/\b(vest|wrap|stole|shawl|scarf)\b/i.test(g)) ?? [];
    const underTailored = sleevedLayers.length > 0 && sleevedLayers.every((g) => TAILORED_LAYER.test(g));
    for (const piece of formula.pieces) {
      // A "like" that names this kind of garment replaces it (e.g. like "silk blouses").
      // Likes beat the Kibbe avoid list: the user asked for the piece by name.
      const like = profile.likes.find((l) => {
        if (violatesDislikes(l, banned)) return false;
        const syn = GARMENT_SYNONYMS.find(([re]) => re.test(l));
        // The piece must offer that same kind of garment ("denim jacket" → a piece with jackets)
        return !!syn && piece.options.some((g) => syn[0].test(g) && GARMENT_SYNONYMS.find(([re]) => re.test(g)) === syn);
      });
      const liked = !!like;

      // Bags and shoes don't define the outfit, and most recipes list only 2 or 3, so widen the
      // choice to every bag/shoe in the formulas sharing this look's aesthetic (or this recipe's
      // own aesthetics when none is picked) at this occasion
      const accessoryPool = (slot: string) => {
        const tags = style ? [style.id] : formula.styles;
        const sameStyle = formulas.filter((f) => f.styles.some((s) => tags.includes(s)));
        return [...new Set(sameStyle.flatMap((f) => f.pieces.filter((p) => p.slot === slot).flatMap((p) => p.options)))];
      };
      let options = /^(Shoes|Bag)$/.test(piece.slot) ? [...new Set([...piece.options, ...accessoryPool(piece.slot)])] : piece.options;
      // Straw, woven and basket bags are about half of some aesthetics' bags, so a widened pool was
      // mostly straw. Outside summer-weight looks, only about one look in five keeps them in the pool
      // at all (when another bag is there), so they stay a seasonal accent instead of the default.
      if (piece.slot === 'Bag' && !liked && options.some((g) => !STRAW_BAG.test(g)) && (lookWarmth > 0 || rng() < 0.6)) {
        options = options.filter((g) => !STRAW_BAG.test(g));
      }
      // Otherwise optional pieces (layer, legwear, accessory) are dropped if nothing suits the Kibbe type
      let candidates = options.filter(garmentOk);
      // The look's skirt-or-trousers roll narrows a Bottom that offers both
      if (!liked && piece.slot === 'Bottom' && wantSkirt !== null) {
        const rolledKind = candidates.filter((g) => SKIRT.test(g) === wantSkirt);
        if (rolledKind.length) candidates = rolledKind;
      }
      // Tights and socks are left off when the bottom covers the legs
      if (!liked && piece.slot === 'Legwear') candidates = candidates.filter((g) => legsShow(items, g));
      // Every look needs shoes and a bag: if dislikes ruled out all of this aesthetic's options
      // (all straw bags for Coastal), borrow from any recipe at this occasion
      if (!liked && !candidates.length && /^(Shoes|Bag)$/.test(piece.slot)) {
        candidates = [...new Set(formulas.flatMap((f) => f.pieces.filter((p) => p.slot === piece.slot).flatMap((p) => p.options)))].filter(garmentOk);
      }
      if (!liked && !candidates.length) continue;
      // Prefer options whose built-in cut agrees with the Body Matrix (e.g. no turtleneck for wide)
      const suited = bodyMatrix ? candidates.filter((g) => !clashesWith(bodyMatrix, g)) : candidates;
      let pool = suited.length ? suited : candidates;
      // Under a sleeved layer, skip tops/dresses with full sleeves (bell, puff, flutter): they
      // bunch up or poke out below a cardigan or jacket sleeve
      if (!liked && underLayer && /^(Top|Main piece)$/.test(piece.slot)) {
        const slim = pool.filter((g) => !VOLUME_SLEEVE.test(g));
        if (slim.length) pool = slim;
      }
      if (!liked && underTailored && piece.slot === 'Main piece') {
        const short = pool.filter((g) => !LONG_SLEEVE_DRESS.test(g));
        if (short.length) pool = short;
      }
      // A recipe that mixes cardigans and tailored layers: over a long-sleeve dress, the cardigan.
      // With only tailored layers left, the layer comes off rather than render split sleeves.
      if (!liked && piece.slot === 'Layer' && items.some((i) => i.slot === 'Main piece' && LONG_SLEEVE_DRESS.test(i.label))) {
        pool = pool.filter((g) => !TAILORED_LAYER.test(g));
        if (!pool.length) continue;
      }
      // Two rows of buttons down the front look busy: over a button-front shirt or dress, the
      // layer is one without front buttons (pullover, zip, wrap, open-front). Recipes list the
      // top/dress before the layer, so what's underneath is already chosen here.
      if (!liked && piece.slot === 'Layer' && items.some((i) => /^(Top|Main piece)$/.test(i.slot) && BUTTON_FRONT.test(i.label))) {
        const noButtons = pool.filter((g) => !BUTTON_LAYER.test(g));
        if (noButtons.length) pool = noButtons;
        // Nothing button-free in this recipe: leave the layer off rather than stack buttons
        else continue;
      }
      // One denim piece per look: if the outfit already has denim (e.g. jeans), a denim
      // jacket/shirt is swapped for a non-denim option; a denim-only slot is dropped.
      if (!liked && items.some((i) => DENIM_LOOK.test(i.label))) {
        const nonDenim = pool.filter((g) => !DENIM_LOOK.test(g));
        pool = nonDenim.length ? nonDenim : candidates.filter((g) => !DENIM_LOOK.test(g));
        if (!pool.length) continue;
      }
      // Make the pieces work together: balanced volume, one statement, one print, shoes that
      // match the outfit's dressiness. Judged against the pieces already chosen for this look.
      if (!liked) {
        const chosen = items.map((i) => ({ slot: i.slot, text: [i.fabric, ...i.cut, i.label].filter(Boolean).join(' ') }));
        let cohesive = pool.filter((g) => fitsTheLook(piece.slot, g, chosen, style?.id));
        // Look ahead: a piece shouldn't leave a later top/bottom/dress with nothing that fits,
        // e.g. a lace camisole when every skirt option is leather, or a denim jacket when the
        // only non-denim bottom left clashes with the top (band tee + satin slip skirt). Shoes and
        // bag too, from the aesthetic's widened pool: a cable-knit cardigan in a coastal date look
        // whose shoes are all espadrilles and sandals sent the shoes to any recipe at the occasion
        // (knee-high boots, a bamboo-handle bag) and the look lost its aesthetic and the user's type.
        const later = formula.pieces.slice(formula.pieces.indexOf(piece) + 1).filter((p) => /^(Top|Bottom|Main piece|Shoes|Bag)$/.test(p.slot));
        if (later.length) {
          const hasDenim = (g: string) => DENIM_LOOK.test(g) || items.some((i) => DENIM_LOOK.test(i.label));
          const laterOptions = later.map((p) => ({ slot: p.slot, options: (/^(Shoes|Bag)$/.test(p.slot) ? [...new Set([...p.options, ...accessoryPool(p.slot)])] : p.options).filter(garmentOk) }));
          const leavesRoom = cohesive.filter((g) =>
            laterOptions.every((p) =>
              p.options.some((o) => !(DENIM_LOOK.test(o) && hasDenim(g)) && fitsTheLook(p.slot, o, [...chosen, { slot: piece.slot, text: g }], style?.id)),
            ),
          );
          if (leavesRoom.length) cohesive = leavesRoom;
        }
        if (cohesive.length) pool = cohesive;
        // Optional pieces (layer, legwear, accessory) are left off rather than break the look; shoes,
        // bag, top, bottom and dress always stay, using the least-clashing option
        else if (/^(Layer|Legwear|Accessory)$/.test(piece.slot)) continue;
        else if (/^(Shoes|Bag)$/.test(piece.slot)) {
          const wider = [...new Set(formulas.flatMap((f) => f.pieces.filter((p) => p.slot === piece.slot).flatMap((p) => p.options)))]
            .filter(garmentOk)
            .filter((g) => fitsTheLook(piece.slot, g, chosen, style?.id));
          if (wider.length) pool = wider;
        }
      }
      // Rank every option: the aesthetic's and occasion's words (signature pieces), the Kibbe
      // silhouette (fit, structure, line, length; a piece past the type's limits is recut, so it's
      // scored as recut), the essence finish (detail, edge, texture, vibes), the occasion's
      // formality band, how close its formality sits to the pieces already chosen, and how recently
      // it was shown. Freshness is part of the score, not a filter after it: a filter only picked
      // among the few top scorers, so a session cycled the same handful of pieces (a Y2K run used 21
      // of its 38). The keep-window is wide enough that every option that suits the look gets turns.
      const age = (g: string) => {
        const at = recent.garments.lastIndexOf(g);
        return at < 0 ? Infinity : recent.garments.length - at;
      };
      // Shown in the last look costs most, fading over the next few looks; never-shown costs nothing
      const staleness = (g: string) => (age(g) === Infinity ? 0 : Math.max(0, 1.6 - age(g) * 0.12));
      if (!liked && pool.length > 1) {
        const chosenTraits = items.map((i) => traitsOf(i.slot, [i.fabric, ...i.cut, i.label].filter(Boolean).join(' ')));
        const chosenFormality = chosenTraits.length ? chosenTraits.reduce((s, t) => s + t.formality, 0) / chosenTraits.length : null;
        // Each option is scored as it will be worn: recut to the type's limits, and in the Kibbe
        // fabric it would get. A plain "midi skirt" becomes fluid viscose for a Soft Natural, while a
        // plaid or corduroy skirt keeps its firm cloth, so the two must be compared as finished pieces.
        const asWorn = (g: string) => {
          const r = recutFor(piece.slot, g, silhouette.hardLimits, style?.silhouette) ?? g;
          const bare = fabricGuide && !SLIP.test(r) ? r.replace(KIBBE_OVERRIDABLE, '').trim() : r;
          const fam = fabricGuide && !NAMES_FABRIC.test(bare) ? fabricFamily(piece.slot, bare) : null;
          const fabric = fam && fabricGuide ? sameSeason(piece.slot, r, bare, fabricsFor(fabricGuide, fam))[0] : null;
          return fabric ? `${fabric} ${bare}` : fam ? r : bare;
        };
        const scoreOf = (g: string) => {
          const t = traitsOf(piece.slot, asWorn(g));
          const clothing = /^(Top|Bottom|Main piece|Layer)$/.test(piece.slot);
          let s = guideScore(guides, g) * 0.8;
          if (clothing) s += axisFit(t, silhouette.targets) * 2.5 - (breaksLimit(t, silhouette.hardLimits) ? 1.5 : 0);
          s += axisFit(t, sp.finish.targets) * (clothing ? 1.5 : 2.5);
          s += [...t.vibes].filter((v) => sp.finish.vibes.includes(v)).length * 0.25;
          // The occasion's formality band: outside it costs, more the further out
          const out = t.formality < formalityLow ? formalityLow - t.formality : t.formality > formalityHigh ? t.formality - formalityHigh : 0;
          s -= out * (clothing || piece.slot === 'Shoes' ? 1 : 0.4);
          // Formality close to what's already chosen: no pointed mules under a graphic tee
          if (chosenFormality !== null) s -= Math.max(0, Math.abs(t.formality - chosenFormality) - 0.6) * (piece.slot === 'Shoes' ? 1.2 : 0.8);
          // The look's fabric season: a summer-light piece in a winter look (or back) costs
          if (t.warmth * lookWarmth < -0.5) s -= 0.8;
          // Look-alike families (straw bags, western boots) read as one piece in a photo, whatever
          // each is called; after one is shown, the next few looks prefer something else
          if (shownLately(piece.slot, g, recent.garments)) s -= 2;
          return s - staleness(g);
        };
        const scored = pool.map((g) => ({ g, n: scoreOf(g) }));
        const best = Math.max(...scored.map((s) => s.n));
        pool = scored.filter((s) => s.n >= best - 1.2).map((s) => s.g);
      }
      // Among what's left, never-shown pieces first, then the one shown longest ago
      const oldest = Math.max(...pool.map(age));
      const option = like ? like.toLowerCase() : pick(rng, pool.filter((g) => age(g) === oldest || age(g) === Infinity));
      let garment = option;

      // Jeans suit every type; Kibbe decides the cut and the denim (weight, stretch, hand).
      // Every word added below is checked against the user's dislikes, so a disliked word
      // ("cropped", "mini", "denim") can't come back in through cut, length or fabric.
      // Cohesion with the pieces already chosen also covers words added below: a jean cut
      // ("barrel-leg") or a Kibbe fabric ("velvet") can't create a second loose or statement piece
      const chosenSoFar = items.map((i) => ({ slot: i.slot, text: [i.fabric, ...i.cut, i.label].filter(Boolean).join(' ') }));
      const fits = (text: string) => liked || fitsTheLook(piece.slot, text, chosenSoFar, style?.id);
      // The aesthetic's silhouette wins over Kibbe: a jean cut, recut or fabric never takes the piece
      // further outside it (a streetwear baggy jean doesn't become a cropped skinny flare)
      const inStyle = (from: string, to: string) => !pushesPast(style?.silhouette, traitsOf(piece.slot, from), traitsOf(piece.slot, to));
      const isJeans = !liked && !!jeansSpec && JEANS.test(garment);
      const jeanCuts = (jeansSpec?.cuts.filter(allowedWord) ?? []).filter((c) => inStyle(garment, `${c} jeans`));
      const fittingCuts = jeanCuts.filter((c) => fits(`${c} jeans`));
      const recutJeans = isJeans && jeanCuts.length > 0;
      if (recutJeans) garment = `${pick(rng, fittingCuts.length ? fittingCuts : jeanCuts)} jeans`;
      // Built-in hem words ("midi skirt") follow the Body Matrix length
      if (bodyMatrix && !liked) garment = retuneLength(bodyMatrix, piece.slot, garment, pickFn, allowedWord);
      // Kibbe recut: a piece past the primary type's silhouette limits keeps its identity and gets
      // the type's cut ("oversized band tee" → "fitted band tee" for a Romantic, "maxi" → "midi"
      // for a Gamine) instead of being removed from the look. Jeans whose Kibbe cuts all fall
      // outside the aesthetic keep their own cut and are recut like any piece.
      if (!liked && !recutJeans) {
        const recut = recutFor(piece.slot, garment, silhouette.hardLimits, style?.silhouette);
        if (recut && allowedWord(recut)) garment = recut;
      }

      // Kibbe owns fabric: a generic fabric word in the formula ("silk blouse") yields to the
      // user's Kibbe fabric. Liked garments, structural materials (denim, leather) and slip
      // pieces (whose satin is the point) are kept. A seasonal word stays when none of the type's
      // fabrics keep its season (see sameSeason): a Soft Natural's linen shirt jacket stays linen.
      const named = garment;
      if (fabricGuide && !liked && !SLIP.test(garment)) garment = garment.replace(KIBBE_OVERRIDABLE, '').trim();
      const family = fabricGuide && !liked && !NAMES_FABRIC.test(garment) ? fabricFamily(piece.slot, garment) : null;
      // Fabric is checked together with the garment name, so a phrase dislike like "silk
      // blouse" also rules out a silk fabric on a plain "blouse"
      const fabricOptions = (recutJeans && jeansSpec ? jeansSpec.denim : family && fabricGuide ? sameSeason(piece.slot, named, garment, fabricsFor(fabricGuide, family)) : []).filter(
        (f) => allowedWord(f) && allowedWord(`${f} ${garment}`),
      );
      if (family && !fabricOptions.length) garment = named;
      // Prefer a fabric that doesn't add a second statement (velvet blazer over a velvet dress) and
      // that suits the look's season (no linen trousers under a brushed wool cardigan)
      const calmFabrics = fabricOptions.filter((f) => fits(`${f} ${garment}`));
      const inSeason = (fs: string[]) => fs.filter((f) => traitsOf(piece.slot, `${f} ${garment}`).warmth * lookWarmth >= -0.3);
      // ...and that keeps the aesthetic's silhouette (no fluid viscose on old money's tailored trousers)
      const styled = (fs: string[]) => (fs.some((f) => inStyle(garment, `${f} ${garment}`)) ? fs.filter((f) => inStyle(garment, `${f} ${garment}`)) : fs);
      const fabricChoices = [inSeason(styled(calmFabrics)), styled(calmFabrics), inSeason(styled(fabricOptions)), styled(fabricOptions)].find((fs) => fs.length) ?? [];
      const fabric = fabricChoices.length ? pick(rng, fabricChoices) : null;

      // Shoes and bags take their leather colors whatever role the recipe gave them (the same color
      // or two that pair); only pieces that are actually metallic (metallic sandals) keep the metal tone.
      // Sneakers, canvas shoes and canvas or nylon bags aren't leather: see canvasColor.
      const metallic = /\b(metallic|sequin|beaded|chain)\b/i.test(garment);
      const role = /^(Shoes|Bag)$/.test(piece.slot) && piece.role !== 'none' ? (metallic ? 'metal' : 'leather') : piece.role;
      const nonLeather = (piece.slot === 'Shoes' && NON_LEATHER_SHOE.test(garment)) || (piece.slot === 'Bag' && NON_LEATHER_BAG.test(garment));
      // Self-colored pieces (straw tote, striped tee, sunglasses) keep their name as is; they
      // still get a display swatch for the card, flagged so the prompt adds no color word
      const ownColor = role === 'none' || SELF_COLORED.test(garment);
      const color: Swatch =
        ownColor
          ? ownSwatch(garment, plan.metal)
          : DENIM.test(garment)
            ? wash
            : nonLeather
              ? canvasColor(plan.base, items.map((i) => i.color))
              : role === 'leather' || LEATHERY.test(garment)
                ? leatherFor(piece.slot)
                : plan[role];

      const influences: string[] = [];
      if (style) influences.push(`Aesthetic: ${style.label}`);
      if (kibbe.length) influences.push(`Kibbe: ${kibbe.map((k) => k.label).join(', ')}`);
      if (essences.length) influences.push(`Essence: ${essences.map((e) => e.label).join(', ')}`);
      // Concrete Body Matrix details for this garment; liked garments keep the user's wording
      let cut = bodyMatrix && !liked ? matrixDetails(bodyMatrix, piece.slot, garment, pickFn, allowedWord) : [];
      let sleeve = bodyMatrix && !liked ? matrixSleeve(bodyMatrix, piece.slot, garment, pickFn, underLayer && /^(Top|Main piece)$/.test(piece.slot), allowedWord) : null;
      // A phrase dislike can be assembled from separate words ("midi" from Body Matrix + "knit
      // dress" = "midi dress"). Check the whole description; if it matches, drop the added
      // details one at a time until it doesn't.
      const whole = () => [fabric, ...cut, garment, sleeve].filter(Boolean).join(' ');
      if (!liked && !allowedWord(whole())) {
        sleeve = null;
        if (!allowedWord(whole())) cut = cut.filter((c) => allowedWord([c, garment].join(' ')) && allowedWord([garment, c].join(' ')));
        if (!allowedWord(whole())) cut = [];
        // The garment name itself: retuned hem words ("midi") come back out
        if (!allowedWord(whole()) && bodyMatrix) garment = garment.replace(/\b(mini|midi|maxi|knee-length|tea-length|ankle-length|wide-leg|cropped|longline|hip-length|waist-length)\s+/gi, '').trim();
      }
      // Balance: Body Matrix details ("wide-leg", "boxy") that would make a second loose piece are
      // dropped, so a wide frame still gets its wide neckline but not baggy-on-baggy
      if (!liked && !fits(whole())) {
        cut = cut.filter((c) => fits([fabric, c, garment].filter(Boolean).join(' ')));
        if (sleeve && !fits([fabric, ...cut, garment, sleeve].filter(Boolean).join(' '))) sleeve = null;
      }
      if (sleeve) cut.push(`with ${sleeve}`);
      if (cut.length && bodyMatrix) influences.push(`Body Matrix: ${bodyMatrix.label}`);
      if (!ownColor && season) influences.push(`Color: ${seasons.map((s) => s.label).join(' + ')}`);

      const query = [...lookMods, ownColor ? ownColorWord(garment, color) : color.name.toLowerCase(), fabric, ...cut.filter((c) => !c.startsWith('with ')), garment, sleeve ? `with ${sleeve}` : null, 'women']
        .filter((w) => w && !violatesDislikes(w, banned))
        .join(' ');

      items.push({
        slot: piece.slot,
        label: garment,
        option,
        query,
        color,
        ownColor,
        fabric,
        cut,
        influences,
        liked,
      });
    }

    // Every look should read as its aesthetic at a glance: two signature pieces, at least one of
    // them clothing (not only boots or a bag), with the rest kept plain so it never turns into a
    // costume. Picks above are random within each slot, so a Grunge recipe can roll a cardigan,
    // satin skirt, loafers and a belt bag with nothing grunge in it; the shortfall is made up by
    // swapping plain pieces for signature options from the same recipe that fit the rest of the
    // look. Statement and print limits still apply, so some looks stop at one.
    if (style?.prefer) {
      const signature = style.prefer;
      const text = (i: ItemSpec) => [i.fabric, ...i.cut, i.label].filter(Boolean).join(' ');
      const isSignature = (i: ItemSpec) => signature.test(text(i));
      const CLOTHING = ['Top', 'Main piece', 'Bottom', 'Layer'];
      // Swap the first plain piece in `slots` (in order) for a signature option; false if none fits.
      // Each slot is swapped at most once, so the loop below always ends.
      const swapped = new Set<string>();
      const swapIn = (slots: string[]): boolean => {
        for (const slot of slots) {
          if (swapped.has(slot)) continue;
          const idx = items.findIndex((i) => i.slot === slot && !i.liked && !isSignature(i));
          const piece = formula.pieces.find((p) => p.slot === slot);
          if (idx < 0 || !piece) continue;
          const others = items.filter((_, j) => j !== idx).map((i) => ({ slot: i.slot, text: text(i) }));
          const othersDenim = items.some((i, j) => j !== idx && CLOTHING.includes(i.slot) && DENIM_LOOK.test(i.label));
          // The new piece must fit the look, and every other piece must still fit around it
          // (a satin dress swapped in next to trainers that were chosen for a jersey dress)
          const stillFits = (o: string) => {
            const look = items.map((it, j) => ({ slot: it.slot, text: j === idx ? o : text(it) }));
            return look.every((c, j) => j === idx || fitsTheLook(c.slot, c.text, look.filter((_, k) => k !== j), style.id));
          };
          // A recut can drop the signature word ("ruffle midi dress" → "midi dress" for a Dramatic),
          // so only options still signature after the recut count, and each slot is swapped once
          const recutOf = (o: string) => {
            const r = recutFor(slot, o, silhouette.hardLimits, style.silhouette);
            return r && allowedWord(r) ? r : o;
          };
          // A long-sleeve dress never ends up under a blazer, coat or jacket (split sleeves in the photo)
          const sleeveClash = (o: string) =>
            (slot === 'Main piece' && LONG_SLEEVE_DRESS.test(o) && items.some((i) => i.slot === 'Layer' && TAILORED_LAYER.test(i.label))) ||
            (slot === 'Layer' && TAILORED_LAYER.test(o) && items.some((i) => i.slot === 'Main piece' && LONG_SLEEVE_DRESS.test(i.label)));
          const fitting = piece.options.filter(
            (o) => signature.test(recutOf(o)) && garmentOk(o) && !(othersDenim && CLOTHING.includes(slot) && DENIM_LOOK.test(o)) && !sleeveClash(o) && fitsTheLook(slot, o, others, style.id) && stillFits(o),
          );
          if (!fitting.length) continue;
          // Random among the fitting options (unseen ones first), so one piece isn't pinned into every look
          const fresh = fitting.filter((o) => !recent.garments.includes(o) && !shownLately(slot, o, recent.garments));
          const picked = pick(rng, fresh.length ? fresh : fitting);
          const label = recutOf(picked);
          // The new piece takes its recipe piece's color role, as when the slot was first filled (a
          // jeans-to-trousers swap must not keep the wash); fabric and cut are dropped since they were
          // chosen for a different garment, and a self-colored name loses the palette color. Shoes and
          // bags keep their slot color (leather, or white/black for sneakers and canvas).
          const ownColor = SELF_COLORED.test(label);
          const footwear = /^(Shoes|Bag)$/.test(slot);
          const nonLeather = (slot === 'Shoes' && NON_LEATHER_SHOE.test(label)) || (slot === 'Bag' && NON_LEATHER_BAG.test(label));
          const color = ownColor
            ? ownSwatch(label, plan.metal)
            : DENIM.test(label)
              ? wash
              : footwear
                ? nonLeather ? canvasColor(plan.base, items.filter((_, j) => j !== idx).map((i) => i.color)) : leatherFor(slot)
                : LEATHERY.test(label) ? plan.leather
                  : piece.role === 'base' || piece.role === 'second' || piece.role === 'accent' ? plan[piece.role] : items[idx].color;
          items[idx] = {
            ...items[idx],
            label,
            option: picked,
            fabric: null,
            cut: [],
            ownColor,
            color,
            query: [...lookMods, ownColor ? ownColorWord(label, color) : color.name.toLowerCase(), label, 'women'].filter((w) => w && !violatesDislikes(w, banned)).join(' '),
          };
          swapped.add(slot);
          return true;
        }
        return false;
      };
      // A clothing signature first (it defines the look), then up to two in total from any slot
      if (!items.some((i) => CLOTHING.includes(i.slot) && isSignature(i))) swapIn(CLOTHING);
      while (items.filter(isSignature).length < 2 && swapIn([...CLOTHING, 'Shoes', 'Bag']));
    }

    // A signature swap can turn a skirt into jeans; tights chosen for the skirt then come off. So do
    // tights or socks left under open-toe shoes (a liked or fallback sandal the slot filter let through)
    const legIdx = items.findIndex((i) => i.slot === 'Legwear' && !i.liked);
    const lookSoFar = items.map((i) => ({ slot: i.slot, text: [i.fabric, ...i.cut, i.label].filter(Boolean).join(' ') }));
    if (legIdx >= 0 && (!legsShow(items, items[legIdx].label) || legwearClash(lookSoFar, style?.id))) items.splice(legIdx, 1);

    // A belt sits at the waistband. With a top, the top must be tucked in (an untucked shirt
    // would put the belt over it); a belt over a sweater, cardigan or tunic is dropped.
    const beltIdx = items.findIndex((i) => /^(Accessory)$/.test(i.slot) && /\bbelt\b/i.test(i.label) && !/\bbelt bag\b/i.test(i.label));
    if (beltIdx >= 0) {
      const top = items.find((i) => i.slot === 'Top');
      const bottom = items.find((i) => i.slot === 'Bottom');
      const tuckable = top && /\b(shirt|blouse|tee|t-shirt|tank|camisole|cami|bodysuit|shell|top|polo|turtleneck)\b/i.test(top.label) && !/\b(sweater|cardigan|sweatshirt|hoodie|tunic|vest|pullover|oversized)\b/i.test(top.label);
      if (top && bottom && tuckable) {
        // Spell the tuck out: the image model needs to see the waistband the belt goes on
        const length = /^(cropped|tucked-in|half-tucked|hip-length|untucked hip-length|longline|waist-length)$/i;
        top.cut = [...top.cut.filter((c) => !length.test(c)), 'tucked-in'];
        items[beltIdx].label = `${items[beltIdx].label} worn at the waist of the ${bottom.option}`;
      } else if (top) {
        items.splice(beltIdx, 1);
      }
    }

    // A printed tee over a satin slip skirt is a classic high-low pairing, but only tucked in:
    // left hanging, the tee covers the waist and the skirt's drape, and the look reads sloppy
    const slipSkirt = items.find((i) => i.slot === 'Bottom' && /\bslip skirt\b/i.test(i.label));
    const printedTee = items.find((i) => i.slot === 'Top' && /\b(band|graphic) tee\b/i.test(i.label));
    if (slipSkirt && printedTee) {
      const length = /^(cropped|tucked-in|half-tucked|hip-length|untucked hip-length|longline|waist-length)$/i;
      printedTee.cut = [...printedTee.cut.filter((c) => !length.test(c)), 'tucked-in'];
    }

    // Pieces of a set (velour hoodie and track pants, a suit's blazer and trousers, a matching knit
    // set) share one color: the later piece takes the earlier one's. A self-colored piece keeps its
    // own color, so then the other piece takes it; a pattern swatch can't be matched, so the pair
    // stays as is. Done before scoring, so the color count and pair math see the result.
    for (const [a, b] of setPairs(items.map((i) => ({ slot: i.slot, text: [i.fabric, ...i.cut, i.label].filter(Boolean).join(' ') })))) {
      const [from, to] = items[b].ownColor && !items[a].ownColor ? [items[b], items[a]] : [items[a], items[b]];
      if (to.ownColor || to.liked || PATTERN_COLORS.test(from.color.name) || from.color.name === to.color.name) continue;
      to.query = to.query.replace(to.color.name.toLowerCase(), from.color.name.toLowerCase());
      to.color = from.color;
    }

    return { formula, plan, items, score: scoreLook(items) };
    };

    // The whole look, scored as a unit: the type fit of every piece, how close the pieces sit in
    // formality and season, the occasion's band, the aesthetic's signature pieces, and color harmony
    // between the clothes. Shoes and bag are judged against the clothes' average formality.
    const scoreLook = (items: ItemSpec[]): number => {
      const pieces = items.map((i) => ({ slot: i.slot, t: traitsOf(i.slot, [i.fabric, ...i.cut, i.label].filter(Boolean).join(' ')), item: i }));
      const clothes = pieces.filter((p) => /^(Top|Bottom|Main piece|Layer)$/.test(p.slot));
      if (!clothes.length) return -Infinity;
      const avg = clothes.reduce((s, p) => s + p.t.formality, 0) / clothes.length;
      let s = 0;
      // Kibbe silhouette, scaled and capped so it can't swamp the cohesion terms below (see KIBBE_AXIS)
      s += Math.max(-KIBBE_CAP, clothes.reduce((k, p) => k + axisFit(p.t, silhouette.targets) * KIBBE_AXIS - (breaksLimit(p.t, silhouette.hardLimits) ? KIBBE_LIMIT : 0), 0));
      // The aesthetic's basic silhouette: each limit needs at least one clothing piece inside it
      s -= missingSilhouette(style?.silhouette, clothes.map((p) => p.t)).length * 2.5;
      for (const p of pieces) s += axisFit(p.t, sp.finish.targets) * 1.5 + [...p.t.vibes].filter((v) => sp.finish.vibes.includes(v)).length * 0.15;
      // Formality: spread among clothes and shoes, the occasion band, accessories near the clothes
      const forms = pieces.filter((p) => /^(Top|Bottom|Main piece|Layer|Shoes)$/.test(p.slot)).map((p) => p.t.formality);
      s -= Math.max(0, Math.max(...forms) - Math.min(...forms) - 1) * 1.5;
      s -= Math.max(0, formalityLow - avg, avg - formalityHigh) * 2;
      for (const p of pieces.filter((x) => /^(Shoes|Bag)$/.test(x.slot))) s -= Math.max(0, Math.abs(p.t.formality - avg) - 1) * 1.2;
      // Shoes match the clothes' vibe, not only their average formality: pointed mules or pumps
      // with cargo pants or a hoodie read wrong even when a satin piece lifts the average
      const shoes = pieces.find((p) => p.slot === 'Shoes');
      if (shoes) {
        const sportyClothes = clothes.some((p) => p.t.vibes.has('sporty') || /\b(cargo|track|joggers|sweatpants|hoodie|sweatshirt|baggy jeans)\b/i.test(p.item.label));
        const polishedShoes = shoes.t.vibes.has('polished') && shoes.t.formality >= 3.3;
        const sportyShoes = shoes.t.vibes.has('sporty');
        const dressyClothes = clothes.some((p) => p.t.formality >= 4);
        if ((sportyClothes && polishedShoes) || (dressyClothes && sportyShoes)) s -= 2;
      }
      // Season: a summer-light piece next to a winter-warm one
      if (clothes.some((p) => p.t.warmth <= -0.6) && clothes.some((p) => p.t.warmth >= 0.6)) s -= 2;
      // Aesthetic: signature pieces make the look read as its aesthetic; two is the sweet spot
      if (style?.prefer) {
        const sig = items.filter((i) => style.prefer?.test([i.fabric, ...i.cut, i.label].filter(Boolean).join(' '))).length;
        s += Math.min(sig, 2) * 1.2 - (items.some((i) => /^(Top|Bottom|Main piece|Layer)$/.test(i.slot) && style.prefer?.test(i.label)) ? 0 : 1);
      }
      // Color: the clothes' palette colors should sit well side by side
      const colors = dedupe(items.filter((i) => !i.ownColor && /^(Top|Bottom|Main piece|Layer)$/.test(i.slot)).map((i) => i.color), (c) => c.hex);
      for (let a = 0; a < colors.length; a++) for (let b = a + 1; b < colors.length; b++) s += Math.min(0, pairScore(colors[a], colors[b])) * 0.3;
      // Navy shoes, bag or legwear under all-light clothes that carry a color (light tan top, butter
      // yellow skirt, navy boots and bag) is a heavy third color: the look reads busy rather than airy.
      // A season accent carries a color even when it's muted below isChromatic (Soft Summer's mauve
      // has 0.15 saturation): mauve top, greige skirt, soft navy tights, sandals and bag slipped by.
      const leatherNavy = items.some((i) => /^(Shoes|Bag|Legwear)$/.test(i.slot) && NAVY.test(i.color.name));
      const carriesColor = colors.some((c) => isChromatic(c) || accents.some((a) => a.hex === c.hex));
      if (leatherNavy && carriesColor && colors.every((c) => hsl(c.hex).l >= 0.5)) s -= 4;
      // At most four colors in the whole look, shoes, bag, legwear and accessories included. Metal
      // jewelry doesn't count, a denim wash is one color, and a print whose swatch only names the
      // pattern (band tee, stripes, flannel) is skipped. Each extra color costs more than the final
      // pick's 0.75 band, so a five-color look loses to an otherwise equal four-color one.
      const visible = items.filter((i) => !(i.slot === 'Accessory' && /^(Gold|Silver)$/.test(i.color.name)) && !PATTERN_COLORS.test(i.color.name));
      s -= Math.max(0, new Set(visible.map((i) => i.color.name.toLowerCase())).size - MAX_COLORS) * 2;
      // Hard cohesion rules that the slot filters fall back past when nothing fits: shoes in the
      // clothes' weather and at most two loud pieces. Large enough that any clean candidate wins.
      const chosen = items.map((i) => ({ slot: i.slot, text: [i.fabric, ...i.cut, i.label].filter(Boolean).join(' ') }));
      const shoeItem = chosen.find((c) => c.slot === 'Shoes');
      if (shoeItem && shoeSeasonClash(shoeItem.text, chosen, style?.id)) s -= 6;
      s -= Math.max(0, chosen.filter((c) => isLoud(c.slot, c.text)).length - MAX_LOUD) * 6;
      // Shape balance between the halves (see shapeIssues): full on full, skin-tight on skin-tight
      // outside Y2K and feminine, a cropped top over low-rise, long over long with no waist. Taste,
      // not a hard rule, but each costs more than the 0.75 band so a balanced look wins a near-tie.
      const shape = shapeIssues(chosen, style?.id);
      s -= (shape.volumeBoth ? 2.5 : 0) + (shape.tightBoth ? 1 : 0) + (shape.croppedLowRise ? 2 : 0) + (shape.longOverLong ? 1.5 : 0);
      // Pieces from one world (see vibeIssues): a strong opposite pair is a hard rule the slot filter
      // can fall back past, so it costs like one; a soft pair is taste; a shoe, bag or accessory in a
      // vibe the aesthetic avoids (a casual crossbody in an old-money look at work) costs a little less.
      const vibe = vibeIssues(chosen, style?.id, occasion.id);
      s -= vibe.strong.length * 6 + vibe.soft.length * 1.5 + vibe.avoided * 1.2;
      // Freshness: each piece costs more the more recently it was shown (same scale as the slot
      // pick). Recipes rotate separately: formulaPool skips the last one and tries unused ones first.
      s -= items.reduce((sum, i) => {
        const at = recent.garments.lastIndexOf(i.option);
        return sum + (at < 0 ? 0 : Math.max(0, 1.6 - (recent.garments.length - at) * 0.12));
      }, 0) * 0.8;
      return s;
    };

    // Build the candidates (recipes take turns, so every recipe in the pool gets tried), keep the
    // top tier and pick one at random from it, so the best looks win but Generate still varies
    const built = Array.from({ length: CANDIDATES }, (_, i) => buildCandidate(recipes[i % recipes.length]));
    const best = Math.max(...built.map((c) => c.score));
    const { formula, plan, items } = pick(rng, built.filter((c) => c.score >= best - 0.75));

    // Palette swatches = the planned colors actually worn, in outfit order
    const palette = dedupe(
      items.filter((i) => !i.ownColor).map((i) => i.color),
      (c) => c.hex,
    );

    const outfit: Outfit = {
      id: `outfit-${seed}-${n}`,
      formulaId: formula.id,
      accent: plan.accent !== plan.second ? plan.accent.name : null,
      occasion: occasion.id,
      // Named by its anchor pieces ("Silk blouse & midi skirt") so consecutive looks read as different
      name: lookName(items),
      description: [
        style ? `Aesthetic: ${style.label}` : null,
        kibbe.length ? `Kibbe: ${kibbe.map((k) => k.label).join(' + ')}` : null,
        essences.length ? `Essence: ${essences.map((e) => e.label).join(' + ')}` : null,
        bodyMatrix ? `Body Matrix: ${bodyMatrix.label}` : null,
        seasons.length ? `Color: ${seasons.map((s) => s.label).join(' + ')}` : null,
      ]
        .filter(Boolean)
        .join(' · '),
      palette,
      items,
      style: style?.id ?? null,
      kibbe: kibbe[0]?.id ?? null,
      notes: [...(style?.note ? [`${style.label}: ${style.note}`] : []), ...baseNotes],
      dislikes: [...profile.dislikes],
    };
    outfits.push(outfit);
    recent = remember(recent, outfit);
  }

  return { outfits };
}
