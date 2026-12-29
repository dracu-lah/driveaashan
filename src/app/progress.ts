/** What the route map and the menus may offer, from the saved stars alone. */
import { chapterOf, LEVEL_IDS } from './loader.ts';
import type { SaveData } from './save.ts';

const group = (name: string): string[] => LEVEL_IDS.filter((id) => chapterOf(id) === name);
export const CHAPTER = group('car');
export const TWO_WHEELER = group('2w');
export const AUTO = group('auto');
export const BUS = group('bus');
export const LORRY = group('lorry');
export const PARKING = group('park');
export const TOWN = group('town');

/** The levels on the map for this vehicle. */
export const routeOf = (vehicle: SaveData['settings']['vehicle']): string[] => ({ car: CHAPTER, scooter: TWO_WHEELER, motorcycle: TWO_WHEELER, auto: AUTO, bus: BUS, lorry: LORRY })[vehicle];

/** The town page for this vehicle. The bus and the lorry have none yet. */
export const townRoute = (vehicle: SaveData['settings']['vehicle']): string[] => (vehicle === 'bus' || vehicle === 'lorry' ? [] : TOWN);

const groupOf = (id: string): string[] => group(chapterOf(id));

export type Progress = Pick<SaveData, 'stars' | 'opened' | 'comeBack'> & { settings?: Pick<SaveData['settings'], 'vehicle'> };

const done = (progress: Progress, id: string | undefined): boolean => id !== undefined && (progress.stars[id] ?? 0) > 0;

/**
 * The stop that keeps this one shut. A stop opens once the one before is
 * finished or marked "come back later", the last once all others are. A learner
 * may open all.
 */
export function neededFor(progress: Progress, id: string): string | undefined {
  const route = groupOf(id);
  const at = route.indexOf(id);
  if (progress.opened || at < 0 || done(progress, id)) return undefined;
  // The town opens after the last level of the chosen vehicle's road. The car's road counts too,
  // so that a change of vehicle shuts nothing again.
  const gate = routeOf(progress.settings?.vehicle ?? 'car').at(-1)!;
  const passed = (stop: string): boolean => done(progress, stop) || progress.comeBack.includes(stop);
  if (chapterOf(id) === 'town' && !passed(gate) && !passed(CHAPTER.at(-1)!)) return gate;
  if (at === 0) return undefined;
  const before = at === route.length - 1 ? route.slice(0, at) : [route[at - 1]!];
  return before.find((other) => !done(progress, other) && !progress.comeBack.includes(other));
}

export const isOpen = (progress: Progress, id: string): boolean => neededFor(progress, id) === undefined;

/** The first open stop without a star. */
export const nextStop = (progress: Progress, route: string[] = CHAPTER): string | undefined =>
  route.find((id) => !done(progress, id) && isOpen(progress, id));

/** Where "Next" leads after a level: the next open one of its group without a star, then an earlier one. */
export function nextAfter(progress: Progress, id: string): string | undefined {
  const route = groupOf(id);
  return nextStop(progress, route.slice(route.indexOf(id) + 1)) ?? nextStop(progress, route);
}

/** The rows of the four parts that have something to do. */
export function partsShown(progress: Progress) {
  const basic = progress.opened || done(progress, '1.1');
  return { basic, busy: basic && (progress.opened || done(progress, '1.4')), parking: true };
}

/** The larger car comes after level 1.3. */
export const LARGER_AFTER = '1.3';
export const largerOpen = (progress: Progress): boolean => progress.opened || done(progress, LARGER_AFTER);
