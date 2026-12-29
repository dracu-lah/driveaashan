/**
 * What the driver can see. The picture, the traffic and the rules
 * all read this, so nothing hidden is ever scored.
 */
import { pointOnPath, type Path, type PathPoint } from './path.ts';
import { crestHeight, rowPoints } from './sightRoad.ts';
import type { Outline, SightState, VSafeParams } from './types.ts';

/** Height above the road of the points looked at. */
export const TARGET_HEIGHT = 1;
/** Longest distance looked along the road. */
export const SIGHT_MAX = 100;
export const CELL_COLUMNS = 8;
export const CELL_ROWS = 256;
export const ROW_LENGTH = 0.5;
/** Rows behind the eye kept in the cell window. */
const ROWS_BEHIND = 16;
/** Distance between the road heights checked under a line, for crests. */
const CREST_STEP = 4;

export interface Blocking {
  outlines: Outline[];
  /** Bounding circle of each outline: x, z, radius. */
  circles: Float64Array;
  /** The outline that cut the last hidden line. The next line usually meets it too. */
  last: number;
  /** The last answer of `seenTo` and what it was asked, for a standing vehicle. */
  seen: { path: Path | null; x: number; y: number; z: number; eyeU: number; t: number; u: number };
}

export function createBlocking(outlines: Outline[]): Blocking {
  const circles = new Float64Array(outlines.length * 3);
  outlines.forEach((outline, i) => {
    let x = 0;
    let z = 0;
    for (const p of outline.points) {
      x += p.x / outline.points.length;
      z += p.z / outline.points.length;
    }
    circles[i * 3] = x;
    circles[i * 3 + 1] = z;
    circles[i * 3 + 2] = Math.max(...outline.points.map((p) => Math.hypot(p.x - x, p.z - z)));
  });
  return { outlines, circles, last: 0, seen: { path: null, x: 0, y: 0, z: 0, eyeU: 0, t: 0, u: 0 } };
}

/** True if outline `i` reaches up into the line from the eye along `dx, y, dz`. */
function cuts(blocking: Blocking, i: number, eye: PathPoint, dx: number, y: number, dz: number, lengthSquared: number): boolean {
  const { circles } = blocking;
  const cx = circles[i * 3] - eye.x;
  const cz = circles[i * 3 + 1] - eye.z;
  let near = (cx * dx + cz * dz) / lengthSquared;
  near = near < 0 ? 0 : near > 1 ? 1 : near;
  const offX = cx - near * dx;
  const offZ = cz - near * dz;
  const radius = circles[i * 3 + 2];
  if (offX * offX + offZ * offZ > radius * radius) return false;
  const { points, top } = blocking.outlines[i];
  for (let j = 0, k = points.length - 1; j < points.length; k = j++) {
    const ex = points[j].x - points[k].x;
    const ez = points[j].z - points[k].z;
    const cross = dx * ez - dz * ex;
    if (cross === 0) continue;
    const ax = points[k].x - eye.x;
    const az = points[k].z - eye.z;
    const along = (ax * ez - az * ex) / cross;
    const edge = (ax * dz - az * dx) / cross;
    if (along >= 0 && along <= 1 && edge >= 0 && edge <= 1 && eye.y + along * (y - eye.y) < top) return true;
  }
  return false;
}

/** True if no solid outline reaches up into the straight line from eye to target. */
export function lineClear(blocking: Blocking, eye: PathPoint, x: number, y: number, z: number): boolean {
  const count = blocking.outlines.length;
  if (count === 0) return true;
  const dx = x - eye.x;
  const dz = z - eye.z;
  const lengthSquared = dx * dx + dz * dz || 1;
  const { last } = blocking;
  if (cuts(blocking, last, eye, dx, y, dz, lengthSquared)) return false;
  for (let i = 0; i < count; i++) {
    if (i !== last && cuts(blocking, i, eye, dx, y, dz, lengthSquared)) {
      blocking.last = i;
      return false;
    }
  }
  return true;
}

/** True if the road between eye and target does not rise into the line. */
function overCrest(path: Path, eyeU: number, eyeY: number, u: number, y: number): boolean {
  const count = Math.floor((u - eyeU) / CREST_STEP);
  for (let i = 1; i <= count; i++) {
    const at = (i * CREST_STEP) / (u - eyeU);
    if (at >= 1) break;
    if (crestHeight(path, eyeU, CREST_STEP, i) > eyeY + at * (y - eyeY)) return false;
  }
  return true;
}

const target: PathPoint = { x: 0, y: 0, z: 0, heading: 0 };

/** Whether the point 1 m above the road at `u, t` can be seen. */
export function roadSeen(path: Path, blocking: Blocking, eye: PathPoint, eyeU: number, u: number, t: number): boolean {
  pointOnPath(path, u, t, target);
  const y = target.y + TARGET_HEIGHT;
  return lineClear(blocking, eye, target.x, y, target.z) && overCrest(path, eyeU, eye.y, u, y);
}

