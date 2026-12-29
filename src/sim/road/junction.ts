/**
 * Ground beside a road: a yard laid out as data, and a side road leaving it. Everything is in the road's own `s` and `t`, and the height
 * comes from `heightAt`, so the meshes meet the road and the wheels exactly.
 */
import type { PieceId, Road } from '../types.ts';
import { distanceAt, sample } from './lane.ts';
import { heightAt } from './surface.ts';

/** `s`, and `t` in metres right of centre. `'left'` or `'right'` is that firm edge. */
export type LayoutPoint = [s: number, t: number | 'left' | 'right'];

/** As the `bay` of a `notInBay` rule: `angle` in degrees from the road heading. */
export interface Bay {
  id: string;
  s: number;
  t: number;
  angle: number;
  width: number;
  length: number;
}

/** A painted line. `stop` is drawn wider. */
interface LayoutLine {
  kind: 'paint' | 'stop';
  points: LayoutPoint[];
}

export interface YardLayout {
  schema: 1;
  id: string;
  piece: PieceId;
  /** One closed outline of the paved floor, not crossing itself. */
  floor: LayoutPoint[];
  bays: Bay[];
  lines: LayoutLine[];
  /** Solid posts. */
  posts?: LayoutPoint[];
  /** Solid kerbs and walls, each a run of points. */
  kerbs?: LayoutPoint[][];
  cones?: LayoutPoint[];
}

export interface SideRoad {
  schema: 1;
  id: string;
  piece: PieceId;
  /** Station where the side road's centre line meets this road's. */
  s: number;
  side: 'left' | 'right';
  /** Degrees between increasing `s` and the side road, 30 to 150. */
  angle: number;
  width: number;
  /** Radius of the two corners of the mouth. */
  radius: number;
  /** Metres beyond the firm edge. */
  length: number;
}

/** A point of ground, `t` right of centre facing increasing `s`. */
export type GroundPoint = [s: number, t: number];

/** Past this far from the road edge a side road stays level across. */
const FADE = 8;
/** Points around each corner arc. */
const ARC_STEPS = 6;

/** `t` of the firm edge: paved width and shoulder. */
export function edgeT(road: Road, s: number, side: 'left' | 'right'): number {
  const u = distanceAt(road, s);
  const paved = sample(road, side === 'left' ? road.left : road.right, u);
  const shoulder = side === 'left' ? road.shoulderLeft : road.shoulderRight;
  const firm = paved + (shoulder ? sample(road, shoulder, u) : 0);
  return side === 'left' ? -firm : firm;
}

export function resolve(road: Road, [s, t]: LayoutPoint): GroundPoint {
  return [s, typeof t === 'number' ? t : edgeT(road, s, t)];
}

export function yardOutline(road: Road, layout: YardLayout): GroundPoint[] {
  return layout.floor.map((point) => resolve(road, point));
}

export function sideRoadOutline(road: Road, side: SideRoad): GroundPoint[] {
  if (side.angle < 30 || side.angle > 150) throw new Error(`${side.id}: arms meet at under 30 degrees`);
  const sign = side.side === 'left' ? -1 : 1;
  const edge = Math.abs(edgeT(road, side.s, side.side));
  const angle = (side.angle * Math.PI) / 180;
  const half = side.width / 2 / Math.sin(angle);
  const r = side.radius;
  const depths = [...Array.from({ length: ARC_STEPS + 1 }, (_, i) => r * (1 - Math.cos((i * Math.PI) / (2 * ARC_STEPS)))), FADE, side.length];
  const flank = (way: -1 | 1): GroundPoint[] =>
    depths.map((d) => {
      const flare = d < r ? r - Math.sqrt(r * r - (r - d) ** 2) : 0;
      return [side.s + (edge + d) / Math.tan(angle) + way * (half + flare), sign * (edge + d)];
    });
  return [...flank(-1), ...flank(1).reverse()];
}

/** Stations of the main road that the mouth of a side road takes up. */
export function mouthSpan(road: Road, side: SideRoad): { from: number; to: number } {
  const outline = sideRoadOutline(road, side);
  return { from: outline[0][0], to: outline[outline.length - 1][0] };
}

/** Height of side-road ground: the main road's crossfall, fading out beyond the mouth. */
export function sideRoadHeight(road: Road, side: SideRoad, s: number, t: number): number {
  const limit = Math.abs(edgeT(road, side.s, side.side)) + FADE;
  return heightAt(road, s, Math.min(Math.abs(t), limit));
}
