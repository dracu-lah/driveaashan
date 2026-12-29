/**
 * The repeated kinds that `scenery.ts` places, and the soft shade the big ones and the houses throw.
 * All of them are drawn with `leafMaterial`.
 */
import { BufferAttribute, BufferGeometry, Color, type Matrix4, Vector3 } from 'three';
import type { Road } from '../../sim/types.ts';
import { Clay, type Point } from '../clay.ts';
import type { Parts } from '../kit.ts';
import { DAYLIGHT, GRASS } from '../palette.ts';
import { farness, groundAt, nearest } from './terrain.ts';

const GREEN = {
  lime: 0x74bb58, leaf: 0x50a254, mid: 0x388a56, deep: 0x276d52, shade: 0x225a4b,
  banana: 0x68b552, bark: 0xb08d6c, foot: 0x7d5f4b, pale: 0xb9b2a0, nut: 0xa9b548,
  hibiscus: 0xd8433b, concrete: 0xb8b0a2, concreteDeep: 0x8d867b,
};

function coconut(c: Clay, height: number, lean: number, light: number): void {
  const crown: Point = [lean, height, 0];
  c.stem([[0, -0.2, 0], [lean * 0.3, height * 0.5, 0], crown], [0.24, 0.15, 0.12], GREEN.bark, GREEN.foot);
  for (let i = 0; i < 8; i++) {
    const inner = i % 2;
    c.frond(crown, (i / 8) * Math.PI * 2 + 0.3, inner ? 2.7 : 3.1, 0.52, inner ? 1.9 : 1.0, inner ? 2.2 : 2.5, light, GREEN.deep);
  }
  for (const x of [-0.24, 0.2]) c.bead([lean + x, height - 0.22, 0.16], 0.24, GREEN.nut);
}

function areca(c: Clay): void {
  c.stem([[0, -0.2, 0], [0, 5.6, 0], [0, 6.4, 0]], [0.1, 0.075, 0.06], GREEN.lime, GREEN.pale, 4);
  for (let i = 0; i < 6; i++) c.frond([0, 6.3, 0], (i / 6) * Math.PI * 2, 1.9, 0.42, 1.3, 1.5, GREEN.lime, GREEN.mid);
}

function banana(c: Clay): void {
  for (const [x, z, h, turn] of [[-0.4, 0.1, 1.7, 0.4], [0.45, -0.25, 1.2, 1.9]] as const) {
    c.stem([[x, -0.2, z], [x, h, z]], [0.14, 0.09], GREEN.banana, GREEN.leaf, 4);
    for (let i = 0; i < 4; i++) c.frond([x, h - 0.2, z], turn + i * 1.6, 1.7, 0.36, 2.0, 1.7, GREEN.banana, GREEN.mid);
  }
}

function rubber(c: Clay): void {
  c.stem([[0, -0.2, 0], [0, 4.2, 0]], [0.15, 0.1], GREEN.pale, GREEN.bark);
  c.dome([0, 5.1, 0], 1.6, 0.95, GREEN.lime, GREEN.deep, 7, 3, 2.3);
}

function grove(c: Clay): void {
  c.dome([-0.8, 1.4, 0.2], 2.5, 0.95, GREEN.leaf, GREEN.shade, 7, 3, 1.7);
  c.dome([1.1, 2.6, -0.1], 2.0, 1.0, GREEN.lime, GREEN.deep, 7);
}

function bush(c: Clay, light: number, flowers: boolean): void {
  // The flowered bush is a little coarser, so that it stays within 60 triangles.
  c.dome([0, 0.2, 0], 0.55, 0.86, light, GREEN.deep, flowers ? 6 : 8, 3, 1.75);
  c.dome([0.5, 0.12, 0.18], 0.32, 0.85, light, GREEN.mid, 6, 2);
  if (!flowers) return;
  for (const [x, y, z] of [[0.2, 0.56, 0.25], [-0.32, 0.45, 0.2], [0.02, 0.5, -0.36]] as const) {
    c.bead([x, y, z], 0.085, GREEN.hibiscus);
  }
}

const DRAW = {
  coconutA: (c: Clay) => coconut(c, 6.8, 1.1, GREEN.lime),
  coconutB: (c: Clay) => coconut(c, 5.6, -0.7, GREEN.leaf),
  areca,
  banana,
  rubber,
  grove,
  bushA: (c: Clay) => bush(c, GREEN.leaf, false),
  bushB: (c: Clay) => bush(c, GREEN.lime, true),
  tuft: (c: Clay) => {
    for (const [x, z, h] of [[0, 0, 3.4], [0.14, 0.06, 2.5]] as const) c.bead([x, 0.02, z], 0.09, GREEN.lime, h, true);
  },
  pole: (c: Clay) => {
    c.stem([[0, -0.3, 0], [0, 7.1, 0]], [0.17, 0.11], GREEN.concrete, GREEN.concreteDeep, 7);
    c.stem([[-0.5, 6.84, 0], [0.5, 6.86, 0]], [0.06, 0.06], GREEN.concreteDeep, GREEN.concreteDeep, 4);
    for (const x of [-0.45, 0.45]) c.bead([x, 6.95, 0], 0.1, GREEN.concrete, 1.4);
  },
};;

