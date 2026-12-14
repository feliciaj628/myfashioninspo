/* Garment traits: what a piece is like, read from its name (plus any fabric and cut words), so outfits
 * can be judged as a whole. A garment's head noun ("jacket", "midi skirt", "loafers") gives the base;
 * modifier words ("oversized", "satin", "studded", "pointed") adjust it. New catalog garments get
 * traits automatically as long as their words are listed here; `traitsOf` reports when no head noun
 * matched, and scripts/outfit-metrics.ts lists any such garment.
 *
 * Axes run -1..1; null means the name says nothing about it (a plain "tee" has no detail scale).
 *   volume     fitted -1 … oversized +1         structure  fluid/draped -1 … stiff/tailored +1
 *   line       curved/soft -1 … straight/angular +1   length  compact/short -1 … long/elongated +1
 *   texture    smooth -1 … textured/nubby +1    detail     dainty -1 … bold/large-scale +1
 *   edge       soft/sweet -1 … sharp/hard +1
 * formality runs 0.5 (lounge) … 5 (black tie); warmth runs -1 (summer-light) … +1 (winter-warm). */

/* Vibes: what world a piece comes from. Most are moods; four name a specific world, so pieces from
 * opposite worlds can be kept apart (see vibeIssues in cohesion.ts): preppy (polos, cable knits,
 * boat shoes), scholarly (tweed, brogues, satchels), beach (flat sandals, straw, canvas totes) and
 * slinky (camisoles, slips, a satin or viscose mini). */
export type Vibe = 'sporty' | 'casual' | 'polished' | 'romantic' | 'edgy' | 'earthy' | 'sweet' | 'glam' | 'playful' | 'ethereal' | 'preppy' | 'scholarly' | 'beach' | 'slinky';

export const AXES = ['volume', 'structure', 'line', 'length', 'texture', 'detail', 'edge'] as const;
export type Axis = (typeof AXES)[number];

export interface GarmentTraits {
  formality: number;
  warmth: number;
  /** -1..1 per axis, or null when the garment's words don't say */
  axes: Record<Axis, number | null>;
  vibes: ReadonlySet<Vibe>;
  /** false when no head noun matched and the slot's default was used */
  known: boolean;
}

/** Partial traits: f = formality (absolute for heads, a delta for modifiers), w = warmth, then axes */
interface T {
  f?: number;
  w?: number;
  vol?: number;
  st?: number;
  line?: number;
  len?: number;
  tex?: number;
  det?: number;
  edge?: number;
  v?: Vibe[];
}

/* Head nouns, most specific first: the first pattern that matches names the garment. Shoes, bags and
 * accessories come before clothing so "top-handle bag" is a bag and "belt bag" isn't a belt; dresses
 * and suits come before bottoms and tops so "shirt dress" is a dress and "trouser suit" a suit. */
