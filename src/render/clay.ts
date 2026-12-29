/**
 * Rounded shapes for the plants: indexed, with real normals and a light
 * top and dark foot painted into the vertices. All of them share one material,
 * so round plants cost no more shader programs than today's flat ones.
 */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, MeshLambertMaterial, Vector3 } from 'three';
import { hash } from './road/terrain.ts';

export type Point = [x: number, y: number, z: number];

export const leafMaterial = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });

const tint = new Color();
const deep = new Color();

export class Clay {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly colour: number[] = [];
  private readonly index: number[] = [];

  private vertex(at: Point, normal: Vector3, colour: Color): number {
    this.position.push(...at);
    this.normal.push(normal.x, normal.y, normal.z);
    this.colour.push(colour.r * 255, colour.g * 255, colour.b * 255, 255);
    return this.position.length / 3 - 1;
  }

  /** A lumpy round clump, open below. `drop` is how far down it reaches, in radians from the top. */
  dome(centre: Point, radius: number, tall: number, light: number, dark: number, sides = 8, rings = 3, drop = 1.95): void {
    const seed = Math.round(centre[0] * 97 + centre[2] * 61 + radius * 41);
    const up = new Vector3(0, 1, 0);
    const paint = (share: number) => tint.set(light).lerp(deep.set(dark), Math.min(1, Math.max(0, share)));
    const top = this.vertex([centre[0], centre[1] + radius * tall, centre[2]], up, paint(0));
    let last: number[] = [];
    for (let ring = 1; ring <= rings; ring++) {
      const down = (ring / rings) * drop;
      const row: number[] = [];
      for (let i = 0; i < sides; i++) {
        const lump = 0.92 + hash(seed + ring * 7, i) * 0.17;
        const turn = ((i + (ring % 2) / 2) / sides) * Math.PI * 2;
        const n = new Vector3(Math.sin(turn) * Math.sin(down), Math.cos(down), Math.cos(turn) * Math.sin(down));
        const at: Point = [
          centre[0] + n.x * radius * lump,
          centre[1] + n.y * radius * tall * lump,
          centre[2] + n.z * radius * lump,
        ];
        row.push(this.vertex(at, n.lerp(up, 0.25).normalize(), paint(down / drop - 0.12 + (hash(i, seed + ring) - 0.5) * 0.3)));
      }
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        if (!last.length) this.index.push(top, row[i]!, row[j]!);
        else if (ring % 2) this.index.push(last[i]!, row[i]!, last[j]!, last[j]!, row[i]!, row[j]!);
        else this.index.push(last[i]!, row[i]!, row[j]!, last[i]!, row[j]!, last[j]!);
      }
      last = row;
    }
  }

  /** A tapered trunk through `points`. */
  stem(points: Point[], radii: number[], light: number, dark: number, sides = 5): void {
    let last: number[] = [];
    points.forEach((point, k) => {
      const colour = tint.set(dark).lerp(deep.set(light), k / (points.length - 1)).clone();
      const row = Array.from({ length: sides }, (_, i) => {
        const turn = (i / sides) * Math.PI * 2;
        const n = new Vector3(Math.sin(turn), 0, Math.cos(turn));
        return this.vertex([point[0] + n.x * radii[k]!, point[1], point[2] + n.z * radii[k]!], n, colour);
      });
      if (last.length) {
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          this.index.push(last[i]!, last[j]!, row[i]!, row[i]!, last[j]!, row[j]!);
        }
      }
      last = row;
    });
  }

  /** An arching leaf with a raised middle. `width` is half its widest part. */
  frond(root: Point, turn: number, length: number, width: number, lift: number, droop: number, light: number, dark: number): void {
    const shape = [0.12, 0.85, 1, 0.72, 0];
    const ahead = [Math.sin(turn), Math.cos(turn)];
    let last: number[] = [];
    shape.forEach((share, k) => {
      const u = k / (shape.length - 1);
      const x = root[0] + ahead[0]! * length * u * (1 - u * 0.12);
      const z = root[2] + ahead[1]! * length * u * (1 - u * 0.12);
      const y = root[1] + lift * u - droop * u * u;
      const colour = tint.set(light).lerp(deep.set(dark), u * 0.85).clone();
      const row = share ? [-1, 0, 1].map((side) => {
        const w = width * share * side;
        const n = new Vector3(ahead[1]! * side * 0.45 + ahead[0]! * u * 0.5, 1, -ahead[0]! * side * 0.45 + ahead[1]! * u * 0.5);
        const edge = side ? colour : colour.clone().lerp(deep.set(light), 0.5);
        return this.vertex([x + ahead[1]! * w, y - Math.abs(w) * 0.45, z - ahead[0]! * w], n.normalize(), edge);
      }) : [this.vertex([x, y, z], new Vector3(ahead[0]! * 0.6, 0.8, ahead[1]! * 0.6), colour)];
      if (last.length && row.length === 3) {
        for (const i of [0, 1]) this.index.push(last[i]!, row[i]!, last[i + 1]!, last[i + 1]!, row[i]!, row[i + 1]!);
      } else if (last.length) {
        for (const i of [0, 1]) this.index.push(last[i]!, row[0]!, last[i + 1]!);
      }
      last = row;
    });
  }

  /** Four faces: small flowers, nuts and grass blades. `upright` lights it like the ground it stands on. */
  bead(at: Point, size: number, colour: number, stretch = 1, upright = false): void {
    const c = tint.set(colour).clone();
    const corners = [[0, stretch, 0], [1, -0.4, 0], [-0.5, -0.4, 0.87], [-0.5, -0.4, -0.87]].map((d) => {
      const n = new Vector3(...(d as Point));
      return this.vertex([at[0] + n.x * size, at[1] + n.y * size, at[2] + n.z * size], upright ? new Vector3(0, 1, 0) : n.normalize(), c);
    });
    const [a, b, d, e] = corners as [number, number, number, number];
    this.index.push(a, d, b, a, e, d, a, b, e, b, d, e);
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('normal', new BufferAttribute(new Int8Array(this.normal.map((v) => Math.round(v * 127))), 3, true));
    g.setAttribute('color', new BufferAttribute(new Uint8Array(this.colour), 4, true));
    g.setIndex(new BufferAttribute(new Uint16Array(this.index), 1));
    return g;
  }
}
