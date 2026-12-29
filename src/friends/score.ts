/**
 * How carefully a bay was driven. Worked out
 * from the path, so the same way counts the same on every phone. No time goes in.
 */
import { turnBetween } from './link.ts';
import type { PathPoint } from './path.ts';

export interface Score {
  /** Tries that ended with "I stop here". */
  unfinished: number;
  touches: number;
  /** Beginnings of reversing without a look first. */
  looks: number;
  /** Changes of direction beyond what the bay needs. */
  corrections: number;
  /** From the middle of the bay, in steps of 10 cm; 0 where there is no bay or the try was not finished. */
  distance: number;
}

export interface Way {
  points: PathPoint[];
  touches: unknown[];
  looked: boolean[];
}

export interface Aim {
  /** Changes of direction the bay cannot be done without. */
  needed: number;
  /** The middle of the bay, in the units of the path. */
  bay?: { x: number; z: number };
  /** How far ahead of the rear axle the middle of the car is, metres. */
  middle?: number;
}

/** Path units, 2 cm: the other way for 30 cm is a change, and a shorter roll is not. */
const CHANGED = 15;
const UNIT = 0.02;
const STEP = 0.1;
const ORDER = ['unfinished', 'touches', 'looks', 'corrections', 'distance'] as const;
export type Measure = (typeof ORDER)[number];

export function changes(points: PathPoint[]): number {
  let going = 0;
  let other = 0;
  let count = 0;
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1];
    const to = points[i];
    const heading = ((from.h + turnBetween(from.h, to.h) / 2) / 512) * Math.PI * 2;
    const ahead = (to.x - from.x) * Math.sin(heading) - (to.z - from.z) * Math.cos(heading);
    const way = Math.sign(ahead);
    if (!way) continue;
    going ||= way;
    other = way === going ? 0 : other + Math.hypot(to.x - from.x, to.z - from.z);
    if (other >= CHANGED) {
      going = way;
      other = 0;
      count++;
    }
  }
  return count;
}

/** Metres between the goal and the closest the middle of the car ever came to it. */
export function nearest(points: PathPoint[], goal: { x: number; z: number }, middle = 0): number {
  let best = Infinity;
  for (const { x, z, h } of points) {
    const heading = (h / 512) * Math.PI * 2;
    best = Math.min(best, Math.hypot(x + (middle / UNIT) * Math.sin(heading) - goal.x, z - (middle / UNIT) * Math.cos(heading) - goal.z));
  }
  return best * UNIT;
}

export function score({ points, touches, looked }: Way, { needed, bay, middle = 0 }: Aim, finished = true): Score {
  const end = points[points.length - 1]!;
  const heading = (end.h / 512) * Math.PI * 2;
  const x = end.x + (middle / UNIT) * Math.sin(heading);
  const z = end.z - (middle / UNIT) * Math.cos(heading);
  return {
    unfinished: finished ? 0 : 1,
    touches: touches.length,
    looks: looked.filter((look) => !look).length,
    corrections: Math.max(0, changes(points) - needed),
    distance: finished && bay ? Math.floor((Math.hypot(x - bay.x, z - bay.z) * UNIT) / STEP + 1e-6) : 0,
  };
}

/** Rounds add up measure by measure. */
export function add(a: Score, b: Score): Score {
  return Object.fromEntries(ORDER.map((key) => [key, a[key] + b[key]])) as unknown as Score;
}

/** The first measure that differs decides; negative when `a` took more care. 0 is a draw. */
export function compare(a: Score, b: Score): number {
  const by = decides(a, b);
  return by ? a[by] - b[by] : 0;
}

export const decides = (a: Score, b: Score): Measure | null => ORDER.find((key) => a[key] !== b[key]) ?? null;
