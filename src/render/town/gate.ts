/**
 * The railway crossings of a pass: rails and sleepers, a saltire where there is
 * no gate, and where there is one a bar and two lamps moved from `World.lamps`.
 * The bar's place shows the state; the lamps light in turn, one then the other.
 */
import { Group, Matrix4 } from 'three';
import { pointOnPath, widthsOnPath, type PathPoint } from '../../sim/path.ts';
import { RAILS } from '../../sim/town/crossings.ts';
import type { Town } from '../../sim/town/town.ts';
import { createShapes, type Recorded, type Span } from './sheet.ts';

const RAIL = 0x8a8f96;
const SLEEPER = 0x5a4434;
const POST = 0x2c2a30;
const WHITE = 0xf7f3e8;
const RED = 0xc93a2c;
const ON = 0xff2a18;
const OFF = 0x3a1512;
/** Degrees the open bar stands up, and seconds it takes to lift again. */
const UP = 82;
const LIFT = 2;
const DROP = 5;

export function createGates(town: Town): { object: Group; update(lit: Recorded): void } {
  const object = new Group();
  const shapes = createShapes();
  const gates: { lamp: number; pivot: Matrix4; bar: Span[]; lamps: Span[] }[] = [];
  const point: PathPoint = { x: 0, y: 0, z: 0, heading: 0 };
  const widths = { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 };

  for (const { line, u } of town.lines) {
    if (line.kind !== 'gate' && line.kind !== 'rail') continue;
    /** The frame across the road at `v`: x right of its middle, -z onward. */
    const frame = (v: number) => {
      const { x, y, z, heading } = pointOnPath(town.path, v, 0, point);
      const at = new Matrix4().makeRotationY(-heading).setPosition(x, y, z);
      return (px: number, py: number, pz: number) => at.clone().multiply(new Matrix4().makeTranslation(px, py, pz));
    };
    const rails = frame(u + RAILS);
    for (const z of [-0.75, 0.75]) shapes.box(RAIL, 60, 0.07, 0.1, rails(0, 0.06, z));
    for (let x = -12; x <= 12; x += 1) shapes.box(SLEEPER, 0.28, 0.03, 2.3, rails(x, 0.02, 0));

    widthsOnPath(town.path, u, widths);
    const edge = widths.left + 0.6;
    if (line.kind === 'rail') {
      const sign = frame(u + 3);
      shapes.box(POST, 0.12, 2.2, 0.12, sign(-edge, 1.1, 0));
      for (const turn of [0.6, -0.6]) {
        shapes.box(RED, 1.3, 0.22, 0.05, sign(-edge, 2.4, 0.08).multiply(new Matrix4().makeRotationZ(turn)));
      }
      continue;
    }
    const post = frame(u + 4);
    shapes.box(POST, 0.3, 1.2, 0.3, post(-edge, 0.6, 0));
    shapes.box(POST, 0.12, 2.6, 0.12, post(-edge - 0.35, 1.3, 0));
    shapes.box(POST, 1, 0.45, 0.12, post(-edge - 0.35, 2.55, 0));
    const lamps = [-0.6, -0.1].map((x) => shapes.disc(OFF, 0.17, post(-edge + x, 2.55, 0.07)));
    const length = edge + widths.right - 0.2;
    const bar: Span[] = [];
    for (let i = 0; i < 8; i++) {
      bar.push(shapes.box(i % 2 ? WHITE : RED, length / 8, 0.2, 0.1, post(-edge + ((i + 0.5) * length) / 8, 1, 0.18)));
    }
    gates.push({ lamp: town.lamps.now.findIndex((each) => each.id === line.lamp), pivot: post(-edge, 1, 0.18), bar, lamps });
  }
  const merged = shapes.mesh('town-rails');
  if (merged) object.add(merged.mesh);

  const turn = new Matrix4();
  function update({ lamps: now, time }: Recorded): void {
    for (const { lamp: index, pivot, bar, lamps } of gates) {
      const lamp = now[index];
      if (!merged || !lamp) continue;
      const { state, since } = lamp;
      const gone = since < 0 ? Infinity : time - since;
      const up = state === 'closing' ? 1 - Math.min(1, gone / DROP) : state === 'shut' ? 0 : state === 'open' ? Math.min(1, gone / LIFT) : 1;
      turn.copy(pivot).multiply(new Matrix4().makeRotationZ((up * UP * Math.PI) / 180)).multiply(pivot.clone().invert());
      for (const span of bar) merged.move(span, turn);
      lamps.forEach((span, i) => merged.paint(span, state !== 'open' && Math.floor(time * 2) % 2 === i ? ON : OFF));
    }
  }
  update({ lamps: town.lamps.now, time: town.world.time });
  return { object, update };
}
