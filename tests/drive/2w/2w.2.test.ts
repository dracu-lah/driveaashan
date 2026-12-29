/** Level 2w.2, slow is hard: the cones and our practice 8. */
import { describe, expect, test } from 'vitest';
import { carefully, notes, ride, stars, start, VEHICLES, type Rider } from './rider.ts';

/** Feet up to the 8, then straight on through where its rings touch. */
const shortCut: Rider = (run, step) => (run.onCourse.along < 34 ? carefully(run, step) : { throttle: 0.3 });
/** Stops half way and stands, then goes on. */
const stopper = (): Rider => {
  let stood = 0;
  return (run, step) => (run.onCourse.along > 20 && stood++ < 120 ? { brake: 0.6 } : carefully(run, step));
};

describe.each(VEHICLES)('2w.2 on the %s', (vehicle) => {
  test('a careful rider goes round the whole 8 with both feet up and gets 3 stars', () => {
    for (const pass of ['A', 'B']) {
      const run = ride(start('2w.2', pass, vehicle));
      expect([run.world.phase, run.world.rewinds, notes(run)]).toEqual(['done', 0, []]);
      expect(run.onCourse.done).toBe(true);
    }
    expect(stars('2w.2', vehicle)).toBe(3);
  });

  test('cutting straight through the 8 rewinds', () => {
    const run = ride(start('2w.2', 'B', vehicle), shortCut);
    expect([run.world.phase, notes(run)]).toEqual(['rewind', ['bike.outside_path']]);
  });

  test('a foot down on the course is noted and costs the careful star', () => {
    const run = ride(start('2w.2', 'B', vehicle), stopper());
    expect([run.world.phase, notes(run)]).toEqual(['done', ['bike.foot_down']]);
    expect(run.world.habits[0]).toBe(false);
  });
});