const HEADS: [RegExp, T][] = [
  // Shoes
  [/\b(sneakers|trainers|high-tops)\b/, { f: 1, st: -0.2, v: ['sporty', 'casual'] }],
  [/\bskate shoes\b/, { f: 1, v: ['sporty', 'casual', 'playful'] }],
  [/\bflip-flops\b/, { f: 0.5, w: -1, v: ['casual'] }],
  [/\bcombat boots\b/, { f: 2, w: 0.3, st: 0.8, edge: 1, det: 0.4, v: ['edgy'] }],
  [/\bwestern boots\b/, { f: 2, edge: 0.3, det: 0.4, v: ['earthy'] }],
  [/\bknee-high boots\b/, { f: 3.3, w: 0.4, line: 0.6, len: 0.6, st: 0.5, v: ['polished'] }],
  [/\bboots\b/, { f: 2.6, w: 0.3, st: 0.5 }],
  [/\b(heels|pumps|stilettos?)\b/, { f: 4.4, line: 0.4, edge: 0.3, v: ['polished'] }],
  [/\bslingbacks\b/, { f: 4, line: 0.3, v: ['polished'] }],
  [/\bsandals\b/, { f: 2.2, w: -1, v: ['casual'] }],
  [/\bespadrilles?\b/, { f: 2, w: -1, tex: 0.4, v: ['earthy', 'casual'] }],
  [/\bwedges\b/, { f: 3, w: -0.6 }],
  [/\bclogs\b/, { f: 2, tex: 0.3, v: ['earthy'] }],
  [/\bmules\b/, { f: 3.3, line: 0.2, v: ['polished'] }],
  [/\bmary janes?\b/, { f: 3, line: -0.6, det: -0.3, edge: -0.6, v: ['sweet'] }],
  [/\bballet flats\b/, { f: 3, line: -0.5, det: -0.6, edge: -0.6, v: ['sweet', 'polished'] }],
  [/\bflats\b/, { f: 3, det: -0.3, v: ['polished'] }],
  [/\bloafers\b/, { f: 3, st: 0.6, line: 0.3, v: ['polished'] }],
  [/\boxfords?\b|\boxford shoes\b/, { f: 3.2, st: 0.8, line: 0.6, v: ['polished'] }],
  [/\bboat shoes\b/, { f: 2.2, v: ['polished', 'casual'] }],
  [/\bcreepers\b/, { f: 2, det: 0.8, edge: 0.6, v: ['edgy'] }],
  [/\bshoes\b/, { f: 2.5 }],
  // Bags
  [/\bclutch\b/, { f: 4.5, det: 0, v: ['glam'] }],
  [/\bbackpack\b/, { f: 1.2, v: ['casual'] }],
  [/\bbelt bag\b/, { f: 1, v: ['sporty', 'casual'] }],
  [/\bmessenger bag\b/, { f: 1.6, v: ['casual'] }],
  [/\btote(?: bag)?\b/, { f: 2.2, vol: 0.4 }],
  [/\bsatchel\b|\bbriefcase bag\b/, { f: 3.3, st: 0.8, v: ['polished'] }],
  [/\b(top-handle|box) (?:mini )?bag\b/, { f: 3.6, st: 0.9, line: 0.4, v: ['polished'] }],
  // Crossbody, hobo and sling bags are off-duty bags: fine with jeans, too casual for tailoring
  [/\b(crossbody|hobo|sling) (?:mini )?bag\b/, { f: 2.2, v: ['casual'] }],
  [/\b(bag|purse)\b/, { f: 2.6 }],
  // Accessories
  [/\bsunglasses\b/, { f: 2, v: ['playful'] }],
  [/\b(beanie|baseball cap|trucker hat|bucket hat|bandana)\b/, { f: 1, v: ['casual'] }],
  [/\bberet\b/, { f: 2.4, v: ['playful'] }],
  [/\bhat\b/, { f: 2.4 }],
  [/\bchoker\b/, { f: 2.6, edge: 0.4 }],
  [/\b(necklaces?|pendant|brooch)\b/, { f: 3 }],
  [/\bearrings?\b|\bear cuff\b/, { f: 3 }],
  [/\b(bracelets?|bangles?|cuff|rings?|anklet)\b/, { f: 2.8 }],
  [/\bwatch\b/, { f: 3.2, v: ['polished'] }],
  [/\bbelt\b/, { f: 2.6 }],
  [/\bgloves\b|\bsleeves\b/, { f: 2.4, v: ['edgy'] }],
  [/\b(hair clips?|claw clip|hair pins?|hair comb|hair vine|headband|scrunchie|hair bow|hair ribbon)\b/, { f: 2, det: -0.4 }],
  [/\bwallet chain\b/, { f: 1.6, edge: 0.8, v: ['edgy'] }],
  [/\b(arm|leg) warmers\b/, { f: 1.4, w: 0.6, tex: 0.6, v: ['playful'] }],
  // Legwear
  [/\btights\b/, { f: 2.6, w: 0.3 }],
  [/\bsocks\b/, { f: 1.4, v: ['casual'] }],
  // Main pieces: suits and dresses
  [/\b(tuxedo|trouser|pantsuit|three-piece|double-breasted) suit\b|\bpantsuit\b|\bsuit\b/, { f: 4.4, st: 0.8, line: 0.8, len: 0.5, v: ['polished'] }],
  [/\bjumpsuit\b/, { f: 3.6, line: 0.4, len: 0.6 }],
  [/\bgown\b/, { f: 5, len: 1, v: ['glam'] }],
  [/\bt-shirt dress\b/, { f: 1.5, vol: 0.5, st: -0.6, v: ['casual'] }],
  [/\bsweater dress\b/, { f: 2.2, w: 0.8, st: -0.6, tex: 0.5, v: ['casual'] }],
  [/\bshirt dress\b/, { f: 2.8, st: 0.3, line: 0.4, v: ['polished'] }],
  [/\bslip (?:mini |maxi )?dress\b/, { f: 3.4, st: -1, line: -0.4, w: -0.6, v: ['romantic'] }],
  [/\bsundress\b/, { f: 2, w: -1, line: -0.4, v: ['sweet', 'casual'] }],
  [/\bbabydoll (?:dress|top)\b/, { f: 2.4, vol: 0.4, line: -0.6, len: -0.6, edge: -0.6, v: ['sweet'] }],
  [/\bsheath dress\b/, { f: 4, vol: -1, st: 0.7, line: 0.6, v: ['polished'] }],
  [/\bcocktail dress\b/, { f: 4.5, v: ['glam'] }],
  [/\bdress\b/, { f: 3, st: -0.3 }],
  // Outer layers
  [/\btrench(?: coat)?\b/, { f: 3.5, st: 0.7, line: 0.8, len: 0.8, v: ['polished'] }],
  [/\bcoat\b/, { f: 3.6, w: 1, st: 0.6, len: 0.6, v: ['polished'] }],
  [/\b(moto|biker) jacket\b/, { f: 2.4, st: 0.8, line: 0.8, edge: 1, len: -0.4, v: ['edgy'] }],
  [/\bleather jacket\b/, { f: 2.5, st: 0.8, line: 0.6, edge: 0.9, v: ['edgy'] }],
  [/\bdenim jacket\b|\bjean jacket\b/, { f: 1.6, st: 0.5, v: ['casual'] }],
  [/\bbomber jacket\b/, { f: 1.8, vol: 0.4, v: ['casual', 'sporty'] }],
  [/\b(varsity|coach|track) jacket\b/, { f: 1.2, v: ['sporty', 'playful'] }],
  [/\bpuffer (?:jacket|vest)\b/, { f: 1.2, w: 1, vol: 1, v: ['sporty'] }],
  [/\bwindbreaker\b/, { f: 1, w: -0.2, v: ['sporty'] }],
  [/\bfleece\b/, { f: 1, w: 1, tex: 0.5, v: ['sporty', 'casual'] }],
  [/\bfaux fur (?:jacket|stole|shrug)\b/, { f: 3.8, w: 1, vol: 0.5, tex: 1, det: 0.8, v: ['glam'] }],
  [/\bblazer\b/, { f: 3.6, st: 0.9, line: 0.8, v: ['polished'] }],
  [/\bjacket\b/, { f: 2.6, st: 0.6 }],
  [/\b(bolero|shrug)\b/, { f: 3.6, len: -0.8, line: -0.4, v: ['romantic'] }],
  [/\b(stole|shawl)\b|\bevening wrap\b|\bcashmere wrap\b|\bfine-knit wrap\b/, { f: 4.4, st: -0.8, line: -0.6, v: ['glam'] }],
  [/\bkimono\b/, { f: 2, st: -1, vol: 0.6, len: 0.6, v: ['earthy'] }],
  [/\bvest\b/, { f: 2.6, st: 0.4, line: 0.4, v: ['polished'] }],
  [/\bcardigan\b/, { f: 2.2, w: 0.6, st: -0.6, line: -0.2, tex: 0.3, edge: -0.4, v: ['casual'] }],
  // Bottoms
  [/\bjeans\b/, { f: 1.6, st: 0.4, v: ['casual'] }],
  [/\b(leggings|sweatpants|joggers)\b/, { f: 0.8, vol: 0, st: -1, v: ['sporty'] }],
  [/\btrack pants\b|\bparachute pants\b/, { f: 1, vol: 0.6, st: -0.6, v: ['sporty'] }],
  [/\bpajama pants\b/, { f: 0.6, vol: 0.6, st: -1, v: ['casual', 'playful'] }],
  [/\bcargo (?:pants|jeans|trousers|mini skirt)\b/, { f: 1.4, vol: 0.7, tex: 0.3, v: ['casual'] }],
  [/\bshorts\b/, { f: 1.2, w: -0.8, len: -1, v: ['casual'] }],
  [/\bpencil skirt\b/, { f: 4, vol: -1, st: 0.7, line: 0.9, v: ['polished'] }],
  [/\bslip (?:midi |mini |maxi )?skirt\b/, { f: 3.3, st: -1, line: -0.4, v: ['romantic'] }],
  // A plain woven skirt holds its shape; drape words in the name or fabric ("fluid", "tiered",
  // "bias-cut") pull it soft. Without this a plain "midi skirt" had no structure at all, so it read
  // as a perfect match for types that need movement.
  [/\bskirt\b/, { f: 2.8, st: 0.2, line: 0.2 }],
  [/\bchinos\b/, { f: 2.5, st: 0.4, v: ['polished', 'casual'] }],
  [/\bculottes\b/, { f: 3, vol: 0.7, st: -0.2 }],
  [/\b(trousers|trouser)\b/, { f: 3.5, st: 0.6, line: 0.7, v: ['polished'] }],
  [/\bpants\b/, { f: 2.4 }],
  // Tops
  [/\bcorset top\b|\bcorset\b/, { f: 3, vol: -1, st: 0.6, line: -0.6, det: 0.4, v: ['romantic', 'glam'] }],
  [/\b(t-shirt|tee)\b/, { f: 1.1, st: -0.4, v: ['casual'] }],
  [/\b(tank top|tank)\b/, { f: 1.3, w: -0.8, st: -0.4, v: ['casual'] }],
  [/\b(camisole|cami)\b|\bcami top\b/, { f: 2.6, w: -0.8, st: -0.8, line: -0.3, v: ['romantic'] }],
  [/\bbodysuit\b/, { f: 2.6, vol: -1, st: -0.4 }],
  [/\b(hoodie|sweatshirt)\b/, { f: 1, w: 0.7, vol: 0.5, st: -0.4, v: ['sporty', 'casual'] }],
  [/\b(quarter-zip|half-zip)\b/, { f: 2, w: 0.5, v: ['sporty'] }],
  [/\bpolo\b/, { f: 2.5, st: 0.3, v: ['polished', 'sporty'] }],
  [/\bhenley\b/, { f: 1.6, v: ['casual'] }],
  [/\bblouse\b/, { f: 3, st: -0.3, v: ['polished'] }],
  [/\bshell(?: top)?\b/, { f: 3.4, st: 0, line: 0.3, v: ['polished'] }],
  [/\bshirt\b/, { f: 2.6, st: 0.4, line: 0.4 }],
  [/\bturtleneck\b|\bmock-neck\b/, { f: 2.8, w: 0.6, vol: -0.5, line: 0.5, v: ['polished'] }],
  [/\b(sweater|pullover|jumper|crewneck)\b/, { f: 2.2, w: 0.8, st: -0.4, tex: 0.3, v: ['casual'] }],
  [/\btunic\b/, { f: 2, vol: 0.5, len: 0.4, v: ['earthy'] }],
  [/\b(top|long-sleeve|knit|v-neck)\b/, { f: 2.2 }],
];

