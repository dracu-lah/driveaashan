/**
 * Hands, feet and the controls they work, for the hands and feet view. A `Rig`
 * holds any set of them as one skinned mesh, so a vehicle's view is one draw
 * call and its outline one more, however many parts move.
 *
 * Units are pixels of the 168 x 104 panel: x right, y up, z towards the viewer.
 * Each part is built round its own origin and moved by its bone.
 */
import {
  BackSide,
  Bone,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  MeshBasicMaterial,
  Matrix4,
  OrthographicCamera,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Shape,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { place } from '../kit.ts';

export const INK = {
  paper: 0xf7f3e8,
  silver: 0xb9bcc0,
  steel: 0x6c737b,
  slot: 0x14181b,
  plate: 0x49525a,
  floor: 0x333b42,
  amber: 0xffc53d,
  shoe: 0x4f9be0,
  trouser: 0x2f5f9e,
  skin: 0xc4845c,
  sleeve: 0x5d9461,
  dim: 0x4a5560,
} as const;

/** The corner of the screen the view is drawn into, in its own pixels. */
export const PANEL = { width: 168, height: 104, colour: 0x1d2328 } as const;

/** A view from above and a little to the driver's side, which keeps x and y at z = 0 true. */
export function panelCamera(): OrthographicCamera {
  const camera = new OrthographicCamera(0, PANEL.width, PANEL.height, 0, -200, 200);
  camera.updateProjectionMatrix();
  camera.projectionMatrix.multiply(new Matrix4().set(1, 0, -0.2, 0, 0, 1, -0.3, 0, 0, 0, 1, 0, 0, 0, 0, 1));
  return camera;
}

/** Outline thickness. */
const OUTLINE = 2.6;
const LIGHT = new Vector3(0.3, 0.75, 0.6).normalize();

export interface Solid {
  geometry: BufferGeometry;
  colour: number;
}

function solid(geometry: BufferGeometry, colour: number, matrix: Matrix4): Solid {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute('uv');
  g.applyMatrix4(matrix);
  g.computeVertexNormals();
  return { geometry: g, colour };
}

export const box = (colour: number, w: number, h: number, d: number, x = 0, y = 0, z = 0, rz = 0): Solid =>
  solid(new BoxGeometry(w, h, d), colour, place(x, y, z, 0, 0, rz));

/** A flat mark facing the viewer. */
export const flat = (colour: number, w: number, h: number, x = 0, y = 0, z = 0, rz = 0): Solid =>
  solid(new PlaneGeometry(w, h), colour, place(x, y, z, 0, 0, rz));

/** A rounded lump `w` x `h` x `d`. `detail` 0 is rougher and a quarter of the triangles. */
export function blob(colour: number, w: number, h: number, d: number, x = 0, y = 0, z = 0, rz = 0, detail = 1): Solid {
  const g = new IcosahedronGeometry(0.5, detail);
  g.scale(w, h, d);
  return solid(g, colour, place(x, y, z, 0, 0, rz));
}

/** A round bar between two points. */
export function tube(colour: number, from: [number, number, number], to: [number, number, number], radius: number): Solid {
  const a = new Vector3(...from);
  const d = new Vector3(...to).sub(a);
  const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.clone().normalize());
  const m = new Matrix4().compose(a.addScaledVector(d, 0.5), turn, new Vector3(1, 1, 1));
  return solid(new CylinderGeometry(radius, radius, d.length(), 8), colour, m);
}

export const hoop = (colour: number, inner: number, outer: number, x = 0, y = 0, z = 0): Solid =>
  solid(new RingGeometry(inner, outer, 20), colour, place(x, y, z));

/** A sole from above, toe up, for a right foot. */
const SOLE: [number, number][] = [
  [-7, -22], [3, -22], [5, -12], [9, -2], [8, 8], [3, 12], [-4, 11], [-8, 4], [-9, -6], [-8, -14],
];

