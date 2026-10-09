import type { ItemSpec, Outfit, Profile, StyleOption, Swatch } from './types.js';
import { BUTTON_FRONT, BUTTON_LAYER, clashesWith, matrixDetails, matrixSleeve, retuneLength, VOLUME_SLEEVE } from './bodyMatrix.js';
import { dislikePatterns, violatesDislikes } from './dislikes.js';
import { fitsTheLook } from './cohesion.js';
import { BODY_MATRIX_ENABLED, BODY_MATRIX_TYPES, ESSENCES, KIBBE, OCCASIONS, SEASONS, STYLES, type FabricSet } from './styleData.js';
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
 * straw-colored). Shown on the card only; the image prompt keeps the name without a color word,
 * since "striped" or "graphic" already says what the piece looks like. First match wins. */
const SELF_SWATCHES: [RegExp, Swatch][] = [
  [/\bblack\b/i, { name: 'Black', hex: '#1c1c1e' }],
  [/\bwhite\b/i, { name: 'White', hex: '#ffffff' }],
  [/\bcamel\b/i, { name: 'Camel', hex: '#c39a6b' }],
  [/\bsilver\b/i, { name: 'Silver', hex: '#c0c4ca' }],
  [/\bgold\b/i, { name: 'Gold', hex: '#c9a54a' }],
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
  if (/\bhat\b/i.test(garment)) return NATURAL_STRAW;
  return NATURAL;
}
const DENIM = /\b(jeans|denim)\b/i;
/** Anything that reads as denim in a look (jeans, denim jackets/skirts, chambray shirts);
 * used to stop a second denim piece joining an outfit that already has one. */
const DENIM_LOOK = /\b(jeans?|denim|chambray)\b/i;
/** Jeans only (not denim jackets/skirts): these get re-cut for the user's Kibbe type */
const JEANS = /\bjeans\b/i;
const LEATHERY = /\b(leather|suede)\b/i;
const WASHES: Swatch[] = [
  { name: 'Light-Wash', hex: '#a9bfd6' },
  { name: 'Mid-Wash', hex: '#5a7a9e' },
  { name: 'Dark-Wash', hex: '#2c3e5c' },
  { name: 'Black', hex: '#1f1f22' },
];

/** Every color name the engine can give a piece: season palettes, defaults, leather fallbacks,
 * metals, washes and self-colored swatches. The image endpoint accepts only these. */
export const ENGINE_COLORS: ReadonlySet<string> = new Set(
  [
    ...SEASONS.flatMap((s) => [...s.neutrals, ...s.accents, s.leather]),
    ...DEFAULT_NEUTRALS,
    ...DEFAULT_ACCENTS,
    ...LEATHER_FALLBACKS,
    GOLD,
    SILVER,
    ...SELF_SWATCHES.map(([, s]) => s),
    TORTOISESHELL,
    NATURAL_STRAW,
    NATURAL,
    ...WASHES,
  ].map((c) => c.name.toLowerCase()),
);

/* Generic fabric words in formula garments; stripped when a Kibbe type supplies the fabric */
const KIBBE_OVERRIDABLE = /\b(silk|satin|linen|wool|merino|cashmere|velvet|chiffon|fine-knit)\s+/gi;

/* A slip skirt or dress is defined by its sheen: in twill or ponte it's just a plain skirt, so
 * slip pieces keep their own fabric ("satin slip skirt") and Kibbe fabric is never applied */
const SLIP = /\bslip\b/i;

/* Garment names whose material is structural (denim, leather, knitwear, athletic): Kibbe fabric is not applied */
const NAMES_FABRIC = /\b(denim|jeans|leather|suede|knit|cable-knit|canvas|straw|woven|lace|flannel|cotton|corduroy|puffer|fleece|track|leggings|joggers|sweatpants|biker|cargo|chinos|sweatshirt|hoodie|windbreaker|graphic|band|metallic|beaded|sequin|velvet|tweed|plaid|gingham|rugby|polo|varsity|vest|pullover|quarter-zip|half-zip|slip|mesh|fishnet|thermal|pajama|parachute|faux fur|t-shirt)\b/i;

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
  /** aesthetic id each recent look focused on, most recent last */
  styles: string[];
}

