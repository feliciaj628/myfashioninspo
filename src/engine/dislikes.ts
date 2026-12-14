/** Material words and the names that look the same in a photo. Disliking the material also
 * excludes its look-alikes: "straw" covers woven, wicker, rattan and raffia bags, which render
 * as straw bags whatever they're called. */
const LOOK_ALIKES: Record<string, string[]> = {
  straw: ['woven', 'wicker', 'rattan', 'raffia', 'basket', 'jute', 'seagrass', 'rope-handle'],
  woven: ['straw', 'wicker', 'rattan', 'raffia', 'basket', 'jute', 'seagrass'],
  wicker: ['straw', 'woven', 'rattan', 'raffia', 'basket'],
  rattan: ['straw', 'woven', 'wicker', 'raffia', 'basket'],
  denim: ['jeans', 'jean', 'chambray'],
  jean: ['denim', 'chambray'],
  leather: ['faux leather', 'vegan leather', 'patent', 'pleather'],
  suede: ['nubuck', 'faux suede'],
  fur: ['faux fur', 'shearling', 'teddy'],
  sequin: ['sequined', 'sparkle', 'glitter', 'paillette'],
  velvet: ['velour', 'crushed velvet'],
  lace: ['eyelet', 'crochet'],
  crochet: ['macrame', 'knit lace'],
  fringe: ['tassel', 'tasseled'],
};

/** Every material word above, for the words the image prompt may name as exclusions. */
export const LOOK_ALIKE_WORDS: readonly string[] = [...new Set(Object.entries(LOOK_ALIKES).flatMap(([k, v]) => [k, ...v.flatMap((s) => s.split(/[\s-]+/))]))];

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Words of one phrase as a pattern: each word at a word start, plural or not, other words
 * allowed in between ("straw bag" catches "straw basket bag"). */
function phrasePattern(phrase: string): string {
  const words = phrase
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((w) => escape(w).replace(/s$/, ''));
  return `\\b${words.join('\\w*\\b.*?\\b')}`;
}

/** A dislike as a matcher. Each word matches at a word start, plural or not ("bag" also catches
 * "bags"); a multi-word dislike needs all its words in that order but allows words between them,
 * so "straw bag" catches "straw basket bag" and "leather jacket" catches "leather moto jacket",
 * while "crop top" still doesn't remove every top. A material word in the dislike also stands
 * for its look-alikes: "straw tote" catches "woven tote" and "wicker tote". */
export function dislikePatterns(dislikes: string[]): RegExp[] {
  return dislikes
    .map((d) => d.trim().toLowerCase())
    .filter((d) => d.length > 1)
    .flatMap((d) => {
      const words = d.split(/[\s-]+/).filter(Boolean);
      const variants = new Set([words.join(' ')]);
      words.forEach((w, idx) => {
        for (const alt of LOOK_ALIKES[w.replace(/s$/, '')] ?? []) variants.add([...words.slice(0, idx), alt, ...words.slice(idx + 1)].join(' '));
      });
      return [...variants].map((v) => new RegExp(phrasePattern(v), 'i'));
    });
}

/** True if the text contains any disliked word or phrase. */
export function violatesDislikes(text: string, banned: RegExp[]): boolean {
  return banned.some((re) => re.test(text));
}
