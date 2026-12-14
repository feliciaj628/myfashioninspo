// The share banner (1200×630, the picture shown when the site's link is shared): the BANNER_SLOTS
// photos side by side under the site's name, drawn in the browser when the owner fills one of those
// spots, since the Worker can't decode images.

import { BANNER_SLOTS, type HomePhoto } from '../shared/homePhotos.js';

const W = 1200;
const H = 630;
const PHOTO_H = 500;
const PHOTO_W = Math.round((PHOTO_H * 2) / 3);
const GAP = 28;
const RADIUS = 14;
const BG = '#f4f7fa';

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  await img.decode();
  return img;
}

/** The banner as a JPEG, from each spot's photo (`photos` is one per spot, saved or built-in). */
export async function drawShareBanner(photos: readonly HomePhoto[]): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error("This browser can't draw the share picture.");
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  const top = H - PHOTO_H - 36;
  ctx.fillStyle = '#1b2430';
  ctx.font = "46px Georgia, 'Times New Roman', serif";
  ctx.textAlign = 'center';
  ctx.fillText('MyFashionInspo', W / 2, top - 26);

  const left = Math.round((W - (PHOTO_W * 3 + GAP * 2)) / 2);
  const images = await Promise.all(BANNER_SLOTS.map((slot) => loadImage(photos.find((p) => p.slot === slot)!.src)));
  images.forEach((img, k) => {
    const x = left + k * (PHOTO_W + GAP);
    // Fill the 2:3 box like the page's object-fit: cover, centered
    const scale = Math.max(PHOTO_W / img.naturalWidth, PHOTO_H / img.naturalHeight);
    const sw = PHOTO_W / scale;
    const sh = PHOTO_H / scale;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, top, PHOTO_W, PHOTO_H, RADIUS);
    ctx.clip();
    ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, top, PHOTO_W, PHOTO_H);
    ctx.restore();
  });
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The share picture couldn't be drawn."))), 'image/jpeg', 0.85));
}
