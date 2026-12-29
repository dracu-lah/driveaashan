/**
 * The free drive: `?free=village` or `town`, with `&light=night` and `&rain`.
 * A level's roads and traffic without its lessons: no prompts, lines, stars or
 * end. A mistake is one short line; only a touch puts the vehicle back.
 */
import type { Level, Rule } from '../sim/types.ts';

export type FreeRoad = 'village' | 'town';

export interface FreeSetup {
  road: FreeRoad;
  night: boolean;
  rain: boolean;
}

/** The level whose roads and traffic each place borrows. */
export const FREE_LEVELS: Record<FreeRoad, string> = { village: '1.6', town: 'town.10' };

export function freeFrom(query: URLSearchParams): FreeSetup | null {
  const road = query.get('free');
  if (road !== 'village' && road !== 'town') return null;
  return { road, night: query.get('light') === 'night', rain: query.has('rain') };
}

/** Writes the choice into the address, or with null takes it out. */
export function askFree(query: URLSearchParams, setup: FreeSetup | null): void {
  for (const key of ['free', 'light', 'rain']) query.delete(key);
  if (!setup) return;
  query.set('free', setup.road);
  if (setup.night) query.set('light', 'night');
  if (setup.rain) query.set('rain', '');
}

export function freeLevel(level: Level, { night, rain }: FreeSetup): Level {
  const touch: Rule = { type: 'contact', then: 'rewind', text: 'free.touched' };
  // Well off the road there is no finding the way: the car is put back.
  const lost: Rule = { type: 'offRoad', by: 3, then: 'rewind', text: 'free.off_road' };
  const noted = level.rules.filter((rule) => rule.type !== 'contact' && rule.type !== 'offRoad').map((rule): Rule => ({ ...rule, then: 'note' }));
  return {
    ...level,
    title: 'free.title',
    rules: [touch, lost, ...noted],
    passes: level.passes.map((pass) => ({
      ...pass,
      // Nothing to stop in or be shown: a stretch ends where the road does.
      parkIn: undefined,
      stopIn: undefined,
      mustStop: undefined,
      yard: undefined,
      bend: undefined,
      endOnHandbrake: false,
      afterReverse: false,
      prompted: false,
      // Road users keep their cues; hints and lit controls go.
      beats: pass.beats.map((beat) => ({ ...beat, do: beat.do.filter((action) => 'send' in action) })).filter((beat) => beat.do.length),
      variants: pass.variants.map((variant) => ({ ...variant, weather: rain ? 'rain' as const : 'dry' as const, light: night ? 'night' as const : undefined })),
    })),
  };
}
