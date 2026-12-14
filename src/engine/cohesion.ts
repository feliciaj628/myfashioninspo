/* Rules that make the pieces of one outfit work together, from stylist consensus:
 * - balance volume with fit: one loose piece, paired with something fitted or defined
 * - one statement piece: a single focal point, everything else calm; and at most two loud pieces
 *   (statement words or bold, hard-edged detail) across clothes, shoes, bag and accessories
 * - one print, counted across clothes, shoes and bag
 * - keep shoes in the outfit's dressiness: no pumps with leggings, no running shoes with satin
 * - keep shoes in the clothes' weather: no sandals with a wool coat, no boots with linen and a cami
 * - pieces of a set (velour tracksuit, sweatsuit, suit, matching knit set) share one color
 * - pieces from one world: no camisole with boat shoes, no canvas beach tote with tweed
 * Each rule judges a candidate garment against the pieces already chosen for the look. */

import { traitsOf, type Vibe } from './garments.js';
import { STYLES } from './styleData.js';

/** Loose, oversized or full-volume pieces. Layers only count when they're oversized or bulky,
 * since an ordinary jacket over a fitted base is the point of layering. */
const VOLUME = /\b(oversized|baggy|boxy|slouchy|wide-leg|barrel|balloon|parachute|cargo|maxi|tiered|voluminous|puffer|chunky|boyfriend|palazzo|culottes|peasant|smocked|kaftan|bubble)\b/i;
const VOLUME_LAYER = /\b(oversized|boxy|slouchy|puffer|chunky|blanket|cocoon|duster)\b/i;

/** Pieces that pull focus: high shine, texture, embellishment or a loud cut. Leather and suede are
 * the everyday material for shoes and bags, so they only count as a statement on clothing. */
const STATEMENT = /\b(sequin|metallic|velvet|leopard|zebra|snake|animal|fringe|beaded|embellished|feather|faux fur|shearling|patent|statement|ruffle|corset|lace|satin|rhinestone|tulle|organza|crochet|studded|vinyl)\b/i;
const STATEMENT_CLOTHING_ONLY = /\b(leather|suede)\b/i;

/** Pieces with a print or pattern. Solid-but-textured pieces (cable-knit, ribbed) don't count. */
const PRINT = /\b(plaid|tartan|gingham|floral|leopard|zebra|snake|animal|striped|stripe|breton|polka|paisley|graphic|band tee|patchwork|houndstooth|pinstripe|camo|check|checked|ditsy|tie-dye|argyle|print|printed|toile)\b/i;

/** Garments that read sporty or loungey, and shoes/garments that read dressy. */
const SPORTY_CLOTHES = /\b(hoodie|sweatshirt|sweatpants|joggers|leggings|track|fleece|windbreaker|biker shorts|bike shorts|sports bra|velour)\b/i;
const DRESSY_CLOTHES = /\b(gown|tuxedo|sequin|satin|silk|velvet|pencil skirt|sheath|slip dress|cocktail|evening|lace|trouser suit|pantsuit|blazer)\b/i;
const SPORTY_SHOES = /\b(sneakers?|trainers?|running|trail|slides|high-tops|skate shoes)\b/i;
const DRESSY_SHOES = /\b(pumps|stiletto|heels?|slingback|mary jane heels|heeled sandals|strappy sandals)\b/i;

/* Shoe season, on garments.ts's warmth scale (-1 summer-light … +1 winter-warm). Sandals,
 * espadrilles, flip-flops and strappy heels are -0.6 or below; every boot is +0.3 or above. */
const OPEN_SHOE = -0.6;
const WARM_SHOE = 0.3;
/** Winter-warm clothing: coats, wool and cashmere knits, cable-knit, corduroy, tweed, velour and
 * fleece. Cardigans and turtlenecks (0.6) are in-between pieces and go with either kind of shoe. */
