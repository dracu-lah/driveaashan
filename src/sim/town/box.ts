/**
 * The paved ground of the junctions on a path, beyond the path's own width: the
 * box in the middle and every arm that ends at it.
 */
import type { Path } from '../path.ts';
import { distanceAt, findStation, pieceLength, type LaneStation } from '../road/lane.ts';
import { widthsAt, type Widths } from '../road/surface.ts';
import type { Box, Junction, Outline, PieceId, Road } from '../types.ts';

/** The roads with each junction set on its turn pieces, so that a path carries it. */
export function withBoxes(roads: Record<PieceId, Road>, boxes: Box[]): Record<PieceId, Road> {
  const all = { ...roads };
  for (const { id, outline, edges, planting, arms, turns } of boxes) {
    const junction: Junction = { id, outline, edges, planting, arms: arms.map((arm) => roads[arm]!) };
    for (const turn of turns) all[turn] = { ...roads[turn]!, junction };
  }
  return all;
}

export function junctionsOn(path: Path): Junction[] {
  return [...new Set(path.pieces.flatMap(({ road }) => road.junction ?? []))];
}

export function inOutline(outline: Junction['outline'], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, az] = outline[i]!;
    const [bx, bz] = outline[j]!;
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) inside = !inside;
  }
  return inside;
}

/** Corners of a planting, for sight, contact and the picture. */
export function plantingPoints({ x, z, radius }: NonNullable<Junction['planting']>): { x: number; z: number }[] {
  return Array.from({ length: 16 }, (_, i) => ({ x: x + radius * Math.sin((i * Math.PI) / 8), z: z - radius * Math.cos((i * Math.PI) / 8) }));
}

/** What stands on the islands of a path, as blockers do on its roads. */
export const plantings = (path: Path): Outline[] =>
  junctionsOn(path).flatMap(({ id, planting }) =>
    planting ? [{ id: `${id}:planting`, type: 'wall', points: plantingPoints(planting), bottom: 0, top: planting.height }] : [],
  );

const station: LaneStation = { s: 0, t: 0, index: 0 };
const widths: Widths = { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 };

function onArm(road: Road, x: number, z: number): boolean {
  findStation(road, x, z, false, -1, station);
  const u = distanceAt(road, station.s);
  if (u <= 0.01 || station.s >= pieceLength(road) - 0.01) return false;
  widthsAt(road, station.s, false, widths);
  return station.t >= -widths.left - widths.shoulderLeft && station.t <= widths.right + widths.shoulderRight;
}

export interface Paving {
  /** Every arm of every junction on the path, on it or not. */
  arms: Road[];
  covers(x: number, z: number): boolean;
}

export function createPaving(path: Path): Paving {
  const junctions = junctionsOn(path);
  const arms = junctions.flatMap((j) => j.arms);
  return {
    arms,
    covers: (x, z) => junctions.some((j) => inOutline(j.outline, x, z)) || arms.some((arm) => onArm(arm, x, z)),
  };
}
