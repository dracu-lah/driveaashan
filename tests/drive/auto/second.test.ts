/** Levels auto.5 to auto.7. */
import { loadLevel } from '../scene.ts';
import { describe, expect, test } from 'vitest';
import { carefully, drive, notes, passes, stars, start, type Driver } from './driver.ts';

describe.each(['auto.5', 'auto.6', 'auto.7'])('%s', (id) => {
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

test('auto.5: the passenger gets on from the left and loads the auto', () => {
  const run = drive(start('auto.5', 'B', 'waiting'));
  expect(run.world.actors[0]!.served).toBe(true);
  expect(run.world.actors[0]!.t).toBeLessThan(run.world.player.t);
  expect(run.world.player.load).toBe(0);
});

test('auto.5: stopping at the bus stop is noted', () => {
  const past: Driver = (run) => {
    const u = run.progress.u;
    const at = run.world.player.s;
    return u >= 0 && at > 322 && at < 340 ? { brake: 0.5 } : { throttle: run.world.player.speed < 5 ? 0.6 : 0 };
  };
  // The one who waits is taken first.
  const run = drive(start('auto.5', 'A'), (r, step) => (r.world.player.s > 310 ? past(r, step) : carefully(r, step)));
  expect(notes(run)).toContain('auto.bus_stop');
});

test('auto.6: flat out down the hill misses the box', () => {
  const run = drive(start('auto.6', 'A'), (r, step) => (r.world.actors.every((a) => a.type !== 'walker' || a.served) ? { throttle: 1 } : carefully(r, step)));
  expect(notes(run)).toContain('auto.missed_box');
});

test('auto.6: letting go on the slope rolls back', () => {
  const run = drive(start('auto.6', 'B', 'three'), () => ({}));
  expect(notes(run)).toContain('auto.rolled_back');
});

test('auto.7: the passenger gets down and the auto is empty', () => {
  const run = drive(start('auto.7', 'C'));
  expect(run.world.actors[0]!.served).toBe(true);
  expect(run.world.player.load).toBe(-1);
});

test('auto.6: the hill start begins on the hand brake, and a run back of a metre starts again', () => {
  const held = start('auto.6', 'B', 'three');
  expect(loadLevel('auto.6').level.passes[1]!.handbrake).toBe(true);
  drive(held, (_, step) => ({ handbrake: true, ...(step > 300 ? { handbrake: false } : {}) }));
  expect([held.world.phase, notes(held)]).toEqual(['rewind', ['auto.rolled_back', 'auto.rolled_far']]);
});
