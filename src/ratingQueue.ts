// Which outfits the rating page shows, and in what order. Each item is a full outfit from the real
// generator, built from a fixed profile and seed, so the queue is the same on every device and a rated
// outfit's id can be skipped next time.
//
// Two kinds of item, matching the two questions:
//   cohesion — "Does this outfit go together?" across many profiles (any aesthetic, Kibbe, essence,
//              season and occasion). Judgment anyone with an eye for fashion can make.
//   type-fit — "Does this fit your type?" only for the rater's own Kibbe type and essence (from the
//              saved style profile), where the rater knows the system.
// Roughly one type-fit item for every three cohesion items while the rater has a profile.

import { generateOutfits, EMPTY_HISTORY } from './engine.js';
import { ESSENCES, KIBBE, OCCASIONS, SEASONS, STYLES } from './styleData.js';
import { EMPTY_PROFILE, type Outfit, type Profile } from './types.js';

export type Question = 'cohesion' | 'type-fit';

export interface QueueItem {
  question: Question;
  outfit: Outfit;
  /** the profile the outfit was built for (stored with the rating) */
  profile: Pick<Profile, 'styles' | 'kibbe' | 'essences' | 'seasons'>;
}

/** Deterministic pick from a list, so the same index always gives the same profile */
const at = <T,>(xs: T[], i: number): T => xs[((i % xs.length) + xs.length) % xs.length];

/** Item `i` of the cohesion stream: profiles cycle through every aesthetic and occasion, with
 * Kibbe, essence and season spread across them (co-prime strides, so combinations don't repeat
 * in lockstep). Every fourth profile has no Kibbe or essence, like a visitor who skipped them. */
function cohesionItem(i: number): QueueItem {
  const styles = [at(STYLES, i).id];
  const occasion = at(OCCASIONS, Math.floor(i / STYLES.length) + i).id;
  const bare = i % 4 === 3;
  const profile = {
    styles,
    kibbe: bare ? [] : [at(KIBBE, i * 5 + 1).id],
    essences: bare ? [] : [at(ESSENCES, i * 3 + 2).id],
    seasons: [at(SEASONS, i * 7 + 3).id],
  };
  const outfit = generateOutfits({ ...EMPTY_PROFILE, ...profile, occasion }, 10_000 + i, 1, EMPTY_HISTORY).outfits[0];
  return { question: 'cohesion', outfit, profile };
}

/** Item `i` of the type-fit stream: the rater's own Kibbe and essence (and season, if set) across
 * every aesthetic and occasion. */
function typeFitItem(i: number, own: Profile): QueueItem {
  const styles = [at(STYLES, i).id];
  const occasion = at(OCCASIONS, Math.floor(i / STYLES.length) + i * 2).id;
  const profile = { styles, kibbe: own.kibbe.slice(0, 1), essences: own.essences.slice(0, 1), seasons: own.seasons.slice(0, 1) };
  const outfit = generateOutfits({ ...EMPTY_PROFILE, ...profile, occasion }, 20_000 + i, 1, EMPTY_HISTORY).outfits[0];
  return { question: 'type-fit', outfit, profile };
}

/** The next `count` items not already rated. `done` holds the outfit ids rated so far. Outfit ids
 * come from the seed ("outfit-10042-0"), so they're stable across devices. */
export function nextItems(own: Profile, done: ReadonlySet<string>, count: number, from = 0): { items: QueueItem[]; cursor: number } {
  const hasType = own.kibbe.length > 0 || own.essences.length > 0;
  const items: QueueItem[] = [];
  let n = from;
  // Bounded: the streams are endless, but a few thousand steps covers any realistic rating session
  for (let guard = 0; items.length < count && guard < 5_000; guard++, n++) {
    const typeTurn = hasType && n % 4 === 3;
    const item = typeTurn ? typeFitItem(Math.floor(n / 4), own) : cohesionItem(n - (hasType ? Math.floor(n / 4) : 0));
    if (!done.has(item.outfit.id)) items.push(item);
  }
  return { items, cursor: n };
}
