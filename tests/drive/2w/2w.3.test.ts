/** Level 2w.3, two brakes: a stop on dry ground, on wet, and on paint and gravel in rain. */
import { describe, expect, test } from 'vitest';
import { carefully, notes, ride, stars, start, VEHICLES, type Rider } from './rider.ts';

/** Turns hard in the yard's wet, then grabs everything. */
const grabber: Rider = (run) => {
  if (run.progress.u < 238) return { throttle: 0.3 };
  return run.progress.u < 241 ? { throttle: 0.3, steer: -1 } : { brake: 1, frontBrake: 1, steer: -1 };
};

describe.each(VEHICLES)('2w.3 on the %s', (vehicle) => {
  test.each(['A', 'B', 'C'])('a careful rider stops in the box of pass %s', (pass) => {
    const run = ride(start('2w.3', pass, vehicle));
    expect([run.world.phase, run.world.rewinds, notes(run)]).toEqual(['done', 0, []]);
    expect(run.world.habits).toEqual([true, true]);
  });

  test('gets 3 stars when careful', () => {
    expect(stars('2w.3', vehicle, carefully)).toBe(3);
  });

  test('a grab while turning on the wet patch loses grip and rewinds', () => {
    const run = ride(start('2w.3', 'B', vehicle), grabber);
    expect([run.world.phase, notes(run).at(-1)]).toEqual(['rewind', 'bike.grip_lost']);
  });

  test('a grab on dry ground is noted', () => {
    const run = ride(start('2w.3', 'A', vehicle), (r) => (r.progress.u < 40 ? { throttle: 1 } : { brake: 1, frontBrake: 1 }));
    expect(notes(run)).toContain('bike.squeeze');
  });
});
