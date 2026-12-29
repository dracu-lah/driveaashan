/** Levels park.7 (kerbside gap) and park.8 (zig-zag) in one car, with either gearbox. */
import { describe, expect, test } from 'vitest';
import type { Gearbox, VehicleId } from '../../../src/sim/types.ts';
import { driveParallel, driveZigzag } from '../drivers/course.ts';
import { outcome, start } from '../drivers/ground.ts';

export function courses(vehicle: VehicleId): void {
  describe.each(['auto', 'manual'] satisfies Gearbox[])(`the ${vehicle} car, %s`, (gearbox) => {
    test.each(['A', 'B'])('backs into the kerbside gap with no touch, pass %s', (pass) => {
      const run = start('park.7', pass, vehicle, gearbox);
      driveParallel(run);
      expect(outcome(run)).toEqual({ phase: 'done', texts: [], reached: 1 });
    });

    test.each(['A', 'B'])('drives the zig-zag and backs out with no touch, pass %s', (pass) => {
      const run = start('park.8', pass, vehicle, gearbox);
      driveZigzag(run);
      expect(outcome(run)).toEqual({ phase: 'done', texts: [], reached: 2 });
    });

    test('driving straight on at the first bend touches a post', () => {
      const run = start('park.8', 'A', vehicle, gearbox);
      const straight = run.run.ground!.layout.lines;
      for (const line of straight) line.points = line.points.map(([s]) => [s, line.points[0]![1]]);
      driveZigzag(run, false);
      expect(outcome(run).texts).toEqual(['park.zigzag.touched']);
    });
  });
}
