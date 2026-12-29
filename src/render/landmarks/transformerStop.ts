/**
 * The transformer on its two poles, fenced, with a flat concrete shelter beside
 * it. Origin: front of the shelter floor, front towards +z. -x is towards a
 * driver coming from the left side.
 */
import { BoxGeometry } from 'three';
import { type Parts, place } from '../kit.ts';

const POLE_X = [-5.6, -3.2];
const POLE_Z = -1.4;
const DECK = 3.0;
const TOP = 8.6;

function transformer(p: Parts): void {
  const middle = (POLE_X[0] + POLE_X[1]) / 2;
  p.box('lateriteCap', 4.6, 0.08, 3.0, middle, 0.02, POLE_Z);
  for (const x of POLE_X) p.post('concrete', 0.12, 0.2, TOP + 0.4, x, (TOP + 0.4) / 2 - 0.2, POLE_Z, 6);
  for (const y of [DECK - 0.12, 5.9, TOP]) p.box('dark', 3.0, 0.14, 0.18, middle, y, POLE_Z);
  for (const z of [-0.45, 0.45]) p.box('dark', 2.6, 0.1, 0.1, middle, DECK, POLE_Z + z);

  // Tank, cooling fins and the small drum on top.
  p.box('signBack', 1.7, 1.6, 1.15, middle, DECK + 0.87, POLE_Z);
  p.box('concreteDeep', 1.82, 0.14, 1.27, middle, DECK + 1.72, POLE_Z);
  for (let z = -0.45; z <= 0.46; z += 0.225) {
    for (const s of [-1, 1]) p.box('concreteDeep', 0.3, 1.25, 0.06, middle + s * 1.0, DECK + 0.82, POLE_Z + z);
  }
  p.roller('signBack', 0.24, 1.3, middle, DECK + 2.15, POLE_Z - 0.25, 10);
  for (const x of [-0.45, 0, 0.45]) {
    p.post('wood', 0.05, 0.1, 0.45, middle + x, DECK + 2.0, POLE_Z + 0.3, 6);
    // Fuses on the middle arm, insulators on the top one, and the wires between.
    p.box('white', 0.1, 0.45, 0.1, middle + x * 1.9, 5.55, POLE_Z + 0.12, 0.3);
    p.post('wood', 0.09, 0.09, 0.22, middle + x * 1.9, TOP + 0.18, POLE_Z, 6);
    p.bar('wire', [middle + x * 1.9, TOP, POLE_Z + 0.1], [middle + x * 1.9, 5.75, POLE_Z + 0.2], 0.04);
    p.bar('wire', [middle + x * 1.9, 5.35, POLE_Z + 0.05], [middle + x, DECK + 2.25, POLE_Z + 0.3], 0.04);
  }

  // Fence with a warning plate: red on white, no words.
  const fence = (from: [number, number], to: [number, number]) => {
    const [ax, az] = from, [bx, bz] = to;
    const count = Math.round(Math.hypot(bx - ax, bz - az) / 0.28);
    for (let i = 0; i <= count; i++) {
      p.box('dark', 0.05, 1.45, 0.05, ax + ((bx - ax) * i) / count, 0.72, az + ((bz - az) * i) / count);
    }
    for (const y of [0.3, 1.3]) p.bar('dark', [ax, y, az], [bx, y, bz], 0.07);
  };
  const [x0, x1, z0, z1] = [middle - 2.1, middle + 2.1, POLE_Z - 1.3, POLE_Z + 1.3];
  fence([x0, z1], [x1, z1]);
  fence([x0, z0], [x0, z1]);
  fence([x1, z0], [x1, z1]);
  fence([x0, z0], [x1, z0]);
  p.box('signWhite', 0.8, 0.65, 0.04, middle, 1.0, z1 + 0.06);
  for (const s of [-1, 1]) p.box('signRed', 0.07, 0.56, 0.02, middle + s * 0.14, 1.0, z1 + 0.09, 0, 0, s * 0.5);
  p.box('signRed', 0.36, 0.07, 0.02, middle, 0.77, z1 + 0.09);
  p.box('signBlack', 0.07, 0.22, 0.02, middle, 0.96, z1 + 0.09, 0, 0, -0.3);
}

/** A flat slab on four pillars, with a blocked parapet. */
function shelter(p: Parts): void {
  const [from, to] = [-0.4, 6.0];
  const x = (from + to) / 2, width = to - from;
  p.box('concreteDeep', width + 0.3, 0.3, 2.9, x, 0.1, -1.4);
  p.box('laterite', width, 1.0, 0.25, x, 0.75, -2.6);
  p.box('concrete', width - 0.4, 0.14, 0.5, x, 0.7, -2.25);
  for (let px = from + 0.3; px <= to; px += (width - 0.6) / 3) {
    for (const z of [-0.45, -2.6]) {
      p.box('plasterCream', 0.3, 2.6, 0.3, px, 1.55, z);
      p.box('concreteDeep', 0.33, 0.7, 0.33, px, 0.6, z);
    }
    p.add(new BoxGeometry(0.22, 0.22, 0.6), 'plasterCream', place(px, 2.72, -0.1, 0.5, 0, 0));
  }
  p.box('concrete', width + 0.8, 0.28, 3.3, x, 3.0, -1.25);
  p.box('plasterCream', width + 0.8, 0.45, 0.18, x, 3.34, 0.31);
  for (let px = from - 0.2; px <= to + 0.3; px += (width + 0.5) / 7) p.box('concreteDeep', 0.3, 0.65, 0.26, px, 3.44, 0.33);
}

export function buildTransformerStop(p: Parts): void {
  transformer(p);
  shelter(p);
}
