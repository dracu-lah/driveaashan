/** The result of a whole run of the level: stars, and one habit to practise. */
import { judgeStars, overLimit, type PassResult } from '../sim/stars.ts';
import type { Level, TextKey } from '../sim/types.ts';
import type { ResultsView } from '../ui/index.ts';
import { habitKey } from './nextTime.ts';

export interface Verdict {
  stars: number;
  view: ResultsView;
}

/** The legs driven in an earlier sitting, by the level object a resumed trip is given. */
export const earlier = new WeakMap<Level, PassResult[]>();

/** `pathHelp`: it was on and this level has a path for it to hold. */
export function verdict(level: Level, sitting: PassResult[], pathHelp: boolean): Verdict {
  const before = (earlier.get(level) ?? []).filter((old) => sitting.every((run) => run.pass !== old.pass));
  const runs = [...before, ...sitting];
  // Where steering is the lesson, a car that was held to the road earns no third star.
  const stars = judgeStars(level, runs);
    const judged = runs.filter((r) => level.stars.safe.passes.includes(r.pass));
  const fast = overLimit(level, judged);
  // One line for each star not got, and never the same reason twice.
  const safe: TextKey = fast ? habitKey(fast) : 'results.no_rewind';
  const slip = level.stars.careful.find((h, i) => h !== fast && judged.some((r) => !r.habits[i]));
  const careful: TextKey = slip ? habitKey(slip) : stars >= 2 ? 'results.no_rewind' : 'results.safe_first';
  const assisted = runs.some((r) => r.assisted);
  const lapsed = !!fast || !!slip;
  const key = level.id.replace('.', '_');
  // The one moment that cost the Safe star: a broken speed limit, else a rewind, else the help.
  const spoiled = fast
    ? judged.find((r) => r.habits[level.stars.careful.indexOf(fast)] === false)
    : judged.findLast((r) => r.rewinds > 0) ?? runs.find((r) => r.assisted);
  const lost = stars === 1 && spoiled
    ? {
        what: fast ? safe : spoiled.rewinds > 0 && spoiled.why ? spoiled.why : ('results.had_help' as const),
        part: level.passes.length > 1 ? runs.indexOf(spoiled) + 1 : undefined,
      }
    : undefined;
  return {
    stars,
    view: {
      // The level's own praise names what it teaches, so it needs every habit kept.
      // The star row says "Finished" already: without praise to give, the board names the level.
      headline: lapsed || assisted ? level.title : `level.${key}.done`,
      title: level.title,
      lost,
      stars: {
        finished: { got: stars >= 1 },
        safe: { got: stars >= 2, note: safe },
        careful: { got: stars >= 3, note: careful },
      },
      limit: `level.${key}.limit`,
      help: [...(pathHelp ? ['path' as const] : []), ...(assisted ? ['limiter' as const] : [])],
      ask: `level.${key}.ask`,
      canPractise: true,
      parked: judged.findLast((r) => r.parked)?.parked ?? undefined,
    },
  };
}
