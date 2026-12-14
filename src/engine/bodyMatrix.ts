import type { BodyMatrixType } from './styleData.js';

/* Body Matrix (Ellie-Jean) turns into concrete garment details:
 *   width  → necklines, sleeve volume, leg/skirt width
 *   length → hem, jacket and top length, print scale
 *   shape  → structure vs drape, toe and bag shape
 * Each garment gets only the details that apply to its kind. */

type Kind = 'top' | 'dress' | 'bottom' | 'skirt' | 'layer' | 'shoes' | 'bag' | 'other';

function kindOf(slot: string, garment: string): Kind {
  const g = garment.toLowerCase();
  if (slot === 'Shoes') return 'shoes';
  if (slot === 'Bag') return 'bag';
  if (slot === 'Accessory' || slot === 'Legwear') return 'other';
  if (/dress|gown|jumpsuit/.test(g)) return 'dress';
  if (/skirt/.test(g)) return 'skirt';
  if (/jeans|trouser|pant|culotte|legging|jogger|chino|shorts/.test(g)) return 'bottom';
  // A cardigan or jacket in the Top slot is worn as the top, so it gets a neckline
  if (slot !== 'Top' && /blazer|coat|jacket|trench|cardigan|cape|bolero|wrap|vest|stole|shirt worn open/.test(g)) return 'layer';
  return 'top';
}

/* Words already in a garment name that fix that attribute; matrix detail is not added on top. */
const HAS_NECKLINE = /neck|collar|crew|turtleneck|boat|square|scoop|v-neck|halter|off-shoulder|one-shoulder|cowl|bow|henley|camisole|tank|bodysuit|corset|strap|polo/i;
const HAS_SLEEVE = /sleeve|tank|camisole|cami|halter|strapless|vest|bodysuit|corset|sundress|slip dress|\btee\b|shell/i;
const HAS_BOTTOM_SHAPE = /wide|flare|bootcut|skinny|slim|straight-leg|barrel|baggy|relaxed|pencil|a-line|pleated|tiered|cigarette|balloon|cargo|jogger|legging|culotte|bias-cut|column|slip/i;
const HAS_HEM = /mini|midi|maxi|knee|floor-length|tea-length|ankle|long|short/i;
const HAS_LAYER_LENGTH = /cropped|longline|long|short|waist|hip|knee/i;
const HAS_TOP_LENGTH = /cropped|tucked|longline|tunic/i;
const HAS_TOE = /toe|sneaker|trainer|slide|sandal|espadrille|clog|mule|boat shoe|boot/i;

/** Garments that contradict an axis, used to skip formula options when a better one exists. */
const CLASHES: Record<string, RegExp> = {
  // Wide frames: avoid high closed necks and skinny/pencil narrowness
  wide: /turtleneck|\bmock-neck|\bmock neck|high-neck|crewneck|halter|cowl|\bbandeau|\btube\b|\bpolo\b|pointed-collar|peter pan|pussy-bow|tie-neck|ruffle-collar|skinny|pencil|cigarette/i,
  // Narrow frames: avoid big volume and very open wide necklines
  narrow: /oversized|baggy|barrel|parachute|wide-leg|boat-neck|square-neck|off-shoulder|bell sleeve|dropped-shoulder/i,
  // Short frames: avoid long and floor-length pieces
  short: /maxi|floor-length|longline|long coat|long wool coat|long cardigan|tunic|column/i,
  // Medium frames: avoid both extremes of layer length
  medium: /longline|long coat|long wool coat|long cardigan|bolero/i,
  // Long frames: avoid tiny cropped pieces
  long: /\bmini\b|cropped|bolero|biker shorts/i,
  // Straight frames: avoid frills, gathers and round softness
  straight: /ruffle|tiered|smocked|puff-sleeve|peasant|\bbow\b|balloon/i,
  // Round frames: avoid stiff boxy and sharply angular pieces
  round: /boxy|tuxedo|sharp/i,
};

/** True if the garment fights this Body Matrix type (wrong neckline, length, volume or contour). */
export function clashesWith(bm: BodyMatrixType, garment: string): boolean {
  // `medium` is both a width and a shape value; its clash list is about layer length only
  const axes = [bm.width === 'medium' ? null : bm.width, bm.length, bm.shape === 'medium' ? null : bm.shape];
  return axes.some((axis) => (axis ? CLASHES[axis]?.test(garment) ?? false : false));
}

/* Layer length words a formula garment can carry ("cropped tweed jacket"); retuned to the frame. */
const LAYER_LENGTH_WORD = /\b(cropped|longline|long)\b/i;
const LAYER_FOR_LENGTH: Record<BodyMatrixType['length'], string[]> = {
  short: ['cropped', 'waist-length'],
  medium: ['hip-length'],
  long: ['longline', 'long'],
};

/* Hem words a formula garment can already carry ("midi skirt"); retuned to the frame's length. */
const HEM_WORD = /\b(mini|midi|maxi|knee-length|tea-length|floor-length|ankle-length)\b/i;
const HEM_FOR_LENGTH: Record<BodyMatrixType['length'], string[]> = {
  short: ['mini', 'knee-length'],
  medium: ['knee-length', 'midi'],
  long: ['midi', 'maxi'],
};

