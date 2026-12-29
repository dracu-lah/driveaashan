/**
 * A line that is to be ridden, such as a figure of 8. The place on it moves only
 * a little way each step, so a short cut across it counts as leaving it.
 */
import type { Point2 } from './types.ts';

/** How far back and ahead of the last place the line is searched, metres. */
const BACK = 2;
const AHEAD = 4;
/** The course counts as ridden this close to its end. */
const END = 0.5;

export interface Course {
  points: Point2[];
  /** Metres along the line to each point. */
  at: number[];
}

export interface CoursePlace {
  along: number;
  /** Metres off the line. */
  off: number;
  done: boolean;
}

export function createCourse(points: Point2[]): Course {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  return { points, at };
}

/** Moves `place` to the nearest point of the line near where it was. */
export function followCourse(course: Course, x: number, z: number, place: CoursePlace): void {
  const { points, at } = course;
  if (place.done) return;
  const low = place.along - BACK;
  const high = place.along + AHEAD;
  let best = Infinity;
  let along = place.along;
  for (let i = 1; i < points.length; i++) {
    if (at[i] < low || at[i - 1] > high) continue;
    const a = points[i - 1];
    const dx = points[i].x - a.x;
    const dz = points[i].z - a.z;
    const length = at[i] - at[i - 1];
    const least = Math.max(0, (low - at[i - 1]) / length);
    const most = Math.min(1, (high - at[i - 1]) / length);
    const share = Math.max(least, Math.min(most, ((x - a.x) * dx + (z - a.z) * dz) / (length * length || 1)));
    const off = Math.hypot(x - a.x - share * dx, z - a.z - share * dz);
    if (off < best) {
      best = off;
      along = at[i - 1] + share * length;
    }
  }
  place.along = along;
  place.off = best;
  place.done = along >= at[at.length - 1] - END;
}

/** The point `along` metres down the line; past the end it runs straight on. */
export function coursePoint(course: Course, along: number, out: Point2): Point2 {
  const { points, at } = course;
  let i = 1;
  while (i < points.length - 1 && at[i] < along) i++;
  const share = Math.max(0, (along - at[i - 1]) / (at[i] - at[i - 1] || 1));
  out.x = points[i - 1].x + (points[i].x - points[i - 1].x) * share;
  out.z = points[i - 1].z + (points[i].z - points[i - 1].z) * share;
  return out;
}
