/**
 * The scenery of one length of road: ground, banks, houses, signs, poles and
 * wires merged into one mesh, and plants as one instanced mesh for each kind.
 */
import { signOf } from '../landmarks/place.ts';
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Vector3,
} from 'three';
import { nextRandom, type RngHolder, seedRng } from '../../sim/rng.ts';
import { distanceAt, lanePoint, pieceLength, sample, sideSign, type LanePoint } from '../../sim/road/lane.ts';
import { blockerOutlines } from '../../sim/road/surface.ts';
import type { Blocker, Prop, Road } from '../../sim/types.ts';
import { leafMaterial } from '../clay.ts';
import { type ModelColour, Parts, place } from '../kit.ts';
import { addHouseShade, addShade, shadeTriangles, type Kind, kindGeometry } from './plants.ts';
import { addSign, SIGN_KINDS, type SignKind } from './signs.ts';
import { gradeAt, HILL, steep } from './slope.ts';
import { buildGround, type Made, firmEdge, hash, nearest, Sheet, VERGE, type Vertex } from './terrain.ts';

export interface House {
  /** Station of the middle of the house. */
  s: number;
  side: 'left' | 'right';
  kind: 'tiled' | 'flat';
  paint?: 'plasterCream' | 'plasterBlue' | 'plasterPink' | 'plasterGreen';
  /** Metres from the firm edge to the compound wall, 3 if absent. */
  back?: number;
}

export interface Stretch {
  from: number;
  to: number;
  side: 'left' | 'right';
  /** Only from this many metres past the firm edge. */
  beyond?: number;
}

export interface SceneryOptions {
  seed: number;
  /** Banks and walls of this piece, as sight and contact use them. */
  blockers?: Blocker[];
  /** The pieces before and after this one, which its ground must not cover. */
  joined?: Road[];
  /** Level props. Only `sign.<kind>` is drawn here. */
  props?: Prop[];
  houses?: House[];
  /** Rubber plantations, in rows. */
  rubber?: Stretch[];
  /** Lengths kept free of plants and poles, for yards and landmarks. */
  clear?: Stretch[];
  /** A yard left of the road: the ground sinks under it. */
  made?: Made;
  /** Station of a bay that is backed into, left of the road: nothing grows between it and the camera behind. */
  bay?: number;
  /** Side of the electric line. Absent means none. */
  poles?: 'left' | 'right';
  /** The player drives towards smaller `s`, so signs face that way. */
  rev?: boolean;
}

/** A house is 7 m along the road and 5 m deep, behind a yard of 2 m. */
const HOUSE = { length: 7, depth: 5, yard: 2 };
/** How far a tiled house's veranda stands out from its front wall. */
const VERANDA = 1.8;
const POLE_SPACING = 30;
const POLE_OUT = 1.7;
const POLE_HEIGHT = 7;
/** Things taller than this can hide road users, so they stay away from the inside of bends. */
const LOW = 0.7;
const BEND_CLEAR = 9;

// ------------------------------------------------------------------ houses