const WARM_CLOTHES = 0.7;
/** Summer-weight clothing: linen, camisoles, slip dresses, shorts, sundresses. Boots are only
 * wrong when every clothing piece is this light; jeans or a knit anywhere make them fine. */
const SUMMER_CLOTHES = -0.5;
/** Boots over a light dress are core to two aesthetics: grunge (combat boots with a slip dress)
 * and boho (cowboy boots with a sundress). Only those keep boots on all-summer clothes, and boho
 * only its western boots: an ankle boot under a linen maxi is still a season clash there. */
const SUMMER_BOOTS_STYLES: Record<string, RegExp> = { grunge: /\bboots\b/i, boho: /\bwestern\b/i };

/** Loud pieces: a statement word, or traits with bold detail (fringe, turquoise, chunky, graphic,
 * bell sleeves score 0.7+), or moderate detail with a hard edge (studs, buckle straps, chains,
 * mesh, military trim: detail 0.5+ and edge 0.7+). Edge alone doesn't count: every plain leather
 * shoe and bag reads 0.9 edge. Platform boots (detail 0.5, no edge) and combat boots (0.4) stay
 * calm, so one signature piece over basics is fine. */
const LOUD_DETAIL = 0.7;
const LOUD_EDGE = 0.7;
const LOUD_EDGE_DETAIL = 0.5;
/** Most loud pieces one look carries; a third turns it into a costume */
export const MAX_LOUD = 2;

export interface Chosen {
  slot: string;
  /** full text of the piece: fabric, cut and garment name */
  text: string;
}

const isClothing = (slot: string) => /^(Top|Bottom|Main piece|Layer)$/.test(slot);
const isStatement = (slot: string, text: string) => STATEMENT.test(text) || (isClothing(slot) && STATEMENT_CLOTHING_ONLY.test(text));

/** True if a piece pulls focus: see LOUD_DETAIL. Counted across every slot of the look. */
export function isLoud(slot: string, text: string): boolean {
  if (isStatement(slot, text)) return true;
  const { detail, edge } = traitsOf(slot, text).axes;
  return (detail ?? 0) >= LOUD_DETAIL || ((detail ?? 0) >= LOUD_EDGE_DETAIL && (edge ?? 0) >= LOUD_EDGE);
}

/** True if `shoe` is wrong for the clothes' weather: open shoes with winter-warm clothing, or warm
 * boots when every clothing piece is summer-weight (outside the grunge/boho exception). */
export function shoeSeasonClash(shoe: string, chosen: Chosen[], styleId?: string | null): boolean {
  const clothes = chosen.filter((c) => isClothing(c.slot)).map((c) => traitsOf(c.slot, c.text).warmth);
  if (!clothes.length) return false;
  const w = traitsOf('Shoes', shoe).warmth;
  if (w <= OPEN_SHOE && clothes.some((c) => c >= WARM_CLOTHES)) return true;
  const bootsOk = !!styleId && !!SUMMER_BOOTS_STYLES[styleId]?.test(shoe);
  return w >= WARM_SHOE && clothes.every((c) => c <= SUMMER_CLOTHES) && !bootsOk;
}

/** Open-toe shoes: tights or socks showing through the straps read as a mistake (floral tights in
 * strappy sandals). Mules, slingbacks and espadrilles close over the toes, so they're fine. */
const OPEN_TOE = /\b(sandals?|flip-flops|slides?|thong|peep-toe|open-toe)\b/i;
/** Socks with sporty slides is a streetwear staple; tights never go with an open toe */
const SOCKS_WITH_SLIDES_STYLES: Record<string, true> = { streetwear: true };

/** True if the look's legwear sits under open-toe shoes (see OPEN_TOE). Recipes list legwear before
 * shoes, but either piece may be the one being added, so both are read from `chosen`. */
