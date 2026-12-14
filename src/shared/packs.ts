// Image packs for sale, and the free images a new account starts with and gets on its birthday. Shared by the browser and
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

/** Added to an account's image credits once a year, on the birthday in its profile details. */
export const BIRTHDAY_FREE_IMAGES = 15;
/** Days a birthday must have been on the account before it brings images, so a new account can't
 * add today's date for them (birthdays can't be changed once added). */
export const BIRTHDAY_WAIT_DAYS = 30;

/** Why images are blocked: `free`: today's free images are used up and there are no credits ·
 * `site`: the site's free cap is hit and there are no credits · `paid-only`: the site gives no
 * free images (DAILY_IMAGE_LIMIT_PER_VISITOR=0) and there are no credits · `unavailable`: limits
 * can't be checked. Shared so the card can show the message without asking the server. */
export type QuotaBlock = 'free' | 'site' | 'paid-only' | 'unavailable';

export const QUOTA_MESSAGES: Record<QuotaBlock, string> = {
  free: "You've used today's free images.",
  site: "The site has used today's free images.",
  'paid-only': 'Buy a pack to see this look. Bought images never expire.',
  unavailable: 'Images are paused right now. Please try again later.',
};