/** A shoe seen from behind, on the pedal at the origin, with the shin below. */
export function shoe(side: 'left' | 'right'): Solid[] {
  const flip = side === 'left' ? -1 : 1;
  const sole = new Shape(SOLE.map(([x, y]) => new Vector2(x * flip, y)));
  return [
    solid(new ExtrudeGeometry(sole, { depth: 8, bevelEnabled: false }), INK.shoe, place(0, 0, 6)),
    box(INK.paper, 9, 3, 2, -2 * flip, -18, 15),
    tube(INK.trouser, [-2 * flip, -20, 10], [1 * flip, -66, 26], 5.5),
  ];
}

/** A hand closed over something at the origin, wrist below and towards the body's middle. */
export function hand(side: 'left' | 'right' = 'left'): Solid[] {
  const s = side === 'left' ? 1 : -1;
  return [
    blob(INK.skin, 15, 13, 9, 2 * s, -6, 12, -0.5 * s),
    ...[0, 1, 2, 3].map((i) =>
      blob(INK.skin, 4.6, 9, 6, (-6 + i * 4.2) * s, Math.sin((i / 3) * Math.PI) * 1.5, 14, (0.15 - i * 0.2) * s, 0),
    ),
    blob(INK.skin, 5, 11, 6, 9.5 * s, -4, 14, 0.75 * s, 0),
  ];
}

/** An arm one unit long along x, to stretch from an elbow to a wrist. */
export const arm = (): Solid[] => [tube(INK.sleeve, [0, 0, 0], [1, 0, 0], 4.5)];

interface PedalShape {
  width: number;
  height: number;
}

/** A pedal pad with its stalk into the floor. */
export function pedal({ width, height }: PedalShape): Solid[] {
  return [
    box(INK.silver, width, height, 5),
    ...[-1, 0, 1].map((i) => box(INK.steel, width - 4, 2, 2, 0, i * (height / 3.4), 3)),
    box(INK.steel, 5, 34, 3, 0, -height / 2 - 17, -4),
  ];
}

/** A lever blade from its pivot at the origin, `length` to the right. */
export function handLever(length: number): Solid[] {
  return [
    tube(INK.silver, [0, 0, 0], [length * 0.55, 5, 0], 3),
    tube(INK.silver, [length * 0.55, 5, 0], [length, 2, 0], 3),
    blob(INK.steel, 9, 9, 9, 0, 0, 0, 0, 0),
  ];
}

/** A handlebar grip lying across, centred on the origin, the bar running on to the middle. */
export function grip(length: number, side: 'left' | 'right' = 'left'): Solid[] {
  const end = (side === 'left' ? 1 : -1) * (length / 2);
  return [
    tube(INK.slot, [-length / 2, 0, 0], [length / 2, 0, 0], 6),
    tube(INK.steel, [end, 0, 0], [end * (1 + 80 / length), -6, 0], 3.5),
  ];
}

/** A foot gear pedal from its pivot at the origin, peg `length` to the left. */
export function footLever(length: number): Solid[] {
  return [
    tube(INK.silver, [0, 0, 0], [-length, 0, 0], 3.2),
    tube(INK.steel, [-length, 0, -4], [-length, 0, 14], 4.5),
    blob(INK.steel, 11, 11, 9, 0, 0, 0, 0, 0),
  ];
}

export interface Piece {
  readonly bone: Bone;
  tint(colour?: number): void;
}

interface Range {
  start: number;
  count: number;
  solids: Solid[];
}

function shade(colours: BufferAttribute, range: Range, colour?: number): void {
  const c = new Color();
  let v = range.start;
  for (const s of range.solids) {
    c.set(colour ?? s.colour);
    const normal = s.geometry.getAttribute('normal');
    const n = new Vector3();
    for (let i = 0; i < normal.count; i++, v++) {
      const k = 0.55 + 0.45 * Math.max(0, n.fromBufferAttribute(normal, i).dot(LIGHT));
      colours.setXYZ(v, c.r * k, c.g * k, c.b * k);
    }
  }
  colours.needsUpdate = true;
}

