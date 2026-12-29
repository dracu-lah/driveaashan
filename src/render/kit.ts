/**
 * Small low-poly builder shared by the models. Colours are baked into the
 * vertices, so a finished model is one mesh and one draw call.
 *
 * Model frame: forward = -z, right = +x, ground at y = 0. Profiles are written
 * as [forward, height] in metres.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  Quaternion,
  Shape,
  TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { MODEL_COLOURS } from './palette.ts';

export { MODEL_COLOURS };

export type ModelColour = keyof typeof MODEL_COLOURS;
export type Point = [forward: number, height: number];

export const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });

/** The same shader, a little light of its own: for white walls that face away from the sun. */
export const litMaterial = material.clone();
litMaterial.emissive.set(0x5e5a50);

export function place(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Matrix4 {
  return new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'YXZ')),
    new Vector3(1, 1, 1),
  );
}

/**
 * Indexed and without normals (flat shading derives them), with byte colours.
 * All geometry under `material` needs 4 colour values, or it compiles twice.
 */
function weld(merged: BufferGeometry): BufferGeometry {
  const g = mergeVertices(merged, 1e-4);
  merged.dispose();
  const colour = g.getAttribute('color');
  const bytes = new BufferAttribute(new Uint8Array(colour.count * 4).fill(255), 4, true);
  for (let i = 0; i < colour.count; i++) bytes.setXYZ(i, colour.getX(i), colour.getY(i), colour.getZ(i));
  g.setAttribute('color', bytes);
  return g;
}

const prototypes = new Map<string, Object3D>();

/** Builds `key` once; every call gets a copy that shares its geometry and material. */
export function shared<T extends Object3D>(key: string, build: () => T): T {
  let prototype = prototypes.get(key);
  if (!prototype) prototypes.set(key, (prototype = build()));
  return prototype.clone() as T;
}

export class Parts {
  private readonly list: BufferGeometry[] = [];

  /** Of everything added so far. */
  get triangles(): number {
    return this.list.reduce((sum, g) => sum + (g.index?.count ?? g.getAttribute('position').count) / 3, 0);
  }

  /** `tint` gives each vertex its own colour, from where it ends up and its place in the geometry. */
  add(geometry: BufferGeometry, colour: ModelColour, matrix?: Matrix4, tint?: (x: number, z: number, i: number) => Color): void {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geometry.dispose();
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    g.clearGroups();
    if (matrix) g.applyMatrix4(matrix);
    const c = new Color(MODEL_COLOURS[colour]);
    const count = g.getAttribute('position').count;
    const data = new Float32Array(count * 3);
    const at = g.getAttribute('position');
    for (let i = 0; i < count; i++) (tint ? tint(at.getX(i), at.getZ(i), i) : c).toArray(data, i * 3);
    g.setAttribute('color', new BufferAttribute(data, 3));
    this.list.push(g);
  }

  /** A geometry this module has already built, with its own colours. */
  model(built: BufferGeometry, matrix: Matrix4, size = 1): void {
    const g = built.index ? built.toNonIndexed() : built.clone();
    g.deleteAttribute('normal');
    const bytes = g.getAttribute('color');
    const colour = new Float32Array(bytes.count * 3);
    for (let i = 0; i < bytes.count; i++) colour.set([bytes.getX(i), bytes.getY(i), bytes.getZ(i)], i * 3);
    g.setAttribute('color', new BufferAttribute(colour, 3));
    g.scale(size, size, size);
    g.applyMatrix4(matrix);
    this.list.push(g);
  }

  box(colour: ModelColour, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
    this.add(new BoxGeometry(w, h, d), colour, place(x, y, z, rx, ry, rz));
  }

  /** A square bar from one point to another. */
  bar(colour: ModelColour, from: [number, number, number], to: [number, number, number], thick: number): void {
    const a = new Vector3(...from);
    const d = new Vector3(...to).sub(a);
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.clone().normalize());
    const m = new Matrix4().compose(a.addScaledVector(d, 0.5), turn, new Vector3(1, 1, 1));
    this.add(new BoxGeometry(thick, d.length(), thick), colour, m);
  }

  /** Cylinder lying across the model, axis along x. */
  roller(colour: ModelColour, radius: number, width: number, x: number, y: number, z: number, sides = 12): void {
    this.add(new CylinderGeometry(radius, radius, width, sides), colour, place(x, y, z, 0, 0, Math.PI / 2));
  }

  /** Upright tapered cylinder. */
  post(colour: ModelColour, top: number, bottom: number, height: number, x: number, y: number, z: number, sides = 8): void {
    this.add(new CylinderGeometry(top, bottom, height, sides), colour, place(x, y, z));
  }

  ball(colour: ModelColour, radius: number, x: number, y: number, z: number, stretch: [number, number, number] = [1, 1, 1]): void {
    const g = new IcosahedronGeometry(radius, 0);
    g.scale(...stretch);
    this.add(g, colour, place(x, y, z));
  }

  ring(colour: ModelColour, radius: number, tube: number, matrix: Matrix4, sides = 20): void {
    this.add(new TorusGeometry(radius, tube, 4, sides), colour, matrix);
  }

  /** Side profile pushed out to `width`, centred on x. */
  side(colour: ModelColour, points: Point[], width: number, x = 0, narrow?: (g: BufferGeometry) => void): void {
    const shape = new Shape();
    points.forEach(([f, y], i) => (i ? shape.lineTo(f, y) : shape.moveTo(f, y)));
    const g = new ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
    g.translate(0, 0, -width / 2);
    g.rotateY(Math.PI / 2);
    g.translate(x, 0, 0);
    narrow?.(g);
    this.add(g, colour);
  }

  wheel(radius: number, width: number, x: number, z: number): void {
    this.roller('tyre', radius, width, x, radius, z);
    const out = x < 0 ? -1 : 1;
    this.roller('silver', radius * 0.55, 0.02, x + out * (width / 2), radius, z, 8);
  }

  mesh(name: string): Mesh {
    const merged = mergeGeometries(this.list);
    for (const g of this.list) g.dispose();
    this.list.length = 0;
    const mesh = new Mesh(weld(merged), material);
    mesh.name = name;
    return mesh;
  }

  group(name: string): Group {
    const g = new Group();
    g.name = name;
    g.add(this.mesh('body'));
    return g;
  }
}
