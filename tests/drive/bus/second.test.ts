/** Levels bus.5 to bus.8. */
import { describe, expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import { judgeStars, type PassResult } from '../../../src/sim/stars.ts';
import { loadLevel } from '../scene.ts';
import { carefully, drive, notes, passes, start, type Driver } from './driver.ts';
import { backOut } from './yard.ts';

describe.each(['bus.5', 'bus.6', 'bus.8'])('%s', (id) => {
  test('a careful driver finishes every variant with no note and gets 3 stars', () => {
    const results = new Map<string, PassResult>();
    for (const { pass, variant } of passes(id)) {
      const run = drive(start(id, pass, variant));
      expect([pass, variant, run.world.phase, notes(run)]).toEqual([pass, variant, 'done', []]);
      results.set(pass, { pass, finished: true, rewinds: run.world.rewinds, assisted: false, habits: [...run.world.habits] });
    }
    expect(judgeStars(loadLevel(id).level, [...results.values()])).toBe(3);
  });
});

test('bus.5: everyone gets on, and the last one fills the bus', () => {
  const run = drive(start('bus.5', 'B', 'waiting'));
  expect(run.world.actors.every((a) => a.served)).toBe(true);
  expect(run.world.player.load).toBe(0);
});

test('bus.5: moving off with the door open is caught', () => {
  const look = carefully();
  const open: Driver = (run, step) =>
    run.world.actors[0]!.served ? { throttle: 0.4 } : look(run, step);
  const run = drive(start('bus.5', 'A'), open);
  expect([run.world.phase, notes(run)]).toEqual(['rewind', ['bus.door_open']]);
});

test('bus.6: driving on at the lorry is caught', () => {
  const run = drive(start('bus.6', 'B', 'meeting'), (r) => ({ ...careful(r), throttle: 0.5, brake: 0 }));
  expect(notes(run)).toContain('bus.wait_first');
});

test.each(['A', 'B'])('bus.7: backs in and drives out, pass %s', (pass) => {
  const run = backOut('bus.7', pass, 'bus');
  expect([run.run.world.phase, run.run.world.mistakes.map((m) => m.text), run.run.reached]).toEqual(['done', [], 2]);
  expect(run.run.world.habits).toEqual([true, true]);
});
