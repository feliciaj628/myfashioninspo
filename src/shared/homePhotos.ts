// The home page's six photos. The site owner (HOME_PHOTO_EMAILS) fills a spot from any outfit card
// ("Use on home page"); a spot not filled yet shows its built-in photo from public/home/. The
// server side is worker/routes/homePhotos.ts.

export interface HomePhoto {
  /** 1–6: the hero shows spots 1–3, the examples section all six */
  slot: number;
  /** season · Kibbe type · occasion (model sizes are never named on screen) */
  caption: string;
  alt: string;
  src: string;
  /** a smaller copy for phones and the six-across grid (built-in photos only) */
  srcSmall?: string;
}

export const HOME_SLOTS = [1, 2, 3, 4, 5, 6] as const;
/** The spots on the share banner (the picture shown when the site's link is shared), left to right */
export const BANNER_SLOTS = [1, 4, 5] as const;
export const CAPTION_MAX = 120;
export const ALT_MAX = 600;

export const DEFAULT_HOME_PHOTOS: readonly HomePhoto[] = [
  {
    slot: 1,
    src: '/home/look-1.webp',
    srcSmall: '/home/look-1-320.webp',
    caption: 'Bright Winter · Dramatic · Event',
    alt: 'AI-generated photo of the outfit: Charcoal tailored tuxedo suit, Pure White shell, Pure White kitten heels, Charcoal top-handle mini bag, Silver cuff bracelet',
  },
  {
    slot: 2,
    src: '/home/look-2.webp',
    srcSmall: '/home/look-2-320.webp',
    caption: 'True Autumn · Flamboyant Natural · Everyday',
    alt: 'AI-generated photo of the outfit: Chocolate crochet top, Rust wide-leg pants, Chocolate western boots, Chocolate suede hobo bag, Gold stacked bangles',
  },
  {
    slot: 3,
    src: '/home/look-3.webp',
    srcSmall: '/home/look-3-320.webp',
    caption: 'Soft Summer · Soft Natural · Weekend',
    alt: 'AI-generated photo of the outfit: Soft Navy collared blouse, Mauve chunky cardigan, Greige midi skirt, Soft Navy penny loafers, Greige leather crossbody bag',
  },
  {
    slot: 4,
    src: '/home/look-4.webp',
    srcSmall: '/home/look-4-320.webp',
    caption: 'Light Spring · Gamine · Date',
    alt: 'AI-generated photo of the outfit: Warm Pink square-neck mini dress, Light Camel cropped tweed jacket, Light Camel ballet flats, Tan leather satchel, Gold pearl necklace',
  },
  {
    slot: 5,
    src: '/home/look-5.webp',
    srcSmall: '/home/look-5-320.webp',
    caption: 'Deep Winter · Romantic · Date',
    alt: 'AI-generated photo of the outfit: Pure White embroidered off-shoulder top, Black suede flared pants, Pure White heeled sandals, Black tassel suede crossbody bag, Silver layered coin necklaces',
  },
  {
    slot: 6,
    src: '/home/look-6.webp',
    srcSmall: '/home/look-6-320.webp',
    caption: 'True Summer · Soft Classic · Work',
    alt: 'AI-generated photo of the outfit: Lavender knit midi dress, Charcoal fitted cardigan, Soft White mary jane flats, Charcoal structured shoulder bag, Silver pearl stud earrings',
  },
];

/** Each spot's photo: the saved one, else the built-in one. */
export const homePhotosWith = (saved: readonly HomePhoto[]): HomePhoto[] => DEFAULT_HOME_PHOTOS.map((d) => saved.find((s) => s.slot === d.slot) ?? d);
