/** Level park.1 in one car: the careful driver on both sides earns all three stars. */
import { describe, expect, test } from 'vitest';
import type { VehicleId } from '../../../src/sim/types.ts';
import { backIn, outcome, start } from '../drivers/park.ts';

export function backingBay(vehicle: VehicleId): void {
  describe(`the ${vehicle} car`, () => {
    test.each(['A', 'B'])('backs into the bay between two cars, pass %s', (pass) => {
      const run = start('park.1', pass, vehicle);
      backIn(run);
      expect(outcome(run)).toEqual({ phase: 'done', texts: [], attempt: 1 });
      expect(run.run.world.habits).toEqual([true, true, true]);
    });

    test('without looking it parks, is told, and loses the careful habit', () => {
      const run = start('park.1', 'B', vehicle);
      backIn(run, 4.2, false);
      expect(outcome(run)).toEqual({ phase: 'done', texts: ['park.look_first'], attempt: 1 });
      expect(run.run.world.habits[0]).toBe(false);
    });
  });
}