export function addHouse(p: Parts, house: Pick<House, 'kind' | 'paint'>, matrix: Matrix4): void {
  // The front looks along +z. The ground is at y = 0.
  const at = (x: number, y: number, z: number) => matrix.clone().multiply(place(x, y, z));
  const box = (colour: ModelColour, bw: number, bh: number, bd: number, x: number, y: number, z: number) =>
    p.add(new BoxGeometry(bw, bh, bd), colour, at(x, y, z));
  const paint = house.paint ?? 'plasterCream';
  const w = HOUSE.length, d = HOUSE.depth;
  const front = d / 2;
  box('lateriteDeep', w + 0.3, 1.2, d + 0.3, 0, -0.4, 0);
  box(paint, w, 2.8, d, 0, 1.6, 0);
  box('wood', 1.0, 2.0, 0.08, -0.6, 1.2, front);
  for (const x of [-2.4, 1.2, 2.6]) {
    box('signWhite', 1.0, 1.1, 0.06, x, 1.65, front);
    box('signBlack', 0.8, 0.9, 0.08, x, 1.65, front);
  }
  if (house.kind === 'tiled') {
    const sheet = new Sheet();
    const eave = 2.85, ridge = 4.55, half = w / 2 + 0.5, deep = d / 2 + 0.5;
    const roof = (k: number): { y: number; x: number; z: number } => ({
      y: eave + ((ridge - eave) * k) / 4,
      x: half - ((half - 2) * k) / 4,
      z: deep * (1 - k / 4),
    });
    for (let k = 0; k < 4; k++) {
      const a = roof(k), b = roof(k + 1);
      const colour = k % 2 ? 'roofTileDeep' : 'roofTile';
      for (const s of [1, -1]) {
        sheet.quad(colour, [-a.x, a.y, s * a.z], [a.x, a.y, s * a.z], [b.x, b.y, s * b.z], [-b.x, b.y, s * b.z], [0, 1, s]);
        sheet.quad(colour, [s * a.x, a.y, -a.z], [s * a.x, a.y, a.z], [s * b.x, b.y, b.z], [s * b.x, b.y, -b.z], [s, 1, 0]);
      }
    }
    sheet.quad('wood', [-half, eave, -deep], [half, eave, -deep], [half, eave, deep], [-half, eave, deep], [0, -1, 0]);
    // Veranda roof and its posts.
    const lip = front + VERANDA;
    sheet.quad('roofTile', [-half, 2.85, front + 0.3], [half, 2.85, front + 0.3], [half, 2.35, lip], [-half, 2.35, lip]);
    sheet.quad('wood', [-half, 2.84, front + 0.3], [half, 2.84, front + 0.3], [half, 2.34, lip], [-half, 2.34, lip], [0, -1, 0]);
    sheet.addTo(p, matrix);
    for (const x of [-3.2, -1.6, 0.4, 3.2]) box('wood', 0.14, 2.2, 0.14, x, 1.25, lip - 0.2);
    box('concrete', w, 0.5, 1.5, 0, 0, front + 0.75);
  } else {
    box('concrete', w + 0.4, 0.2, d + 0.4, 0, 3.1, 0);
    for (const s of [1, -1]) {
      box(paint, w + 0.4, 0.55, 0.15, 0, 3.45, s * (d / 2 + 0.12));
      box(paint, 0.15, 0.55, d + 0.4, s * (w / 2 + 0.12), 3.45, 0);
    }
    box('concrete', w + 0.2, 0.12, 0.8, 0, 2.45, front + 0.4);
    p.add(new CylinderGeometry(0.55, 0.55, 1.0, 8), 'signBlack', at(-2.2, 3.95, -1.2));
    box('concrete', w, 0.3, 1.0, 0, 0, front + 0.5);
  }
  // Compound wall with a gap for the gate.
  const wall = front + HOUSE.yard;
  for (const [x, length] of [[-2.9, 3.0], [1.9, 5.0]]) {
    box('laterite', length, 1.3, 0.25, x, 0.2, wall);
    box('lateriteCap', length, 0.12, 0.34, x, 0.91, wall);
  }
}

// ------------------------------------------------------------------ one length of road

const point: LanePoint = { x: 0, z: 0, heading: 0 };
const within = (list: Stretch[] | undefined, s: number, sign: number, out = Infinity) =>
  !!list?.some((c) => signOf(c.side) === sign && s > c.from && s < c.to && out >= (c.beyond ?? -Infinity));

/** The offset from the firm edge below which something of this height must not stand. */
function closest(road: Road, options: SceneryOptions, s: number, sign: number, tall: boolean): number {
  let out = tall ? 3.2 : 0.55;
  let bend = false;
  for (const blocker of options.blockers ?? []) {
    if (sideSign(road, blocker.side, blocker.from, blocker.to) !== sign) continue;
    // Behind the bank or wall, or nowhere near its face.
    if (s > blocker.from - 2 && s < blocker.to + 2) out = Math.max(out, blocker.back + 2.2);
  }
  if (!tall) return out;
  for (let d = -30; d <= 30 && !bend; d += 5) {
    const at = Math.max(0, Math.min(pieceLength(road), s + d));
    bend = sample(road, road.curvature, distanceAt(road, at)) * sign > 0.008;
  }
  const covered = options.blockers?.some(
    (b) => sideSign(road, b.side, b.from, b.to) === sign && s > b.from && s < b.to,
  );
  return bend && !covered ? Math.max(out, BEND_CLEAR) : out;
}

