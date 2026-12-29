/** Level park.3 in one car: stop and start on the hill, and park with the wheels turned. */
import { describe, expect, test } from 'vitest';
import type { VehicleId } from '../../../src/sim/types.ts';
import { onSlope, outcome, start } from '../drivers/park.ts';

const RIGHT = 0.8;

export function onTheSlope(vehicle: VehicleId): void {
  describe(`the ${vehicle} car`, () => {
    test.each(['auto', 'manual'] as const)('stops and starts on the hill on the handbrake, %s', (gearbox) => {
      for (const pass of ['A', 'B']) {
        const run = start('park.3', pass, vehicle, gearbox);
        onSlope(run);
        expect(outcome(run)).toEqual({ phase: 'done', texts: [], attempt: 1 });
        expect(run.run.world.habits).toEqual([true, true, true, true]);
      }
    });

    test.each([['C', RIGHT], ['D', -RIGHT]] as const)('parks on the hill with the wheels turned, pass %s', (pass, steer) => {
      const run = start('park.3', pass, vehicle);
      onSlope(run, { steer });
      expect(outcome(run)).toEqual({ phase: 'done', texts: [], attempt: 1 });
      expect(run.run.world.habits).toEqual([true, true, true, true]);
    });

    test.each([['C', -RIGHT, 'park.wheels.up'], ['D', RIGHT, 'park.wheels.down']] as const)(
      'says when the wheels are wrong, pass %s', (pass, steer, text) => {
        const run = start('park.3', pass, vehicle);
        onSlope(run, { steer });
        expect(outcome(run)).toEqual({ phase: 'done', texts: [text], attempt: 1 });
        expect(run.run.world.habits).toContain(false);
      },
    );
  });
}
