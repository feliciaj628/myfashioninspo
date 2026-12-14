/* Style profile: what Kibbe and Kitchener each ask of an outfit, as targets on the garment axes in
 * garments.ts. The two systems own different axes, so they add up instead of cancelling out:
 *
 *   Kibbe (the body's lines)   → silhouette: volume, structure, line, length
 *   Essence (the face, spirit) → finish: detail scale, edge, texture, plus favored vibes
 *
 * A Romantic body with a Dramatic essence gets curved, draped shapes with sharp, bold details,
 * which is how Kitchener describes mixing the two. Targets come from each type's yin/yang balance
 * as Kibbe and Kitchener describe it (see the rules text in stylingRules.ts). */

import { traitsOf, type Axis, type GarmentTraits, type Vibe } from './garments.js';

/** A target per axis (-1..1) and how much it matters (0..1). Axes not listed don't matter. */
export type Targets = Partial<Record<Axis, { at: number; weight: number }>>;

/** A floor and/or ceiling per axis: a Kibbe type's hard limits, or an aesthetic's basic silhouette */
export type AxisLimits = Partial<Record<Axis, { min?: number; max?: number }>>;

export interface Silhouette {
  targets: Targets;
  /** silhouette traits so far from the type's lines that the piece is recut instead (see recutFor) */
  hardLimits?: AxisLimits;
}

export interface Finish {
  targets: Targets;
  /** vibes the essence reads as; each one a piece has adds a little */
  vibes: Vibe[];
}

const t = (at: number, weight = 1) => ({ at, weight });

/* Kibbe: silhouette only. Volume -1 fitted … +1 oversized; structure -1 draped … +1 tailored; line
 * -1 curved … +1 straight/angular; length -1 compact … +1 long. */
export const KIBBE_SILHOUETTE: Record<string, Silhouette> = {
  'dramatic': { targets: { volume: t(-0.5), structure: t(0.9), line: t(1), length: t(0.9) }, hardLimits: { line: { min: -0.7 } } },
  'dramatic-classic': { targets: { volume: t(-0.4), structure: t(0.8), line: t(0.6), length: t(0.2, 0.5) } },
  'soft-dramatic': { targets: { volume: t(0.3, 0.6), structure: t(-0.4), line: t(-0.5), length: t(0.9) }, hardLimits: { length: { min: -0.9 } } },
  // The Natural family wants movement: stiff, firm pieces (a crisp A-line or plaid skirt, a tailored
  // blazer) are past the limit, so they're recut softer where a word allows it, or scored down
  'flamboyant-natural': { targets: { volume: t(0.8), structure: t(-0.5), line: t(0.4, 0.5), length: t(0.8) }, hardLimits: { volume: { min: -0.9 }, structure: { max: 0.4 } } },
  'natural': { targets: { volume: t(0.4), structure: t(-0.4), line: t(0.2, 0.4), length: t(0.3, 0.5) }, hardLimits: { structure: { max: 0.4 } } },
  'soft-natural': { targets: { volume: t(0.2, 0.6), structure: t(-0.6), line: t(-0.4), length: t(0.2, 0.4) }, hardLimits: { structure: { max: 0.2 } } },
  'classic': { targets: { volume: t(-0.2, 0.7), structure: t(0.5), line: t(0.2, 0.6), length: t(0, 0.8) }, hardLimits: { volume: { max: 0.9 } } },
  'soft-classic': { targets: { volume: t(-0.2, 0.6), structure: t(-0.1, 0.6), line: t(-0.4), length: t(0, 0.6) }, hardLimits: { volume: { max: 0.9 } } },
  'flamboyant-gamine': { targets: { volume: t(-0.5), structure: t(0.5), line: t(0.6), length: t(-0.8) }, hardLimits: { length: { max: 0.9 } } },
  'gamine': { targets: { volume: t(-0.8), structure: t(0.6), line: t(0.6), length: t(-0.9) }, hardLimits: { volume: { max: 0.8 }, length: { max: 0.9 } } },
  'soft-gamine': { targets: { volume: t(-0.7), structure: t(0.2, 0.5), line: t(-0.5), length: t(-0.8) }, hardLimits: { volume: { max: 0.8 }, length: { max: 0.9 } } },
  'theatrical-romantic': { targets: { volume: t(-0.8), structure: t(0, 0.4), line: t(-0.9), length: t(-0.2, 0.5) }, hardLimits: { volume: { max: 0.8 } } },
  'romantic': { targets: { volume: t(-0.6), structure: t(-0.8), line: t(-1), length: t(0, 0.3) }, hardLimits: { volume: { max: 0.8 }, line: { max: 0.9 } } },
};

