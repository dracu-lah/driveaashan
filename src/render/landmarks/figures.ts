/** People who belong to a landmark: seated ones, and standing ones merged into its mesh. */
import { type BufferGeometry, type Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type ModelColour, type Parts, place } from '../kit.ts';
import { makeWalker } from '../traffic/people.ts';

export interface Stand {
  look: number;
  x: number;
  z: number;
  /** Turn about the upright axis; 0 faces -z. */
  turn: number;
  y?: number;
}

/** Adds standing walkers to a landmark's mesh, so they cost no draw calls. */
export function addStanding(mesh: Mesh, people: Stand[]): Mesh {
  const geometries: BufferGeometry[] = [mesh.geometry];
  for (const { look, x, z, turn, y = 0 } of people) {
    const person = makeWalker(look);
    person.updateMatrix();
    const at = place(x, y, z, 0, turn, 0);
    person.traverse((part) => {
      const { geometry } = part as Mesh;
      if (!geometry) return;
      part.updateMatrix();
      geometries.push(geometry.clone().applyMatrix4(at.clone().multiply(part.matrix)));
      geometry.dispose();
    });
  }
  mesh.geometry = mergeGeometries(geometries);
  for (const g of geometries) g.dispose();
  return mesh;
}

/** Someone sitting, facing +z, on a seat `seat` metres high. */
export function addSeated(p: Parts, x: number, z: number, seat: number, top: ModelColour, lower: ModelColour, hair: ModelColour): void {
  p.bar(top, [x, seat + 0.08, z], [x, seat + 0.62, z + 0.02], 0.3);
  p.ball('skin', 0.12, x, seat + 0.82, z + 0.03);
  p.ball(hair, 0.125, x, seat + 0.86, z, [1, 0.85, 1]);
  for (const s of [-1, 1]) {
    p.bar(lower, [x + s * 0.09, seat + 0.09, z], [x + s * 0.11, seat + 0.09, z + 0.4], 0.14);
    p.bar(lower, [x + s * 0.11, seat + 0.09, z + 0.4], [x + s * 0.11, 0.06, z + 0.44], 0.11);
    p.box('dark', 0.11, 0.07, 0.23, x + s * 0.11, 0.035, z + 0.5);
    p.bar(top, [x + s * 0.19, seat + 0.55, z], [x + s * 0.22, seat + 0.3, z + 0.12], 0.08);
    p.bar('skin', [x + s * 0.22, seat + 0.3, z + 0.12], [x + s * 0.1, seat + 0.32, z + 0.32], 0.065);
  }
}
