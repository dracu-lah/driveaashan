/** A scripted driver for each mistake in legs 2 and 3, as in 1.3 to 1.5. */
import { expect, test, vi } from 'vitest';
import type { DriveInput } from '../../src/sim/types.ts';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';
import type { Sim } from '../../src/sim/world.ts';
import { driveLeg, tripDriver, type Habits } from './drivers/1.6.ts';
import { play } from './drivers.ts';
import { input, sim } from './scene.ts';

// Whole legs: a busy computer must not turn them red.
vi.setConfig({ testTimeout: 60_000 });

function drive(pass: string, variant: string, habits: Habits = {}) {
  const run = sim({ levelId: '1.6', pass, variant });
  driveLeg(run, tripDriver(habits), VEHICLES.small);
  return run;
}
const texts = (run: Sim): string[] => run.world.mistakes.map((m) => m.text);

function held(pass: string, part: Partial<DriveInput>, seconds = 20) {
  const run = sim({ levelId: '1.6', pass, variant: pass === 'leg2' ? 'auto-at-a' : 'car' });
  return play(run, () => input(part), seconds);
}

test('not giving way in the narrow part ends in contact', () => {
  const run = drive('leg2', 'lorry-at-c', { giveWay: false });
  expect(run.world.phase).toBe('rewind');
  expect(texts(run)).toContain('contact.generic');
  expect(texts(run)).toContain('trip.last_place');
});

test('reversing without a look, and fast', () => {
  const run = sim({ levelId: '1.6', pass: 'leg2', variant: 'auto-at-a' });
  play(run, ({ world }) =>
    world.player.selector === 'R' ? input({ throttle: 1 }) : input({ brake: 1, gear: world.player.speed < 0.1 ? 'R' : null }), 6);
  expect(texts(run)).toEqual(expect.arrayContaining(['trip.behind_you', 'trip.walking_back']));
});

test('too fast for the bend rewinds, with the horn line', () => {
  const run = drive('leg3', 'car', { slowForBend: false });
  expect(run.world.phase).toBe('rewind');
  expect(texts(run)).toContain('bend.horn_not_clear');
});

test('the middle of the bend is their space', () => {
  expect(texts(drive('leg3', 'car', { lane: 0.3 }))).toContain('bend.their_space');
});

test('a long horn', () => {
  expect(texts(held('leg3', { horn: true }, 3))).toContain('bend.noise');
});

test('leaving the road', () => {
  expect(texts(held('leg3', { throttle: 0.4, steer: -1 }))).toContain('trip.left_road');
});

test('too fast past the yard', () => {
  const run = sim({ levelId: '1.6', pass: 'leg3', variant: 'car' });
  const driver = tripDriver();
  play(run, (r) => {
    const out = driver(r);
    return r.world.player.piece === 'join-1.6-P11' && r.world.player.s > 60 && r.world.player.speed < 20 / 3.6 ? { ...out, throttle: 1, brake: 0 } : out;
  }, 200);
  expect(texts(run)).toContain('yard.walking_pace');
});
