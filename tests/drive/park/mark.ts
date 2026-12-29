/** Level park.4 in one car: stop at the mark, and stop short and move up at no cost. */
import { describe, expect, test } from 'vitest';
import type { VehicleId } from '../../../src/sim/types.ts';
import { outcome, start, toMark } from '../drivers/park.ts';

export function stoppingAtMark(vehicle: VehicleId): void {
  describe(`the ${vehicle} car`, () => {
    test.each(['A', 'B'])('stops at the mark, pass %s', (pass) => {
      const run = start('park.4', pass, vehicle);
      toMark(run);
      expect(outcome(run)).toEqual({ phase: 'done', texts: [], attempt: 1 });
      expect(run.run.world.habits).toEqual([true, true, true]);
    });

    test('stopping short is only mentioned, and moving up finishes', () => {
      const run = start('park.4', 'B', vehicle);
      toMark(run, 2);
      expect(outcome(run)).toEqual({ phase: 'driving', texts: ['park.mark.off'], attempt: 1 });
      toMark({ ...run, spec: { ...run.spec, start: { ...run.spec.start, s: run.run.world.player.s } } });
      expect(outcome(run)).toEqual({ phase: 'done', texts: ['park.mark.off'], attempt: 1 });
    });
  });
}
