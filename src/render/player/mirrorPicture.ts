/**
 * The flat shapes of a mirror, in a square from -1 to 1: a plate with rounded corners, and the
 * painted sky, grass and road that a mirror with no camera shows. `u` runs left to right.
 */
import { BufferAttribute, BufferGeometry, Color } from 'three';
import { DAYLIGHT, GRASS } from '../palette.ts';
import { ROAD_COLOURS } from '../road/roadMesh.ts';

type Point = [x: number, y: number];

/** Height of the horizon, and the road's half width there and at the bottom. */
const HORIZON = 0.1;
const ROAD = { far: 0.06, near: 0.7 };
const CORNER_STEPS = 4;

/** The outline of the square with corners `rx` by `ry` rounded off, anticlockwise. */
function plate(rx: number, ry: number): Point[] {
  if (!rx || !ry) return [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const points: Point[] = [];
  for (const [at, [sx, sy]] of ([[1, -1], [1, 1], [-1, 1], [-1, -1]] as const).entries()) {
    for (let i = 0; i <= CORNER_STEPS; i++) {
      const turn = ((at - 1 + i / CORNER_STEPS) * Math.PI) / 2;
      points.push([sx * (1 - rx) + Math.cos(turn) * rx, sy * (1 - ry) + Math.sin(turn) * ry]);
    }
  }
  return points;
}

/** The part of a convex outline above (`side` 1) or below (-1) the horizon. */
function cut(outline: Point[], side: 1 | -1): Point[] {
  const kept: Point[] = [];
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    const inA = (a[1] - HORIZON) * side >= 0;
    if (inA) kept.push(a);
    if (inA !== (b[1] - HORIZON) * side >= 0) {
      const k = (HORIZON - a[1]) / (b[1] - a[1]);
      kept.push([a[0] + (b[0] - a[0]) * k, HORIZON]);
    }
  });
  return kept;
}

function build(faces: [outline: Point[], colour: number, lift: number][]): BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const colour: number[] = [];
  const tint = new Color();
  for (const [outline, hex, lift] of faces) {
    tint.set(hex);
    for (let i = 1; i < outline.length - 1; i++) {
      for (const [x, y] of [outline[0]!, outline[i]!, outline[i + 1]!]) {
        position.push(x, y, lift);
        uv.push((x + 1) / 2, (y + 1) / 2);
        colour.push(tint.r, tint.g, tint.b);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('color', new BufferAttribute(new Float32Array(colour), 3));
  return g;
}

/** For a camera's picture: the colour is not read. */
export const mirrorPlate = (rx: number, ry: number): BufferGeometry => build([[plate(rx, ry), 0xffffff, 0]]);

/** Sky, grass and the road running away, for a glass with no camera. `lift` is how far the road stands proud. */
export function mirrorPicture(rx = 0, ry = 0, lift = 0.001): BufferGeometry {
  const outline = plate(rx, ry);
  return build([
    [cut(outline, 1), DAYLIGHT.sky, 0],
    [cut(outline, -1), GRASS.deep, 0],
    [[[-ROAD.near, -1], [ROAD.near, -1], [ROAD.far, HORIZON], [-ROAD.far, HORIZON]], ROAD_COLOURS.asphalt, lift],
  ]);
}