export function legwearClash(chosen: Chosen[], styleId?: string | null): boolean {
  const shoe = chosen.find((c) => c.slot === 'Shoes');
  const legwear = chosen.find((c) => c.slot === 'Legwear');
  if (!shoe || !legwear || !OPEN_TOE.test(shoe.text)) return false;
  return !(!!styleId && SOCKS_WITH_SLIDES_STYLES[styleId] && /\bsocks\b/i.test(legwear.text) && /\bslides?\b/i.test(shoe.text));
}

/** Set fabrics: a top-half piece and a bottom in the same one read as a set (velour tracksuit, track
 * jacket and track pants, a tweed or corduroy suit), so a second color looks like a near-miss. */
const SET_FABRIC = /\b(velour|fleece|track|tweed|corduroy|velvet|terry)\b/i;
/** A sweatsuit: sweatshirt or hoodie over sweatpants (joggers are separates) */
const SWEAT_TOP = /\b(sweatshirt|hoodie)\b/i;
const SWEAT_BOTTOM = /\b(sweatpants|sweat shorts)\b/i;
/** Names that say the piece belongs to a set ("matching tailored trousers", "ribbed knit set top") */
const MATCHING = /\b(matching|co-ord|set|two-piece)\b/i;
/** The jacket of a suit: a "matching" tailored bottom matches this layer rather than the top under it */
const SUIT_JACKET = /\b(blazer|jacket)\b/i;
/** Knit and sweat sets are a top and a bottom; a blazer or jacket over one is a separate */
const KNIT_SET = /\b(knit|sweat|ribbed|jersey)\b/i;
const TOP_HALF = /^(Top|Layer)$/;

/** Pairs of indexes into `chosen` that form a set, earlier piece first. Each bottom pairs with at
 * most one top-half piece (top or layer): the same set fabric, a sweatshirt or hoodie over
 * sweatpants, or a "matching"/"set" name, where a matching tailored bottom goes with the blazer or
 * jacket over the top when there is one (a suit), else (and always for a knit or sweat set) with the
 * top. Another layer over a matching knit set is a contrast piece, not part of it. A printed piece
 * (graphic sweatshirt) is never part of a set, and dresses and one-piece suits are one color already. */
export function setPairs(chosen: Chosen[]): [number, number][] {
  const pairs: [number, number][] = [];
  const fabricOf = (t: string) => t.match(SET_FABRIC)?.[1].toLowerCase();
  chosen.forEach((bottom, b) => {
    if (bottom.slot !== 'Bottom' || PRINT.test(bottom.text)) return;
    const tops = chosen.map((c, i) => ({ ...c, i })).filter((c) => TOP_HALF.test(c.slot) && !PRINT.test(c.text));
    const fabric = fabricOf(bottom.text);
    const matching = MATCHING.test(bottom.text);
    const partner =
      (fabric ? tops.find((c) => fabricOf(c.text) === fabric) : undefined) ??
      (SWEAT_BOTTOM.test(bottom.text) ? tops.find((c) => SWEAT_TOP.test(c.text)) : undefined) ??
      (matching ? ((KNIT_SET.test(bottom.text) ? undefined : tops.find((c) => c.slot === 'Layer' && SUIT_JACKET.test(c.text))) ?? tops.find((c) => c.slot === 'Top')) : undefined) ??
      tops.find((c) => c.slot === 'Top' && MATCHING.test(c.text));
    if (partner) pairs.push(partner.i < b ? [partner.i, b] : [b, partner.i]);
  });
  return pairs;
}

/* Shape balance, on garments.ts's volume and length traits. A full shape on each half reads
 * shapeless even when neither piece is called oversized: a puff-sleeve blouse over an A-line skirt,
 * a boxy tee over flared jeans. The VOLUME words count too (a fabric word can soften "barrel-leg"
 * below the trait cutoff), so this covers what the VOLUME filter catches plus the in-between cuts. */
/** Tops past this volume read loose: oversized and boxy (0.8+), peasant (0.6); a plain hoodie or
 * relaxed tee (0.5) is everyday ease, not volume */
