/**
 * The smallest sizes a vehicle gets through without a correction, at full lock
 * and with no room to spare. Worked
 * out from the vehicle's data alone, not checked in a real vehicle.
 */
import type { Vehicle } from '../types.ts';
import { frontReach } from '../vehicle/shape.ts';

/** Radius of the rounded inner corner of a crank, m. */
const INNER = 1;

export function turning(vehicle: Vehicle) {
  const { wheelbase, width, rearOverhang, length, deltaLock, trackFront, trackRear, tyreWidth } = vehicle;
  const rearTyre = vehicle.rearTyreWidth ?? tyreWidth;
  /** Circle of the middle of the rear axle. */
  const r = wheelbase / Math.tan(deltaLock);
  const inner = r - width / 2;
  const outer = Math.hypot(r + width / 2, frontReach(vehicle));
  const wheelOuter = Math.hypot(r + trackFront / 2 + tyreWidth / 2, wheelbase);
  const wheelInner = r - trackRear / 2 - rearTyre / 2;
  const corner = (1 - Math.SQRT1_2) * INNER;
  /** Lane beside a square bay `bay` wide. */
  const aisle = (bay: number): number => outer - Math.sqrt(inner ** 2 - (r - bay / 2) ** 2);
  return {
    r,
    inner,
    outer,
    kerbGap: rearOverhang + Math.sqrt(outer ** 2 - inner ** 2),
    crankWheels: wheelOuter - wheelInner * Math.SQRT1_2 - corner,
    crankBody: outer - inner * Math.SQRT1_2 - corner,
    aisle,
    halfTurn: outer + r + width / 2,
    /** Width that the wheels sweep on a bend of radius `bend`. */
    ring: (bend: number): number => Math.hypot(bend + trackFront / 2 + tyreWidth / 2, wheelbase) - (bend - trackRear / 2 - rearTyre / 2),
    /** Gate posts, a garage and a kerbside gap need at least the vehicle itself. */
    width,
    length,
  };
}
