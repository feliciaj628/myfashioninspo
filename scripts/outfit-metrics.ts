// Measures how well generated outfits hold together and match the user's types, across many profiles.
// Run before and after an engine change to see whether it helped:
//
//   npx tsx scripts/outfit-metrics.ts                       # summary table (Soft Autumn)
//   npx tsx scripts/outfit-metrics.ts --samples             # plus 3 sample looks per aesthetic
//   npx tsx scripts/outfit-metrics.ts --season light-summer # another color season (`none`: no season)
//
// Every number is computed from garment traits (src/garments.ts), not the engine's own score, so the
// engine can't grade its own homework on anything but the axes it targets. Lower spread, fewer
// mismatches and higher fit are better.

import { isLoud, legwearClash, MAX_LOUD, setPairs, shapeIssues, shoeSeasonClash, vibeIssues } from '../src/engine/cohesion.js';
import { EMPTY_HISTORY, generateOutfits, remember } from '../src/engine/engine.js';
import { FORMULAS } from '../src/engine/formulas.js';
import { traitsOf } from '../src/engine/garments.js';
import { imageRequestFor, parseImageRequest } from '../src/shared/outfitImage.js';
import { ESSENCES, KIBBE, OCCASIONS, STYLES } from '../src/engine/styleData.js';
import { STYLE_RULES } from '../src/engine/stylingRules.js';
import { axisFit, missingSilhouette, styleProfile } from '../src/engine/styleProfile.js';
import { EMPTY_PROFILE, type Outfit } from '../src/shared/types.js';

const showSamples = process.argv.includes('--samples');
/** `--season <id>` measures another color season (default soft-autumn); `--season none` uses no season */
const seasonArg = process.argv[process.argv.indexOf('--season') + 1];
const seasons = process.argv.includes('--season') ? (seasonArg === 'none' ? [] : [seasonArg]) : ['soft-autumn'];
const CLOTHES = /^(Top|Bottom|Main piece|Layer)$/;
const textOf = (i: Outfit['items'][number]) => [i.fabric, ...i.cut.filter((c) => !c.startsWith('with ')), i.label].filter(Boolean).join(' ');
/** Swatches that name a pattern, not a color: a print with no dominant swatch isn't counted */
const PATTERN = /^(Print|Plaid|Stripe)$/;
const MAX_COLORS = 4;
/** HSL lightness of a swatch, 0 (black) … 1 (white) */
const lightness = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  return (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
};
/** Clothing reads all light when every palette color on it is above this lightness */
const LIGHT = 0.6;
const WASH = /-Wash$/;
/** Dark aesthetics (wantsDark): looks, summed base/second lightness and count, looks with all-light clothes */
const dark = { looks: 0, l: 0, colors: 0, allLight: 0 };

interface Row { spread: number; season: number; shoeClash: number; shoeSeason: number; legwearOpenToe: number; colors: number; overColors: number; loud: number; overLoud: number; setColor: number; volumeBoth: number; tightBoth: number; croppedLowRise: number; longOverLong: number; vibePair: number; avoidedVibe: number; sil: number; fin: number; aesthetic: number; invalid: number; n: number }
const total: Row = { spread: 0, season: 0, shoeClash: 0, shoeSeason: 0, legwearOpenToe: 0, colors: 0, overColors: 0, loud: 0, overLoud: 0, setColor: 0, volumeBoth: 0, tightBoth: 0, croppedLowRise: 0, longOverLong: 0, vibePair: 0, avoidedVibe: 0, sil: 0, fin: 0, aesthetic: 0, invalid: 0, n: 0 };
const samples: string[] = [];
/** Per aesthetic: looks, and looks with every silhouette limit met by at least one clothing piece */
const silhouetteOk: Record<string, { n: number; ok: number }> = {};