const FULL_TOP = 0.6;
/** Sleeves that put volume on the top half whatever the body's fit */
const FULL_SLEEVE = /\b(bell|puff|balloon|bishop|flutter)[ -]sleeves?\b|\bpuff-sleeve\b|\bpeasant\b|\bruffle\b/i;
/** Bottoms and dresses that flare or stand away from the body; flare leggings hug to the knee */
const FULL_BOTTOM = /\b(flared|flare|bell-bottoms?|a-line|tiered|full|circle|skater|bubble|balloon|palazzo|culottes|prairie)\b(?![^,]*\bleggings\b)/i;
/** Layers that add bulk: an ordinary jacket over a fitted base is the point of layering */
const FULL_LAYER = 0.8;
/** Skin-tight on both halves (fitted tee and skinny jeans, bodysuit and pencil skirt) */
const TIGHT = -0.8;
/** Aesthetics that want a body-skimming line head to toe: Y2K and feminine bodycon */
const TIGHT_OK = /^(y2k|feminine)$/;
/** A cropped top: the length trait of "cropped" pieces */
const CROPPED = -0.8;
const LOW_RISE = /\blow-rise\b/i;
/** Long over long: a tunic or longline top (0.4+) or a coat (0.6+) over a maxi (0.9+) */
const LONG_TOP = 0.4;
const LONG_LAYER = 0.6;
const MAXI = 0.9;
/** What gives a long column a waist: a belt, a wrap, a fitted bodice */
const WAISTED = /\b(belted|wrap|waist|waisted|fit-and-flare|empire|corset|bodice)\b/i;

export interface ShapeIssues {
  /** a full shape on the top half (top, or a bulky layer over a dress) and on the bottom half */
  volumeBoth: boolean;
  /** skin-tight top on skin-tight bottom, outside the aesthetics that want it */
  tightBoth: boolean;
  /** a cropped top over a low-rise bottom: the gap shows the hips instead of the waist */
  croppedLowRise: boolean;
  /** a tunic over a long full skirt, or a long coat over a maxi with no waist */
  longOverLong: boolean;
}

/** How the top and bottom halves of a look sit together, from the volume and length traits.
 * Dresses are judged only with a layer over them. */
export function shapeIssues(chosen: Chosen[], styleId?: string | null): ShapeIssues {
  const at = (slot: string) => chosen.filter((c) => c.slot === slot).map((c) => ({ text: c.text, ...traitsOf(slot, c.text).axes }));
  const [top] = at('Top'), [layer] = at('Layer'), [bottom] = at('Bottom'), [main] = at('Main piece');
  const fullTop = !!top && ((top.volume ?? 0) >= FULL_TOP || FULL_SLEEVE.test(top.text) || VOLUME.test(top.text));
  const fullLayer = !!layer && ((layer.volume ?? 0) >= FULL_LAYER || VOLUME_LAYER.test(layer.text));
  const fullBottom = (b: typeof bottom) => !!b && ((b.volume ?? 0) >= FULL_TOP || FULL_BOTTOM.test(b.text) || VOLUME.test(b.text));
  const lower = bottom ?? (layer ? main : undefined);
  const longOverLong =
    !!lower && (lower.length ?? 0) >= MAXI &&
    ((!!top && (top.length ?? 0) >= LONG_TOP && fullBottom(lower)) || (!!layer && (layer.length ?? 0) >= LONG_LAYER && !WAISTED.test(lower.text) && !WAISTED.test(layer.text)));
  return {
    volumeBoth: (bottom ? fullTop || fullLayer : fullLayer) && fullBottom(lower),
    tightBoth: !!top && !!bottom && (top.volume ?? 0) <= TIGHT && (bottom.volume ?? 0) <= TIGHT && !TIGHT_OK.test(styleId ?? ''),
    croppedLowRise: !!top && !!bottom && (top.length ?? 0) <= CROPPED && LOW_RISE.test(bottom.text),
    longOverLong,
  };
}

