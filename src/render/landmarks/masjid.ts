/**
 * A typical Kerala masjid, set back behind its compound wall. Scenery only:
 * no name board, nothing to hit and nothing to do here.
 * Origin: the middle of the compound wall, front towards +z.
 */
import { CylinderGeometry } from 'three';
import { type Parts, place } from '../kit.ts';
import { kindGeometry } from '../road/plants.ts';
import { arch, dome, finial } from './shapes.ts';

/** The prayer hall: front face of the upper floor, depth, width and floor heights. */
const FRONT = -9;
const DEPTH = 8;
const WIDTH = 12;
const FLOOR = 3.4;
const ROOF = 6.6;
const BAYS = [-4.8, -2.4, 0, 2.4, 4.8];

function ground(p: Parts): void {
  p.box('soil', 20, 0.06, 18, 0, 0.0, -9);
  p.box('concrete', 2.6, 0.04, 8, 0, 0.05, -4);
  for (const [x, length] of [[-6, 8], [6, 8]]) {
    p.box('white', length, 1.0, 0.25, x, 0.5, 0);
    p.box('green', length, 0.16, 0.34, x, 1.07, 0);
    for (let k = -3; k <= 3; k += 1.5) arch(p, 'plasterGreen', 0.5, 0.62, x + k, 0.2, 0.13);
  }
  for (const x of [-1.85, 1.85]) {
    p.box('white', 0.55, 2.0, 0.55, x, 1.0, 0);
    p.box('green', 0.68, 0.18, 0.68, x, 2.08, 0);
    dome(p, 'green', 0.3, x, 2.17, 0, 1.3);
    p.ball('silver', 0.07, x, 2.62, 0);
  }
}

function hall(p: Parts): void {
  const back = FRONT - DEPTH;
  const middle = FRONT - DEPTH / 2;
  p.box('concrete', WIDTH + 0.6, 0.5, DEPTH + 2, 0, 0.25, middle + 0.9);
  for (const [w, y] of [[5, 0.12], [4.4, 0.25]]) p.box('concrete', w, 0.14, 0.5, 0, y, FRONT + 2.4 - y * 2);
  p.box('cream', WIDTH, ROOF - 0.5, DEPTH - 0.4, 0, (ROOF + 0.5) / 2, middle - 0.2);

  // Veranda: slender columns, arches between them, a slab and a rail above.
  const lip = FRONT + 1.6;
  p.box('white', WIDTH + 0.5, 0.25, 2.2, 0, FLOOR, FRONT + 0.8);
  p.box('green', WIDTH + 0.56, 0.12, 0.1, 0, FLOOR - 0.06, lip + 0.32);
  for (let i = 0; i <= BAYS.length; i++) {
    const x = -WIDTH / 2 + i * 2.4;
    p.box('white', 0.26, FLOOR - 0.5, 0.26, x, (FLOOR + 0.5) / 2, lip);
    p.box('green', 0.34, 0.14, 0.34, x, FLOOR - 0.75, lip);
  }
  for (const x of BAYS) {
    arch(p, x === 0 ? 'wood' : 'glass', x === 0 ? 1.6 : 1.2, x === 0 ? 2.6 : 2.0, x, x === 0 ? 0.5 : 1.0, FRONT + 0.01);
    // Spandrels that turn each bay into an arch.
    for (const s of [-1, 1]) {
      p.box('white', 0.62, 0.16, 0.16, x + s * 0.82, FLOOR - 0.45, lip, 0, 0, -s * 0.45);
    }
    // Upper windows in green frames.
    arch(p, 'green', 1.3, 2.3, x, FLOOR + 0.45, FRONT + 0.02);
    arch(p, 'glass', 0.9, 1.9, x, FLOOR + 0.55, FRONT + 0.06);
  }
  for (let x = -WIDTH / 2; x <= WIDTH / 2; x += 0.6) p.box('white', 0.08, 0.6, 0.08, x, FLOOR + 0.42, lip + 0.22);
  p.box('green', WIDTH + 0.3, 0.1, 0.16, 0, FLOOR + 0.76, lip + 0.22);

  // Side windows: the side is what a driver sees first.
  for (const s of [-1, 1]) {
    const x = s * (WIDTH / 2);
    p.box('green', 0.1, 0.16, DEPTH - 0.3, x, FLOOR, middle - 0.2);
    for (const z of [FRONT - 1.6, FRONT - 3.9, FRONT - 6.2]) {
      for (const y of [1.0, FLOOR + 0.55]) {
        arch(p, 'green', 1.2, 2.1, x + s * 0.01, y - 0.1, z, (s * Math.PI) / 2);
        arch(p, 'glass', 0.85, 1.75, x + s * 0.05, y, z, (s * Math.PI) / 2);
      }
    }
  }

  // Cornice and a parapet of small pointed merlons.
  p.box('green', WIDTH + 0.5, 0.22, DEPTH + 0.1, 0, ROOF + 0.05, middle - 0.2);
  p.box('white', WIDTH + 0.2, 0.55, DEPTH - 0.2, 0, ROOF + 0.4, middle - 0.2);
  for (let x = -WIDTH / 2; x <= WIDTH / 2; x += 0.75) {
    for (const z of [FRONT - 0.3, back + 0.3]) arch(p, 'white', 0.45, 0.6, x, ROOF + 0.66, z);
  }
  for (let z = back + 0.9; z < FRONT - 0.6; z += 0.75) {
    for (const s of [-1, 1]) arch(p, 'white', 0.45, 0.6, s * (WIDTH / 2), ROOF + 0.66, z, Math.PI / 2);
  }

  // The dome on its drum, and a small one at each front corner.
  p.post('white', 2.1, 2.1, 1.3, 0, ROOF + 1.3, FRONT - 2.6, 12);
  p.post('green', 2.25, 2.25, 0.2, 0, ROOF + 2.0, FRONT - 2.6, 12);
  dome(p, 'green', 2.05, 0, ROOF + 2.1, FRONT - 2.6, 1.15);
  finial(p, 0, ROOF + 4.4, FRONT - 2.6, 1.0);
  for (const s of [-1, 1]) {
    const x = s * (WIDTH / 2 - 0.5);
    p.post('white', 0.42, 0.42, 1.0, x, ROOF + 1.1, FRONT - 0.5);
    dome(p, 'green', 0.52, x, ROOF + 1.6, FRONT - 0.5, 1.25);
    finial(p, x, ROOF + 2.2, FRONT - 0.5, 0.45);
  }
}

