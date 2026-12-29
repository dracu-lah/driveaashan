/** A scripted driver for each mistake in leg 1. */
import { expect, test, vi } from 'vitest';
import type { DriveInput } from '../../src/sim/types.ts';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';
import type { Sim } from '../../src/sim/world.ts';
import { driveLeg, tripDriver, type Habits } from './drivers/1.6.ts';
import { sim } from './scene.ts';

// Whole legs: a busy computer must not turn them red.
vi.setConfig({ testTimeout: 60_000 });

function texts(variant: string, habits: Habits, also: (run: Sim, out: DriveInput) => void = () => {}) {
  const run = sim({ levelId: '1.6', pass: 'leg1', variant });
  const driver = tripDriver(habits);
  driveLeg(run, (r) => {
    const out = driver(r);
    also(r, out);
    return out;
  }, VEHICLES.small);
  return { run, texts: run.world.mistakes.map((m) => m.text) };
}

test('moving off without a look is rewound, also with nobody there', () => {
  const { run, texts: heard } = texts('nobody-empty-bus-walker', { look: false });
  expect(heard).toContain('trip.did_not_look');
  expect(run.world.phase).toBe('rewind');
});

test('moving off into the scooter', () => {
  expect(texts('scooter-empty-bus-out', { waitBehind: false }).texts).toContain('trip.into_road_user');
});

test('signalling before the mirror', () => {
  const { texts: heard } = texts('nobody-empty-bus-walker', {}, (run, out) => {
    if (run.world.time < 0.1) Object.assign(out, { indicator: 'right', look: null });
  });
  expect(heard).toContain('trip.mirror_first');
});

test('not giving way at the crossing rewinds to before it', () => {
  const { run, texts: heard } = texts('nobody-walker-bus-walker', { waitAtCrossing: false });
  expect(heard).toContain('trip.walker');
  expect(run.world.phase).toBe('rewind');
  run.restart();
  expect(Math.round(run.world.player.s)).toBe(55);
});

test('horn at the walker', () => {
  const { texts: heard } = texts('nobody-walker-bus-walker', {}, (run, out) => {
    const walker = run.world.actors.find((a) => a.id === 'walker');
    if (walker?.visible && walker.speed > 0) out.horn = true;
  });
  expect(heard).toContain('trip.give_time');
});

test('passing the bus fast is noted', () => {
  expect(texts('nobody-empty-bus-walker', { busKmh: 30 }).texts).toContain('trip.bus_fast');
});

test('passing the bus into oncoming traffic rewinds to 285 m', () => {
  const { run, texts: heard } = texts('cycle-empty-oncoming', { waitAtBus: false });
  expect(heard.at(-1)).toBe('trip.gap_not_yours');
  run.restart();
  expect(Math.round(run.world.player.s)).toBe(285);
});

test('crossing the unsigned hump fast is noted', () => {
  const run = sim({ levelId: '1.6', pass: 'leg1', variant: 'nobody-hump-bus-out' });
  const driver = tripDriver();
  driveLeg(run, (r) => {
    const out = driver(r);
    return r.world.player.piece === 'join-1.6-P03' && r.world.player.speed < 25 / 3.6 ? { ...out, throttle: 1, brake: 0 } : out;
  }, VEHICLES.small);
  expect(run.world.mistakes.map((m) => m.text)).toContain('hump.too_fast');
});