// Each Kibbe type paired with a contrasting essence, so conflicts between the two systems show up
const KIBBE_IDS = KIBBE.map((k) => k.id);
const ESSENCE_IDS = ESSENCES.map((e) => e.id);
let profileIndex = 0;
for (const style of STYLES) {
  for (const occasion of OCCASIONS) {
    let history = EMPTY_HISTORY;
    for (let seed = 1; seed <= 4; seed++) {
      const kibbe = KIBBE_IDS[profileIndex % KIBBE_IDS.length];
      const essence = ESSENCE_IDS[(profileIndex * 3) % ESSENCE_IDS.length];
      profileIndex++;
      const profile = { ...EMPTY_PROFILE, styles: [style.id], occasion: occasion.id, kibbe: [kibbe], essences: [essence], seasons };
      const outfit = generateOutfits(profile, seed, 1, history).outfits[0];
      history = remember(history, outfit);
      const sp = styleProfile([kibbe], [essence]);
      const pieces = outfit.items.map((i) => ({ slot: i.slot, t: traitsOf(i.slot, textOf(i)) }));
      const clothes = pieces.filter((p) => CLOTHES.test(p.slot));
      const shoes = pieces.find((p) => p.slot === 'Shoes');

      // Formality spread: highest minus lowest formality among clothes and shoes
      const forms = [...clothes, ...(shoes ? [shoes] : [])].map((p) => p.t.formality);
      const spread = Math.max(...forms) - Math.min(...forms);
      // Season clash: a summer-light piece (warmth ≤ -0.6) next to a winter-warm one (≥ 0.6)
      const season = clothes.some((p) => p.t.warmth <= -0.6) && clothes.some((p) => p.t.warmth >= 0.6) ? 1 : 0;
      // Shoe clash: shoes 1.5+ formality points away from the clothes' average
      const avg = clothes.reduce((s, p) => s + p.t.formality, 0) / Math.max(1, clothes.length);
      const shoeClash = shoes && Math.abs(shoes.t.formality - avg) >= 1.5 ? 1 : 0;
      // Shoe season: open shoes with winter-warm clothes, or warm boots with all-summer clothes
      const shoeItem = outfit.items.find((i) => i.slot === 'Shoes');
      const shoeSeason = shoeItem && shoeSeasonClash(textOf(shoeItem), outfit.items.map((i) => ({ slot: i.slot, text: textOf(i) })), style.id) ? 1 : 0;
      // Colors: distinct colors seen anywhere in the look, shoes, bag, legwear and accessories
      // included; metal jewelry and pattern-only swatches (band tee, stripes) aren't counted
      const colorNames = new Set(
        outfit.items.filter((i) => !(i.slot === 'Accessory' && /^(Gold|Silver)$/.test(i.color.name)) && !PATTERN.test(i.color.name)).map((i) => i.color.name.toLowerCase()),
      );
      // Loud pieces: statement words or bold/hard-edged detail, across every slot
      const loud = outfit.items.filter((i) => isLoud(i.slot, textOf(i))).length;
      // Sets: a top or layer and a bottom that form a set (velour tracksuit, suit, matching knit set)
      // in two different colors
      const chosen = outfit.items.map((i) => ({ slot: i.slot, text: textOf(i) }));
      const setColor = setPairs(chosen).some(([a, b]) => outfit.items[a].color.name !== outfit.items[b].color.name) ? 1 : 0;
      // Shape balance between top and bottom halves (volume and length traits)
      const shape = shapeIssues(chosen, style.id);
      // Pieces from different worlds: an opposite vibe pair (strong or soft) outside the aesthetic's mix,
      // and shoes/bag/accessories in a vibe the aesthetic avoids, outside the occasion's own register
      const vibe = vibeIssues(chosen, style.id, occasion.id);
      // The aesthetic's basic silhouette (STYLES silhouette): met when no limit lacks a piece inside it
      const styleRow = (silhouetteOk[style.id] ??= { n: 0, ok: 0 });
      styleRow.n++;
      styleRow.ok += missingSilhouette(style.silhouette, clothes.map((p) => p.t)).length ? 0 : 1;
      // Type fit: average per-piece fit to the Kibbe silhouette and essence finish (0 = perfect)
      const sil = clothes.reduce((s, p) => s + axisFit(p.t, sp.silhouette.targets), 0) / Math.max(1, clothes.length);
      const fin = pieces.reduce((s, p) => s + axisFit(p.t, sp.finish.targets), 0) / pieces.length;
      // Aesthetic: share of clothing pieces that are signature pieces for the aesthetic
      const aesthetic = clothes.filter((p, idx) => style.prefer?.test(textOf(outfit.items.filter((i) => CLOTHES.test(i.slot))[idx]))).length / Math.max(1, clothes.length);
      // The image endpoint must still accept every look
      const invalid = typeof parseImageRequest(imageRequestFor(outfit, 'thin')) === 'string' ? 1 : 0;

      Object.assign(total, {
        spread: total.spread + spread, season: total.season + season, shoeClash: total.shoeClash + shoeClash, shoeSeason: total.shoeSeason + shoeSeason, legwearOpenToe: total.legwearOpenToe + (legwearClash(chosen, style.id) ? 1 : 0),
        colors: total.colors + colorNames.size, overColors: total.overColors + (colorNames.size > MAX_COLORS ? 1 : 0), loud: total.loud + loud, overLoud: total.overLoud + (loud > MAX_LOUD ? 1 : 0),
        setColor: total.setColor + setColor, volumeBoth: total.volumeBoth + +shape.volumeBoth, tightBoth: total.tightBoth + +shape.tightBoth, croppedLowRise: total.croppedLowRise + +shape.croppedLowRise,
        longOverLong: total.longOverLong + +shape.longOverLong, vibePair: total.vibePair + (vibe.strong.length + vibe.soft.length ? 1 : 0), avoidedVibe: total.avoidedVibe + (vibe.avoided ? 1 : 0),
        sil: total.sil + sil, fin: total.fin + fin, aesthetic: total.aesthetic + aesthetic, invalid: total.invalid + invalid, n: total.n + 1,
      });
      // Dark aesthetics: lightness of the colors on base/second-role clothing (the recipe's roles;
      // self-colored pieces and denim washes aren't planned colors), and looks whose clothing colors
      // (washes and solid self colors included, pattern swatches not) are all light
      if (style.wantsDark) {
        const roles = FORMULAS[occasion.id]?.find((f) => f.id === outfit.formulaId)?.pieces ?? [];
        const clothing = outfit.items.filter((i) => CLOTHES.test(i.slot) && !PATTERN.test(i.color.name));
        const baseSecond = clothing.filter((i) => !i.ownColor && !WASH.test(i.color.name) && /^(base|second)$/.test(roles.find((p) => p.slot === i.slot)?.role ?? ''));
        dark.looks++;
        dark.l += baseSecond.reduce((s, i) => s + lightness(i.color.hex), 0);
        dark.colors += baseSecond.length;
        dark.allLight += clothing.length && clothing.every((i) => lightness(i.color.hex) > LIGHT) ? 1 : 0;
      }
      if (showSamples && seed <= 3 && occasion.id === 'everyday') {
        samples.push(`[${style.id} · ${kibbe} + ${essence}] ${outfit.items.map((i) => `${i.slot}: ${textOf(i)} (${i.color.name})`).join(' | ')}`);
      }
    }
  }
}