/**
 * The farthest `u` seen without a gap, walking the lane at `t` in 1 m steps from
 * the eye and then closing in on the edge.
 */
export function seenTo(path: Path, blocking: Blocking, eye: PathPoint, eyeU: number, t: number): number {
  const last = blocking.seen;
  if (last.path === path && last.x === eye.x && last.y === eye.y && last.z === eye.z && last.eyeU === eyeU && last.t === t) {
    return last.u;
  }
  const u = walk(path, blocking, eye, eyeU, t);
  Object.assign(last, { path, x: eye.x, y: eye.y, z: eye.z, eyeU, t, u });
  return u;
}

function walk(path: Path, blocking: Blocking, eye: PathPoint, eyeU: number, t: number): number {
  let seen = eyeU;
  while (seen < eyeU + SIGHT_MAX && roadSeen(path, blocking, eye, eyeU, seen + 1, t)) seen++;
  if (seen >= eyeU + SIGHT_MAX) return seen;
  let hidden = seen + 1;
  for (let i = 0; i < 4; i++) {
    const mid = (seen + hidden) / 2;
    if (roadSeen(path, blocking, eye, eyeU, mid, t)) seen = mid;
    else hidden = mid;
  }
  return seen;
}

/**
 * Speed that stops within `share` of the seen distance, less `gap`. `lag` is
 * what the vehicle's brakes add to the driver's delay, seconds.
 */
export function vSafeFor(distance: number, params: VSafeParams, brakeScale = 1, lag = 0): number {
  const delay = params.delay + lag;
  const room = Math.max(0, params.share * distance - params.gap);
  const brake = params.brake * brakeScale;
  return brake * (Math.sqrt(delay ** 2 + (2 * room) / brake) - delay);
}

export function createSightState(): SightState {
  return {
    distance: 0,
    vSafe: 0,
    exitVisible: false,
    cells: new Uint8Array(CELL_ROWS * CELL_COLUMNS),
    from: 0,
    rowLength: ROW_LENGTH,
  };
}

/** A cell window being filled a few rows at a time, then copied out whole. */
interface CellSweep {
  cells: Uint8Array;
  from: number;
  eye: PathPoint;
  eyeU: number;
  row: number;
  /** `cells` holds the whole window of `path`, `blocking`, `eye` and `eyeU`. */
  whole: boolean;
  path: Path | null;
  blocking: Blocking | null;
}

export function createSweep(): CellSweep {
  return {
    cells: new Uint8Array(CELL_ROWS * CELL_COLUMNS), from: 0, eye: { x: 0, y: 0, z: 0, heading: 0 }, eyeU: 0, row: 0,
    whole: false, path: null, blocking: null,
  };
}

/** Fills the next `rows` rows; copies the window to `sight` when it is complete. */
export function sweepCells(
  sweep: CellSweep,
  path: Path,
  blocking: Blocking,
  eye: PathPoint,
  eyeU: number,
  rows: number,
  sight: SightState,
): void {
  if (sweep.row === 0) {
    // The same eye as for the window before gives the same cells, so they are kept.
    sweep.whole &&=
      sweep.path === path && sweep.blocking === blocking && sweep.eyeU === eyeU &&
      sweep.eye.x === eye.x && sweep.eye.y === eye.y && sweep.eye.z === eye.z;
    Object.assign(sweep.eye, eye);
    sweep.eyeU = eyeU;
    sweep.path = path;
    sweep.blocking = blocking;
    sweep.from = (Math.floor(eyeU / ROW_LENGTH) - ROWS_BEHIND) * ROW_LENGTH;
  }
  const end = Math.min(CELL_ROWS, sweep.row + rows);
  if (!sweep.whole) fillRows(sweep, path, blocking, end);
  sweep.row = end % CELL_ROWS;
  if (end === CELL_ROWS) {
    sweep.whole = true;
    sight.cells.set(sweep.cells);
    sight.from = sweep.from;
  }
}

function fillRows(sweep: CellSweep, path: Path, blocking: Blocking, end: number): void {
  const { cells, eye, eyeU } = sweep;
  for (let row = sweep.row; row < end; row++) {
    const u = sweep.from + (row + 0.5) * ROW_LENGTH;
    // Road behind the eye is not shaded.
    const behind = u <= eyeU;
    const points = !behind && u - eyeU <= SIGHT_MAX ? rowPoints(path, u, CELL_COLUMNS) : null;
    for (let c = 0; c < CELL_COLUMNS; c++) {
      let seen = behind;
      if (points) {
        const x = points[c * 3];
        const y = points[c * 3 + 1] + TARGET_HEIGHT;
        const z = points[c * 3 + 2];
        seen = lineClear(blocking, eye, x, y, z) && overCrest(path, eyeU, eye.y, u, y);
      }
      cells[row * CELL_COLUMNS + c] = seen ? 1 : 0;
    }
  }
}