/** True if a thing may stand at `s`, `out` metres past the firm edge. */
function free(road: Road, options: SceneryOptions, x: number, z: number, height: number, radius: number): boolean {
  const near = nearest(road, x, z);
  const t = lanePoint(road, near.s, 0, false, point);
  const sign = (x - t.x) * Math.cos(t.heading) + (z - t.z) * Math.sin(t.heading) < 0 ? -1 : 1;
  if (near.beyond < closest(road, options, near.s, sign, height > LOW) - 0.05) return false;
  if (within(options.clear, near.s, sign, near.beyond)) return false;
  // Nothing grows out of a yard.
  const { made } = options;
  if (made && sign < 0 && near.s > made.from && near.s < made.to && near.beyond < 24) return false;
  return !options.houses?.some((house) => {
    if (signOf(house.side) !== sign) return false;
    const back = house.back ?? 3;
    return Math.abs(near.s - house.s) < HOUSE.length / 2 + radius && near.beyond > back - radius && near.beyond < back + HOUSE.yard + HOUSE.depth + radius;
  });
}

function behindBay(road: Road, bay: number, x: number, z: number): boolean {
  const near = nearest(road, x, z);
  const at = lanePoint(road, near.s, 0, false, point);
  return Math.abs(near.s - bay) < 6 && (x - at.x) * Math.cos(at.heading) + (z - at.z) * Math.sin(at.heading) < 0;
}

function onGround(road: Road, x: number, z: number): number {
  const near = nearest(road, x, z);
  return near.beyond < VERGE ? near.y : near.y + 0.02;
}

function plants(road: Road, from: number, to: number, options: SceneryOptions): Map<Kind, Matrix4[]> {
  const found = new Map<Kind, Matrix4[]>();
  const put = (kind: Kind, x: number, z: number, turn: number, size: number) => {
    // Left out here and not in `free`, so that every other plant stays where it was.
    if (options.bay !== undefined && behindBay(road, options.bay, x, z)) return;
    let list = found.get(kind);
    if (!list) found.set(kind, (list = []));
    list.push(place(x, onGround(road, x, z), z, 0, turn, 0).scale(new Vector3(size, size, size)));
  };
  const holder: RngHolder = { rng: 0 };
  seedRng(holder, Math.floor(hash(options.seed, Math.round(from)) * 4294967296));
  const random = () => nextRandom(holder);
  const share = (to - from) / 100;

  /** `count` per 100 m, in groups of `group`, between `near` and `far` past the firm edge. */
  const scatter = (kind: Kind, count: number, near: number, far: number, height: number, radius: number, group = 1) => {
    let placed = 0;
    const wanted = Math.round(count * share);
    for (let tries = 0; placed < wanted && tries < wanted * 8; tries++) {
      const s = from + random() * (to - from);
      const sign = random() < 0.5 ? -1 : 1;
      const lowest = Math.max(near, closest(road, options, s, sign, height > LOW));
      const out = lowest + random() * Math.max(0, far - near);
      const centre = lanePoint(road, s, sign * (firmEdge(road, s, sign) + out), false, point);
      const cx = centre.x, cz = centre.z;
      for (let k = 0; k < group && placed < wanted; k++) {
        const x = cx + (group > 1 ? (random() - 0.5) * 3 : 0);
        const z = cz + (group > 1 ? (random() - 0.5) * 3 : 0);
        if (!free(road, options, x, z, height, radius)) continue;
        put(kind, x, z, random() * Math.PI * 2, 0.85 + random() * 0.25);
        placed++;
      }
    }
  };

  for (const patch of options.rubber ?? []) {
    const sign = signOf(patch.side);
    for (let s = Math.ceil(Math.max(from, patch.from) / 4) * 4; s < Math.min(to, patch.to); s += 4) {
      for (let row = 0; row < 3; row++) {
        const out = Math.max(3.5, closest(road, options, s, sign, true)) + row * 3.4;
        const { x, z } = lanePoint(road, s, sign * (firmEdge(road, s, sign) + out), false, point);
        if (free(road, options, x, z, 6, 1)) put('rubber', x, z, random() * 6, 0.9 + random() * 0.15);
      }
    }
  }
  scatter('coconutA', 7, 3.2, 14, 7, 1.5);
  scatter('coconutB', 6, 4, 20, 6, 1.5);
  scatter('areca', 10, 3.2, 12, 6, 0.8, 3);
  scatter('banana', 6, 3.2, 8, 2.5, 1.2, 2);
  scatter('grove', 22, 13, 30, 5, 3);
  scatter('bushA', 14, 1.6, 8, LOW, 0.5);
  scatter('bushB', 10, 2.6, 14, LOW, 0.5);
  scatter('tuft', 45, 0.5, VERGE - 0.5, 0.3, 0.2);

  // Growth on top of a bank. It stands inside the outline and above its top,
  // so it hides nothing that the face below does not already hide.
  for (const blocker of options.blockers ?? []) {
    if (blocker.type !== 'bank') continue;
    for (const outline of blockerOutlines(road, blocker)) {
      const front = outline.points[1];
      const back = outline.points[outline.points.length - 2];
      const x = (front.x + back.x) / 2, z = (front.z + back.z) / 2;
      const near = nearest(road, x, z);
      if (near.s < from || near.s >= to) continue;
      const size = 1.1 + random() * 0.5;
      let list = found.get('bushA');
      if (!list) found.set('bushA', (list = []));
      list.push(place(x, outline.top - 0.1, z, 0, random() * 6, 0).scale(new Vector3(size, size, size)));
    }
  }
  return found;
}

