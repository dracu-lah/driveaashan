/**
 * The zig-zag of the practice grounds: a lane that bends left and right between
 * rows of posts. The posts stand closer than a car is wide, so there is no way
 * round a bend. Forward to the far end, then back the same way.
 */
import type { Vehicle } from '../types.ts';
import { frontReach } from '../vehicle/shape.ts';
import type { Ground, Spot } from './grounds.ts';

/** Vehicle lengths from one bend to the next, and vehicle widths a bend lies off the middle. */
const BEND_EVERY = 2.5;
const BEND_ASIDE = 1;
/** Bends to each side in turn. */
const BENDS = [1, -1, 1];
/** Most between two posts, as a share of the vehicle's width. */
const POST_GAP = 0.8;

export function zigzag(vehicle: Vehicle, m: number): Omit<Ground, 'shape' | 'verified'> {
  const half = vehicle.width / 2 + m;
  const every = BEND_EVERY * vehicle.length;
  const aside = BEND_ASIDE * vehicle.width;
  const lead = vehicle.length + 1;
  const last = (BENDS.length + 1) * every;
  const end = last + vehicle.length + 3;
  const middle: Spot[] = [[-lead, 0], [0, 0], ...BENDS.map((way, i): Spot => [(i + 1) * every, way * aside]), [last, 0], [end, 0]];
  /** One side of the lane: the middle line moved `by` to the right, mitred at each bend. */
  const edge = (by: number): Spot[] =>
    middle.map(([u, v], i) => {
      const normal = (from: Spot, to: Spot): Spot => {
        const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
        return [-(to[1] - from[1]) / long, (to[0] - from[0]) / long];
      };
      const before = i > 0 ? normal(middle[i - 1]!, middle[i]!) : normal(middle[i]!, middle[i + 1]!);
      const after = i < middle.length - 1 ? normal(middle[i]!, middle[i + 1]!) : before;
      const scale = by / (1 + before[0] * after[0] + before[1] * after[1]);
      return [u + scale * (before[0] + after[0]), v + scale * (before[1] + after[1])];
    });
  const posts = (line: Spot[]): Spot[] =>
    line.flatMap(([u, v], i): Spot[] => {
      const next = line[i + 1];
      if (!next) return [[u, v]];
      const count = Math.ceil(Math.hypot(next[0] - u, next[1] - v) / (POST_GAP * vehicle.width));
      return Array.from({ length: count }, (_, k): Spot => [u + ((next[0] - u) * k) / count, v + ((next[1] - v) * k) / count]);
    });
  const sides = [edge(-half), edge(half)];
  const back = -lead + vehicle.rearOverhang;
  const far = end - frontReach(vehicle) - 0.6;
  const place = (rear: number, length: number) => ({
    u: rear + vehicle.length / 2 - vehicle.rearOverhang, v: 0, angle: 0, width: 2 * half, length, stand: [rear, 0] as Spot,
  });
  return {
    start: [back, 0],
    lines: sides,
    posts: sides.flatMap(posts),
    kerbs: [],
    places: [place(far, vehicle.length + 1.2), place(back, vehicle.length + 1.2)],
  };
}
