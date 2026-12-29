/**
 * A pass path as one line: `u` is the distance along the joined pieces, `t` is
 * metres right of centre in the driving direction. Past either end the line
 * carries on straight and level.
 */
import { distanceAt, findStation, lanePoint, stationAt, type LanePoint, type LaneStation } from './road/lane.ts';
import { heightAt, slopeAt, widthsAt, type Widths } from './road/surface.ts';
import type { PieceId, PieceRef, Road } from './types.ts';

export interface PathPiece {
  road: Road;
  rev: boolean;
  /** `u` where the piece starts. */
  start: number;
}

export interface Path {
  pieces: PathPiece[];
  length: number;
}

export interface PathPoint {
  x: number;
  y: number;
  z: number;
  heading: number;
}

export interface PathPosition {
  u: number;
  t: number;
  /** Original station on the piece, measured in the driving direction. */
  s: number;
  pathIndex: number;
  roadIndex: number;
}

const point: LanePoint = { x: 0, z: 0, heading: 0 };
const station: LaneStation = { s: 0, t: 0, index: 0 };

export function createPath(roads: Record<PieceId, Road>, refs: PieceRef[]): Path {
  let length = 0;
  const pieces = refs.map(({ piece, rev = false }) => {
    const road = roads[piece];
    if (!road) throw new Error(`No road ${piece}`);
    const start = length;
    length += road.length;
    return { road, rev, start };
  });
  return { pieces, length };
}

export function pieceIndexAt(path: Path, u: number): number {
  let index = path.pieces.length - 1;
  while (index > 0 && u < path.pieces[index].start) index--;
  return index;
}

/** `u` of station `s` on a named piece of the path. */
export function pathU(path: Path, piece: PieceId, s: number): number {
  const found = path.pieces.find((p) => p.road.id === piece);
  if (!found) throw new Error(`Piece ${piece} is not on the path`);
  const near = distanceAt(found.road, s, found.rev);
  return found.start + (found.rev ? found.road.length - near : near);
}

/** Station, in the driving direction, of `u` on the piece that holds it. */
export function stationOnPath(path: Path, u: number): number {
  const piece = path.pieces[pieceIndexAt(path, u)];
  const local = Math.max(0, Math.min(piece.road.length, u - piece.start));
  return stationAt(piece.road, piece.rev ? piece.road.length - local : local, piece.rev);
}

export function pointOnPath(path: Path, u: number, t: number, out: PathPoint): PathPoint {
  const piece = path.pieces[pieceIndexAt(path, u)];
  const s = stationOnPath(path, u);
  lanePoint(piece.road, s, t, piece.rev, point);
  const past = u < 0 ? u : u > path.length ? u - path.length : 0;
  out.x = point.x + past * Math.sin(point.heading);
  out.z = point.z - past * Math.cos(point.heading);
  out.y = heightAt(piece.road, s, t, piece.rev);
  out.heading = point.heading;
  return out;
}

export function slopeOnPath(path: Path, u: number): number {
  const piece = path.pieces[pieceIndexAt(path, u)];
  return slopeAt(piece.road, stationOnPath(path, u), piece.rev);
}

export function widthsOnPath(path: Path, u: number, out: Widths): Widths {
  const piece = path.pieces[pieceIndexAt(path, u)];
  return widthsAt(piece.road, stationOnPath(path, u), piece.rev, out);
}

/** Nearest path position. `pathIndex` and `roadIndex` in `out` are the starting hint. */
export function locate(path: Path, x: number, z: number, out: PathPosition): PathPosition {
  let index = out.pathIndex;
  let hint = out.roadIndex;
  for (let tries = 0; ; tries++) {
    const piece = path.pieces[index];
    findStation(piece.road, x, z, piece.rev, hint, station);
    const near = distanceAt(piece.road, station.s, piece.rev);
    const local = piece.rev ? piece.road.length - near : near;
    const next = local >= piece.road.length - 0.01 ? index + 1 : local <= 0.01 ? index - 1 : index;
    if (next !== index && next >= 0 && next < path.pieces.length && tries < 1) {
      index = next;
      hint = -1;
      continue;
    }
    out.u = piece.start + local;
    out.t = station.t;
    out.s = station.s;
    out.pathIndex = index;
    out.roadIndex = station.index;
    return out;
  }
}
