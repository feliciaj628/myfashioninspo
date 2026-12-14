export interface Swatch {
  name: string;
  hex: string;
}

export interface StyleOption {
  id: string;
  label: string;
  /** free-form search modifiers this option contributes to product queries */
  keywords: string[];
  /** human-readable styling rules shown in the notes list */
  note?: string;
  /** garment-name words this option favors ("cable-knit", "structured blazer") */
  prefer?: RegExp;
  /** garment-name words this option steers away from — a demotion, not a hard ban */
  avoidGarments?: RegExp;
}
export type ModelSize = 'thin' | 'midsize' | 'plus' | 'extended';

/** Picker order, smallest first. The picker shows only body icons (named "Size 1"–"Size 4" for
 * screen readers) so nobody is labeled; these names appear in internal image reports only. */
export const MODEL_SIZES: readonly (readonly [ModelSize, string])[] = [
  ['thin', 'Thin'],
  ['midsize', 'Midsize'],
  ['plus', 'Plus size'],
  ['extended', 'Extended plus size'],
];

/** Every piece slot, clothing first: the saved pieces list groups by type in this order. */
export const SLOT_ORDER = ['Top', 'Bottom', 'Main piece', 'Layer', 'Legwear', 'Shoes', 'Bag', 'Accessory'] as const;

export interface Profile {
  seasons: string[];
  kibbe: string[];
  essences: string[];
  /** Body Matrix type ID (e.g. 'narrow-short-round'); '' = not used in generation */
  bodyMatrix: string;
  /** Body size of the model in the generated photo; doesn't change the outfit itself */
  modelSize: ModelSize;
  styles: string[]; // General style preferences (e.g., sporty, edgy, classic)
  occasion: string;
  likes: string[];
  dislikes: string[];
}

export interface ItemSpec {
  slot: string;
  label: string;
  query: string;
  /** color shown for this garment (every piece has one, so each gets a swatch on the card) */
  color: Swatch;
  /** true when the name already fixes the look ("straw tote", "striped tee", sunglasses): the
   * swatch is display-only, and the color name isn't written before the garment */
  ownColor: boolean;
  /** fabric chosen for the user's Kibbe type ("crisp cotton poplin"); null if none applies */
  fabric: string | null;
  /** cut details from the user's Body Matrix ("wide boat neckline", "cropped", "round-toe") */
  cut: string[];
  /** which selections influenced this item, shown as explanation chips */
  influences: string[];
  /** the formula option this piece came from, before cut/fabric words ("woven tote");
   * used to avoid repeating a piece across consecutive looks */
  option: string;
  /** true when this piece is one of the user's Likes, in their own words */
  liked: boolean;
}

export interface Outfit {
  id: string;
  /** which outfit formula produced this look */
  formulaId: string;
  /** statement color name, or null for an all-neutral look */
  accent: string | null;
  /** occasion id this look was built for (everyday, work, date, event, weekend) */
  occasion: string;
  name: string;
  description: string;
  palette: Swatch[];
  items: ItemSpec[];
  /** aesthetic id this look focused on (one per look when several are picked); null if none picked */
  style: string | null;
  /** primary Kibbe type id; the photo's model is drawn with that type's frame. null if none picked */
  kibbe: string | null;
  /** styling rules that shaped this look, shown on the card */
  notes: string[];
  /** the user's dislikes when this look was generated; the image prompt uses the same list
   * so the picture and the piece list never disagree */
  dislikes: string[];
}

export const EMPTY_PROFILE: Profile = {
  seasons: [],
  kibbe: [],
  essences: [],
  bodyMatrix: '',
  modelSize: 'thin',
  styles: [],
  occasion: 'everyday',
  likes: [],
  dislikes: [],
};

