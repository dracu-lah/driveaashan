/**
 * Where `s, t` is on a built road piece, and back.
 *
 * Road arrays are spaced evenly by smoothed distance `u`. `s` is the original
 * station, measured from the far end with `rev`. `t` is metres right of centre
 * in the driving direction. Results go into `out`, so a step allocates nothing.
 */
import type { Road, Side } from '../types.ts';

export interface LanePoint {
  x: number;
  z: number;
  /** Driving direction. */
  heading: number;
}

export interface LaneStation {
  s: number;
  t: number;
  /** Array index at or before the point, forward order. Pass it back as `hint`. */
  index: number;
}

/** Points searched either side of the hint. */
const WINDOW = 20;

/** Linear interpolation of `ys` over increasing `xs`, held flat past both ends. */
function interpolate(xs: number[], ys: number[], x: number): number {
  let low = 0;
  let high = xs.length - 1;
  if (x <= xs[low]) return ys[low];
  if (x >= xs[high]) return ys[high];
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (xs[mid] <= x) low = mid;
    else high = mid;
  }
  return ys[low] + ((ys[high] - ys[low]) * (x - xs[low])) / (xs[high] - xs[low]);
}

/** Original length of the piece: the largest `s`. */
export function pieceLength(road: Road): number {
  return road.stations.original[road.stations.original.length - 1];
}

/** Smoothed distance, always from the near end, of station `s`. */
export function distanceAt(road: Road, s: number, rev = false): number {
  const forward = rev ? pieceLength(road) - s : s;
  return interpolate(road.stations.original, road.stations.smoothed, forward);
}

/** Station of the smoothed distance `u`, measured from the far end with `rev`. */
export function stationAt(road: Road, u: number, rev = false): number {
  const forward = interpolate(road.stations.smoothed, road.stations.original, u);
  return rev ? pieceLength(road) - forward : forward;
}

/** One road array at smoothed distance `u`. */
export function sample(road: Road, values: number[], u: number): number {
  const last = values.length - 1;
  const at = Math.max(0, Math.min(last, (u / road.length) * last));
  const i = Math.min(last - 1, Math.floor(at));
  return values[i] + (values[i + 1] - values[i]) * (at - i);
}

export function lanePoint(road: Road, s: number, t: number, rev: boolean, out: LanePoint): LanePoint {
  const u = distanceAt(road, s, rev);
  const heading = sample(road, road.heading, u) + (rev ? Math.PI : 0);
  out.x = sample(road, road.x, u) + t * Math.cos(heading);
  out.z = sample(road, road.z, u) + t * Math.sin(heading);
  out.heading = heading;
  return out;
}

function distanceSquared(road: Road, i: number, x: number, z: number): number {
  return (road.x[i] - x) ** 2 + (road.z[i] - z) ** 2;
}

/**
 * `hint` is the `index` of the last result, or -1 to search the whole piece.
 * Beyond an end, `s` stays at that end.
 */
export function findStation(
  road: Road,
  x: number,
  z: number,
  rev: boolean,
  hint: number,
  out: LaneStation,
): LaneStation {
  const last = road.x.length - 1;
  let low = hint < 0 ? 0 : Math.max(0, Math.min(last, hint) - WINDOW);
  let high = hint < 0 ? last : Math.min(last, hint + WINDOW);
  let best = low;
  const search = (from: number, to: number): void => {
    for (let i = from; i <= to; i++) {
      if (distanceSquared(road, i, x, z) < distanceSquared(road, best, x, z)) best = i;
    }
  };
  search(low, high);
  // Walk on while the nearest point sits on the edge of what was searched, each way only outwards.
  while (best === high && high < last) {
    search(high + 1, Math.min(last, high + WINDOW));
    high = Math.min(last, high + WINDOW);
  }
  while (best === low && low > 0) {
    const edge = low;
    low = Math.max(0, low - WINDOW);
    search(low, edge - 1);
  }

  let u = (best / last) * road.length;
  let t = 0;
  // Slide along the line until the point is square to it.
  for (let pass = 0; pass < 6; pass++) {
    const heading = sample(road, road.heading, u);
    const dx = x - sample(road, road.x, u);
    const dz = z - sample(road, road.z, u);
    t = dx * Math.cos(heading) + dz * Math.sin(heading);
    const along = dx * Math.sin(heading) - dz * Math.cos(heading);
    const stretch = Math.max(0.3, 1 - sample(road, road.curvature, u) * t);
    u = Math.max(0, Math.min(road.length, u + along / stretch));
  }
  out.s = stationAt(road, u, rev);
  out.t = rev ? -t : t;
  out.index = Math.min(last, Math.floor((u / road.length) * last));
  return out;
}

/**
 * 1 for right of centre, -1 for left, facing increasing `s`. `bendInside` and
 * `bendOutside` follow the way the road turns between `from` and `to`.
 */
export function sideSign(road: Road, side: Side, from: number, to: number): 1 | -1 {
  if (side === 'left') return -1;
  if (side === 'right') return 1;
  const start = distanceAt(road, from);
  const end = distanceAt(road, to);
  const turn = sample(road, road.heading, end) - sample(road, road.heading, start);
  const inside = turn >= 0 ? 1 : -1;
  return side === 'bendInside' ? inside : inside === 1 ? -1 : 1;
}
