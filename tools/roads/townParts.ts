/** Writes the made-up town road files: pieces on local metres, built from straights and arcs. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const STEP = 0.5;
export const HALF_WIDTH = 3;

export const round = (n: number): number => Math.round(n * 1000) / 1000 || 0;
export type Point = [x: number, z: number];
/** A place and a heading (0 is north, rightward positive). */
export interface Pose {
  at: Point;
  heading: number;
}
/** A run of one bend: `curve` is 1/radius, rightward positive, 0 for straight. */
export type Segment = [length: number, curve?: number];
/** Metres, the same all along or from the first value to the second. */
type Width = number | [from: number, to: number];
export interface Shape {
  left?: Width;
  right?: Width;
  shoulder?: number;
  turn?: boolean;
}

const ROADS = join(import.meta.dirname, '../../roads');
export const write = (name: string, data: object): void => writeFileSync(join(ROADS, `${name}.json`), `${JSON.stringify(data)}\n`);

/** `metres` along a bearing from a point. */
export const ahead = ([x, z]: Point, heading: number, metres: number): Point => [
  x + Math.sin(heading) * metres,
  z - Math.cos(heading) * metres,
];

/** A level piece from a point and a heading. Returns where it ends. */
export function road(id: string, from: Pose, segments: Segment[], shape: Shape = {}): Pose {
  const length = segments.reduce((sum, [run]) => sum + run, 0);
  const count = Math.ceil(length / STEP);
  const at = Array.from({ length: count + 1 }, (_, i) => (length * i) / count);
  const headingAt = (u: number): number => {
    let heading = from.heading;
    let start = 0;
    for (const [run, curve = 0] of segments) {
      heading += curve * Math.max(0, Math.min(run, u - start));
      start += run;
    }
    return heading;
  };
  const headings = at.map(headingAt);
  const points: Point[] = [from.at];
  for (let i = 1; i <= count; i++) {
    const bend = headings[i]! - headings[i - 1]!;
    const run = length / count;
    // The chord of an arc, so that a turn ends exactly where the next arm starts.
    const chord = bend ? ((2 * run) / Math.abs(bend)) * Math.sin(Math.abs(bend) / 2) : run;
    points.push(ahead(points[i - 1]!, (headings[i - 1]! + headings[i]!) / 2, chord));
  }
  const fill = (value: number): number[] => at.map(() => value);
  const width = (w: Width = HALF_WIDTH): number[] =>
    typeof w === 'number' ? fill(w) : at.map((u) => round(w[0] + ((w[1] - w[0]) * u) / length));
  const curvature = at.map((_, i) => {
    const [a, b] = i < count ? [i, i + 1] : [i - 1, i];
    return round((headings[b]! - headings[a]!) / (length / count));
  });
  const stations = at.map(round);
  write(id, {
    schema: 1, id, step: round(length / count), length: round(length),
    x: points.map(([x]) => round(x)), z: points.map(([, z]) => round(z)), y: fill(0),
    heading: headings.map(round), curvature, stations: { original: stations, smoothed: stations }, crossfall: 0,
    left: width(shape.left), right: width(shape.right),
    ...(shape.shoulder && { shoulderLeft: fill(shape.shoulder), shoulderRight: fill(shape.shoulder) }),
    ...(shape.turn && { turn: true }),
  });
  return { at: points[count]!, heading: headings[count]! };
}
