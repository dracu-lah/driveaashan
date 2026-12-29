/**
 * Flat contact test: separating axes between convex outlines, and
 * between the player and each edge of a bank or wall. Outlines only, no physics.
 */
import type { Outline, Point2, SimEvent } from './types.ts';

type ContactPart = Extract<SimEvent, { type: 'contact' }>['part'];

/** `[right, ahead]` from the reference point, in order round a convex shape. */
export type Footprint = readonly (readonly [right: number, ahead: number])[];

/** How near an end, or an outer side, a touch counts as that end or corner. */
const EDGE = 0.35;

export function placeFootprint(footprint: Footprint, x: number, z: number, heading: number, out: Point2[]): Point2[] {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  for (let i = 0; i < footprint.length; i++) {
    const [right, ahead] = footprint[i];
    out[i].x = x + right * cos + ahead * sin;
    out[i].z = z + right * sin - ahead * cos;
  }
  return out;
}

function separatedByEdgesOf(a: Point2[], b: Point2[]): boolean {
  for (let j = 0, k = a.length - 1; j < a.length; k = j++) {
    const nx = a[j].z - a[k].z;
    const nz = a[k].x - a[j].x;
    let minA = Infinity;
    let maxA = -Infinity;
    let minB = Infinity;
    let maxB = -Infinity;
    for (const p of a) {
      const v = p.x * nx + p.z * nz;
      minA = Math.min(minA, v);
      maxA = Math.max(maxA, v);
    }
    for (const p of b) {
      const v = p.x * nx + p.z * nz;
      minB = Math.min(minB, v);
      maxB = Math.max(maxB, v);
    }
    if (maxA < minB || maxB < minA) return true;
  }
  return false;
}

export function overlaps(a: Point2[], b: Point2[]): boolean {
  return !separatedByEdgesOf(a, b) && !separatedByEdgesOf(b, a);
}

/** An outline edge that the polygon touches. */
export interface Touch {
  id: string;
  edge: Point2[];
}

export function touchedOutline(polygon: Point2[], outlines: Outline[], out: Touch): Touch | null {
  const near = polygon[0];
  for (const { id, points } of outlines) {
    // No outline piece or vehicle is longer than this.
    if (Math.abs(points[0].x - near.x) > 30 || Math.abs(points[0].z - near.z) > 30) continue;
    for (let j = 0, k = points.length - 1; j < points.length; k = j++) {
      out.edge[0] = points[k];
      out.edge[1] = points[j];
      if (overlaps(polygon, out.edge)) {
        out.id = id;
        return out;
      }
    }
  }
  return null;
}

/**
 * Which part of the player touched: the player's side facing the middle of the
 * other shape, seen from the player's reference point.
 */
export function contactPart(footprint: Footprint, x: number, z: number, heading: number, other: Point2[]): ContactPart {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  const front = Math.max(...footprint.map((p) => p[1]));
  const back = Math.min(...footprint.map((p) => p[1]));
  const half = Math.max(...footprint.map((p) => p[0]));
  let cx = 0;
  let cz = 0;
  for (const p of other) {
    cx += p.x / other.length;
    cz += p.z / other.length;
  }
  const right = Math.max(-half, Math.min(half, (cx - x) * cos + (cz - z) * sin));
  const ahead = Math.max(back, Math.min(front, (cx - x) * sin - (cz - z) * cos));
  if (ahead > front - EDGE) return Math.abs(right) > half - EDGE ? 'frontCorner' : 'front';
  if (ahead < back + EDGE) return 'rear';
  return ahead < (front + back) / 4 ? 'rearSide' : 'side';
}
