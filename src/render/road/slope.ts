/**
 * What makes a graded road look graded: the ground falls into a valley on one
 * side and climbs as a hillside on the other, a striped kerb lines both edges,
 * and a stepped wall with level tops stands beside it. All of it follows the grade, so flat roads are left as they were.
 */
import { distanceAt, lanePoint, pieceLength, sample, type LanePoint } from '../../sim/road/lane.ts';
import { heightAt } from '../../sim/road/surface.ts';
import type { Road } from '../../sim/types.ts';

/** Rise per metre under which a road counts as flat, and from which the whole picture applies. */
const FLAT = 0.025;
const FULL = 0.045;
/** How far the grade is measured, metres each way. */
const SPAN = 6;
/** The drop begins this far past the firm edge, falls this much per metre and no more than this. */
const DROP = { from: 3, per: 0.8, most: 14 };
/** The hillside opposite, the same way up. It starts further out, clear of the wall and of the camera. */
const RISE = { from: 5, per: 0.55, most: 8 };

/** Rise per metre towards larger `s`. */
export function gradeAt(road: Road, s: number): number {
  const length = pieceLength(road);
  const a = Math.max(0, s - SPAN);
  const b = Math.min(length, s + SPAN);
  return (heightAt(road, b, 0) - heightAt(road, a, 0)) / Math.max(1, b - a);
}

export const steep = (road: Road, s: number): number => Math.max(0, Math.min(1, (Math.abs(gradeAt(road, s)) - FLAT) / (FULL - FLAT)));

/** How far the ground has fallen, `beyond` metres past the firm edge on the right of a graded road. */
export function dropAt(road: Road, s: number, beyond: number): number {
  const drop = HILL[road.id] ? HILL_DROP : DROP;
  if (beyond <= drop.from) return 0;
  return steep(road, s) * Math.min(drop.most, (beyond - drop.from) * drop.per);
}

/** How far the ground has climbed, `beyond` metres past the firm edge on the left of a graded road. */
export function riseAt(road: Road, s: number, beyond: number): number {
  if (beyond <= RISE.from) return 0;
  return steep(road, s) * Math.min(RISE.most, (beyond - RISE.from) * RISE.per);
}

/**
 * Roads dressed as a mountain road: a cut bank close on the left, land falling away sooner and
 * further on the right. Both are straight, so neither hides anything on the road. `narrow` is
 * where a parapet comes in to the edge: the places a parked vehicle takes half the road.
 */
export const HILL: Record<string, { narrow: [from: number, to: number][] }> = {
  'heavy-hill': { narrow: [[146, 186], [306, 346]] },
};
const HILL_DROP = { from: 2.8, per: 1.5, most: 18 };

const point: LanePoint = { x: 0, z: 0, heading: 0 };

/** A spot beside the road at its own height, `t` metres right of centre. */
export function beside(road: Road, s: number, t: number): [x: number, y: number, z: number] {
  lanePoint(road, s, t, false, point);
  return [point.x, sample(road, road.y, distanceAt(road, s)), point.z];
}
