/** Nicknames from our own list: nobody types a name. */
import type { Lang } from '../app/i18n.ts';
import list from '../../content/friends/names.json' with { type: 'json' };

export const NAME_COUNT = list.things.length;

/** One short word, easy to remember. Links can carry numbers past the list, so they go round it. */
export function nameOf(id: number, lang: Lang): string {
  return list.things[id % NAME_COUNT]![lang];
}

/** A name nobody in `taken` has. */
export function suggestName(random: () => number, taken: number[]): number {
  for (;;) {
    const id = Math.floor(random() * NAME_COUNT);
    if (!taken.some((other) => other % NAME_COUNT === id)) return id;
  }
}