export const EMPTY_HISTORY: History = { formulas: [], garments: [], accents: [], styles: [] };
const HISTORY_LIMIT = { formulas: 4, garments: 40, accents: 3, styles: 12 };

/** Append a generated look to history, trimming each list to its limit. */
export function remember(history: History, outfit: Outfit): History {
  const keep = <T,>(xs: T[], n: number) => xs.slice(-n);
  return {
    formulas: keep([...history.formulas, outfit.formulaId], HISTORY_LIMIT.formulas),
    garments: keep([...history.garments, ...outfit.items.map((i) => i.option)], HISTORY_LIMIT.garments),
    accents: keep([...history.accents, ...(outfit.accent ? [outfit.accent] : [])], HISTORY_LIMIT.accents),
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

/** Garment allowed by the user's dislikes and their Kibbe type's avoid list. */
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

/** How well a formula can satisfy the guides: the best option per piece (what the garment
 * scorer will end up picking), summed over pieces. */
function formulaScore(f: Formula, guides: Guide[], ok: GarmentOk): number {
  return f.pieces.reduce((sum, p) => {
    const opts = p.options.filter(ok);
    return opts.length ? sum + Math.max(...opts.map((g) => guideScore(guides, g))) : sum;
  }, 0);
}

/** Formula tagged with the look's focused aesthetic (any formula when none is picked) that
 * best fits the user's Kibbe/essence rules, preferring ones absent from recent history. */
function chooseFormula(rng: () => number, formulas: Formula[], styleId: string | null, recent: string[], ok: GarmentOk, guides: Guide[]): Formula {
  const workable = formulas.filter((f) => formulaWorks(f, ok));
  const base = workable.length ? workable : formulas;
  const tagged = styleId ? base.filter((f) => f.styles.includes(styleId)) : base;
  let usable = tagged.length ? tagged : base;
  // Keep the top tier (within 1 point of the best fit) so variety and rotation survive.
  // The aesthetic itself doesn't re-rank here: its formulas are already hand-tagged for it.
  if (guides.length && usable.length > 1) {
    const scored = usable.map((f) => ({ f, n: formulaScore(f, guides, ok) }));
    const best = Math.max(...scored.map((s) => s.n));
    usable = scored.filter((s) => s.n >= best - 1).map((s) => s.f);
  }
  // Never the immediately previous formula when there is any alternative
  const notLast = usable.length > 1 ? usable.filter((f) => f.id !== recent[recent.length - 1]) : usable;
  return pick(rng, fresh(notLast, (f) => recent.includes(f.id)));
}

interface ColorPlan {
  base: Swatch;
  second: Swatch;
  accent: Swatch;
  leather: Swatch;
  metal: Swatch;
}

function hsl(hex: string): { h: number; s: number; l: number } {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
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

/** A color with real hue (not a near-gray, near-black or near-white). */
function isChromatic(c: Swatch): boolean {
  const { s, l } = hsl(c.hex);
  return s > 0.22 && l > 0.12 && l < 0.92;
}

/**
 * How well two colors sit side by side in one outfit; higher is better, negative is a clash.
 * Rules a stylist would use:
 * - Clear light/dark contrast reads intentional; near-identical lightness in two different
 *   colors (greige next to mushroom) reads muddy.
 * - Two real colors either harmonize (within ~20° of hue, or complementary 140°+) or look like a
 *   near-miss (20–65° apart, e.g. coral next to camel).
 * - Two very dark colors together (navy + black, emerald + navy) disappear into each other.
 */
function pairScore(a: Swatch, b: Swatch): number {
  if (a.hex === b.hex) return 0;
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

function isClassicPair(a: Swatch, b: Swatch): boolean {
  return CLASSIC_PAIRS.some(([x, y]) => (x.test(a.name) && y.test(b.name)) || (x.test(b.name) && y.test(a.name)));
}

/**
 * One neutral base, a second neutral that pairs well with it, an accent that suits both, and
 * matched leather + metal. Candidates are scored with `pairScore`; the top tier is sampled so
 * consecutive looks still vary.
 */
function planColors(
  rng: () => number,
  neutrals: Swatch[],
  accents: Swatch[],
  leather: Swatch,
  metal: Swatch,
  minimalist: boolean,
  recentAccents: string[],
): ColorPlan {
  // Keep the base off the leather color so shoes/bag don't melt into the clothes
  const ns = neutrals.filter((c) => c.hex !== leather.hex);
  const pool = ns.length >= 2 ? ns : neutrals;
  const neutralPairs = pool.flatMap((a, i) =>
    pool.slice(i + 1).map((b) => ({ a, b, n: pairScore(a, b) + (isClassicPair(a, b) ? 2 : 0) + pairScore(a, leather) * 0.25 + pairScore(b, leather) * 0.25 })),
  );
  const bestPair = Math.max(...neutralPairs.map((p) => p.n));
  const chosen = neutralPairs.length ? pick(rng, neutralPairs.filter((p) => p.n >= bestPair - 1)) : { a: pool[0], b: pool[0] };
  // Either neutral can be the base (the larger piece)
  const [base, second] = rng() < 0.5 ? [chosen.a, chosen.b] : [chosen.b, chosen.a];

  if (minimalist || !accents.length) return { base, second, accent: second, leather, metal };
  // Accent must sit well next to both neutrals; rotate away from recently used accents
  const scored = accents.map((c) => ({ c, n: Math.min(pairScore(c, base), pairScore(c, second)) }));
  const okAccents = scored.filter((s) => s.n >= 0).map((s) => s.c);
  const bestAccent = Math.max(...scored.map((s) => s.n));
  const candidates = okAccents.length ? okAccents : scored.filter((s) => s.n === bestAccent).map((s) => s.c);
  const accent = pick(rng, fresh(candidates, (a) => recentAccents.includes(a.name)));
  return { base, second, accent, leather, metal };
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
  // Shoes/bags take one fixed leather color per season; if its name is disliked, use the
  // allowed leather-friendly color closest in lightness (from the defaults or the season)
  const seasonLeather = season ? season.leather : DEFAULT_LEATHER;
  const leatherAlternatives = [...LEATHER_FALLBACKS, ...seasonNeutrals]
    .filter((c) => allowedWord(c.name));
  const leather = allowedWord(seasonLeather.name) || !leatherAlternatives.length
    ? seasonLeather
    : leatherAlternatives.reduce((best, c) =>
        Math.abs(hsl(c.hex).l - hsl(seasonLeather.hex).l) < Math.abs(hsl(best.hex).l - hsl(seasonLeather.hex).l) ? c : best,
      );
  const metals = [season?.metal === 'silver' ? SILVER : GOLD, season?.metal === 'silver' ? GOLD : SILVER].filter((c) => allowedWord(c.name));
  const metal = metals[0] ?? (season?.metal === 'silver' ? SILVER : GOLD);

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

  // Styling rules from every selected system: prefer boosts a garment, avoid demotes it.
  // Demotion not hard-ban so a formula is never left with zero options.
  const typeGuides: Guide[] = [
    ...kibbe.map((k) => ({ prefer: k.fabric.preferGarments, avoid: k.fabric.avoidSuggest })),
    ...essences.map((e) => ({ prefer: e.prefer, avoid: e.avoidGarments })),
  ].filter((g) => g.prefer || g.avoid);
  const occasionGuide: Guide = { prefer: occasion.prefer, avoid: occasion.avoidGarments };

  const formulas = FORMULAS[occasion.id] ?? FORMULAS.everyday;
  const casual = CASUAL_OCCASIONS.has(occasion.id);
  const outfits: Outfit[] = [];
  let recent = history;
  // Every selected Kibbe type's avoid list applies, not just the primary one
  const kibbeAvoid = kibbe.map((k) => k.fabric.avoidGarments);
  const garmentOk: GarmentOk = (g) => !violatesDislikes(g, banned) && !kibbeAvoid.some((re) => re.test(g));

  for (let n = 0; n < count; n++) {
    // One aesthetic per look, rotating through the user's picks across Generate clicks
    const style = nextStyle(styles, recent.styles);
    const styleGuides: Guide[] = style && (style.prefer || style.avoidGarments) ? [{ prefer: style.prefer, avoid: style.avoidGarments }] : [];
    // Formula choice: the aesthetic narrows to its hand-tagged formulas, then the user's Kibbe and
    // essence rank them. Garment choice also uses the aesthetic and occasion words.
    const guides = [...styleGuides, ...typeGuides, occasionGuide].filter((g) => g.prefer || g.avoid);
    // Prefer recipes whose top/dress still has an option that suits the Body Matrix after dislikes
    // and Kibbe; a recipe where every dress is a halter or cowl would force a wrong neckline
    const matrixOk: GarmentOk = (g) => garmentOk(g) && (!bodyMatrix || !clashesWith(bodyMatrix, g));
    const fitting = formulas.filter((f) => formulaWorks(f, matrixOk));
    const formula = chooseFormula(rng, fitting.length ? fitting : formulas, style?.id ?? null, recent.formulas, garmentOk, typeGuides);
    const plan = planColors(rng, neutrals, accents, leather, metal, style?.id === 'minimalist', recent.accents);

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
    // One wash per look; with a Kibbe type, only washes that suit it, never a disliked one
    const jeansSpec = kibbeFabric?.jeans ?? null;
    const washOk = WASHES.filter((w) => allowedWord(w.name));
    const washPool = jeansSpec ? washOk.filter((w) => jeansSpec.washes.includes(w.name)) : washOk.slice(0, 3);
    const wash = pick(rng, washPool.length ? washPool : washOk.length ? washOk : WASHES);

    const items: ItemSpec[] = [];
    // A layer with real sleeves (not a vest or wrap) sits over the top/dress: what's under it
    // must have slim sleeves. Decided per look from the formula, since layers come after tops.
    const layerPiece = formula.pieces.find((p) => p.slot === 'Layer');
    const underLayer = !!layerPiece && layerPiece.options.some((g) => !/\b(vest|wrap|stole|shawl|scarf)\b/i.test(g));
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
      const options = /^(Shoes|Bag)$/.test(piece.slot) ? [...new Set([...piece.options, ...accessoryPool(piece.slot)])] : piece.options;
      // Otherwise optional pieces (layer, legwear, accessory) are dropped if nothing suits the Kibbe type
      let candidates = options.filter(garmentOk);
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
        let cohesive = pool.filter((g) => fitsTheLook(piece.slot, g, chosen));
        // Look ahead: a piece shouldn't leave a later top/bottom/dress with nothing that fits,
        // e.g. a lace camisole when every skirt option is leather, or a denim jacket when the
        // only non-denim bottom left clashes with the top (band tee + satin slip skirt)
        const later = formula.pieces.slice(formula.pieces.indexOf(piece) + 1).filter((p) => /^(Top|Bottom|Main piece)$/.test(p.slot));
        if (later.length) {
          const hasDenim = (g: string) => DENIM_LOOK.test(g) || items.some((i) => DENIM_LOOK.test(i.label));
          const leavesRoom = cohesive.filter((g) =>
            later.every((p) =>
              p.options.filter(garmentOk).some((o) => !(DENIM_LOOK.test(o) && hasDenim(g)) && fitsTheLook(p.slot, o, [...chosen, { slot: piece.slot, text: g }])),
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
            .filter((g) => fitsTheLook(piece.slot, g, chosen));
          if (wider.length) pool = wider;
        }
      }
      // Score every option against the selected systems' styling rules: a Kibbe/essence/style
      // "prefer" match ranks a garment higher, an "avoid" word demotes it. Keep everything within
      // 1 point of the best, so one keyword match can't lock a slot to the same piece every time.
      if (!liked && guides.length && pool.length > 1) {
        const enriched = (g: string) => {
          const fam = fabricFamily(piece.slot, g);
          return [
            g,
            ...(bodyMatrix ? matrixDetails(bodyMatrix, piece.slot, g, pickFn) : []),
            bodyMatrix ? matrixSleeve(bodyMatrix, piece.slot, g, pickFn, underLayer) ?? "" : "",
            fam && fabricGuide ? (fabricsFor(fabricGuide, fam)[0] ?? "") : "",
          ].join(" ");
        };
        const score = (g: string) => guideScore(guides, enriched(g));
        const scored = pool.map((g) => ({ g, n: score(g) }));
        const best = Math.max(...scored.map((s) => s.n));
        // Shoes and bags only drop clashes: their pool already comes from same-aesthetic recipes,
        // and ranking them by keyword hits pinned one item (the same tote) into every look
        const accessory = /^(Shoes|Bag)$/.test(piece.slot);
        // Never keep anything an avoid word demoted below zero when better options exist
        pool = scored
          .filter((s) => (accessory ? s.n >= 0 || s.n === best : s.n >= best - 1 && (s.n >= 0 || s.n === best)))
          .map((s) => s.g);
      }
      // Recently shown pieces are remembered by their formula name (before cut/fabric words).
      // Unseen options first; if all were seen, the one shown longest ago, so a slot cycles
      // through its options instead of landing on the same piece again.
      const unseen = pool.filter((g) => !recent.garments.includes(g));
      const leastRecent = () => {
        const age = (g: string) => recent.garments.lastIndexOf(g);
        const oldest = Math.min(...pool.map(age));
        return pool.filter((g) => age(g) === oldest);
      };
      const option = like ? like.toLowerCase() : pick(rng, unseen.length ? unseen : leastRecent());
      let garment = option;

      // Jeans suit every type; Kibbe decides the cut and the denim (weight, stretch, hand).
      // Every word added below is checked against the user's dislikes, so a disliked word
      // ("cropped", "mini", "denim") can't come back in through cut, length or fabric.
      // Cohesion with the pieces already chosen also covers words added below: a jean cut
      // ("barrel-leg") or a Kibbe fabric ("velvet") can't create a second loose or statement piece
      const chosenSoFar = items.map((i) => ({ slot: i.slot, text: [i.fabric, ...i.cut, i.label].filter(Boolean).join(' ') }));
      const fits = (text: string) => liked || fitsTheLook(piece.slot, text, chosenSoFar);
      const isJeans = !liked && !!jeansSpec && JEANS.test(garment);
      const jeanCuts = jeansSpec?.cuts.filter(allowedWord) ?? [];
      const fittingCuts = jeanCuts.filter((c) => fits(`${c} jeans`));
      if (isJeans && jeanCuts.length) garment = `${pick(rng, fittingCuts.length ? fittingCuts : jeanCuts)} jeans`;
      // Built-in hem words ("midi skirt") follow the Body Matrix length
      if (bodyMatrix && !liked) garment = retuneLength(bodyMatrix, piece.slot, garment, pickFn, allowedWord);

      // Kibbe owns fabric: a generic fabric word in the formula ("silk blouse") yields to the
      // user's Kibbe fabric. Liked garments, structural materials (denim, leather) and slip
      // pieces (whose satin is the point) are kept.
      if (fabricGuide && !liked && !SLIP.test(garment)) garment = garment.replace(KIBBE_OVERRIDABLE, '').trim();
      const family = fabricGuide && !liked && !NAMES_FABRIC.test(garment) ? fabricFamily(piece.slot, garment) : null;
      // Fabric is checked together with the garment name, so a phrase dislike like "silk
      // blouse" also rules out a silk fabric on a plain "blouse"
      const fabricOptions = (isJeans && jeansSpec ? jeansSpec.denim : family && fabricGuide ? fabricsFor(fabricGuide, family) : []).filter(
        (f) => allowedWord(f) && allowedWord(`${f} ${garment}`),
      );
      // Prefer a fabric that doesn't add a second statement (velvet blazer over a velvet dress)
      const calmFabrics = fabricOptions.filter((f) => fits(`${f} ${garment}`));
      const fabric = fabricOptions.length ? pick(rng, calmFabrics.length ? calmFabrics : fabricOptions) : null;

      // Shoes and bags take the leather color whatever role the recipe gave them, so they match
      // each other; only pieces that are actually metallic (metallic sandals) keep the metal tone
      const metallic = /\b(metallic|sequin|beaded|chain)\b/i.test(garment);
      const role = /^(Shoes|Bag)$/.test(piece.slot) && piece.role !== 'none' ? (metallic ? 'metal' : 'leather') : piece.role;
      // Self-colored pieces (straw tote, striped tee, sunglasses) keep their name as is; they
      // still get a display swatch for the card, flagged so the prompt adds no color word
      const ownColor = role === 'none' || SELF_COLORED.test(garment);
      const color: Swatch =
        ownColor
          ? ownSwatch(garment, plan.metal)
          : DENIM.test(garment)
            ? wash
            : LEATHERY.test(garment)
              ? plan.leather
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

      const query = [...lookMods, ownColor ? null : color.name.toLowerCase(), fabric, ...cut.filter((c) => !c.startsWith('with ')), garment, sleeve ? `with ${sleeve}` : null, 'women']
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
      // Swap the first plain piece in `slots` (in order) for a signature option; false if none fits
      const swapIn = (slots: string[]): boolean => {
        for (const slot of slots) {
          const idx = items.findIndex((i) => i.slot === slot && !i.liked && !isSignature(i));
          const piece = formula.pieces.find((p) => p.slot === slot);
          if (idx < 0 || !piece) continue;
          const others = items.filter((_, j) => j !== idx).map((i) => ({ slot: i.slot, text: text(i) }));
          const othersDenim = items.some((i, j) => j !== idx && CLOTHING.includes(i.slot) && DENIM_LOOK.test(i.label));
          // The new piece must fit the look, and every other piece must still fit around it
          // (a satin dress swapped in next to trainers that were chosen for a jersey dress)
          const stillFits = (o: string) => {
            const look = items.map((it, j) => ({ slot: it.slot, text: j === idx ? o : text(it) }));
            return look.every((c, j) => j === idx || fitsTheLook(c.slot, c.text, look.filter((_, k) => k !== j)));
          };
          const fitting = piece.options.filter(
            (o) => signature.test(o) && garmentOk(o) && !(othersDenim && CLOTHING.includes(slot) && DENIM_LOOK.test(o)) && fitsTheLook(slot, o, others) && stillFits(o),
          );
          if (!fitting.length) continue;
          // Random among the fitting options (unseen ones first), so one piece isn't pinned into every look
          const fresh = fitting.filter((o) => !recent.garments.includes(o));
          const option = pick(rng, fresh.length ? fresh : fitting);
          // The new piece keeps the old one's color role; its fabric and cut are dropped since
          // they were chosen for a different garment, and a self-colored name loses the palette color
          const ownColor = SELF_COLORED.test(option);
          items[idx] = {
            ...items[idx],
            label: option,
            option,
            fabric: null,
            cut: [],
            ownColor,
            color: ownColor ? ownSwatch(option, plan.metal) : DENIM.test(option) ? wash : LEATHERY.test(option) ? plan.leather : items[idx].color,
            query: [...lookMods, ownColor ? null : items[idx].color.name.toLowerCase(), option, 'women'].filter(Boolean).join(' '),
          };
          return true;
        }
        return false;
      };
      // A clothing signature first (it defines the look), then up to two in total from any slot
      if (!items.some((i) => CLOTHING.includes(i.slot) && isSignature(i))) swapIn(CLOTHING);
      while (items.filter(isSignature).length < 2 && swapIn([...CLOTHING, 'Shoes', 'Bag']));
    }

    // A signature swap can turn a skirt into jeans; tights chosen for the skirt then come off
    const legIdx = items.findIndex((i) => i.slot === 'Legwear' && !i.liked);
    if (legIdx >= 0 && !legsShow(items, items[legIdx].label)) items.splice(legIdx, 1);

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
      notes: [...(style?.note ? [`${style.label}: ${style.note}`] : []), ...baseNotes],
      dislikes: [...profile.dislikes],
    };
    outfits.push(outfit);
    recent = remember(recent, outfit);
  }

  return { outfits };
}
