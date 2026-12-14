// "Report a problem" on an outfit image: the shape of a report, its validation, and the GitHub
// issue it becomes. Shared by the card (problem list) and api/report-image.ts (validate + file).

import { buildPrompt } from '../engine/catalog.js';
import { parseImageRequest, type ImageRequest } from '../shared/outfitImage.js';
import { OCCASIONS } from '../engine/styleData.js';
import { MODEL_SIZES } from '../shared/types.js';

/** What the reporter can tick as wrong */
export const PROBLEM_KINDS = {
  'wrong-piece': 'A piece looks wrong (wrong item, color or fabric)',
  'missing-piece': 'A piece is missing',
  'looks-bad': 'The outfit just looks bad',
  cropped: 'Not full body or cropped',
  model: "Model doesn't match the size",
  other: 'Something else',
} as const;
export type ProblemKind = keyof typeof PROBLEM_KINDS;

export interface ImageReport {
  problems: ProblemKind[];
  note: string;
  outfitName: string;
  aesthetic: string | null;
  /** the exact request the card rendered; the server rebuilds the prompt from it */
  image: ImageRequest;
}

export const NOTE_MAX = 1000;
const NAME_MAX = 200;

/** Rejects anything that isn't a well-formed report from the card. The free text (note, outfit
 * name, aesthetic) is defused in issueFor so it can't post links or markup. Returns an error message. */
export function parseReport(body: unknown): ImageReport | string {
  if (!body || typeof body !== 'object') return 'Report must be a JSON object';
  const b = body as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v.trim() : null);

  const problems = Array.isArray(b.problems) ? b.problems.filter((p): p is ProblemKind => typeof p === 'string' && Object.hasOwn(PROBLEM_KINDS, p)) : [];
  if (!problems.length) return 'Pick at least one problem';
  const note = str(b.note ?? '', NOTE_MAX);
  if (note === null) return `Note must be under ${NOTE_MAX} characters`;
  const outfitName = str(b.outfitName, NAME_MAX);
  const aesthetic = b.aesthetic === null ? null : str(b.aesthetic, NAME_MAX);
  if (!outfitName || aesthetic === '' || (b.aesthetic !== null && aesthetic === null)) return 'Missing outfit details';
  // Same validation as the image endpoint: only outfits the site could have generated
  const image = parseImageRequest(b.image);
  if (typeof image === 'string') return `Invalid outfit: ${image}`;

  return { problems: [...new Set(problems)], note, outfitName, aesthetic, image };
}

/** Markdown issue: what's wrong first, then everything needed to reproduce and fix it.
 * `imageUrl` is the signed link that re-renders the same picture, when the server can sign one. */
export function issueFor(r: ImageReport, imageUrl: string | null): { title: string; body: string; labels: string[] } {
  const { prompt, seed } = buildPrompt(r.image);
  // Free text can't post links, images or markup into the repo, or ping anyone: backticks would
  // break code spans, @ pings users, and [ ] ( ) < > ! form links, images and HTML. Bare URLs get
  // a space after "://" so GitHub doesn't auto-link them.
  const clean = (s: string) =>
    s
      .replace(/`/g, "'")
      .replace(/@/g, '@\u200b')
      .replace(/[[\]()<>!]/g, (c) => `\\${c}`)
      .replace(/:\/\//g, ': //');
  const occasion = OCCASIONS.find((o) => o.id === r.image.occasion)?.label ?? r.image.occasion;
  const modelSize = MODEL_SIZES.find(([id]) => id === r.image.modelSize)?.[1] ?? r.image.modelSize;
  const piece = (p: ImageRequest['pieces'][number]) =>
    `${p.slot}: ${[p.ownColor ? null : p.color, p.fabric, ...p.cut.filter((c) => !c.startsWith('with ')), p.label, ...p.cut.filter((c) => c.startsWith('with '))].filter(Boolean).join(' ')}${p.liked ? ' (from Likes)' : ''}`;
  const body = [
    '### What looks wrong',
    ...r.problems.map((p) => `- ${PROBLEM_KINDS[p]}`),
    ...(r.note ? ['', `> ${clean(r.note).replace(/\n/g, '\n> ')}`] : []),
    '',
    '### Outfit',
    `- **Look:** ${clean(r.outfitName)}`,
    `- **Occasion:** ${occasion}`,
    `- **Aesthetic:** ${r.aesthetic ? clean(r.aesthetic) : 'none picked'}`,
    `- **Model size:** ${modelSize}`,
    '',
    '### Pieces on the card',
    ...r.image.pieces.map((p) => `- ${clean(piece(p))}`),
    '',
    '### Image',
    ...(imageUrl ? [`[Open the reported image](${imageUrl}) (same outfit and seed, so it shows the same picture)`, ''] : []),
    `**Seed:** \`${seed}\` (same prompt + seed re-renders the same picture)`,
    '',
    '<details><summary>Full image prompt</summary>',
    '',
    '```text',
    prompt.replace(/```/g, "'''"),
    '```',
    '</details>',
    '',
    '<details><summary>Image request (JSON)</summary>',
    '',
    '```json',
    JSON.stringify(r.image, null, 2).replace(/```/g, "'''"),
    '```',
    '</details>',
  ].join('\n');
  const what = r.problems.map((p) => PROBLEM_KINDS[p].split(' (')[0]).join(', ');
  return { title: `Image problem: ${clean(r.outfitName)} (${what})`.slice(0, 250), body, labels: ['image-report'] };
}