const pct = (x: number) => `${((100 * x) / total.n).toFixed(1)}%`;
console.table({
  looks: { value: total.n },
  'avg formality spread (lower better)': { value: (total.spread / total.n).toFixed(2) },
  'season clashes (lower better)': { value: pct(total.season) },
  'shoe formality clashes (lower better)': { value: pct(total.shoeClash) },
  'shoe season clashes (lower better)': { value: pct(total.shoeSeason) },
  'tights/socks under open-toe shoes (must be 0)': { value: pct(total.legwearOpenToe) },
  'avg colors per look (lower better)': { value: (total.colors / total.n).toFixed(2) },
  [`looks over ${MAX_COLORS} colors (lower better)`]: { value: pct(total.overColors) },
  'avg loud pieces per look (lower better)': { value: (total.loud / total.n).toFixed(2) },
  [`looks over ${MAX_LOUD} loud pieces (lower better)`]: { value: pct(total.overLoud) },
  'sets in two colors (must be 0)': { value: pct(total.setColor) },
  'volume on both halves (lower better)': { value: pct(total.volumeBoth) },
  'skin-tight on both halves (lower better)': { value: pct(total.tightBoth) },
  'cropped top + low-rise (lower better)': { value: pct(total.croppedLowRise) },
  'long over long, no waist (lower better)': { value: pct(total.longOverLong) },
  'opposite-vibe pair (lower better)': { value: pct(total.vibePair) },
  'accessory in an avoided vibe (lower better)': { value: pct(total.avoidedVibe) },
  'dark aesthetics: avg base/second lightness (lower better)': { value: (dark.l / Math.max(1, dark.colors)).toFixed(2) },
  [`dark aesthetics: clothing all light, l > ${LIGHT} (lower better)`]: { value: `${((100 * dark.allLight) / Math.max(1, dark.looks)).toFixed(1)}%` },
  'aesthetic silhouette met (higher better)': { value: pct(Object.values(silhouetteOk).reduce((s, r) => s + r.ok, 0)) },
  'Kibbe silhouette fit (0 best)': { value: (total.sil / total.n).toFixed(3) },
  'essence finish fit (0 best)': { value: (total.fin / total.n).toFixed(3) },
  'aesthetic signature share (higher better)': { value: pct(total.aesthetic) },
  'image requests rejected (must be 0)': { value: total.invalid },
});
// Per aesthetic with silhouette limits: share of its looks with a clothing piece inside every limit
console.log(
  'aesthetic silhouette met, per aesthetic:',
  STYLES.filter((s) => s.silhouette).map((s) => `${s.id} ${Math.round((100 * silhouetteOk[s.id].ok) / silhouetteOk[s.id].n)}%`).join(', '),
);
if (showSamples) console.log(`\n${samples.join('\n')}`);

