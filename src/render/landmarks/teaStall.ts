/**
 * A chaya kada: tiled roof, tin awning over an open counter with glass jars and
 * tea glasses, benches, and steam from the boiler. No name, no board.
 * Origin: the middle of the counter's front, front towards +z.
 */
import { InstancedMesh, Matrix4, OctahedronGeometry } from 'three';
import { material, type ModelColour, Parts } from '../kit.ts';
import { Sheet } from '../road/terrain.ts';
import { addSeated } from './figures.ts';

const BOILER = { x: 3.7, y: 1.95, z: 0.7 };

function house(p: Parts): void {
  const [w, back] = [6, -3.6];
  p.box('lateriteDeep', w + 0.4, 0.4, 4.2, 0, 0.0, back / 2);
  p.box('plasterBlue', w, 2.7, 0.2, 0, 1.55, back);
  for (const x of [-w / 2, w / 2]) p.box('plasterBlue', 0.2, 2.7, -back, x, 1.55, back / 2);
  // Inside, in shade: a shelf with tins.
  p.box('interior', w - 0.3, 2.4, 0.06, 0, 1.45, back + 0.15);
  p.box('wood', w - 1, 0.06, 0.3, 0, 1.75, back + 0.35);
  for (let i = 0; i < 9; i++) p.post(i % 3 ? 'silver' : 'red', 0.12, 0.12, 0.28, -2.2 + i * 0.55, 1.92, back + 0.35, 6);
  // Painted front: two ends, a lintel and the wooden shutters folded back.
  for (const x of [-2.65, 2.65]) p.box('plasterPink', 0.7, 2.7, 0.2, x, 1.55, -0.55);
  p.box('plasterPink', w, 0.45, 0.2, 0, 2.7, -0.55);
  for (const x of [-2.2, 2.2]) p.box('wood', 0.5, 2.2, 0.08, x, 1.3, -0.4, 0, x < 0 ? 0.5 : -0.5);
  // Window on the side the driver sees first.
  for (const x of [-w / 2 - 0.11, w / 2 + 0.11]) {
    p.box('wood', 0.06, 1.2, 1.1, x, 1.6, -2.1);
    p.box('signBlack', 0.08, 0.95, 0.85, x, 1.6, -2.1);
  }

  const sheet = new Sheet();
  const [eave, ridge, half, z0, z1] = [2.9, 4.3, w / 2 + 0.5, 0.0, back - 0.5];
  const mid = (z0 + z1) / 2;
  for (let k = 0; k < 4; k++) {
    const at = (j: number) => ({ y: eave + ((ridge - eave) * j) / 4, x: half - (1.4 * j) / 4, near: z0 + ((mid - z0) * j) / 4, far: z1 + ((mid - z1) * j) / 4 });
    const a = at(k), b = at(k + 1);
    const colour = k % 2 ? 'roofTileDeep' : 'roofTile';
    sheet.quad(colour, [-a.x, a.y, a.near], [a.x, a.y, a.near], [b.x, b.y, b.near], [-b.x, b.y, b.near], [0, 1, 1]);
    sheet.quad(colour, [-a.x, a.y, a.far], [a.x, a.y, a.far], [b.x, b.y, b.far], [-b.x, b.y, b.far], [0, 1, -1]);
    for (const s of [-1, 1]) sheet.quad(colour, [s * a.x, a.y, a.near], [s * a.x, a.y, a.far], [s * b.x, b.y, b.far], [s * b.x, b.y, b.near], [s, 1, 0]);
  }
  sheet.quad('wood', [-half, eave, z0], [half, eave, z0], [half, eave, z1], [-half, eave, z1], [0, -1, 0]);
  // Tin awning in corrugated strips.
  for (let i = 0; i < 14; i++) {
    const a = -half + (i * half) / 7, b = a + half / 7;
    const colour: ModelColour = i % 2 ? 'signBack' : 'silver';
    for (const up of [1, -1]) sheet.quad(colour, [a, 2.75, 0], [b, 2.75, 0], [b, 2.35, 1.7], [a, 2.35, 1.7], [0, up, 0]);
  }
  sheet.addTo(p);
  for (const x of [-3.1, 0.3, 3.1]) p.box('wood', 0.11, 2.4, 0.11, x, 1.2, 1.55);
}

