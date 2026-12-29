/** Levels auto.1 to auto.4. */
import { describe, expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import { carefully, drive, notes, passes, stars, start, type Driver } from './driver.ts';

const LEVELS = ['auto.1', 'auto.2', 'auto.3', 'auto.4'];

describe.each(LEVELS)('%s', (id) => {
  test('a careful driver finishes every variant with no note', () => {
    for (const { pass, variant } of passes(id)) {
      const run = drive(start(id, pass, variant));
      expect([pass, variant, run.world.phase, notes(run)]).toEqual([pass, variant, 'done', []]);
    }
  });

  test('a careful driver gets 3 stars', () => {
    expect(stars(id)).toBe(3);
  });
});

test('auto.1: moving off blind and past the box is told so', () => {
  const run = drive(start('auto.1', 'A'), () => ({ throttle: 1 }));
  expect(notes(run)).toEqual(['auto.look_first', 'auto.missed_box', 'stop.past_box']);
});

test('auto.2: flat out and hard braking in the bend lifts a wheel', () => {
  const careless: Driver = (run) => (run.progress.lineU - run.progress.u > -16 ? { throttle: 1 } : { brake: 1 });
  const run = drive(start('auto.2', 'A'), careless);
  expect([run.world.phase, notes(run)]).toEqual(['rewind', ['auto.lifted']]);
});

test('auto.3: hugging the inside of the bend cuts it with a back wheel', () => {
  const hug: Driver = (run, step) => {
    const input = carefully(run, step);
    return { ...input, steer: run.world.player.t > -1.5 ? -0.08 : 0.08 };
  };
  const run = drive(start('auto.3', 'A'), hug);
  expect([run.world.phase, notes(run)]).toEqual(['rewind', ['auto.rear_cut']]);
});

test('auto.4: going straight on leaves the lane', () => {
  const straight: Driver = (run) => ({ ...careful(run), steer: 0 });
  const run = drive(start('auto.4', 'B'), straight);
  expect([run.world.phase, notes(run)]).toEqual(['rewind', ['auto.outside_path']]);
});

test('auto.4: stopping on the way is noted', () => {
  let stood = 0;
  const halting: Driver = (run, step) => (run.progress.u > 0 && step > 600 && stood++ < 300 ? { brake: 1 } : carefully(run, step));
  expect(notes(drive(start('auto.4', 'B'), halting))).toContain('auto.no_stop');
});

test('auto.4: the careful driver keeps 0.3 m to spare in our own lane', () => {
  const run = start('auto.4', 'B');
  let widest = 0;
  drive(run, (r, step) => {
    widest = Math.max(widest, r.onCourse.off);
    return carefully(r, step);
  });
  // Half the lane, less half the auto.
  expect(widest).toBeLessThan(1.5 - 0.65 - 0.3);
});