/* Essence: finish only. Detail -1 dainty … +1 bold; edge -1 soft/sweet … +1 sharp; texture -1
 * smooth … +1 textured. */
export const ESSENCE_FINISH: Record<string, Finish> = {
  'dramatic-essence': { targets: { detail: t(0.9), edge: t(0.9), texture: t(-0.3, 0.4) }, vibes: ['glam', 'edgy', 'polished'] },
  'gamine-essence': { targets: { detail: t(0.2, 0.6), edge: t(0.4), texture: t(0, 0.2) }, vibes: ['playful', 'casual', 'sporty'] },
  'natural-essence': { targets: { detail: t(0.2, 0.4), edge: t(0, 0.4), texture: t(0.8) }, vibes: ['earthy', 'casual'] },
  'romantic-essence': { targets: { detail: t(0.5, 0.6), edge: t(-0.6), texture: t(-0.4, 0.6) }, vibes: ['romantic', 'glam'] },
  'classic-essence': { targets: { detail: t(-0.3, 0.7), edge: t(0, 0.6), texture: t(-0.5, 0.6) }, vibes: ['polished'] },
  'ingenue-essence': { targets: { detail: t(-0.9), edge: t(-1), texture: t(0, 0.2) }, vibes: ['sweet', 'romantic'] },
  'ethereal-essence': { targets: { detail: t(-0.6), edge: t(-0.8), texture: t(-0.2, 0.4) }, vibes: ['ethereal', 'romantic'] },
};

const SILHOUETTE_AXES: Axis[] = ['volume', 'structure', 'line', 'length'];
const FINISH_AXES: Axis[] = ['detail', 'edge', 'texture'];

/** The user's combined profile: one silhouette (blended across picked Kibbe types, the first
 * counting double) and one finish (blended across essences). Empty targets when none is picked. */
export interface StyleProfile {
  silhouette: Silhouette;
  finish: Finish;
}

/** Blends targets, weighting the first pick double: a primary Kibbe type with a secondary one. */
function blend(items: Targets[], axes: Axis[]): Targets {
  const out: Targets = {};
  for (const axis of axes) {
    let sumAt = 0, sumW = 0, sumWeight = 0, n = 0;
    items.forEach((tg, i) => {
      const a = tg[axis];
      if (!a) return;
      const pickWeight = i === 0 ? 2 : 1;
      sumAt += a.at * a.weight * pickWeight;
      sumW += a.weight * pickWeight;
      sumWeight += a.weight;
      n++;
    });
    if (sumW > 0) out[axis] = { at: sumAt / sumW, weight: sumWeight / n };
  }
  return out;
}

export function styleProfile(kibbeIds: string[], essenceIds: string[]): StyleProfile {
  const sil = kibbeIds.map((id) => KIBBE_SILHOUETTE[id]).filter((s): s is Silhouette => !!s);
  const fin = essenceIds.map((id) => ESSENCE_FINISH[id]).filter((f): f is Finish => !!f);
  // Hard limits only from the primary type: a secondary type softens it, it doesn't add bans
  return {
    silhouette: { targets: blend(sil.map((s) => s.targets), SILHOUETTE_AXES), hardLimits: sil[0]?.hardLimits },
    finish: { targets: blend(fin.map((f) => f.targets), FINISH_AXES), vibes: [...new Set(fin.flatMap((f) => f.vibes))] },
  };
}

/* The aesthetic sets the basic silhouette; Kibbe adjusts fit, fabric and length inside it. An
 * aesthetic's limits (STYLES in styleData.ts: streetwear volume ≥ 0.4, boho line ≤ -0.3 …) clamp the
 * Kibbe targets for that look, and where a Kibbe hard limit can't be met inside them the aesthetic's
 * side wins (a Soft Natural's structure ceiling rises to old money's floor). A Romantic in
 * streetwear is then aimed at relaxed pieces, not fitted ones, and her cut and fabric show in the
 * rest: the line, the length, the drape. */
