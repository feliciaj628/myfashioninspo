// Image packs for sale, and the free images a new account starts with. Shared by the browser and
// the Worker; the checkout endpoint only accepts these ids, so the price a buyer pays is always set
// here, never by the browser.

export interface ImagePack {
  id: string;
  images: number;
  /** price in US cents */
  priceCents: number;
  /** shown on the button */
  label: string;
  /** small note under the price */
  note?: string;
}

export const IMAGE_PACKS: readonly ImagePack[] = [
  { id: 'pack-100', images: 100, priceCents: 299, label: '100 images' },
  { id: 'pack-300', images: 300, priceCents: 699, label: '300 images', note: 'Best value' },
];

export const formatPrice = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** Added to an account's image credits once, when it's created; spent like bought images. */
export const SIGNUP_FREE_IMAGES = 15;
