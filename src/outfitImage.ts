// The image request the browser sends, and its validation. The browser only describes the outfit
// (which pieces, colors, fabrics, cuts); the server checks every value against the site's own
// catalog and writes the prompt itself (buildPrompt in catalog.ts), so the endpoint can't be used
// to generate arbitrary pictures on the site's image credits.

import { ENGINE_COLORS } from './engine.js';
import { FORMULAS } from './formulas.js';
import { BODY_MATRIX_TYPES, ESSENCES, KIBBE, OCCASIONS, STYLES, type FabricSet } from './styleData.js';
import { MODEL_SIZES, type ItemSpec, type ModelSize, type Outfit } from './types.js';

/** One piece as the server needs it to describe the garment. */
export type ImagePiece = Pick<ItemSpec, 'slot' | 'label' | 'ownColor' | 'fabric' | 'cut'> & {
  color: string;
  /** styling words the engine attached to this piece (Kibbe/essence/aesthetic), used as mood words */
  vibe: string[];
  /** a piece the user named in Likes: its label is their own words, not a catalog garment */
  liked: boolean;
};

export interface ImageRequest {
  /** seeds the backdrop choice and the image model, so one look always renders the same */
  outfitId: string;
  occasion: string;
  modelSize: ModelSize;
  /** primary Kibbe type id: sets the model's frame (height, bone structure, curves); null = none */
  kibbe: string | null;
  pieces: ImagePiece[];
  /** the user's dislikes, kept out of the backdrop and mood words */
  dislikes: string[];
}

const SLOTS = new Set(['Top', 'Bottom', 'Main piece', 'Layer', 'Legwear', 'Shoes', 'Bag', 'Accessory']);
const LIMITS = { pieces: 8, cut: 6, vibe: 6, dislikes: 30, label: 160, phrase: 60, likedLabel: 50, likedWords: 6 };
/** A liked phrase must name a garment kind the engine matches likes on (see GARMENT_SYNONYMS) */
const GARMENT_KIND = /jacket|blazer|coat|trench|cardigan|jumpsuit|dress|skirt|jean|denim|trouser|pant|boot|sneaker|trainer|heel|pump|sweater|knit|jumper|blouse|shirt|bag|purse|tote|clutch|loafer|jewel|earring|necklace|bracelet|ring|scarf|scarves|sunglasses|watch|belt/i;
const words = (s: string) => s.toLowerCase().split(/[\s-]+/).filter(Boolean);

/** Everything the engine can put into a piece, collected from the catalog once. */
const CATALOG = (() => {
  const garmentWords = new Set<string>();
  const fabrics = new Set<string>();
  const cutPhrases = new Set<string>();
  const moods = new Set<string>();
  const addWords = (s: string) => words(s).forEach((w) => garmentWords.add(w));

  // Garment names: every recipe option, plus Kibbe jean cuts that replace a generic jeans cut
  Object.values(FORMULAS).flat().forEach((f) => f.pieces.forEach((p) => p.options.forEach(addWords)));
  const fabricFamilies = (set: FabricSet) => [set.shirt, set.jersey, set.knit, set.bottom, set.skirt ?? [], set.dress, set.outer].flat();
  for (const k of KIBBE) {
    [...fabricFamilies(k.fabric), ...fabricFamilies(k.fabric.casual), ...k.fabric.jeans.denim].forEach((f) => fabrics.add(f.toLowerCase()));
    k.fabric.jeans.cuts.forEach(addWords);
  }
  // Cut details: every Body Matrix phrase (as "with …" for sleeves), plus the engine's own tucks
  for (const bm of BODY_MATRIX_TYPES) {
    for (const [field, list] of Object.entries(bm.details)) {
      for (const phrase of list ?? []) {
        cutPhrases.add(field === 'sleeve' ? `with ${phrase}` : phrase);
        addWords(phrase); // hem retuning writes these into the garment name ("midi skirt")
      }
    }
  }
  cutPhrases.add('tucked-in');
  // Belts get placed on the bottom: "slim belt worn at the waist of the pleated trousers"
  ['worn', 'at', 'the', 'waist', 'of'].forEach((w) => garmentWords.add(w));
  // Mood words: every keyword the engine can mix into a piece's query, word by word (the query is
  // split on spaces, so "quiet luxury" arrives as "quiet" and "luxury")
  for (const o of [...KIBBE, ...ESSENCES, ...STYLES, ...OCCASIONS]) o.keywords.forEach((k) => k.toLowerCase().split(' ').forEach((w) => moods.add(w)));
  return { garmentWords, fabrics, cutPhrases, moods };
})();

