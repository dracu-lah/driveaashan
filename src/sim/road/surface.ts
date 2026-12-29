/**
 * Height, slope, width and solid outlines of a road piece. The wheels, the sight
 * test and the mesh all read these, with the same `s`, `t` and `rev` as lane.ts.
 */
import type { Blocker, Hump, Outline, Road, Surface } from '../types.ts';
import { distanceAt, lanePoint, pieceLength, sample, sideSign, stationAt, type LanePoint } from './lane.ts';

export interface Widths {
  left: number;
  right: number;
  shoulderLeft: number;
  shoulderRight: number;
}

/** Points either side used for the slope, so that rounded heights give no steps. */
const SLOPE_SPAN = 2;
/** Length of one outline piece: each has one top and bottom. */
const SEGMENT = 4;
/** Depth of a bank or wall behind its face. */
const THICKNESS = 1;
const scratch: Widths = { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 };

function humpHeight(humps: Hump[] | undefined, s: number): number {
  let height = 0;
  for (const hump of humps ?? []) {
    const a = s - hump.s;
    if (a > 0 && a < hump.length) height += hump.height * Math.sin((Math.PI * a) / hump.length) ** 2;
  }
  return height;
}

/** Height of the road at `s, t`: centre line, plus hump, less the camber. */
export function heightAt(road: Road, s: number, t = 0, rev = false): number {
  const forward = rev ? pieceLength(road) - s : s;
  const centre = sample(road, road.y, distanceAt(road, forward));
  return centre + humpHeight(road.humps, forward) - road.crossfall * Math.abs(t);
}

/** Rise per metre of road in the driving direction. 0.05 is 5 percent uphill. */
export function slopeAt(road: Road, s: number, rev = false): number {
  const u = distanceAt(road, s, rev);
  const step = road.length / (road.y.length - 1);
  const from = Math.max(0, u - SLOPE_SPAN * step);
  const to = Math.min(road.length, u + SLOPE_SPAN * step);
  let slope = (sample(road, road.y, to) - sample(road, road.y, from)) / (to - from);
  if (road.humps) {
    // Humps are shorter than the span above, so they get their own, finer one.
    const near = Math.max(0, u - 0.05);
    const far = Math.min(road.length, u + 0.05);
    slope += (humpHeight(road.humps, stationAt(road, far)) - humpHeight(road.humps, stationAt(road, near))) / (far - near);
  }
  return rev ? -slope : slope;
}

/** Paved and shoulder widths, left and right as seen by the driver. */
export function widthsAt(road: Road, s: number, rev: boolean, out: Widths): Widths {
  const u = distanceAt(road, s, rev);
  const left = sample(road, road.left, u);
  const right = sample(road, road.right, u);
  const shoulderLeft = road.shoulderLeft ? sample(road, road.shoulderLeft, u) : 0;
  const shoulderRight = road.shoulderRight ? sample(road, road.shoulderRight, u) : 0;
  out.left = rev ? right : left;
  out.right = rev ? left : right;
  out.shoulderLeft = rev ? shoulderRight : shoulderLeft;
  out.shoulderRight = rev ? shoulderLeft : shoulderRight;
  return out;
}

export function surfaceAt(road: Road, s: number, t: number, rev = false): Surface {
  const widths = widthsAt(road, s, rev, scratch);
  const paved = t < 0 ? widths.left : widths.right;
  const firm = paved + (t < 0 ? widths.shoulderLeft : widths.shoulderRight);
  return Math.abs(t) <= paved ? 'paved' : Math.abs(t) <= firm ? 'firm' : 'soft';
}

/**
 * The solid outlines of a bank or wall, in short lengths that follow the slope.
 * `back` is measured from the paved edge. For level loading, not for `step`.
 */
export function blockerOutlines(road: Road, blocker: Blocker): Outline[] {
  const sign = sideSign(road, blocker.side, blocker.from, blocker.to);
  const edge = sign > 0 ? road.right : road.left;
  const count = Math.ceil((blocker.to - blocker.from) / SEGMENT);
  const length = (blocker.to - blocker.from) / count;
  const point: LanePoint = { x: 0, z: 0, heading: 0 };
  return Array.from({ length: count }, (_, i) => {
    const stations = [0, 1, 2, 3, 4].map((k) => blocker.from + length * (i + k / 4));
    const line = (extra: number) =>
      stations.map((s) => {
        const t = sign * (sample(road, edge, distanceAt(road, s)) + blocker.back + extra);
        const { x, z } = lanePoint(road, s, t, false, point);
        return { x, z };
      });
    const heights = stations.map((s) => heightAt(road, s));
    return {
      id: `${blocker.id}:${i}`,
      type: blocker.type,
      points: [...line(0), ...line(THICKNESS).reverse()],
      bottom: Math.min(...heights),
      top: heights.reduce((sum, y) => sum + y, 0) / heights.length + blocker.height,
    };
  });
}