/* Pieces from different worlds, on the vibes garments.ts reads from each name (shoes, bag and
 * accessories included). Two pieces whose vibes are opposites read as two outfits: a slinky viscose
 * camisole with boat shoes, a straw tote with a tweed blazer. Strong pairs are filtered per slot;
 * all of them cost in the look's score. A pair is fine when both vibes belong to the look's aesthetic
 * (grunge is edgy and sweet by design, coastal is preppy and beachy). */
const OPPOSITES: [Vibe, Vibe, 'strong' | 'soft'][] = [
  ['slinky', 'preppy', 'strong'],
  ['beach', 'scholarly', 'strong'],
  ['slinky', 'scholarly', 'soft'],
  ['beach', 'preppy', 'soft'],
  ['sporty', 'scholarly', 'soft'],
  ['edgy', 'sweet', 'soft'],
];
/** Leather makes every shoe and bag read edgy; only bold or hard-detailed ones (combat boots,
 * studs, chains: detail 0.4+) count as edgy against a sweet piece */
const EDGY_ACCESSORY_DETAIL = 0.4;
/** Vibes that name a world an aesthetic can stay out of. Playful (a mini bag, a cropped hem), glam
 * (any clutch), sweet, romantic and earthy ride on size and trim words, so they're left to the
 * essence and the aesthetic's own word lists. */
const AVOIDABLE: Vibe[] = ['casual', 'sporty', 'edgy', 'polished', 'beach', 'preppy', 'scholarly', 'slinky'];
/** The register an occasion itself asks for, which no aesthetic's avoid words overrule on shoes,
 * bags and accessories: dressy occasions want polished ones (streetwear's chunky loafers and
 * structured crossbody at work, Y2K's mules and heels on a date), off-duty ones casual and sporty
 * ones (old money's canvas tote and boat shoes, feminine sandals and mary jane sneakers on a
 * weekend). World vibes (edgy, preppy, scholarly, beach, slinky) stay avoided at every occasion. */
const OCCASION_REGISTER: Record<string, Vibe[]> = {
  everyday: ['casual', 'sporty'],
  weekend: ['casual', 'sporty'],
  work: ['polished'],
  date: ['polished'],
  event: ['polished'],
};

/** A piece's vibes as the opposites see them: plain leather shoes and bags aren't edgy (see
 * EDGY_ACCESSORY_DETAIL), nor are crafted ones whose detail is embroidery or fringe (an
 * embroidered leather tote is earthy, not hard), and a preppy piece isn't sporty (a polo or tennis
 * sneaker is clubhouse, not gym). Cached per slot and text like traitsOf, since the same pieces are
 * judged in every candidate look; callers only read the set. */
const worldVibesCache = new Map<string, Map<string, ReadonlySet<Vibe>>>();
function worldVibes(c: Chosen): ReadonlySet<Vibe> {
  let bySlot = worldVibesCache.get(c.slot);
  if (!bySlot) worldVibesCache.set(c.slot, (bySlot = new Map()));
  const hit = bySlot.get(c.text);
  if (hit) return hit;
  const t = traitsOf(c.slot, c.text);
  const vibes = new Set(t.vibes);
  if (/^(Shoes|Bag)$/.test(c.slot) && ((t.axes.detail ?? 0) < EDGY_ACCESSORY_DETAIL || vibes.has('earthy'))) vibes.delete('edgy');
  if (vibes.has('preppy')) vibes.delete('sporty');
  bySlot.set(c.text, vibes);
  return vibes;
}

export interface VibeIssues {
  /** opposite vibe pairs on two different pieces, outside the aesthetic's own mix ("slinky/preppy") */
  strong: string[];
  soft: string[];
  /** pieces whose vibe the aesthetic's avoid words carry (an old-money look's edgy studded bag):
   * judged on shoes, bags and accessories, the slots widened past the aesthetic's own recipes, and
   * not for the register the occasion asks for (see OCCASION_REGISTER) */
  avoided: number;
}