/** The electric line: poles every 30 m, with three sagging wires to the next one. */
function electricLine(sheet: Sheet, road: Road, from: number, to: number, options: SceneryOptions, list: Matrix4[]): void {
  if (!options.poles) return;
  const sign = signOf(options.poles);
  const length = pieceLength(road);
  const stand = (s: number) => {
    const { x, z, heading } = lanePoint(road, s, sign * (firmEdge(road, s, sign) + POLE_OUT), false, point);
    return { x, z, heading, y: onGround(road, x, z) };
  };
  for (let s = Math.ceil((from - 8) / POLE_SPACING) * POLE_SPACING + 8; s < to; s += POLE_SPACING) {
    if (s < 0 || s > length || within(options.clear, s, sign)) continue;
    const a = stand(s);
    list.push(place(a.x, a.y, a.z, 0, -a.heading, 0));
    const next = s + POLE_SPACING;
    if (next > length || within(options.clear, next, sign)) continue;
    const b = stand(next);
    for (const [offset, height] of [[-0.45, POLE_HEIGHT], [0.45, POLE_HEIGHT], [0.45, POLE_HEIGHT - 1]]) {
      const at = (u: number): Vertex => [
        a.x + (b.x - a.x) * u + offset * (Math.cos(a.heading) * (1 - u) + Math.cos(b.heading) * u),
        a.y + (b.y - a.y) * u + height - 0.35 * 4 * u * (1 - u),
        a.z + (b.z - a.z) * u + offset * (Math.sin(a.heading) * (1 - u) + Math.sin(b.heading) * u),
      ];
      for (let k = 0; k < 4; k++) {
        const p = at(k / 4), q = at((k + 1) / 4);
        for (const side of [1, -1]) {
          sheet.quad('wire', p, q, [q[0], q[1] + 0.025, q[2]], [p[0], p[1] + 0.025, p[2]], [side * Math.cos(a.heading), 0, side * Math.sin(a.heading)]);
        }
      }
    }
  }
}

/** Where the warning of a hill stands: a little before the first graded stretch, in the direction of travel. */
function slopeSign(road: Road, rev: boolean): { s: number; kind: 'hillUp' | 'hillDown' } | null {
  const length = pieceLength(road);
  for (let way = 0; way < length; way += 2) {
    const s = rev ? length - way : way;
    if (steep(road, s) < 0.5) continue;
    const up = gradeAt(road, s) > 0 !== rev;
    return { s: Math.max(2, Math.min(length - 2, rev ? s + 12 : s - 12)), kind: up ? 'hillUp' : 'hillDown' };
  }
  return null;
}

