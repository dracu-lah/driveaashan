/**
 * The traffic lights of a pass, lit from `World.lamps`: red on top, amber in the
 * middle, green at the bottom, so that the place tells the state without colour.
 * One head stands just past the line, a second past the junction.
 */
import { Group, Matrix4 } from 'three';
import { pointOnPath, widthsOnPath, type PathPoint } from '../../sim/path.ts';
import type { Town } from '../../sim/town/town.ts';
import { createShapes, type Recorded, type Span } from './sheet.ts';

const POST = 0x2c2a30;
const HEAD = 0x141318;
/** Lit and dark, by place from the top. */
const LIGHTS = [
  { state: 'red', on: 0xff2a18, off: 0x3a1512 },
  { state: 'amber', on: 0xffb400, off: 0x3a2c0c },
  { state: 'green', on: 0x2cff8a, off: 0x0e3320 },
] as const;

export function createLamps(town: Town): { object: Group; update(lit: Recorded): void } {
  const object = new Group();
  const shapes = createShapes();
  const discs: { lamp: number; state: string; span: Span; on: number; off: number }[] = [];
  const point: PathPoint = { x: 0, y: 0, z: 0, heading: 0 };
  const widths = { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 };

  function head(lamp: number, u: number): void {
    widthsOnPath(town.path, u, widths);
    const { x, y, z, heading } = pointOnPath(town.path, u, -(widths.left + 0.5), point);
    const at = new Matrix4().makeRotationY(-heading).setPosition(x, y, z);
    const local = (px: number, py: number, pz: number) => at.clone().multiply(new Matrix4().makeTranslation(px, py, pz));
    shapes.box(POST, 0.12, 2.3, 0.12, local(0, 1.15, 0));
    shapes.box(HEAD, 0.66, 1.82, 0.24, local(0, 3, 0));
    LIGHTS.forEach(({ state, on, off }, i) => {
      discs.push({ lamp, state, on, off, span: shapes.disc(off, 0.25, local(0, 3.56 - i * 0.56, 0.13)) });
    });
  }

  for (const { line, u, clearU } of town.lines) {
    if (line.kind !== 'signal' || !line.lamp) continue;
    const lamp = town.lamps.now.findIndex((each) => each.id === line.lamp);
    head(lamp, u + 3);
    if (clearU > u + 6) head(lamp, clearU + 1);
  }
  const merged = shapes.mesh('town-lamps');
  if (merged) object.add(merged.mesh);

  let shown = '';
  return {
    object,
    update({ lamps }) {
      const now = lamps.map((lamp) => lamp.state).join();
      if (!merged || now === shown) return;
      shown = now;
      for (const { lamp, state, span, on, off } of discs) merged.paint(span, lamps[lamp]?.state === state ? on : off);
    },
  };
}