export function vibeIssues(chosen: Chosen[], styleId?: string | null, occasionId?: string): VibeIssues {
  const style = STYLES.find((s) => s.id === styleId);
  const own = new Set(style?.vibes ?? []);
  const vibes = chosen.map(worldVibes);
  const issues: VibeIssues = { strong: [], soft: [], avoided: 0 };
  for (const [a, b, kind] of OPPOSITES) {
    if (own.has(a) && own.has(b)) continue;
    if (vibes.some((va, i) => va.has(a) && vibes.some((vb, j) => j !== i && vb.has(b)))) issues[kind].push(`${a}/${b}`);
  }
  const register = OCCASION_REGISTER[occasionId ?? ''] ?? [];
  const avoid = (style?.avoidVibes ?? []).filter((v) => AVOIDABLE.includes(v) && !register.includes(v));
  issues.avoided = chosen.filter((c, i) => /^(Shoes|Bag|Accessory)$/.test(c.slot) && avoid.some((v) => vibes[i].has(v))).length;
  return issues;
}

/** True if adding `garment` in `slot` keeps the look cohesive alongside `chosen`. `styleId` is the
 * look's aesthetic, for the one rule with an aesthetic exception (boots on summer clothes). */
export function fitsTheLook(slot: string, garment: string, chosen: Chosen[], styleId?: string | null): boolean {
  // Balance: at most one loose piece among top, bottom and dress; a bulky layer counts too
  if (isClothing(slot)) {
    const loose = (s: string, t: string) => (s === 'Layer' ? VOLUME_LAYER.test(t) : VOLUME.test(t));
    if (loose(slot, garment) && chosen.some((c) => isClothing(c.slot) && loose(c.slot, c.text))) return false;
  }
  // One statement piece across the whole look, accessories included
  if (isStatement(slot, garment) && chosen.some((c) => isStatement(c.slot, c.text))) return false;
  // At most two loud pieces across the whole look (corset, punk pants, military jacket and
  // fingerless gloves together read as a costume)
  if (isLoud(slot, garment) && chosen.filter((c) => isLoud(c.slot, c.text)).length >= MAX_LOUD) return false;
  // One print across the whole look, shoes and bag included
  if (PRINT.test(garment) && chosen.some((c) => PRINT.test(c.text))) return false;
  // A plain blazer goes with sneakers; a velvet or satin one is evening wear
  const dressy = (t: string) => DRESSY_CLOTHES.test(t.replace(/\bblazer\b/gi, ''));
  // Shoes follow the dressiness and the weather of the clothes
  if (slot === 'Shoes') {
    const clothes = chosen.filter((c) => isClothing(c.slot));
    if (DRESSY_SHOES.test(garment) && clothes.some((c) => SPORTY_CLOTHES.test(c.text))) return false;
    if (SPORTY_SHOES.test(garment) && clothes.some((c) => dressy(c.text))) return false;
    if (shoeSeasonClash(garment, chosen, styleId)) return false;
  }
  // No tights or socks under open-toe shoes, whichever of the two is added second
  if ((slot === 'Shoes' || slot === 'Legwear') && legwearClash([...chosen.filter((c) => c.slot !== slot), { slot, text: garment }], styleId)) return false;
  // Clothes don't mix sporty and dressy pieces either (track pants under a satin top)
  if (isClothing(slot)) {
    const clothes = chosen.filter((c) => isClothing(c.slot));
    if (SPORTY_CLOTHES.test(garment) && clothes.some((c) => dressy(c.text))) return false;
    if (dressy(garment) && clothes.some((c) => SPORTY_CLOTHES.test(c.text))) return false;
  }
  // Pieces from one world: no strong opposite vibe pair (see OPPOSITES)
  return vibeIssues([...chosen, { slot, text: garment }], styleId).strong.length <= vibeIssues(chosen, styleId).strong.length;
}