/** The solid pushed out along its smoothed normals. */
function swell(source: BufferGeometry): BufferGeometry {
  const bare = new BufferGeometry().setAttribute('position', source.getAttribute('position').clone());
  const welded = mergeVertices(bare, 1e-3);
  welded.computeVertexNormals();
  const out = welded.toNonIndexed();
  const p = out.getAttribute('position');
  const n = out.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i, p.getX(i) + n.getX(i) * OUTLINE, p.getY(i) + n.getY(i) * OUTLINE, p.getZ(i) + n.getZ(i) * OUTLINE);
  }
  out.deleteAttribute('normal');
  bare.dispose();
  welded.dispose();
  return out;
}

/** Add every part, then `build` once. */
export class Rig {
  private readonly ranges: Range[] = [];
  private readonly pieces: Piece[] = [];
  private vertices = 0;
  private colours: BufferAttribute | null = null;
  private outline: SkinnedMesh | null = null;

  /** `name` is the bone's, to find a part in the scene. */
  piece(solids: Solid[], name = ''): Piece {
    const count = solids.reduce((sum, s) => sum + s.geometry.getAttribute('position').count, 0);
    const range: Range = { start: this.vertices, count, solids };
    this.vertices += count;
    this.ranges.push(range);
    let shown: number | undefined;
    const piece: Piece = {
      bone: Object.assign(new Bone(), { name }),
      tint: (colour) => {
        if (colour === shown || !this.colours) return;
        shown = colour;
        shade(this.colours, range, colour);
      },
    };
    this.pieces.push(piece);
    return piece;
  }

  build(): Group {
    const position: BufferGeometry[] = [];
    const swollen: BufferGeometry[] = [];
    const index = new Uint16Array(this.vertices * 4);
    const weight = new Float32Array(this.vertices * 4);
    this.ranges.forEach((range, bone) => {
      for (let v = range.start; v < range.start + range.count; v++) {
        index[v * 4] = bone;
        weight[v * 4] = 1;
      }
      for (const s of range.solids) {
        position.push(new BufferGeometry().setAttribute('position', s.geometry.getAttribute('position')));
        swollen.push(swell(s.geometry));
      }
    });
    this.colours = new BufferAttribute(new Float32Array(this.vertices * 3), 3);
    for (const range of this.ranges) shade(this.colours, range);

    const bones = this.pieces.map((p) => p.bone);
    const skeleton = new Skeleton(bones, bones.map(() => new Matrix4()));
    const skinned = (parts: BufferGeometry[], material: MeshBasicMaterial): SkinnedMesh => {
      const g = mergeGeometries(parts);
      g.setAttribute('skinIndex', new Uint16BufferAttribute(index, 4));
      g.setAttribute('skinWeight', new BufferAttribute(weight, 4));
      const mesh = new SkinnedMesh(g, material);
      mesh.bind(skeleton, new Matrix4());
      mesh.frustumCulled = false;
      return mesh;
    };
    const body = skinned(position, new MeshBasicMaterial({ vertexColors: true }));
    body.geometry.setAttribute('color', this.colours);
    this.outline = skinned(swollen, new MeshBasicMaterial({ color: INK.paper, side: BackSide }));
    this.outline.visible = false;
    const group = new Group();
    group.add(...bones, body, this.outline);
    return group;
  }

  /** Outlines the parts from `first` to `last`, in the order they were added; none clears it. */
  mark(first?: Piece, last: Piece | undefined = first): void {
    const mesh = this.outline;
    if (!mesh) return;
    mesh.visible = !!first;
    if (!first || !last) return;
    const a = this.ranges[this.pieces.indexOf(first)];
    const b = this.ranges[this.pieces.indexOf(last)];
    mesh.geometry.setDrawRange(a.start, b.start + b.count - a.start);
  }
}

/** Stretches a part built one unit long along x from `from` to `to`. */
export function span(piece: Piece, fromX: number, fromY: number, toX: number, toY: number, z = 0): void {
  const { bone } = piece;
  bone.position.set(fromX, fromY, z);
  bone.rotation.z = Math.atan2(toY - fromY, toX - fromX);
  bone.scale.set(Math.hypot(toX - fromX, toY - fromY), 1, 1);
}