/* What a slot's garment is like when no head noun matches (kept close to neutral) */
const SLOT_DEFAULT: Record<string, T> = {
  Top: { f: 2 }, Bottom: { f: 2.4 }, 'Main piece': { f: 3 }, Layer: { f: 2.6 }, Legwear: { f: 2 }, Shoes: { f: 2.5 }, Bag: { f: 2.5 }, Accessory: { f: 2.6 },
};

/* Modifier words: each one that appears adds its partial traits. `f` here is a formality delta. */
const MODIFIERS: [RegExp, T][] = [
  // Volume and fit
  [/\b(oversized|slouchy|baggy)\b/, { vol: 1, f: -0.3, v: ['casual'] }],
  [/\b(boxy|boyfriend|barrel(?:-leg)?|balloon|palazzo|wide-leg|bubble)\b/, { vol: 0.8 }],
  [/\brelaxed\b/, { vol: 0.5, f: -0.1 }],
  [/\b(tiered|peasant|smocked|flowy|flowing)\b/, { vol: 0.6, st: -0.6, line: -0.6, v: ['earthy'] }],
  [/\b(fitted|skinny|bodycon)\b/, { vol: -1 }],
  [/\bslim\b/, { vol: -0.8, line: 0.4 }],
  [/\bribbed\b/, { vol: -0.5, tex: 0.3 }],
  [/\bcropped\b/, { len: -1, vol: -0.2, v: ['playful'] }],
  [/\b(mini)\b/, { len: -1, v: ['playful'] }],
  [/\bmidi\b/, { len: 0.3 }],
  [/\b(maxi|floor-length|ankle-length|longline|duster)\b/, { len: 1, line: 0.2 }],
  [/\blong(?![-\w])/, { len: 0.7 }],
  [/\b(knee-length|tea-length)\b/, { len: 0 }],
  [/\blow-rise\b/, { len: -0.4, v: ['playful'] }],
  [/\bhigh-(?:waisted|rise)\b/, { line: 0.2 }],
  // Line and structure
  [/\b(tailored|structured|crisp|sharp|double-breasted|single-breasted)\b/, { st: 1, line: 0.8, vol: -0.3, f: 0.5, v: ['polished'] }],
  [/\b(pointed|pointed-toe|pointed-collar|angular|geometric|sculptural)\b/, { line: 1, edge: 0.7, f: 0.3 }],
  [/\b(straight-leg|straight|cigarette|column|pinstripe|square-toe|square-neck)\b/, { line: 0.9 }],
  [/\b(pencil|sheath)\b/, { vol: -1, st: 0.6, line: 0.8, f: 0.6 }],
  [/\b(bias-cut|draped|cowl-neck|cowl|fluid|liquid)\b/, { st: -1, line: -0.8, v: ['romantic'] }],
  [/\bslip(?!-on)\b/, { st: -1, line: -0.5, v: ['romantic'] }],
  [/\b(wrap|ruched|sweetheart|peplum|tulip|round-toe|scalloped)\b/, { line: -1, v: ['romantic'] }],
  [/\b(off-shoulder|off-the-shoulder)\b/, { line: -0.7, w: -0.4, v: ['romantic'] }],
  [/\bone-shoulder\b/, { line: 0.3, v: ['glam'] }],
  [/\bhalter\b/, { w: -0.6, v: ['glam'] }],
  [/\b(puff-sleeve|puff sleeve|flutter)\b/, { line: -1, det: -0.3, v: ['sweet'] }],
  // A bell sleeve is a focal point in itself, not a dainty trim like a puff or flutter sleeve
  [/\b(bell sleeves?|bell-sleeve)\b/, { line: -1, det: 0.7, v: ['romantic', 'earthy'] }],
  // An A-line holds a stiff triangle; fit-and-flare is fitted then flared
  [/\ba-line\b/, { line: -0.3, vol: -0.2, st: 0.4, v: ['polished'] }],
  [/\bfit-and-flare\b/, { line: -0.4, vol: -0.2, v: ['polished'] }],
  [/\b(pleated)\b/, { st: 0.3, line: 0.3, v: ['polished'] }],
  [/\bmatching\b/, { f: 0.3, v: ['polished'] }],
  [/\bunstructured\b/, { st: -0.6 }],
  // Fabric hand words: soft, washed and crinkled cloth drapes
  [/\b(soft|washed|gauze|gauzy|crinkle|crinkled|viscose|rayon|crepe|drapey)\b/, { st: -0.5 }],
  // Skirts in firm cloth or with firm construction stand away from the body instead of moving
  [/\b(plaid|tartan|tweed|wool|twill|denim|corduroy|leather|suede|canvas|cargo|box-pleated|taffeta)\b(?=[^,]*\bskirt\b)/, { st: 0.6, line: 0.3 }],
  // Detail scale and trims
  [/\b(ruffle|ruffled|ruffle-collar)\b/, { line: -1, edge: -1, det: 0.1, v: ['romantic', 'sweet'] }],
  [/\bbows?\b|\bbow-front\b|\bribbon\b/, { det: -0.6, edge: -1, v: ['sweet'] }],
  [/\blace(?![-\w])/, { tex: 0.3, edge: -0.8, det: -0.2, v: ['romantic'] }],
  [/\blace-trim\b/, { det: -0.8, edge: -0.8, v: ['romantic', 'sweet'] }],
  [/\blace-collar\b|\bpeter pan\b|\bpointelle\b|\bpintuck\b/, { det: -0.8, edge: -1, line: -0.4, v: ['sweet'] }],
  [/\beyelet\b/, { det: -0.8, edge: -1, w: -0.5, v: ['sweet'] }],
  [/\b(dainty|delicate|thin|small|tiny|mini hair)\b/, { det: -1, edge: -0.5 }],
  [/\b(stud|pearl|pearls)\b/, { det: -0.6, edge: -0.4, f: 0.5, v: ['polished'] }],
  [/\b(statement|chunky|big|bold|oversized clutch)\b/, { det: 1 }],
  [/\b(studded|spiked|spikes)\b/, { det: 1, edge: 1, v: ['edgy'] }],
  [/\bchain(?:-strap)?\b|\bchains\b/, { det: 0.6, edge: 0.7, v: ['edgy'] }],
  [/\b(skull|skeleton|skull-print|skeleton-print)\b/, { det: 1, edge: 1, v: ['edgy'] }],
  [/\bsafety-pin\b|\bpatch-covered\b|\bgrommet\b|\beyelet belt\b|\bdouble-hole\b/, { det: 0.8, edge: 0.9, v: ['edgy'] }],
  [/\b(punk|buckle straps?)\b/, { det: 0.8, edge: 1, v: ['edgy'] }],
  [/\bfingerless\b/, { det: 0.8, edge: 0.8, v: ['edgy'] }],
  [/\bmilitary\b/, { st: 0.6, det: 0.5, edge: 0.8, v: ['edgy'] }],
  [/\b(ripped|distressed|faded|frayed|worn-in)\b/, { tex: 0.5, edge: 0.5, f: -0.6, v: ['edgy'] }],
  [/\b(band|vintage band)\b/, { det: 0.8, edge: 0.6, f: -0.3, v: ['edgy'] }],
  [/\bgraphic\b/, { det: 1, f: -0.3, v: ['playful'] }],
  [/\b(butterfly|butterfly-print|star|star-print|charm|heart)\b/, { det: -0.3, edge: -0.6, v: ['sweet', 'playful'] }],
  [/\bmoon\b/, { det: -0.4, edge: -0.4, v: ['ethereal'] }],
  [/\b(fringe|tassel)\b/, { det: 1, tex: 0.6, v: ['earthy'] }],
  [/\b(embroidered|patchwork|paisley)\b/, { det: 0.4, tex: 0.3, v: ['earthy'] }],
  // A turquoise stone is the piece people notice, not a background trim
  [/\bturquoise\b/, { det: 0.8, tex: 0.3, v: ['earthy'] }],
  [/\b(sequin|metallic|rhinestone|crystal|beaded|embellished|jeweled)\b/, { det: 1, f: 0.8, tex: 0.3, v: ['glam'] }],
  [/\b(leopard|zebra|snake|animal)\b/, { det: 1, edge: 0.6, v: ['glam'] }],
  [/\bfloral\b|\bditsy\b/, { line: -0.5, edge: -0.7, det: -0.2, v: ['romantic', 'sweet'] }],
  [/\b(gingham|polka)\b/, { line: 0.3, edge: -0.6, v: ['sweet'] }],
  [/\b(striped|stripe|breton)\b/, { line: 0.5, v: ['playful', 'casual'] }],
  [/\b(plaid|tartan|checkerboard)\b/, { line: 0.6, det: 0.3, v: ['edgy'] }],
  [/\b(houndstooth|herringbone|argyle|fair isle)\b/, { line: 0.4, tex: 0.3, v: ['polished'] }],
  [/\b(mesh|fishnet)\b/, { det: 0.6, edge: 0.8, w: -0.4, v: ['edgy'] }],
  [/\b(sheer|tulle|organza|chiffon|gauze)\b/, { st: -0.8, w: -0.8, det: -0.3, edge: -0.8, f: 0.6, v: ['ethereal'] }],
  // Fabric and material
  [/\b(leather|faux leather|patent|vinyl)\b/, { st: 0.6, edge: 0.9, f: 0.2, v: ['edgy'] }],
  [/\bsuede\b/, { tex: 0.6, edge: -0.2, v: ['earthy'] }],
  [/\b(denim|jean|chambray)\b/, { st: 0.4, v: ['casual'] }],
  [/\b(satin|silk|charmeuse|crepe de chine)\b/, { st: -0.6, tex: -0.8, f: 0.6, v: ['romantic'] }],
  [/\bvelvet\b|\bvelour\b/, { tex: 0.4, w: 0.7, f: 0.6, v: ['glam', 'romantic'] }],
  [/\b(linen|seersucker|voile|cotton gauze)\b/, { tex: 0.5, w: -1, v: ['earthy'] }],
  [/\b(wool|merino|tweed|cashmere|mohair|brushed|flannel|corduroy|shearling|thermal)\b/, { w: 0.8 }],
  [/\b(tweed|corduroy)\b/, { tex: 0.8, st: 0.5, v: ['polished', 'earthy'] }],
  [/\bflannel\b/, { tex: 0.5, v: ['edgy', 'casual'] }],
  [/\b(cashmere|fine-knit|fine-gauge|merino)\b/, { tex: -0.4, f: 0.4, v: ['polished'] }],
  [/\b(cable-knit|chunky knit|nubby|mohair|crochet|fisherman|bouclé)\b/, { tex: 1, w: 0.4, v: ['earthy'] }],
  // A knit vest is wool knitwear like the sweater it's named after ("cable-knit sweater vest")
  [/\b(sweater|knit) vest\b/, { w: 0.4 }],
  // Open-knit and crochet-look knits are summer knitwear: airy, worn over a camisole at the beach
  [/\bopen-knit\b/, { w: -0.4 }],
  [/\bknit\b/, { st: -0.5, tex: 0.2 }],
  [/\b(jersey|modal|stretch)\b/, { st: -0.9, tex: -0.4 }],
  [/\b(poplin|taffeta|oxford cotton)\b/, { st: 0.8, tex: -0.6, v: ['polished'] }],
  [/\b(canvas|nylon)\b/, { f: -0.4, v: ['casual'] }],
  [/\b(straw|woven|wicker|raffia)\b/, { tex: 0.7, w: -0.8, v: ['earthy'] }],
  // Sporty, lounge and playful details
  [/\b(track|athletic|running|trail|sporty|zip-up|zip-front|drawstring|bike shorts|biker shorts)\b/, { f: -0.5, st: -0.4, v: ['sporty'] }],
  [/\bpajama|lounge\b/, { f: -0.8, v: ['casual'] }],
  [/\b(baby tee|tinted|platform|low-rise)\b/, { v: ['playful'] }],
  [/\bplatform\b/, { det: 0.5, f: -0.2 }],
  [/\b(lug-sole|combat|lace-up)\b/, { edge: 0.6, st: 0.6 }],
  [/\b(heeled|heel)\b/, { f: 1, line: 0.3 }],
  [/\bkitten\b/, { f: 0.4, det: -0.5, edge: -0.4, v: ['sweet', 'polished'] }],
  [/\bstrappy\b/, { f: 0.5, w: -0.8, v: ['glam'] }],
  [/\b(western|espadrille|clog)\b/, { v: ['earthy'] }],
  [/\b(minimal|clean|sleek)\b/, { det: -0.5, line: 0.5, tex: -0.5, v: ['polished'] }],
  [/\b(evening|formal|tuxedo|cocktail)\b/, { f: 0.8, v: ['glam'] }],
  // Worlds (see Vibe): the pieces that say preppy, scholarly, beach or slinky at a glance. Heeled and
  // strappy sandals are evening shoes, not beach ones.
  [/\b(polo|rugby|cricket|tennis|argyle|cable-knit|sweater vest|chinos|boat shoes|boat tote|penny|seersucker|pique|crested|sailor)\b/, { v: ['preppy'] }],
  [/\b(tweed|herringbone|houndstooth|corduroy|brogues?|oxfords|oxford shoes|satchel|book bag|book tote|briefcase|sweater vest|cameo|duffle|newsboy)\b/, { v: ['scholarly'] }],
  [/\b(flip-flops|espadrilles?|straw|raffia|rope-handle|jute|seagrass|wicker|seashell|shell-embellished|sarong|kaftan|sundress|canvas tote|bermuda)\b|(?<!heeled |heel |strappy )\bsandals\b/, { v: ['beach'] }],
  [/\b(camisole|cami|bralette)\b|\bslip(?!-on)\b|\b(viscose|satin|silk|fluid|chiffon)\b(?=[^,]*\bmini\b)/, { v: ['slinky'] }],
];

