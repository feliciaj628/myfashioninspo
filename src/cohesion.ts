/* Rules that make the pieces of one outfit work together, from stylist consensus:
 * - balance volume with fit: one loose piece, paired with something fitted or defined
 * - one statement piece: a single focal point, everything else calm
 * - one print, counted across clothes, shoes and bag
 * - keep shoes in the outfit's dressiness: no pumps with leggings, no running shoes with satin
 * Each rule judges a candidate garment against the pieces already chosen for the look. */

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

export interface Chosen {
  slot: string;
  /** full text of the piece: fabric, cut and garment name */
  text: string;
}

const isClothing = (slot: string) => /^(Top|Bottom|Main piece|Layer)$/.test(slot);

/** True if adding `garment` in `slot` keeps the look cohesive alongside `chosen`. */
export function fitsTheLook(slot: string, garment: string, chosen: Chosen[]): boolean {
  // Balance: at most one loose piece among top, bottom and dress; a bulky layer counts too
  if (isClothing(slot)) {
    const loose = (s: string, t: string) => (s === 'Layer' ? VOLUME_LAYER.test(t) : VOLUME.test(t));
    if (loose(slot, garment) && chosen.some((c) => isClothing(c.slot) && loose(c.slot, c.text))) return false;
  }
  // One statement piece across the whole look, accessories included
  const isStatement = (s: string, t: string) => STATEMENT.test(t) || (isClothing(s) && STATEMENT_CLOTHING_ONLY.test(t));
  if (isStatement(slot, garment) && chosen.some((c) => isStatement(c.slot, c.text))) return false;
  // One print across the whole look, shoes and bag included
  if (PRINT.test(garment) && chosen.some((c) => PRINT.test(c.text))) return false;
  // A plain blazer goes with sneakers; a velvet or satin one is evening wear
  const dressy = (t: string) => DRESSY_CLOTHES.test(t.replace(/\bblazer\b/gi, ''));
  // Shoes follow the dressiness of the clothes
  if (slot === 'Shoes') {
    const clothes = chosen.filter((c) => isClothing(c.slot));
    if (DRESSY_SHOES.test(garment) && clothes.some((c) => SPORTY_CLOTHES.test(c.text))) return false;
    if (SPORTY_SHOES.test(garment) && clothes.some((c) => dressy(c.text))) return false;
  }
  // Clothes don't mix sporty and dressy pieces either (track pants under a satin top)
  if (isClothing(slot)) {
    const clothes = chosen.filter((c) => isClothing(c.slot));
    if (SPORTY_CLOTHES.test(garment) && clothes.some((c) => dressy(c.text))) return false;
    if (dressy(garment) && clothes.some((c) => SPORTY_CLOTHES.test(c.text))) return false;
  }
  return true;
}
