/** Arches, domes and the like, for the landmarks. */
import { ExtrudeGeometry, Shape, SphereGeometry, TorusGeometry } from 'three';
import { type ModelColour, type Parts, place } from '../kit.ts';

/** A pointed arch panel `width` by `height`, its foot at `y`, facing +z after `turn`. */
export function arch(p: Parts, colour: ModelColour, width: number, height: number, x: number, y: number, z: number, turn = 0): void {
  const half = width / 2;
  const spring = Math.max(0, height - width * 0.6);
  const shape = new Shape();
  shape.moveTo(-half, 0);
  shape.lineTo(half, 0);
  shape.lineTo(half, spring);
  shape.quadraticCurveTo(half, height - width * 0.15, 0, height);
  shape.quadraticCurveTo(-half, height - width * 0.15, -half, spring);
  p.add(new ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false, curveSegments: 3 }), colour, place(x, y, z, 0, turn, 0));
}

export function dome(p: Parts, colour: ModelColour, radius: number, x: number, y: number, z: number, tall = 1): void {
  const g = new SphereGeometry(radius, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(1, tall, 1);
  p.add(g, colour, place(x, y, z));
}

/** A rod, a knob and a crescent on top of a dome or minaret. */
export function finial(p: Parts, x: number, y: number, z: number, size: number): void {
  p.post('silver', size * 0.06, size * 0.1, size, x, y + size / 2, z, 5);
  p.ball('silver', size * 0.16, x, y + size * 0.45, z);
  const moon = new TorusGeometry(size * 0.3, size * 0.07, 4, 10, Math.PI * 1.5);
  p.add(moon, 'silver', place(x, y + size * 1.25, z, 0, 0, Math.PI * 0.75));
}