// Keyed by slot, then text: a nested lookup is cheaper than building a "slot|text" string on every
// call, and this runs millions of times per Generate
const cache = new Map<string, Map<string, GarmentTraits>>();

/** Traits for one piece. `text` is the garment name with any fabric and cut words ("soft washed
 * linen wide-leg trousers"). Results are cached, since the same pieces are scored many times. */
export function traitsOf(slot: string, text: string): GarmentTraits {
  let bySlot = cache.get(slot);
  if (!bySlot) cache.set(slot, (bySlot = new Map()));
  const hit = bySlot.get(text);
  if (hit) return hit;
  const t = text.toLowerCase();
  const head = HEADS.find(([re]) => re.test(t))?.[1];
  const base = head ?? SLOT_DEFAULT[slot] ?? { f: 2.5 };
  const mods = MODIFIERS.filter(([re]) => re.test(t)).map(([, m]) => m);

  // Modifiers outweigh the head noun two to one: "fitted hoodie" reads fitted, not oversized
  const axis = (pick: (x: T) => number | undefined): number | null => {
    const fromMods = mods.map(pick).filter((x): x is number => x !== undefined);
    const fromHead = pick(base);
    if (!fromMods.length) return fromHead ?? null;
    const sum = fromMods.reduce((s, x) => s + 2 * x, fromHead ?? 0);
    const n = 2 * fromMods.length + (fromHead === undefined ? 0 : 1);
    return Math.max(-1, Math.min(1, sum / n));
  };
  const vibes = new Set<Vibe>([...(base.v ?? []), ...mods.flatMap((m) => m.v ?? [])]);
  const traits: GarmentTraits = {
    formality: Math.max(0.5, Math.min(5, (base.f ?? 2.5) + mods.reduce((s, m) => s + (m.f ?? 0), 0))),
    warmth: Math.max(-1, Math.min(1, (base.w ?? 0) + mods.reduce((s, m) => s + (m.w ?? 0), 0))),
    axes: {
      volume: axis((x) => x.vol),
      structure: axis((x) => x.st),
      line: axis((x) => x.line),
      length: axis((x) => x.len),
      texture: axis((x) => x.tex),
      detail: axis((x) => x.det),
      edge: axis((x) => x.edge),
    },
    vibes,
    known: !!head,
  };
  bySlot.set(text, traits);
  return traits;
}