export function withinAesthetic(sil: Silhouette, aesthetic: AxisLimits | undefined): Silhouette {
  if (!aesthetic) return sil;
  const targets: Targets = { ...sil.targets };
  const hardLimits: AxisLimits = { ...sil.hardLimits };
  for (const [axis, { min = -1, max = 1 }] of Object.entries(aesthetic) as [Axis, { min?: number; max?: number }][]) {
    const tg = targets[axis];
    if (tg) targets[axis] = { ...tg, at: Math.min(max, Math.max(min, tg.at)) };
    const hl = hardLimits[axis];
    if (hl) hardLimits[axis] = { min: hl.min !== undefined && hl.min > max ? undefined : hl.min, max: hl.max !== undefined && hl.max < min ? undefined : hl.max };
  }
  return { targets, hardLimits };
}

/** How far a piece sits outside the limits on an axis (0 = inside); a silent axis counts as 0. */
function outside(traits: GarmentTraits, axis: Axis, { min = -1, max = 1 }: { min?: number; max?: number }): number {
  const v = traits.axes[axis] ?? 0;
  return Math.max(0, min - v, v - max);
}

/** True when a change (recut, Kibbe jean cut or fabric) moves a piece further outside the
 * aesthetic's limits than it was: an oversized hoodie recut to fitted for a streetwear look, a
 * straight-leg jean swapped for a cropped skinny flare, a tailored trouser in fluid viscose for old
 * money. Pieces already outside may move, just not further. */
export function pushesPast(aesthetic: AxisLimits | undefined, before: GarmentTraits, after: GarmentTraits): boolean {
  if (!aesthetic) return false;
  return (Object.entries(aesthetic) as [Axis, { min?: number; max?: number }][]).some(([axis, lim]) => outside(after, axis, lim) > outside(before, axis, lim) + 1e-9);
}

/** The aesthetic's axes that no clothing piece meets: each limit needs at least one key piece
 * inside it (one relaxed piece in a streetwear look, one structured piece in an old-money look). */
export function missingSilhouette(aesthetic: AxisLimits | undefined, clothes: GarmentTraits[]): Axis[] {
  if (!aesthetic) return [];
  return (Object.entries(aesthetic) as [Axis, { min?: number; max?: number }][])
    .filter(([axis, lim]) => !clothes.some((t) => t.axes[axis] !== null && outside(t, axis, lim) === 0))
    .map(([axis]) => axis);
}

/** How well one piece matches targets: 0 is perfect, down to -1 per axis at full weight. Axes the
 * garment's words don't speak to (null) are skipped, so a plain tee isn't judged on detail. */
export function axisFit(traits: GarmentTraits, targets: Targets): number {
  let score = 0;
  for (const [axis, target] of Object.entries(targets) as [Axis, { at: number; weight: number }][]) {
    const value = traits.axes[axis];
    if (value === null) continue;
    score -= (Math.abs(value - target.at) / 2) * target.weight;
  }
  return score;
}

/** True when a piece's silhouette is past the type's hard limit: a Romantic in a stiff boxy
 * blazer, a Gamine in floor-length. The engine recuts it (see recutFor) instead of dropping it. */
export function breaksLimit(traits: GarmentTraits, limits: AxisLimits | undefined): boolean {
  if (!limits) return false;
  return (Object.entries(limits) as [Axis, { min?: number; max?: number }][]).some(([axis, { min, max }]) => {
    const v = traits.axes[axis];
    return v !== null && ((min !== undefined && v < min) || (max !== undefined && v > max));
  });
}

/* Recut rules: when a piece breaks the primary Kibbe type's limit on an axis, the words pushing it
 * past the limit are swapped for ones that bring it back, so the aesthetic keeps its piece and the
 * type gets its cut: a Romantic's "oversized band tee" becomes a "fitted band tee", a Gamine's
 * "tiered maxi skirt" a "tiered midi skirt", a Dramatic's "ruffle midi dress" a "tailored midi
 * dress". Rules run in order; the first that matches is applied (all its matches). `add` is used when
 * no word matched, and only on garments it describes. A swap's third word is its gentle form, used
 * when the full one would take the piece past the aesthetic's silhouette (see recutFor). Every word
 * used here appears in catalog garment names, so image requests still validate. */