function counter(p: Parts): void {
  p.box('wood', 4.6, 0.95, 0.55, 0, 0.68, -0.3);
  p.box('concrete', 4.8, 0.08, 0.7, 0, 1.2, -0.3);
  const snacks: ModelColour[] = ['straw', 'brown', 'red', 'cream', 'hen'];
  snacks.forEach((snack, i) => {
    const x = -1.9 + i * 0.48;
    p.post(snack, 0.17, 0.17, 0.3, x, 1.39, -0.18, 8);
    p.post('shirtSky', 0.17, 0.17, 0.14, x, 1.61, -0.18, 8);
    p.post('red', 0.13, 0.13, 0.07, x, 1.72, -0.18, 8);
  });
  for (let i = 0; i < 4; i++) {
    const x = 0.75 + i * 0.16;
    p.post('brown', 0.055, 0.04, 0.11, x, 1.3, -0.08, 6);
    p.post('white', 0.058, 0.056, 0.03, x, 1.37, -0.08, 6);
  }
  // Boiler on its stand at the end of the counter, with its lid and tap.
  p.box('dark', 0.6, 1.24, 0.6, BOILER.x, 0.62, BOILER.z);
  p.post('silver', 0.26, 0.28, 0.55, BOILER.x, 1.51, BOILER.z, 10);
  p.post('signBack', 0.08, 0.27, 0.14, BOILER.x, 1.85, BOILER.z, 10);
  p.ball('dark', 0.06, BOILER.x, 1.95, BOILER.z);
  p.bar('signBack', [BOILER.x - 0.26, 1.38, BOILER.z], [BOILER.x - 0.42, 1.36, BOILER.z], 0.05);
  // Green bananas hung from the lintel.
  p.bar('wire', [-1.0, 2.5, -0.35], [-1.0, 2.2, -0.35], 0.02);
  for (let k = 0; k < 4; k++) {
    for (const s of [-1, 1]) p.ball('nut', 0.09, -1.0 + s * 0.09, 2.18 - k * 0.11, -0.35, [1, 0.7, 1]);
  }
}

function benches(p: Parts): void {
  for (const [x, z, length] of [[-1.7, 1.05, 2.2], [2.0, 1.15, 1.6]]) {
    p.box('wood', length, 0.09, 0.38, x, 0.48, z);
    for (const s of [-1, 1]) p.box('wood', 0.09, 0.46, 0.34, x + s * (length / 2 - 0.15), 0.22, z);
  }
}

export function buildTeaStall(p: Parts): void {
  house(p);
  counter(p);
  benches(p);
  addSeated(p, -2.3, 1.05, 0.52, 'shirtSky', 'mundu', 'greyHair');
  addSeated(p, -1.3, 1.05, 0.52, 'shirtLeaf', 'dark', 'hair');
}

/** Puffs that rise from the boiler. One draw call with the shared material. */
export function makeSteam(): InstancedMesh {
  const parts = new Parts();
  parts.add(new OctahedronGeometry(0.15, 0), 'white');
  const puffs = 5;
  const steam = new InstancedMesh(parts.mesh('steam').geometry, material, puffs);
  const matrix = new Matrix4();
  steam.userData.step = (seconds: number) => {
    for (let i = 0; i < puffs; i++) {
      const k = (seconds * 0.45 + i / puffs) % 1;
      const size = Math.sin(Math.PI * Math.min(1, k * 1.15)) * (0.5 + k);
      matrix.makeScale(size, size, size);
      matrix.setPosition(BOILER.x + Math.sin(k * 5 + i) * 0.1, BOILER.y + 0.05 + k * 0.9, BOILER.z + k * 0.5);
      steam.setMatrixAt(i, matrix);
    }
    steam.instanceMatrix.needsUpdate = true;
  };
  steam.userData.step(0);
  steam.computeBoundingSphere();
  steam.boundingSphere!.radius += 1;
  return steam;
}
