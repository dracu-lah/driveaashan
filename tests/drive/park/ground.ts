/** Levels park.5 (our practice H) and park.6 (narrow gate) in one car. */
import { describe, expect, test } from 'vitest';
import type { VehicleId } from '../../../src/sim/types.ts';
import { driveGate, driveH, outcome, start } from '../drivers/ground.ts';

export function practiceGrounds(vehicle: VehicleId): void {
  describe(`the ${vehicle} car`, () => {
    test.each(['A', 'B'])('drives our practice H, forward and back, pass %s', (pass) => {
      const run = start('park.5', pass, vehicle);
      driveH(run);
      expect(outcome(run)).toEqual({ phase: 'done', texts: [], reached: 4 });
      expect(run.run.world.habits).toEqual([true, true]);
    });

    test.each(['A', 'B'])('goes through the narrow gate and backs out, pass %s', (pass) => {
      const run = start('park.6', pass, vehicle);
      driveGate(run);
      expect(outcome(run)).toEqual({ phase: 'done', texts: [], reached: 2 });
    });

    test('a post of the gate is solid, and the drive goes back to the start', () => {
      const run = start('park.6', 'A', vehicle);
      driveGate(run, 0.8);
      expect(outcome(run)).toEqual({ phase: 'rewind', texts: ['park.gate.touched'], reached: 0 });
      run.run.restart();
      expect(run.run.world.player.t).toBeCloseTo(run.first.t, 5);
    });

    test('a rewind in the H begins again at the last place reached', () => {
      const run = start('park.5', 'A', vehicle);
      driveH(run, 0.15, 2);
      expect(run.run.reached).toBe(2);
      const { s, t } = run.run.ground!.places[1].stand;
      run.run.restart();
      expect(run.run.reached).toBe(2);
      expect(run.run.world.player.s).toBeCloseTo(s, 1);
      expect(run.run.world.player.t).toBeCloseTo(t, 1);
    });
  });
}
