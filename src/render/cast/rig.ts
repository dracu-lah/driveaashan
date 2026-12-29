/**
 * Moving parts for the cast. A model is built once and shared; each copy gets its
 * own `userData.step(seconds)`, which only turns, scales or hides what it holds.
 */
import { type Group, Matrix4, type Mesh, type Object3D } from 'three';
import { litMaterial, type ModelColour, Parts, shared } from '../kit.ts';
import { CAST } from './colours.ts';

export type Step = (seconds: number) => void;

export function actor(key: string, build: () => Group, animate?: (g: Group) => Step): Group {
  const g = shared(`cast:${key}`, build);
  if (animate) {
    const step = animate(g);
    step(0);
    g.userData.step = step;
  }
  return g;
}

/** A mesh that turns about its own origin, placed at `x, y, z` inside `parent`. */
export function pivot(parent: Object3D, name: string, x: number, y: number, z: number, build: (p: Parts) => void): Mesh {
  const p = new Parts();
  build(p);
  const mesh = p.mesh(name);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/** Adds still pieces to the mesh `into`, so they cost no draw call of their own. */
export function fuse(into: Object3D, build: (p: Parts) => void): void {
  const mesh = into as Mesh;
  const p = new Parts();
  p.model(mesh.geometry, new Matrix4());
  build(p);
  mesh.geometry = p.mesh(mesh.name).geometry;
}

/** The same, but glowing in its own colour: lamps, water and phone screens. */
export function glow(parent: Object3D, name: string, build: (p: Parts) => void, x = 0, y = 0, z = 0): Mesh {
  const mesh = pivot(parent, name, x, y, z, build);
  mesh.material = litMaterial;
  return mesh;
}

export const part = (g: Object3D, name: string): Object3D => g.getObjectByName(name)!;

/** True for the lit half of each flash, `rate` times a second. */
export const lit = (seconds: number, rate = 1.5): boolean => (seconds * rate) % 1 < 0.5;

/** Flashing turn lamps at the given points, as one mesh named `blink`. */
export function blinkers(parent: Object3D, points: [x: number, y: number, z: number][], size = 0.1): void {
  glow(parent, 'blink', (p) => {
    for (const [x, y, z] of points) p.box(CAST.indicator, size, size, size * 0.6, x, y, z);
  });
}

export function blinking(g: Object3D): Step {
  const lamps = part(g, 'blink');
  return (t) => {
    lamps.visible = lit(t);
  };
}

/** Bars through the points, for arms, poles and tails. */
export function chain(p: Parts, colour: ModelColour, thick: number, ...points: [number, number, number][]): void {
  for (let i = 1; i < points.length; i++) p.bar(colour, points[i - 1]!, points[i]!, thick);
}
