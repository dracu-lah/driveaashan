/** Level park.2 in one car: forwards into the 60 degree and the square bays. */
import { describe, expect, test } from 'vitest';
import type { VehicleId } from '../../../src/sim/types.ts';
import { driveIn, outcome, start } from '../drivers/park.ts';

export function drivingIn(vehicle: VehicleId): void {
  describe(`the ${vehicle} car`, () => {
    test.each(['A', 'B', 'C', 'D'])('drives into the bay between two cars, pass %s', (pass) => {
      const run = start('park.2', pass, vehicle);
      driveIn(run);
      expect(outcome(run)).toEqual({ phase: 'done', texts: [], attempt: 1 });
      expect(run.run.world.habits).toEqual([true, true, true]);
    });

    test('driving into the car beside the bay rewinds', () => {
      const run = start('park.2', 'D', vehicle);
      const bay = run.spec.parkIn!;
      driveIn({ ...run, spec: { ...run.spec, parkIn: { ...bay, s: bay.s + bay.width } } });
      expect(outcome(run).texts).toEqual(['park.front_touched']);
    });
  });
}
