/** The zebra of leg 3 of 1.6: not waiting for the person on it is caught. */
import { expect, test } from 'vitest';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';
import { driveLeg, tripDriver } from './drivers/1.6.ts';
import { sim } from './scene.ts';

test.each(['small', 'larger'] as const)('driving over the zebra past someone, %s', (vehicle) => {
  const run = sim({ levelId: '1.6', pass: 'leg3', variant: 'car', vehicle });
  driveLeg(run, tripDriver({ waitAtCrossing: false }), VEHICLES[vehicle]);
  expect(run.world.mistakes.map((m) => m.text)).toContain('trip.walker');
  expect(run.world.phase).toBe('rewind');
});
