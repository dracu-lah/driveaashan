/**
 * Parts that move, merged into one mesh and so one draw call with the shared
 * material. A part is built round its own origin; `set` writes its vertices to
 * where the matrix puts them. Nothing is made after `build`.
 */
import { type BufferAttribute, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { material, Parts } from '../kit.ts';

interface Range {
  start: number;
  count: number;
  last: Matrix4;
}

export class Movers {
  private readonly meshes: Mesh[] = [];
  private readonly ranges: Range[] = [];
  private rest = new Float32Array();
  private at: BufferAttribute | null = null;
  private vertices = 0;

  /** Returns the part's number for `set`. */
  add(build: (p: Parts) => void): number {
    const p = new Parts();
    build(p);
    const mesh = p.mesh('part');
    const count = mesh.geometry.getAttribute('position').count;
    const last = new Matrix4();
    last.elements[0] = Number.NaN;
    this.ranges.push({ start: this.vertices, count, last });
    this.vertices += count;
    return this.meshes.push(mesh) - 1;
  }

  build(name: string): Mesh {
    const geometry = mergeGeometries(this.meshes.map((m) => m.geometry));
    for (const m of this.meshes) m.geometry.dispose();
    this.at = geometry.getAttribute('position') as BufferAttribute;
    this.rest = Float32Array.from(this.at.array);
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    // The parts move away from the bounds they were built with.
    mesh.frustumCulled = false;
    return mesh;
  }

  set(part: number, matrix: Matrix4): void {
    const range = this.ranges[part]!;
    if (range.last.equals(matrix)) return;
    range.last.copy(matrix);
    const out = this.at!.array;
    const e = matrix.elements;
    const rest = this.rest;
    for (let i = range.start * 3, end = (range.start + range.count) * 3; i < end; i += 3) {
      const x = rest[i]!;
      const y = rest[i + 1]!;
      const z = rest[i + 2]!;
      out[i] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
      out[i + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
      out[i + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
    }
    this.at!.needsUpdate = true;
  }
}

const UP = new Vector3(0, 1, 0);
const matrix = new Matrix4();
const turn = new Quaternion();
const along = new Vector3();
const size = new Vector3();

/** The matrix that puts a part's origin at `at`. The result is reused: use it at once. */
export function moved(at: Vector3): Matrix4 {
  return matrix.makeTranslation(at.x, at.y, at.z);
}

/** Turns a part round `axis` (unit length) and puts its origin at `at`. */
export function turned(at: Vector3, axis: Vector3, angle: number): Matrix4 {
  return matrix.makeRotationAxis(axis, angle).setPosition(at);
}

/** Stretches a part built one metre up from its origin so that it runs from `from` to `to`. */
export function stretched(from: Vector3, to: Vector3): Matrix4 {
  const length = along.subVectors(to, from).length();
  turn.setFromUnitVectors(UP, along.divideScalar(length || 1));
  return matrix.compose(from, turn, size.set(1, length, 1));
}