export type Kind = keyof typeof DRAW;
export const KINDS = Object.keys(DRAW) as Kind[];

const built = new Map<Kind, BufferGeometry>();

/** The one geometry of a repeated kind, built on first use and kept. */
export function kindGeometry(kind: Kind): BufferGeometry {
  let g = built.get(kind);
  if (!g) {
    const clay = new Clay();
    DRAW[kind](clay);
    built.set(kind, (g = clay.geometry()));
  }
  return g;
}

/** Radius and height of the shade a kind throws; none for the small ones. */
const SHADE: Partial<Record<Kind, [radius: number, height: number]>> = {
  coconutA: [2.1, 6.8], coconutB: [2.1, 5.6], banana: [1.5, 1.6], rubber: [1.7, 5], grove: [3.4, 2.6],
};
/** Corners of a shade disc. */
const DISC = 7;

export const shadeTriangles = (kind: Kind): number => (SHADE[kind] ? DISC * 3 : 0);

/** The shaded ground under a house reaches this far past its walls and veranda, metres. */
const EAVES = 1.5;

/**
 * Soft shade round the foot of a house. `matrix` places it, its front towards +z; the walls stand
 * `halfWidth` to each side, `back` behind and `front` ahead of its middle.
 */
export function addHouseShade(parts: Parts, road: Road, matrix: Matrix4, halfWidth: number, back: number, front: number): void {
  const [sx, sy, sz] = DAYLIGHT.sunFrom;
  const ring = (out: number): Vector3[] => {
    const w = halfWidth + out, a = -back - out, b = front + out;
    const c = 0.8 + out / 2;
    return [[-w + c, a], [w - c, a], [w, a + c], [w, b - c], [w - c, b], [-w + c, b], [-w, b - c], [-w, a + c]].map(([x, z]) => {
      const point = new Vector3(x, 0, z).applyMatrix4(matrix);
      point.x -= sx / sy;
      point.z -= sz / sy;
      point.y += out ? 0.04 : 0.07;
      return point;
    });
  };
  const inner = ring(0);
  const outer = ring(EAVES);
  const middle = inner.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(inner.length);
  const position: number[] = [];
  const depth: number[] = [];
  const corner = (point: Vector3, much: number) => {
    position.push(point.x, point.y, point.z);
    depth.push(much);
  };
  for (let i = 0; i < inner.length; i++) {
    const j = (i + 1) % inner.length;
    corner(middle, 0.9);
    corner(inner[j]!, 0.75);
    corner(inner[i]!, 0.75);
    corner(inner[i]!, 0.75);
    corner(inner[j]!, 0.75);
    corner(outer[j]!, 0);
    corner(inner[i]!, 0.75);
    corner(outer[j]!, 0);
    corner(outer[i]!, 0);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  const far = farness(nearest(road, middle.x, middle.z).distance);
  parts.add(g, 'grass', undefined, (x, z, i) => tone.copy(groundAt(x, z, far)).lerp(dark, depth[i]!));
}

const at = new Vector3();
const tone = new Color();
const dark = new Color(GRASS.shade);

/** A disc under each plant of `kind`: dark in the middle, the colour of the ground at the rim. Never on the road. */
export function addShade(parts: Parts, road: Road, kind: Kind, plants: Matrix4[]): void {
  const shade = SHADE[kind];
  if (!shade) return;
  const [sx, sy, sz] = DAYLIGHT.sunFrom;
  for (const matrix of plants) {
    at.setFromMatrixPosition(matrix);
    const reach = shade[1] * 0.22;
    const x = at.x - (sx / sy) * reach, z = at.z - (sz / sy) * reach;
    const near = nearest(road, x, z);
    // Off banks too, where the plant stands above the ground.
    const radius = Math.min(shade[0], near.beyond - 0.5);
    if (radius < 0.3 || at.y > near.y + 0.4) continue;
    const position = [x, at.y + 0.05, z];
    const depth = [0.95];
    for (const [size, much, lift] of [[0.62, 0.7, 0.05], [1, 0, 0.03]] as const) {
      for (let i = 0; i < DISC; i++) {
        const turn = (i / DISC) * Math.PI * 2;
        position.push(x + Math.sin(turn) * radius * size, at.y + lift, z + Math.cos(turn) * radius * size);
        depth.push(much);
      }
    }
    const index: number[] = [];
    for (let i = 0; i < DISC; i++) {
      const a = 1 + i, b = 1 + ((i + 1) % DISC);
      index.push(0, a, b, a, a + DISC, b, b, a + DISC, b + DISC);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    g.setIndex(index);
    const corners = g.toNonIndexed();
    g.dispose();
    parts.add(corners, 'grass', undefined, (px, pz, i) => tone.copy(groundAt(px, pz, farness(near.distance))).lerp(dark, depth[index[i]!]!));
  }
}
