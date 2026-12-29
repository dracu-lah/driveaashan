/**
 * Where things stand beside the road, always by station and side, so a change
 * to the road's shape moves them with it.
 */
import { Matrix4 } from 'three';
import { lanePoint, type LanePoint } from '../../sim/road/lane.ts';
import { heightAt } from '../../sim/road/surface.ts';
import type { Road } from '../../sim/types.ts';
import { place } from '../kit.ts';
import { firmEdge } from '../road/terrain.ts';

export type Side = 'left' | 'right';

export const signOf = (side: Side): number => (side === 'left' ? -1 : 1);

export interface Spot {
  x: number;
  y: number;
  z: number;
  heading: number;
}

/** The ground `out` metres past the firm edge at station `s`. */
export function spot(road: Road, s: number, side: Side, out: number): Spot {
  const sign = signOf(side);
  const edge = sign * firmEdge(road, s, sign);
  const point: LanePoint = lanePoint(road, s, edge + sign * out, false, { x: 0, z: 0, heading: 0 });
  return { ...point, y: heightAt(road, s, edge) - 0.11 };
}

/**
 * A frame on the ground whose +z looks at the road. `toDriver` turns it by that
 * many degrees towards a driver coming along the drive.
 */
export function facingRoad(road: Road, s: number, side: Side, back: number, toDriver = 0): Matrix4 {
  const { x, y, z, heading } = spot(road, s, side, back);
  const sign = signOf(side);
  return place(x, y, z, 0, -heading - (sign * Math.PI) / 2 + (sign * toDriver * Math.PI) / 180, 0);
}
