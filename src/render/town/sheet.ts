/**
 * Boxes and discs merged into one mesh, each keeping its place in the buffers so
 * that it can be recoloured or turned later. One draw for all of a kind.
 */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, Matrix4, Mesh, MeshBasicMaterial,
} from 'three';
import type { LampNow } from '../../sim/types.ts';

/** The plain unfogged program that other lamps of the game already use. */
const material = new MeshBasicMaterial({ vertexColors: true, fog: false });

/** The lamps and the clock of the picture: the live world's, or a replayed frame's. In `World.lamps` order. */
export interface Recorded {
  lamps: readonly Pick<LampNow, 'state' | 'since'>[];
  time: number;
}

export interface Span {
  from: number;
  count: number;
}

export interface Shapes {
  box(colour: number, w: number, h: number, d: number, at: Matrix4): Span;
  /** Faces +z of `at`. */
  disc(colour: number, radius: number, at: Matrix4): Span;
  mesh(name: string): Merged | undefined;
}

interface Merged {
  mesh: Mesh;
  paint(span: Span, colour: number): void;
  /** Where its points were built, moved by `by`. */
  move(span: Span, by: Matrix4): void;
}

export function createShapes(): Shapes {
  const positions: number[] = [];
  const colours: number[] = [];
  const tint = new Color();

  function add(colour: number, geometry: BufferGeometry, at: Matrix4): Span {
    const g = geometry.toNonIndexed().applyMatrix4(at);
    const points = g.getAttribute('position');
    const span = { from: positions.length / 3, count: points.count };
    tint.set(colour);
    for (let i = 0; i < points.count; i++) {
      positions.push(points.getX(i), points.getY(i), points.getZ(i));
      colours.push(tint.r, tint.g, tint.b);
    }
    geometry.dispose();
    g.dispose();
    return span;
  }

  return {
    box: (colour, w, h, d, at) => add(colour, new BoxGeometry(w, h, d), at),
    disc: (colour, radius, at) => add(colour, new CircleGeometry(radius, 12), at),
    mesh(name) {
      if (!positions.length) return;
      const geometry = new BufferGeometry();
      const built = new Float32Array(positions);
      const place = new BufferAttribute(built.slice(), 3);
      const paint = new BufferAttribute(new Float32Array(colours), 3);
      geometry.setAttribute('position', place);
      geometry.setAttribute('color', paint);
      const mesh = new Mesh(geometry, material);
      mesh.name = name;
      // A turned bar must not be culled by where it was.
      mesh.frustumCulled = false;
      return {
        mesh,
        paint({ from, count }, colour) {
          tint.set(colour);
          for (let i = from; i < from + count; i++) paint.setXYZ(i, tint.r, tint.g, tint.b);
          paint.needsUpdate = true;
        },
        move({ from, count }, by) {
          const moved = new BufferAttribute(built.slice(from * 3, (from + count) * 3), 3).applyMatrix4(by);
          (place.array as Float32Array).set(moved.array as Float32Array, from * 3);
          place.needsUpdate = true;
        },
      };
    },
  };
}
