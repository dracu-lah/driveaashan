/**
 * Potholes as the wheels meet them. A wheel is in one or it is not, so a small
 * hole can be straddled, and a two-wheeler can ride past it in its own lane.
 */
import type { Footprint } from '../contact.ts';
import type { Road } from '../types.ts';
import { distanceAt } from './lane.ts';

/** How far a wheel drops, metres. */
const DEPTH = 0.07;

/** A pothole on a path: `from` and `to` in path metres, `t` across the road as the driver meets it. */
export interface Hole {
  from: number;
  to: number;
  t: number;
  half: number;
}

export function holesOn(pieces: readonly { road: Road; rev?: boolean; start: number }[]): Hole[] {
  return pieces.flatMap(({ road, rev, start }) =>
    (road.potholes ?? []).map(({ s, t, length, width }) => {
      const near = distanceAt(road, s);
      const far = distanceAt(road, s + length);
      const [from, to] = rev ? [road.length - far, road.length - near] : [near, far];
      return { from: start + from, to: start + to, t: rev ? -t : t, half: width / 2 };
    }),
  );
}

/** True if a wheel passes over the hole when the reference point is at lane position `t`. */
export function wheelsMeet(hole: Hole, t: number, tyres: Footprint): boolean {
  return tyres.some(([right]) => Math.abs(t + right - hole.t) < hole.half);
}

/** How far the axle at path distance `u` has dropped. */
export function dipAt(holes: readonly Hole[], u: number, t: number, tyres: Footprint): number {
  for (const hole of holes) {
    if (u > hole.from && u < hole.to && wheelsMeet(hole, t, tyres)) return DEPTH;
  }
  return 0;
}