const str = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max && /^[\w '&/(),.-]+$/.test(v) ? v.trim().toLowerCase() : null);
const list = (v: unknown, max: number, each: number) => (Array.isArray(v) && v.length <= max ? v.map((x) => str(x, each)) : null);

/** Rejects anything that isn't an outfit the engine could have produced. Returns an error message. */
export function parseImageRequest(body: unknown): ImageRequest | string {
  if (!body || typeof body !== 'object') return 'Request must be a JSON object';
  const b = body as Record<string, unknown>;
  if (typeof b.outfitId !== 'string' || !/^outfit-\d{1,12}-\d{1,3}$/.test(b.outfitId)) return 'Invalid outfit id';
  if (!OCCASIONS.some((o) => o.id === b.occasion)) return 'Invalid occasion';
  if (!MODEL_SIZES.some(([id]) => id === b.modelSize)) return 'Invalid model size';
  // Links signed before Kibbe was sent have no `kibbe`; they keep rendering as they did
  const kibbe = b.kibbe ?? null;
  if (kibbe !== null && !KIBBE.some((k) => k.id === kibbe)) return 'Invalid Kibbe type';
  // Dislikes only ever remove words from the prompt, so any short phrase is safe
  const dislikes = list(b.dislikes, LIMITS.dislikes, LIMITS.phrase);
  if (!dislikes || dislikes.some((d) => !d)) return 'Invalid dislikes';

  if (!Array.isArray(b.pieces) || !b.pieces.length || b.pieces.length > LIMITS.pieces) return 'Invalid pieces';
  const pieces: ImagePiece[] = [];
  for (const raw of b.pieces as unknown[]) {
    if (!raw || typeof raw !== 'object') return 'Invalid piece';
    const p = raw as Record<string, unknown>;
    if (typeof p.slot !== 'string' || !SLOTS.has(p.slot) || typeof p.ownColor !== 'boolean' || typeof p.liked !== 'boolean') return 'Invalid piece';
    const label = str(p.label, p.liked ? LIMITS.likedLabel : LIMITS.label);
    if (!label) return 'Invalid garment name';
    if (p.liked) {
      // A liked piece is the user's own phrase ("zebra print blouse"): a few plain words that
      // name a kind of garment, never a sentence, so it can't carry an arbitrary prompt
      if (words(label).length > LIMITS.likedWords || !/^[a-z0-9 '-]+$/.test(label) || !GARMENT_KIND.test(label)) return 'Invalid liked piece';
    } else if (words(label).some((w) => !CATALOG.garmentWords.has(w))) {
      // Every word of a generated garment name comes from the catalog
      return `Unknown garment: ${String(p.label).slice(0, 60)}`;
    }
    const color = str(p.color, LIMITS.phrase);
    if (!color || !ENGINE_COLORS.has(color)) return `Unknown color: ${String(p.color).slice(0, 40)}`;
    const fabric = p.fabric === null ? null : str(p.fabric, LIMITS.phrase);
    if (p.fabric !== null && (!fabric || !CATALOG.fabrics.has(fabric))) return `Unknown fabric: ${String(p.fabric).slice(0, 40)}`;
    const cut = list(p.cut, LIMITS.cut, LIMITS.phrase);
    if (!cut || cut.some((c) => !c || !CATALOG.cutPhrases.has(c))) return 'Unknown cut detail';
    const vibe = list(p.vibe, LIMITS.vibe, LIMITS.phrase);
    if (!vibe || vibe.some((v) => !v || !CATALOG.moods.has(v))) return 'Unknown style word';
    pieces.push({ slot: p.slot, label, color, ownColor: p.ownColor, liked: p.liked, fabric, cut: cut as string[], vibe: vibe as string[] });
  }
  if (new Set(pieces.map((p) => p.slot)).size !== pieces.length) return 'Duplicate piece slot';
  return { outfitId: b.outfitId, occasion: b.occasion as string, modelSize: b.modelSize as ModelSize, kibbe: kibbe as string | null, pieces, dislikes: dislikes as string[] };
}

/** The request body for one look, as the card sends it. */
export function imageRequestFor(outfit: Outfit, modelSize: ModelSize): ImageRequest {
  return {
    outfitId: outfit.id,
    occasion: outfit.occasion,
    modelSize,
    kibbe: outfit.kibbe,
    dislikes: outfit.dislikes,
    pieces: outfit.items.map((i) => {
      // Mood words: the query words that aren't part of the piece's own description
      const own = new Set(words([i.color.name, i.fabric ?? '', ...i.cut, i.label].join(' ')));
      return {
        slot: i.slot,
        label: i.label,
        color: i.color.name,
        ownColor: i.ownColor,
        liked: i.liked,
        fabric: i.fabric,
        cut: i.cut,
        vibe: [...new Set(i.query.toLowerCase().split(' ').filter((w) => w && w !== 'women' && !own.has(w) && CATALOG.moods.has(w)))],
      };
    }),
  };
}