interface RecutRule {
  swap: [RegExp, string, string?][];
  add?: { word: string; on: RegExp };
}
const RECUT: Partial<Record<Axis, { down: RecutRule; up: RecutRule }>> = {
  volume: {
    down: {
      swap: [[/\b(oversized|baggy|slouchy|boxy|relaxed)\b/gi, 'fitted', 'relaxed'], [/\b(wide-leg|barrel-leg|balloon|palazzo|boyfriend)\b/gi, 'straight-leg']],
      add: { word: 'fitted', on: /\b(tee|t-shirt|top|shirt|sweater|sweatshirt|hoodie|cardigan|jacket|blazer|dress|skirt)\b/i },
    },
    up: {
      swap: [[/\b(fitted|skinny|slim|bodycon)\b/gi, 'relaxed']],
      add: { word: 'relaxed', on: /\b(tee|t-shirt|shirt|sweater|cardigan|jacket|blazer|trousers|pants|jeans|dress)\b/i },
    },
  },
  length: {
    down: { swap: [[/\b(maxi|floor-length|ankle-length)\b/gi, 'midi'], [/\blongline\b/gi, 'cropped'], [/\blong\s+/gi, '']] },
    up: { swap: [[/\bmini\b/gi, 'midi'], [/\bcropped\s+/gi, '']] },
  },
  line: {
    down: { swap: [[/\b(tailored|structured|sharp)\b/gi, 'soft']] },
    up: {
      swap: [[/\b(ruffle|ruffled|tiered|peasant|smocked|flowy|wrap|ruched|sweetheart|puff-sleeve|scalloped)\s+/gi, '']],
      add: { word: 'tailored', on: /\b(blazer|jacket|coat|trousers|pants|skirt|dress|shirt)\b/i },
    },
  },
  structure: {
    // Firm cuts become their soft version: no stiff A-line, pencil or knife-pleated skirt for the
    // Natural family. Pleats hang straight; tiers move. A pleated tennis skirt stays: it's short and
    // swings, and a "tiered tennis skirt" isn't a real garment.
    down: { swap: [[/\b(tailored|structured|crisp)\b/gi, 'relaxed'], [/\b(a-line|pencil)\b/gi, 'flowy'], [/\bpleated\b(?!\s+tennis)(?=[^,]*\bskirt\b)/gi, 'tiered']] },
    up: { swap: [] },
  },
};

/** Clothing slots a recut can apply to (shoes, bags, legwear and accessories aren't recut). */
const RECUTTABLE = /^(Top|Bottom|Main piece|Layer)$/;

/** The garment recut to the primary Kibbe type's limits, or null when it isn't past them or no rule
 * applies. Only the axes that break a limit are touched; the rest of the name is kept. A recut never
 * takes the piece past the look's aesthetic silhouette: it uses the swap's gentle form there (a
 * Romantic's oversized hoodie becomes relaxed in streetwear, not fitted), or leaves that axis be. */
export function recutFor(slot: string, garment: string, limits: AxisLimits | undefined, aesthetic?: AxisLimits): string | null {
  if (!RECUTTABLE.test(slot) || !limits) return null;
  let g = garment;
  for (const [axis, { min, max }] of Object.entries(limits) as [Axis, { min?: number; max?: number }][]) {
    const v = traitsOf(slot, g).axes[axis];
    if (v === null) continue;
    const dir = max !== undefined && v > max ? 'down' : min !== undefined && v < min ? 'up' : null;
    const rule = dir && RECUT[axis]?.[dir];
    if (!rule) continue;
    const swap = rule.swap.find(([re]) => new RegExp(re.source, 'i').test(g));
    const cut = (word: string) => (swap ? g.replace(new RegExp(swap[0].source, 'gi'), word) : `${word} ${g}`);
    const full = swap ? cut(swap[1]) : rule.add && rule.add.on.test(g) && !new RegExp(`\\b${rule.add.word}\\b`, 'i').test(g) ? cut(rule.add.word) : g;
    const gentle = swap?.[2] ? cut(swap[2]) : g;
    const inStyle = (x: string) => !pushesPast(aesthetic, traitsOf(slot, g), traitsOf(slot, x));
    g = inStyle(full) ? full : inStyle(gentle) ? gentle : g;
  }
  g = g.replace(/\s+/g, ' ').trim();
  return g !== garment ? g : null;
}
