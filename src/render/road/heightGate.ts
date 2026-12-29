/**
 * A height gate over the road: two posts, a bar, a board with the height and two
 * loose wires. The art is ours. The model faces the driver who comes toward -z,
 * with its middle on the road centre.
 */
import type { Mesh } from 'three';
import { Parts } from '../kit.ts';

/** Posts stand this far past the paved edge, m. */
const POST_OUT = 0.4;
const POST = 0.2;
const BAR = 0.18;
const STRIPE = 0.45;

/** Seven segments of a digit, as [x, y, across], in units of half the digit's width. */
const SEGMENTS: [x: number, y: number, across: boolean][] = [
  [0, 2, true], [1, 1, false], [1, -1, false], [0, -2, true], [-1, -1, false], [-1, 1, false], [0, 0, true],
];
const LIT: Record<string, number[]> = {
  '0': [0, 1, 2, 3, 4, 5], '1': [1, 2], '2': [0, 1, 6, 4, 3], '3': [0, 1, 6, 2, 3], '4': [5, 6, 1, 2],
  '5': [0, 5, 6, 2, 3], '6': [0, 5, 4, 3, 2, 6], '7': [0, 1, 2], '8': [0, 1, 2, 3, 4, 5, 6], '9': [6, 5, 0, 1, 2, 3],
};
/** The board is this many times the size of a small road plate, so it reads from where one must stop. */
const BIG = 3;
const HALF = 0.11;
const STROKE = 0.06;

/** `3.5 m` in flat strokes, centred on `y`. */
function figures(parts: Parts, text: string, y: number, z: number): void {
  const widths = [...text].map((c) => (c === '.' ? 0.16 : c === 'm' ? 0.44 : 0.36));
  let x = -widths.reduce((sum, w) => sum + w, 0) / 2;
  [...text].forEach((char, i) => {
    const middle = x + widths[i]! / 2;
    x += widths[i]!;
    if (char === '.') parts.box('signBlack', STROKE, STROKE, 0.02, middle, y - 2 * HALF, z);
    if (char === 'm') {
      for (const side of [-1, 0, 1]) parts.box('signBlack', STROKE, 2 * HALF, 0.02, middle + side * HALF, y - HALF, z);
      parts.box('signBlack', 2 * HALF + STROKE, STROKE, 0.02, middle, y, z);
    }
    for (const at of LIT[char] ?? []) {
      const [dx, dy, across] = SEGMENTS[at]!;
      parts.box('signBlack', across ? 2 * HALF : STROKE, across ? STROKE : 2 * HALF, 0.02, middle + dx * HALF, y + dy * HALF, z);
    }
  });
}

/** `height` is the clear room under the bar, m. `left` and `right` are the paved widths. */
export function makeHeightGate(height: number, left: number, right: number): Mesh {
  const parts = new Parts();
  const top = height + BAR;
  for (const x of [-left - POST_OUT, right + POST_OUT]) {
    for (let y = 0, i = 0; y < top; y += STRIPE, i++) {
      const tall = Math.min(STRIPE, top - y);
      parts.box(i % 2 ? 'signBlack' : 'signWhite', POST, tall, POST, x, y + tall / 2, 0);
    }
  }
  const span = left + right + 2 * POST_OUT;
  const middle = (right - left) / 2;
  parts.box('signRed', span, BAR, BAR, middle, height + BAR / 2, 0);
  // The board stands on the bar, so it takes none of the room under it.
  const board = top + 0.42 * BIG;
  parts.box('signRed', 1.7 * BIG, 0.84 * BIG, 0.05, 0, board, 0);
  parts.box('signWhite', 1.52 * BIG, 0.66 * BIG, 0.02, 0, board, 0.03);
  const painted = new Parts();
  figures(painted, `${height.toFixed(1)} m`, 0, 0);
  const flat = painted.mesh('figures');
  parts.add(flat.geometry.scale(BIG, BIG, 1).translate(0, board, 0.05), 'signBlack');
  // Two wires that sag between the posts, above the board.
  const sags = 8;
  for (const [above, z] of [[2.3, -0.3], [2.55, 0.3]] as const) {
    const at = (i: number): [number, number, number] => {
      const share = i / sags;
      return [middle - span / 2 + span * share, top + above - 0.6 * share * (1 - share), z];
    };
    for (let i = 0; i < sags; i++) parts.bar('signBlack', at(i), at(i + 1), 0.04);
    for (const i of [0, sags]) parts.box('signBack', 0.08, above, 0.08, at(i)[0], top + above / 2, z);
  }
  return parts.mesh('heightGate');
}
