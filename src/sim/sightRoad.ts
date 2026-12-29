/**
 * What the sight test needs from the road alone, kept so it is worked out once.
 * Every value is exactly what `pointOnPath` gives for the same place.
 */
import { pieceIndexAt, pointOnPath, stationOnPath, widthsOnPath, type Path, type PathPoint } from './path.ts';
import { heightAt, type Widths } from './road/surface.ts';

const widths: Widths = { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 };
const point: PathPoint = { x: 0, y: 0, z: 0, heading: 0 };
const rowTables = new WeakMap<Path, Map<number, Float64Array>>();

/**
 * `x, y, z` of the road at the middle of each of `columns` cells across the paved
 * width at `u`. Rows lie on a fixed grid of `u`, so the same ones come back.
 */
export function rowPoints(path: Path, u: number, columns: number): Float64Array {
  let rows = rowTables.get(path);
  if (!rows) rowTables.set(path, (rows = new Map()));
  let row = rows.get(u);
  if (!row) {
    rows.set(u, (row = new Float64Array(columns * 3)));
    widthsOnPath(path, u, widths);
    const column = (widths.left + widths.right) / columns;
    for (let c = 0; c < columns; c++) {
      pointOnPath(path, u, -widths.left + (c + 0.5) * column, point);
      row[c * 3] = point.x;
      row[c * 3 + 1] = point.y;
      row[c * 3 + 2] = point.z;
    }
  }
  return row;
}

let crestPath: Path | null = null;
let crestEyeU = 0;
let crestStep = 0;
const crest: number[] = [];

/**
 * Height of the centre line at `eyeU + i * step`. Kept for one eye, because the
 * thousands of lines of one window all pass over the same places.
 */
export function crestHeight(path: Path, eyeU: number, step: number, i: number): number {
  if (path !== crestPath || eyeU !== crestEyeU || step !== crestStep) {
    crestPath = path;
    crestEyeU = eyeU;
    crestStep = step;
    crest.length = 0;
  }
  while (crest.length < i) {
    const u = eyeU + (crest.length + 1) * step;
    const piece = path.pieces[pieceIndexAt(path, u)];
    crest.push(heightAt(piece.road, stationOnPath(path, u), 0, piece.rev));
  }
  return crest[i - 1];
}
