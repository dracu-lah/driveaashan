/** Round 5: what a learner does by following the lines is not marked against them. */
import { expect, test } from 'vitest';
import { drive, notes, start, type Driver } from '../bus/driver.ts';

test('lorry.4: staying out before the left turn is not "right of the middle"', () => {
  const run = start('lorry.4', 'A');
  const out: Driver = ({ world, progress }) => ({
    throttle: world.player.speed < 2 ? 0.5 : 0,
    steer: Math.max(-0.12, Math.min(0.12, (1.4 - world.player.t) * 0.1)),
    brake: progress.u > 58 ? 1 : 0,
  });
  let widest = -Infinity;
  drive(run, (r, step) => {
    widest = Math.max(widest, r.world.player.t);
    return step > 1500 ? { brake: 1 } : out(r, step);
  });
  expect(widest).toBeGreaterThan(0.9);
  expect(notes(run)).not.toContain('bus.keep_left');
});