function minaret(p: Parts, x: number, z: number): void {
  p.box('white', 1.8, 6.4, 1.8, x, 3.2, z);
  for (const y of [1.6, 4.0]) arch(p, 'glass', 0.55, 1.4, x, y, z + 0.91);
  for (const y of [3.3, 6.3]) p.box('green', 1.95, 0.2, 1.95, x, y, z);
  let y = 6.4;
  for (const [radius, height] of [[0.78, 4.4], [0.62, 3.2]]) {
    p.post('white', radius * 0.9, radius, height, x, y + height / 2, z);
    for (let k = 0.3; k < 0.8; k += 0.4) p.post('green', radius * 0.98, radius * 0.99, 0.16, x, y + height * k, z);
    y += height;
    // Balcony with a low rail.
    p.post('green', radius + 0.5, radius + 0.25, 0.3, x, y + 0.1, z);
    p.add(new CylinderGeometry(radius + 0.45, radius + 0.45, 0.5, 8, 1, true), 'white', place(x, y + 0.5, z));
    y += 0.25;
  }
  p.post('white', 0.45, 0.45, 1.4, x, y + 0.7, z);
  for (let i = 0; i < 4; i++) arch(p, 'glass', 0.28, 0.8, x + 0.43 * Math.sin((i * Math.PI) / 2), y + 0.35, z + 0.43 * Math.cos((i * Math.PI) / 2), (i * Math.PI) / 2);
  p.post('green', 0.7, 0.6, 0.18, x, y + 1.45, z);
  dome(p, 'green', 0.62, x, y + 1.54, z, 1.6);
  finial(p, x, y + 2.45, z, 0.8);
}

export function buildMasjid(p: Parts): void {
  ground(p);
  hall(p);
  minaret(p, -7.6, FRONT - 0.4);
  // Palms behind, to frame it against the sky.
  for (const [x, z, turn, size] of [[-9, -18, 0.6, 1.3], [8.5, -17, 2.4, 1.45], [3, -20, 4, 1.2], [10, -8, 5, 1.05]]) {
    p.model(kindGeometry(turn > 2 ? 'coconutA' : 'coconutB'), place(x, 0, z, 0, turn, 0), size);
  }
}