/** Rewrite built-in hem and jacket-length words to suit the frame's length
 * ("midi skirt" → "knee-length skirt", "cropped tweed jacket" → "hip-length tweed jacket").
 * `allowed` rejects words the user excluded; a length with no allowed alternative is kept. */
export function retuneLength(
  bm: BodyMatrixType,
  slot: string,
  garment: string,
  pick: <T>(xs: T[]) => T,
  allowed: (word: string) => boolean = () => true,
): string {
  let g = garment;
  // Hem words only describe clothing ("mini backpack" and "baguette bag" are not hems)
  const hem = /^(Shoes|Bag|Accessory|Legwear)$/.test(slot) ? null : g.match(HEM_WORD);
  // Formal floor-length gowns stay floor-length; length tuning is for day hems
  const hems = HEM_FOR_LENGTH[bm.length].filter(allowed);
  if (hem && hems.length && !/floor-length|gown/i.test(g) && !hems.includes(hem[1].toLowerCase())) {
    g = g.replace(HEM_WORD, pick(hems));
  }
  const layer = slot === 'Layer' ? g.match(LAYER_LENGTH_WORD) : null;
  const lengths = LAYER_FOR_LENGTH[bm.length].filter(allowed);
  if (layer && lengths.length && !lengths.includes(layer[1].toLowerCase())) {
    g = g.replace(LAYER_LENGTH_WORD, pick(lengths));
  }
  return g;
}

/** Concrete detail phrases for one garment, e.g. ["wide boat neckline", "cropped"].
 * `allowed` rejects phrases the user excluded (a disliked "cropped" is never added). */
export function matrixDetails(
  bm: BodyMatrixType,
  slot: string,
  garment: string,
  pick: <T>(xs: T[]) => T,
  allowed: (phrase: string) => boolean = () => true,
): string[] {
  const d = bm.details;
  const kind = kindOf(slot, garment);
  const out: string[] = [];
  const add = (pool: string[] | undefined, skipIf: RegExp) => {
    const ok = pool?.filter(allowed);
    if (ok?.length && !skipIf.test(garment)) out.push(pick(ok));
  };
  switch (kind) {
    case 'top':
      add(d.neckline, HAS_NECKLINE);
      add(d.topLength, HAS_TOP_LENGTH);
      add(d.structure, /$^/);
      break;
    case 'dress':
      add(d.neckline, HAS_NECKLINE);
      add(d.hem, HAS_HEM);
      add(d.structure, /$^/);
      break;
    case 'bottom':
      add(d.bottomShape, HAS_BOTTOM_SHAPE);
      break;
    case 'skirt':
      add(d.bottomShape?.filter((s) => /a-line|pencil|flared|slim|straight/.test(s)), HAS_BOTTOM_SHAPE);
      add(d.hem, HAS_HEM);
      break;
    case 'layer':
      add(d.layerLength, HAS_LAYER_LENGTH);
      add(d.structure, /$^/);
      break;
    case 'shoes':
      add(d.shoeShape, HAS_TOE);
      break;
    case 'bag':
      add(d.bagShape, /$^/);
      break;
  }
  return out;
}

/** Sleeves too full to sit under a jacket, cardigan or coat. */
export const VOLUME_SLEEVE = /\b(bell|wide|dropped-shoulder|puff|flutter|balloon|bishop|kimono|cape|bat-?wing|dolman|ruffle)[ -]?sleeves?\b|\bpuff-sleeve\b|\bpeasant\b/i;

/** Tops and dresses with a row of buttons (or a placket) down the front. */
export const BUTTON_FRONT = /\b(button-front|button-up|button-down|buttoned|shirt ?dress|oxford|chambray|henley|cardigan|twinset)\b|(?<!t-|sweat|rugby )\bshirt\b/i;

/** Layers whose own button row sits right on top of the one underneath: cardigans, shackets,
 * denim and chore jackets. Blazers and coats over a shirt are a classic pairing, so they
 * aren't included. Zip, wrap, open-front and pullover layers are always fine. */
export const BUTTON_LAYER = /\b(cardigan|shirt worn open|shacket|chore jacket|denim jacket|jean jacket|trucker|button-front|twinset)\b/i;

/** Sleeves are described separately: they read best as "with …" after the garment name.
 * `underLayer`: the piece is worn under a sleeved layer, so only slim sleeves fit.
 * `allowed` rejects phrases the user excluded (a disliked "bell sleeves" is never added). */
export function matrixSleeve(
  bm: BodyMatrixType,
  slot: string,
  garment: string,
  pick: <T>(xs: T[]) => T,
  underLayer = false,
  allowed: (phrase: string) => boolean = () => true,
): string | null {
  const kind = kindOf(slot, garment);
  if ((kind !== 'top' && kind !== 'dress') || HAS_SLEEVE.test(garment) || !bm.details.sleeve?.length) return null;
  const pool = bm.details.sleeve.filter((s) => allowed(s) && !(underLayer && VOLUME_SLEEVE.test(s)));
  return pool.length ? pick(pool) : null;
}
