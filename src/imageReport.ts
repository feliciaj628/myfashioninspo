// "Report a problem" on an outfit image: the shape of a report, its validation, and the GitHub
// issue it becomes. Shared by the card (problem list) and api/report-image.ts (validate + file).

/** What the reporter can tick as wrong */
export const PROBLEM_KINDS = {
  'wrong-piece': 'A piece looks wrong (wrong item, color or fabric)',
  'missing-piece': 'A piece is missing',
  cropped: 'Not full body or cropped',
  model: "Model doesn't match the size",
  other: 'Something else',
} as const;
export type ProblemKind = keyof typeof PROBLEM_KINDS;

export interface ImageReport {
  problems: ProblemKind[];
  note: string;
  outfitName: string;
  occasion: string;
  aesthetic: string | null;
  modelSize: string;
  /** what the card lists, e.g. "Bag: Brown belt bag" */
  pieces: string[];
  /** the /gen-img/image/... path the card rendered; holds the full prompt and seed */
  imagePath: string;
}

export const NOTE_MAX = 1000;
const LIMITS = { name: 200, piece: 300, pieces: 12, path: 4000 };

/** Rejects anything that isn't a well-formed report from the card, so the endpoint can't be
 * used to post arbitrary text or outside links into the repo. Returns an error message. */
export function parseReport(body: unknown): ImageReport | string {
  if (!body || typeof body !== 'object') return 'Report must be a JSON object';
  const b = body as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v.trim() : null);

  const problems = Array.isArray(b.problems) ? b.problems.filter((p): p is ProblemKind => typeof p === 'string' && Object.hasOwn(PROBLEM_KINDS, p)) : [];
  if (!problems.length) return 'Pick at least one problem';
  const note = str(b.note ?? '', NOTE_MAX);
  if (note === null) return `Note must be under ${NOTE_MAX} characters`;
  const outfitName = str(b.outfitName, LIMITS.name);
  const occasion = str(b.occasion, LIMITS.name);
  const modelSize = str(b.modelSize, LIMITS.name);
  const aesthetic = b.aesthetic === null ? null : str(b.aesthetic, LIMITS.name);
  if (!outfitName || !occasion || !modelSize || aesthetic === '') return 'Missing outfit details';
  if (b.aesthetic !== null && aesthetic === null) return 'Missing outfit details';
  const pieces = Array.isArray(b.pieces) ? b.pieces.map((p) => str(p, LIMITS.piece)) : [];
  if (!pieces.length || pieces.length > LIMITS.pieces || pieces.some((p) => !p)) return 'Missing outfit pieces';
  const imagePath = str(b.imagePath, LIMITS.path);
  // Only this site's own image route, never an outside link
  if (!imagePath || !/^\/gen-img\/image\/[^/?#]+\?[\w=&%.-]*$/.test(imagePath)) return 'Invalid image link';

  return { problems: [...new Set(problems)], note, outfitName, occasion, aesthetic, modelSize, pieces: pieces as string[], imagePath };
}

/** Markdown issue: what's wrong first, then everything needed to reproduce and fix it. */
export function issueFor(r: ImageReport, siteOrigin: string): { title: string; body: string; labels: string[] } {
  const [path, query] = r.imagePath.split('?');
  const prompt = decodeURIComponent(path.replace('/gen-img/image/', ''));
  const seed = new URLSearchParams(query).get('seed') ?? 'unknown';
  // Backticks would break the markdown code spans; @ would ping GitHub users
  const clean = (s: string) => s.replace(/`/g, "'").replace(/@/g, '@\u200b');
  const body = [
    '### What looks wrong',
    ...r.problems.map((p) => `- ${PROBLEM_KINDS[p]}`),
    ...(r.note ? ['', `> ${clean(r.note).replace(/\n/g, '\n> ')}`] : []),
    '',
    '### Outfit',
    `- **Look:** ${clean(r.outfitName)}`,
    `- **Occasion:** ${clean(r.occasion)}`,
    `- **Aesthetic:** ${r.aesthetic ? clean(r.aesthetic) : 'none picked'}`,
    `- **Model size:** ${clean(r.modelSize)}`,
    '',
    '### Pieces on the card',
    ...r.pieces.map((p) => `- ${clean(p)}`),
    '',
    '### Image',
    `[Open the reported image](${siteOrigin}${r.imagePath}) (same prompt and seed, so it shows the same picture)`,
    '',
    `**Seed:** \`${seed}\``,
    '',
    '<details><summary>Full image prompt</summary>',
    '',
    '```text',
    prompt.replace(/```/g, "'''"),
    '```',
    '</details>',
  ].join('\n');
  const what = r.problems.map((p) => PROBLEM_KINDS[p].split(' (')[0]).join(', ');
  return { title: `Image problem: ${clean(r.outfitName)} (${what})`.slice(0, 250), body, labels: ['image-report'] };
}
