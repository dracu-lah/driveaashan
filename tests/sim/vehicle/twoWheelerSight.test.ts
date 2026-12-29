/** Sight on P05 from a rider's eye: higher than the small car's, and leaning. */
import { describe, expect, it } from 'vitest';
import { createPath, pointOnPath } from '../../../src/sim/path.ts';
import { blockerOutlines } from '../../../src/sim/road/surface.ts';
import { createBlocking, seenTo } from '../../../src/sim/sight.ts';
import type { Vehicle } from '../../../src/sim/types.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { stepLean } from '../../../src/sim/vehicle/lean.ts';
import { eyePoint, frontReach } from '../../../src/sim/vehicle/shape.ts';
import { level, roads } from '../../drive/scene.ts';

/** Least sight along the lane at `t`, leaning for the bend at `kmh`. */
function leastSight(vehicle: Vehicle, rev: boolean, kmh: number, t = -0.75): number {
  const path = createPath(roads, [{ piece: 'P05', rev }]);
  const blocking = createBlocking(level.blockers.flatMap((b) => blockerOutlines(roads.P05, b)));
  const at = { x: 0, y: 0, z: 0, heading: 0 };
  let least = Infinity;
  for (let u = 1; u < path.length - 40; u += 0.5) {
    pointOnPath(path, u, t, at);
    const bend = pointOnPath(path, u + 1, t, { ...at }).heading - at.heading;
    const steer = Math.atan(Math.atan2(Math.sin(bend), Math.cos(bend)) * vehicle.wheelbase);
    const eyeU = u + vehicle.eye.ahead;
    const lean = stepLean(0, vehicle, kmh / 3.6, steer, 10);
    const eye = eyePoint({ ...at, lean }, vehicle, pointOnPath(path, eyeU, t, { ...at }).y);
    least = Math.min(least, seenTo(path, blocking, eye, eyeU, 0) - u - frontReach(vehicle));
  }
  return least;
}

describe.each([VEHICLES.scooter, VEHICLES.motorcycle])('sight on P05, $id', (vehicle) => {
  it.each([false, true])('is measured upright and leaning, reversed %s', (rev) => {
    const upright = leastSight(vehicle, rev, 0);
    const leaning = leastSight(vehicle, rev, 25);
    // Read with `--disableConsoleIntercept`.
    console.log(`P05 ${vehicle.id} rev=${rev}: upright ${upright.toFixed(1)} m, at 25 km/h ${leaning.toFixed(1)} m`);
    expect(upright).toBeGreaterThan(10);
    expect(leaning).toBeGreaterThan(10);
  });
});
