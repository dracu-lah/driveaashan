/** The end of the level: its stars and cards, and where the player goes from there. */
import type { ResultsAction } from '../../ui/index.ts';
import { verdict } from '../verdict.ts';
import { leave, load, settings } from './scenes.ts';
import { rides, type State } from './state.ts';

export function results(s: State): void {
  const { options, values } = s;
  const { level } = options.scenes[s.index]!;
  // Path help holds a car to a road: not a two-wheeler, and not a bay.
  const pathHelp = settings(s).pathHelp === 'full' && !rides(s) && !level.passes.some((p) => p.parkIn);
  const { stars, view: card } = verdict(level, s.runs, pathHelp);
  s.phase = 'results';
  values.offer = null;
  values.hint = null;
  options.onStars?.(level.id, stars);
  const said = options.company?.afterDrive(Object.values(card.stars!).filter((star) => star.got).length, s.deck?.drive() ?? []);
  options.screens.showResults({ ...card, nextName: options.nextName, glovebox: s.deck?.contents(), aside: said, table: s.met ?? undefined });
  options.sound?.celebrate?.(s.run.world, stars);
}

/** The busy road's end: the drive's cards, and no stars. */
export function summary(s: State): void {
  const { options, values } = s;
  const { level } = options.scenes[s.index]!;
  s.phase = 'results';
  values.offer = null;
  values.hint = null;
  const cards = s.deck?.drive() ?? [];
  options.screens.showResults({ headline: level.title, title: level.title, cards, aside: options.company?.afterDrive(undefined, cards), table: s.met ?? undefined });
}

export function onResults(s: State, action: ResultsAction): void {
  if (action === 'map') leave(s);
  else if (action !== 'next') load(s, s.first);
  // After the last level there is only the list.
  else if (s.options.onNext) s.options.onNext();
  else leave(s);
}
