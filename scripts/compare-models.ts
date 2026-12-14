// Renders the same outfits with two or more Pollinations image models, so they can be compared side
// by side before switching the site's model. Uses the site's own engine and prompt (buildPrompt), and
// prefers looks with a layer, since jackets fusing with the top underneath is the failure to beat.
//
//   npx tsx scripts/compare-models.ts                 # 6 looks × zimage + microsoft/mai-image-2.6
//   npx tsx scripts/compare-models.ts 10 zimage microsoft/mai-image-2.6 flux.1.1-pro
//
// Reads POLLINATIONS_KEY from .dev.vars. Writes compare-out/index.html (open it in a browser) plus
// every image and prompt. Each image is a real, paid render; the pollen each one cost is printed.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { buildPrompt, IMAGE_SIZE } from '../src/engine/catalog.js';
import { EMPTY_HISTORY, generateOutfits } from '../src/engine/engine.js';
import { imageRequestFor } from '../src/shared/outfitImage.js';
import { EMPTY_PROFILE, type Outfit, type Profile } from '../src/shared/types.js';

const [countArg, ...modelArgs] = process.argv.slice(2);
const count = Number(countArg) || 6;
const models = modelArgs.length ? modelArgs : ['zimage', 'microsoft/mai-image-2.6'];

// Some models have a minimum size (MAI: width at least 768). Same 2:3 portrait as the site, scaled up.
const MIN_WIDTH: Record<string, number> = { 'microsoft/mai-image-2.6': 768 };

// Pollinations' published per-token prices, to turn the x-usage-* token counts into pollen
const catalog = (await (await fetch('https://gen.pollinations.ai/image/models')).json()) as { name: string; aliases?: string[]; pricing?: Record<string, string> }[];
const priceOf = (model: string) => catalog.find((m) => m.name === model || m.aliases?.includes(model))?.pricing ?? {};

const key = readFileSync('.dev.vars', 'utf8').match(/^POLLINATIONS_KEY=\s*['"]?([^'"\r\n]+)/m)?.[1]?.trim();
if (!key) throw new Error('POLLINATIONS_KEY is missing from .dev.vars');

// A spread of aesthetics and occasions; the engine is seeded, so the same looks come out every run
const PROFILES: Partial<Profile>[] = [
  { styles: ['grunge'], occasion: 'everyday' },
  { styles: ['old-money'], occasion: 'work' },
  { styles: ['streetwear'], occasion: 'weekend' },
  { styles: ['feminine'], occasion: 'date' },
  { styles: ['dark-academia'], occasion: 'everyday' },
  { styles: ['preppy'], occasion: 'everyday' },
  { styles: ['grunge'], occasion: 'date' },
  { styles: ['boho'], occasion: 'weekend' },
];

const looks: Outfit[] = [];
for (let seed = 1; looks.length < count && seed < 200; seed++) {
  for (const p of PROFILES) {
    if (looks.length >= count) break;
    const outfit = generateOutfits({ ...EMPTY_PROFILE, seasons: ['soft-autumn'], ...p }, seed, 1, EMPTY_HISTORY).outfits[0];
    // Layered looks first: they're what the comparison is for
    if (outfit.items.some((i) => i.slot === 'Layer') && !looks.some((l) => l.formulaId === outfit.formulaId)) looks.push(outfit);
  }
}

mkdirSync('compare-out', { recursive: true });
let totalCost = 0;
const rows: string[] = [];
for (const [n, outfit] of looks.entries()) {
  const { prompt, seed } = buildPrompt(imageRequestFor(outfit, 'thin'));
  writeFileSync(`compare-out/look-${n}.txt`, prompt);
  const cells: string[] = [];
  for (const model of models) {
    // The prompt is part of the name, so an image is reused only while the prompt is unchanged
    let promptHash = 0;
    for (const ch of prompt) promptHash = (Math.imul(promptHash, 31) + ch.charCodeAt(0)) >>> 0;
    const file = `look-${n}-${model.replace(/[^a-z0-9.-]+/gi, '_')}-${promptHash.toString(36)}.jpg`;
    const width = Math.max(IMAGE_SIZE.width, MIN_WIDTH[model] ?? 0);
    const height = Math.round((width * IMAGE_SIZE.height) / IMAGE_SIZE.width);
    // Already rendered on an earlier run: reuse it, free
    if (existsSync(`compare-out/${file}`)) {
      console.log(`look ${n} ${model}: reused`);
      cells.push(`<td><img src="${file}" loading="lazy"><p>${model} · ${width}×${height}</p></td>`);
      continue;
    }
    const params = new URLSearchParams({ model, width: String(width), height: String(height), seed: String(seed), nologo: 'true' });
    const started = Date.now();
    const res = await fetch(`https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?${params}`, { headers: { authorization: `Bearer ${key}` } });
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    if (!res.ok) {
      console.log(`look ${n} ${model}: HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
      cells.push(`<td><p class="err">${model}<br>HTTP ${res.status}</p></td>`);
      continue;
    }
    writeFileSync(`compare-out/${file}`, Buffer.from(await res.arrayBuffer()));
    // Pollinations reports the tokens each request used in x-usage-<kind>-tokens headers; priced with
    // the model's published per-token rate (x-usage-completion-image-tokens → completionImageTokens)
    const usage = [...res.headers].filter(([h]) => h.startsWith('x-usage'));
    const prices = priceOf(model);
    const cost = usage.reduce((sum, [h, v]) => {
      const field = h.replace(/^x-usage-/, '').replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
      return sum + (Number(v) || 0) * (Number(prices[field]) || 0);
    }, 0);
    totalCost += cost;
    console.log(`look ${n} ${model} ${width}×${height}: ${seconds}s${cost ? `, ${cost.toFixed(4)} pollen` : ''}${usage.length ? `  [${usage.map(([h, v]) => `${h.replace('x-usage-', '')}=${v}`).join(' ')}]` : ''}`);
    cells.push(`<td><img src="${file}" loading="lazy"><p>${model} · ${width}×${height} · ${seconds}s${cost ? ` · ${cost.toFixed(4)} pollen` : ''}</p></td>`);
  }
  const pieces = outfit.items.map((i) => `${i.slot}: ${i.ownColor ? '' : `${i.color.name.toLowerCase()} `}${i.label}`).join('<br>');
  rows.push(`<tr><th><b>${outfit.style} · ${outfit.occasion}</b><br>${pieces}<br><a href="look-${n}.txt">prompt</a></th>${cells.join('')}</tr>`);
}

writeFileSync(
  'compare-out/index.html',
  `<!doctype html><meta charset="utf-8"><title>Model comparison</title><style>
body{font:14px system-ui;margin:16px}table{border-collapse:collapse}td,th{border:1px solid #ddd;padding:8px;vertical-align:top}
th{text-align:left;font-weight:normal;width:240px}img{width:300px;display:block}p{margin:4px 0 0;color:#555}.err{color:#b00}
</style><h1>${models.join(' vs ')}</h1><p>${looks.length} looks · ${totalCost ? `${totalCost.toFixed(4)} pollen total` : 'cost: see the Pollinations dashboard'}</p>
<table><tr><th>Outfit</th>${models.map((m) => `<th>${m}</th>`).join('')}</tr>${rows.join('')}</table>`,
);
console.log(`\nDone: open compare-out/index.html${totalCost ? ` (total ${totalCost.toFixed(4)} pollen)` : ''}`);