/** Most triangles of one length of road. */
const TRIANGLES = 12_000;

/** Where houses fill the length: the grass tufts go first, then one grove in three, again until it fits. */
function thin(still: number, found: Map<Kind, Matrix4[]>): void {
  const total = () =>
    [...found].reduce((sum, [kind, list]) => sum + list.length * (kindGeometry(kind).index!.count / 3 + shadeTriangles(kind)), still);
  if (total() > TRIANGLES) found.delete('tuft');
  while (total() > TRIANGLES && found.get('grove')?.length) found.set('grove', found.get('grove')!.filter((_, i) => i % 3 !== 2));
}

/**
 * The scenery for `from <= s < to` of a piece, about 100 m. Static meshes; add
 * the group to the scene, and hand it to `disposeScenery` when it is left.
 */
export function buildScenery(road: Road, from: number, to: number, options: SceneryOptions): Group {
  const parts = new Parts();
  const taken = (s: number, sign: number) =>
    within(options.clear, s, sign) || !!options.blockers?.some((b) => sideSign(road, b.side, b.from, b.to) === sign && s > b.from - 2 && s < b.to + 2);
  buildGround(parts, road, from, to, options.blockers, options.made, options.joined, taken);

  for (const prop of options.props ?? []) {
    const kind = SIGN_KINDS.find((k): k is SignKind => prop.type === `sign.${k}`);
    if (!kind || prop.s < from || prop.s >= to) continue;
    const sign = sideSign(road, prop.side, prop.s, prop.s);
    const { x, z, heading } = lanePoint(road, prop.s, sign * (firmEdge(road, prop.s, sign) + 0.8), false, point);
    const turn = options.rev ? Math.PI - heading : -heading;
    addSign(parts, kind, place(x, onGround(road, x, z), z, 0, turn, 0));
  }

  const slope = slopeSign(road, !!options.rev);
  if (slope && slope.s >= from && slope.s < to) {
    const sign = options.rev ? 1 : -1;
    const { x, z, heading } = lanePoint(road, slope.s, sign * (firmEdge(road, slope.s, sign) + 0.8), false, point);
    const board = place(x, onGround(road, x, z), z, 0, options.rev ? Math.PI - heading : -heading, 0);
    // On a mountain road the board is read from a bus's height and distance.
    addSign(parts, slope.kind, HILL[road.id] ? board.scale(new Vector3(1.6, 1.6, 1.6)) : board);
  }

  for (const house of options.houses ?? []) {
    if (house.s < from || house.s >= to) continue;
    const sign = signOf(house.side);
    const out = firmEdge(road, house.s, sign) + (house.back ?? 3) + HOUSE.yard + HOUSE.depth / 2;
    const { x, z, heading } = lanePoint(road, house.s, sign * out, false, point);
    const stands = place(x, onGround(road, x, z), z, 0, -heading - (sign * Math.PI) / 2, 0);
    addHouse(parts, house, stands);
    addHouseShade(parts, road, stands, HOUSE.length / 2, HOUSE.depth / 2, HOUSE.depth / 2 + VERANDA);
  }

  const sheet = new Sheet();
  const poles: Matrix4[] = [];
  electricLine(sheet, road, from, to, options, poles);
  sheet.addTo(parts);
  const found = plants(road, from, to, options);
  if (poles.length) found.set('pole', poles);
  thin(parts.triangles, found);
  for (const [kind, list] of found) addShade(parts, road, kind, list);

  const group = new Group();
  group.name = `scenery ${from}-${to}`;
  const still: Mesh[] = [parts.mesh('static')];
  for (const [kind, list] of found) {
    const mesh = new InstancedMesh(kindGeometry(kind), leafMaterial, list.length);
    mesh.name = kind;
    list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.computeBoundingSphere();
    still.push(mesh);
  }
  for (const mesh of still) {
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }
  return group;
}

/** Frees what belongs to this length of road. The shared plant shapes stay. */
export function disposeScenery(group: Group): void {
  for (const mesh of group.children as Mesh[]) {
    if (mesh instanceof InstancedMesh) mesh.dispose();
    else mesh.geometry.dispose();
  }
  group.removeFromParent();
}
