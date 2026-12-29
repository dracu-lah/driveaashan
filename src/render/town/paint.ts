/**
 * Paint on the town roads: flat strips just above the tarmac. Shapes and sizes
 * are our own choice.
 */
import { lanePoint, type LanePoint } from '../../sim/road/lane.ts';
import { heightAt, widthsAt, type Widths } from '../../sim/road/surface.ts';
import type { Road } from '../../sim/types.ts';
import type { ModelColour, Parts } from '../kit.ts';
import { Sheet, type Vertex } from '../road/terrain.ts';

/** `left` is the lane of a driver going up the piece, towards larger `s`. */
type Half = 'left' | 'right';

export type Paint = { piece: string; /** Pass ids in which it is painted. Absent means all. */ passes?: string[] } & (
  /** `past`: metres beyond the end of the piece, straight on, as at the mouth of a junction. */
  | { kind: 'stop' | 'giveWay'; s: number; half?: Half; past?: number }
  | { kind: 'solid' | 'broken'; from: number; to: number }
  | { kind: 'zebra'; s: number }
  | { kind: 'arrow'; s: number; way: 'straight' | 'left' | 'right'; half?: Half }
  /** Two opposite corners in the flat frame of the junction. */
  | { kind: 'yellowBox'; from: [x: number, z: number]; to: [x: number, z: number] }
);

const LIFT = 0.02;
/** Painted edge lines are this far in from the edge of the road. */
const IN = 0.22;
const BAR = 0.12;

const widths: Widths = { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 };
const point: LanePoint = { x: 0, z: 0, heading: 0 };

function painter(road: Road, sheet: Sheet, past = 0) {
  const at = (s: number, t: number): Vertex => {
    lanePoint(road, s, t, false, point);
    return [point.x + past * Math.sin(point.heading), heightAt(road, s, t) + LIFT, point.z - past * Math.cos(point.heading)];
  };
  /** A rectangle on the road, cut along the road so that it follows a bend. */
  const rect = (from: number, to: number, t0: number, t1: number, colour: ModelColour = 'signWhite') => {
    const rows = Math.max(1, Math.ceil((to - from) / 2));
    for (let i = 0; i < rows; i++) {
      const a = from + ((to - from) * i) / rows;
      const b = from + ((to - from) * (i + 1)) / rows;
      sheet.quad(colour, at(a, t0), at(a, t1), at(b, t1), at(b, t0));
    }
  };
  return { at, rect };
}

/** Across one lane, between the centre line and the edge. */
function lane(road: Road, s: number, half: Half): [number, number] {
  widthsAt(road, s, false, widths);
  return half === 'left' ? [-widths.left + IN, -BAR / 2] : [BAR / 2, widths.right - IN];
}

/** Arrows point the way their lane drives. `f` is forward and `r` right, as that driver sees them. */
function arrow(road: Road, sheet: Sheet, mark: Extract<Paint, { kind: 'arrow' }>): void {
  const { at, rect } = painter(road, sheet);
  const half = mark.half ?? 'left';
  const dir = half === 'left' ? 1 : -1;
  const [a, b] = lane(road, mark.s, half);
  const spot = (f: number, r: number): Vertex => at(mark.s + f * dir, (a + b) / 2 + r * dir);
  const bar = (f0: number, f1: number, r0: number, r1: number) => {
    const [s0, s1] = [mark.s + f0 * dir, mark.s + f1 * dir].sort((p, q) => p - q);
    const [t0, t1] = [(a + b) / 2 + r0 * dir, (a + b) / 2 + r1 * dir].sort((p, q) => p - q);
    rect(s0!, s1!, t0!, t1!);
  };
  const head = (p: Vertex, q: Vertex, tip: Vertex) => sheet.tri('signWhite', p, q, tip);
  bar(-1.5, 0.3, -0.09, 0.09);
  if (mark.way === 'straight') {
    head(spot(0.3, -0.35), spot(0.3, 0.35), spot(1.5, 0));
  } else {
    const side = mark.way === 'left' ? -1 : 1;
    bar(0.3, 0.55, Math.min(-0.09, 0.45 * side), Math.max(0.09, 0.45 * side));
    head(spot(0.08, 0.45 * side), spot(0.78, 0.45 * side), spot(0.43, side));
  }
}

function draw(road: Road, sheet: Sheet, mark: Paint): void {
  const { rect } = painter(road, sheet, 'past' in mark ? mark.past : 0);
  if (mark.kind === 'stop') {
    const [a, b] = lane(road, mark.s, mark.half ?? 'left');
    rect(mark.s - 0.15, mark.s + 0.15, a, b);
  } else if (mark.kind === 'giveWay') {
    const [a, b] = lane(road, mark.s, mark.half ?? 'left');
    for (const off of [-0.25, 0.1]) {
      for (let t = a; t < b - 0.2; t += 0.75) rect(mark.s + off, mark.s + off + 0.15, t, Math.min(b, t + 0.5));
    }
  } else if (mark.kind === 'solid') {
    rect(mark.from, mark.to, -BAR / 2, BAR / 2);
  } else if (mark.kind === 'broken') {
    for (let s = mark.from; s < mark.to; s += 4.5) rect(s, Math.min(mark.to, s + 1.5), -BAR / 2, BAR / 2);
  } else if (mark.kind === 'zebra') {
    widthsAt(road, mark.s, false, widths);
    const [a, b] = [-widths.left + IN, widths.right - IN];
    for (let t = a; t < b - 0.2; t += 1) rect(mark.s - 1.5, mark.s + 1.5, t, Math.min(b, t + 0.5));
  } else if (mark.kind === 'arrow') {
    arrow(road, sheet, mark);
  } else if (mark.kind === 'yellowBox') {
    yellowBox(sheet, mark.from, mark.to);
  }
}

/** The outline of the box and both sets of diagonals, clipped to it. */
function yellowBox(sheet: Sheet, from: [number, number], to: [number, number]): void {
  const [x0, x1] = [Math.min(from[0], to[0]), Math.max(from[0], to[0])];
  const [z0, z1] = [Math.min(from[1], to[1]), Math.max(from[1], to[1])];
  const line = (ax: number, az: number, bx: number, bz: number, width: number) => {
    const length = Math.hypot(bx - ax, bz - az);
    const [nx, nz] = [((az - bz) / length) * (width / 2), ((bx - ax) / length) * (width / 2)];
    const v = (x: number, z: number): Vertex => [x, LIFT, z];
    sheet.quad('yellow', v(ax - nx, az - nz), v(bx - nx, bz - nz), v(bx + nx, bz + nz), v(ax + nx, az + nz));
  };
  for (const z of [z0, z1]) line(x0, z, x1, z, 0.2);
  for (const x of [x0, x1]) line(x, z0, x, z1, 0.2);
  const deep = z1 - z0;
  for (let c = x0 - deep + 1.5; c < x1; c += 1.5) {
    const [a, b] = [Math.max(0, x0 - c), Math.min(deep, x1 - c)];
    if (b - a < 0.3) continue;
    line(c + a, z0 + a, c + b, z0 + b, 0.1);
    line(c + a, z1 - a, c + b, z1 - b, 0.1);
  }
}

/** Adds every mark that lies on these roads. */
export function addPaint(parts: Parts, roads: Road[], marks: Paint[]): void {
  const sheet = new Sheet();
  for (const mark of marks) {
    const road = roads.find((r) => r.id === mark.piece);
    if (road) draw(road, sheet, mark);
  }
  sheet.addTo(parts);
}
