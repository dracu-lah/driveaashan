/** Walkers, riders and animals. Each origin is on the ground, facing -z. */
import { Group, type Mesh } from 'three';
import { type ModelColour, Parts } from '../kit.ts';

export interface Look {
  height: number;
  skin: ModelColour;
  hair: ModelColour;
  top: ModelColour;
  /** Lower garment. A wrap is a mundu or long skirt. */
  bottom: ModelColour;
  wrap: boolean;
  longHair?: boolean;
  bag?: boolean;
}

/** The six bodies of people. */
export const WALKERS: Look[] = [
  { height: 1.7, skin: 'skin', hair: 'greyHair', top: 'shirtSky', bottom: 'mundu', wrap: true },
  { height: 1.6, skin: 'skinDeep', hair: 'hair', top: 'shirtPink', bottom: 'plum', wrap: true, longHair: true },
  { height: 1.74, skin: 'skinDeep', hair: 'hair', top: 'shirtLeaf', bottom: 'dark', wrap: false, bag: true },
  { height: 1.56, skin: 'skin', hair: 'greyHair', top: 'cream', bottom: 'green', wrap: true, longHair: true, bag: true },
  { height: 1.2, skin: 'skin', hair: 'hair', top: 'white', bottom: 'blue', wrap: false, bag: true },
  { height: 1.66, skin: 'skin', hair: 'hair', top: 'maroon', bottom: 'blue', wrap: false },
];

/**
 * A standing person, 3 draw calls. `userData.step(phase)` swings the legs;
 * 0 is standing. `free` lists the sides (-1 left, 1 right) left without an arm,
 * for a model that poses its own.
 */
export function makeWalker(look: number | Look = 0, free: number[] = []): Group {
  const w = typeof look === 'number' ? WALKERS[look % WALKERS.length]! : look;
  const k = w.height / 1.7;
  const hip = 0.88 * k;
  const p = new Parts();
  if (w.wrap) p.post(w.bottom, 0.15 * k, 0.19 * k, 0.6 * k, 0, 0.66 * k, 0);
  else p.box(w.bottom, 0.3 * k, 0.16 * k, 0.19 * k, 0, 0.92 * k, 0);
  p.post(w.top, 0.21 * k, 0.15 * k, 0.52 * k, 0, 1.22 * k, 0, 6);
  p.post(w.skin, 0.05 * k, 0.05 * k, 0.1 * k, 0, 1.5 * k, 0);
  p.ball(w.skin, 0.12 * k, 0, 1.6 * k, 0, [0.95, 1.05, 0.95]);
  p.ball(w.hair, 0.125 * k, 0, 1.64 * k, 0.025 * k, [1, 0.85, 1]);
  if (w.longHair) p.box(w.hair, 0.17 * k, 0.36 * k, 0.08 * k, 0, 1.43 * k, 0.12 * k);
  if (w.bag) p.box('brown', 0.14 * k, 0.24 * k, 0.26 * k, 0.33 * k, 0.78 * k, 0);
  for (const s of [-1, 1].filter((side) => !free.includes(side))) {
    p.bar(w.top, [s * 0.21 * k, 1.42 * k, 0], [s * 0.26 * k, 1.14 * k, 0], 0.085 * k);
    p.bar(w.skin, [s * 0.26 * k, 1.14 * k, 0], [s * 0.29 * k, 0.83 * k, -0.02], 0.065 * k);
  }
  const person = p.group('walker');

  const legs: Mesh[] = [-1, 1].map((s) => {
    const leg = new Parts();
    leg.bar(w.wrap ? w.skin : w.bottom, [0, 0, 0], [0, -hip + 0.08 * k, 0], 0.11 * k);
    leg.box('dark', 0.11 * k, 0.08 * k, 0.24 * k, 0, -hip + 0.04 * k, -0.05 * k);
    const mesh = leg.mesh('leg');
    mesh.position.set(s * 0.085 * k, hip, 0);
    person.add(mesh);
    return mesh;
  });
  person.userData.step = (phase: number) => {
    const swing = Math.sin(phase) * 0.42;
    legs[0]!.rotation.x = swing;
    legs[1]!.rotation.x = -swing;
  };
  return person;
}

/** Seated rider in a helmet, added to a two-wheeler's parts. `seat` is [forward, height]. */
export function addRider(p: Parts, seatF: number, seatY: number, top: ModelColour, helmet: ModelColour): void {
  const z = -seatF;
  p.bar(top, [0, seatY + 0.05, z], [0, seatY + 0.55, z - 0.12], 0.3);
  p.ball(helmet, 0.165, 0, seatY + 0.77, z - 0.16);
  p.box('glass', 0.2, 0.08, 0.06, 0, seatY + 0.76, z - 0.31);
  for (const s of [-1, 1]) {
    p.bar(top, [s * 0.18, seatY + 0.5, z - 0.12], [s * 0.22, seatY + 0.28, z - 0.32], 0.09);
    p.bar('skin', [s * 0.22, seatY + 0.28, z - 0.32], [s * 0.24, seatY + 0.24, z - 0.54], 0.07);
    p.bar('dark', [s * 0.1, seatY + 0.07, z], [s * 0.15, seatY + 0.07, z - 0.36], 0.14);
    p.bar('dark', [s * 0.15, seatY + 0.07, z - 0.36], [s * 0.15, seatY - 0.4, z - 0.46], 0.12);
  }
}

/** Local street dog, about 0.6 m tall. */
export function makeDog(): Group {
  const p = new Parts();
  p.box('dog', 0.22, 0.24, 0.56, 0, 0.42, 0.04);
  p.box('dog', 0.24, 0.28, 0.22, 0, 0.43, -0.19);
  p.bar('dog', [0, 0.47, -0.26], [0, 0.62, -0.36], 0.13);
  p.box('dog', 0.17, 0.16, 0.18, 0, 0.66, -0.4);
  p.box('dog', 0.09, 0.08, 0.13, 0, 0.63, -0.54);
  p.box('dark', 0.05, 0.04, 0.04, 0, 0.65, -0.61);
  for (const s of [-1, 1]) {
    p.side('brown', [[0.34, 0.72], [0.38, 0.85], [0.42, 0.72]], 0.04, s * 0.065);
    for (const z of [-0.2, 0.26]) p.box('dog', 0.07, 0.32, 0.08, s * 0.08, 0.16, z);
  }
  p.bar('dog', [0, 0.5, 0.3], [0, 0.76, 0.46], 0.06);
  return p.group('dog');
}