// Catalog health, for when aesthetics or recipes change: every aesthetic needs its rules entry and
// at least two recipes per occasion (the engine picks among them), and every garment needs a head
// noun garments.ts knows, or it's scored as a generic piece of its slot
const thin = STYLES.flatMap((s) =>
  OCCASIONS.map((o) => [s.id, o.id, (FORMULAS[o.id] ?? []).filter((f) => f.styles.includes(s.id)).length] as const).filter(([, , n]) => n < 2),
);
const noRules = STYLES.filter((s) => !STYLE_RULES[s.id]).map((s) => s.id);
const unknownTags = Object.values(FORMULAS).flat().flatMap((f) => f.styles).filter((id) => !STYLES.some((s) => s.id === id));
const unknownGarments = [...new Set(Object.values(FORMULAS).flat().flatMap((f) => f.pieces.flatMap((p) => p.options.filter((o) => !traitsOf(p.slot, o).known).map((o) => `${p.slot}: ${o}`))))];
console.log('\nCatalog checks (all should be empty):');
console.log('  aesthetics with fewer than 2 recipes for an occasion:', thin.map(([s, o, n]) => `${s}/${o} (${n})`).join(', ') || 'none');
console.log('  aesthetics missing a STYLE_RULES entry:', noRules.join(', ') || 'none');
console.log('  recipe tags that are not an aesthetic id:', [...new Set(unknownTags)].join(', ') || 'none');
console.log('  garments with no known head noun:', unknownGarments.join(', ') || 'none');
