/**
 * What makes a town street: small shops with awnings, a tea stall, a bus stop, a
 * hoarding with only a picture, potted plants, and wires and bunting over the
 * road. No names, no brands. It shares one mesh with the road paint.
 */
import { blockerOutlines } from '../../sim/road/surface.ts';
import type { Blocker, Road } from '../../sim/types.ts';
import { type ModelColour, Parts, place } from '../kit.ts';
import { buildBusStop } from '../landmarks/busStop.ts';
import { facingRoad, type Side, spot } from '../landmarks/place.ts';
import { buildTeaStall } from '../landmarks/teaStall.ts';
import { addSign, type SignKind } from '../road/signs.ts';
import { Sheet, type Vertex } from '../road/terrain.ts';

export type Street = { piece: string; s: number } & (
  | {
      kind: 'shop' | 'teaStall' | 'busStop' | 'hoarding' | 'pots';
      side: Side;
      /** Metres from the firm edge to the front. */
      back?: number;
      /** Which paint and goods. */
      look?: number;
    }
  | { kind: 'bunting' | 'wires' }
  /** A road sign at the edge. `rev` if it is for a driver who goes towards smaller `s`. */
  | { kind: 'sign'; side: Side; sign: SignKind; rev?: boolean }
);

/** Half the length each one takes along the road, metres; plants and poles keep off it. */
export const FOOTPRINT: Record<Exclude<Street['kind'], 'bunting' | 'wires'>, number> = {
  shop: 3, teaStall: 3.8, busStop: 4, hoarding: 2.8, pots: 1.8, sign: 2,
};

interface Look {
  wall: ModelColour;
  awning: [ModelColour, ModelColour];
  goods: ModelColour[];
}

const LOOKS: Look[] = [
  { wall: 'plasterCream', awning: ['red', 'white'], goods: ['hen', 'straw', 'brown'] },
  { wall: 'plasterBlue', awning: ['blue', 'cream'], goods: ['red', 'leaf', 'shirtPink'] },
  { wall: 'plasterPink', awning: ['green', 'white'], goods: ['shirtSky', 'plum', 'cream'] },
  { wall: 'plasterGreen', awning: ['plum', 'cream'], goods: ['nut', 'red', 'straw'] },
];

/** An open-fronted shop 4.6 m wide; the front of its counter is at z = 0. */
function shop(p: Parts, look: number): void {
  const { wall, awning, goods } = LOOKS[look % LOOKS.length]!;
  p.box('lateriteDeep', 4.9, 0.4, 3.3, 0, 0, -1.6);
  p.box(wall, 4.6, 2.9, 0.2, 0, 1.6, -3.0);
  for (const x of [-2.2, 2.2]) p.box(wall, 0.2, 2.9, 3, x, 1.6, -1.5);
  p.box('interior', 4.2, 2.2, 0.06, 0, 1.3, -2.85);
  for (const y of [1.45, 2.05]) {
    p.box('wood', 4.1, 0.06, 0.3, 0, y, -2.65);
    for (let i = 0; i < 8; i++) p.box(goods[(i + (y > 2 ? 1 : 0)) % goods.length]!, 0.3, 0.3, 0.2, -1.75 + i * 0.5, y + 0.18, -2.65);
  }
  p.box('wood', 3.2, 0.95, 0.5, -0.4, 0.65, -0.3);
  p.box('concrete', 3.35, 0.08, 0.65, -0.4, 1.16, -0.3);
  for (let i = 0; i < 5; i++) p.post(goods[i % goods.length]!, 0.15, 0.15, 0.3, -1.6 + i * 0.55, 1.35, -0.25, 7);
  for (let i = 0; i < 3; i++) p.ball(goods[(i + 2) % goods.length]!, 0.2, 1.75, 0.35 + i * 0.3, -0.1, [1.3, 0.8, 1]);
  p.box(wall, 4.6, 0.6, 0.2, 0, 3.0, -0.3);
  p.box(awning[0], 4.0, 0.32, 0.06, 0, 3.0, -0.17);
  p.box('concrete', 4.9, 0.18, 3.4, 0, 3.4, -1.6);
  const sheet = new Sheet();
  for (let i = 0; i < 10; i++) {
    const a = -2.45 + i * 0.49;
    const b = a + 0.49;
    const colour = awning[i % 2]!;
    for (const up of [1, -1]) sheet.quad(colour, [a, 2.68, -0.2], [b, 2.68, -0.2], [b, 2.25, 0.75], [a, 2.25, 0.75], [0, up, 0]);
    sheet.tri(colour, [a, 2.25, 0.75], [b, 2.25, 0.75], [(a + b) / 2, 2.02, 0.77], [0, 0, 1]);
  }
  sheet.addTo(p);
}

/** The front of one shop, or of a house, to lie on the face of a building. It looks along +z. */
function front(p: Parts, look: number, width: number): void {
  const { awning, goods } = LOOKS[look % LOOKS.length]!;
  const wide = width - 0.8;
  if (look % 3 === 2) {
    p.box('wood', 1.1, 2.1, 0.06, 0, 1.05, 0);
    for (const x of [-wide / 3, wide / 3]) {
      p.box('signWhite', 1.3, 1.1, 0.04, x, 1.6, 0);
      p.box('interior', 1.1, 0.9, 0.06, x, 1.6, 0);
    }
    return;
  }
  // What lies flat on the wall is one face, not a box: a whole street of fronts is one mesh that is always drawn.
  const sheet = new Sheet();
  const flat = (colour: ModelColour, w: number, h: number, x: number, y: number, z: number): void =>
    sheet.quad(colour, [x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], [0, 0, 1]);
  flat('interior', wide, 2.2, 0, 1.15, 0.02);
  for (let i = 0; i < 8; i++) flat(goods[i % goods.length]!, 0.35, 0.35, (i / 7 - 0.5) * (wide - 0.6), i % 2 ? 1.55 : 1.9, 0.06);
  p.box('wood', wide * 0.7, 0.9, 0.3, -wide * 0.1, 0.45, 0.16);
  flat(awning[0], wide, 0.35, 0, 3.05, 0.05);
  const stripe = (wide + 0.3) / 8;
  for (let i = 0; i < 8; i++) {
    const a = -(wide + 0.3) / 2 + i * stripe;
    const b = a + stripe;
    sheet.quad(awning[i % 2]!, [a, 2.75, 0.02], [b, 2.75, 0.02], [b, 2.35, 0.8], [a, 2.35, 0.8], [0, 1, 0]);
  }
  sheet.addTo(p);
}

/** A front on the road face of every building, so that they are not bare walls. */
export function addFronts(parts: Parts, roads: Road[], blockers: Blocker[]): void {
  blockers.forEach((blocker, n) => {
    const road = roads.find((r) => r.id === blocker.piece);
    if (!road || blocker.type !== 'building') return;
    const outlines = blockerOutlines(road, blocker);
    const { points, bottom } = outlines[0]!;
    const last = outlines.at(-1)!.points;
    const [a, b, back] = [points[0]!, last[last.length / 2 - 1]!, points.at(-1)!];
    // Square to the face, looking away from the back of the building.
    let [nx, nz] = [a.z - b.z, b.x - a.x];
    if (nx * (a.x - back.x) + nz * (a.z - back.z) < 0) [nx, nz] = [-nx, -nz];
    const length = Math.hypot(nx, nz);
    [nx, nz] = [nx / length, nz / length];
    const own = new Parts();
    front(own, n, Math.min(length, 6));
    const built = own.mesh('front');
    parts.model(built.geometry, place((a.x + b.x) / 2 + nx * 0.05, bottom, (a.z + b.z) / 2 + nz * 0.05, 0, Math.atan2(nx, nz), 0));
    built.geometry.dispose();
  });
}

/** A board on two legs with a painted hill scene and no words. */
function hoarding(p: Parts): void {
  for (const x of [-1.5, 1.5]) p.box('concreteDeep', 0.14, 3.2, 0.14, x, 1.6, -0.1);
  p.box('signWhite', 4.4, 2.3, 0.12, 0, 3.8, 0);
  p.box('shirtSky', 4.15, 2.05, 0.04, 0, 3.8, 0.08);
  p.box('leafDeep', 4.15, 0.5, 0.04, 0, 3.02, 0.1);
  const sheet = new Sheet();
  sheet.tri('leaf', [-2.07, 3.25, 0.13], [0.3, 3.25, 0.13], [-0.9, 4.35, 0.13], [0, 0, 1]);
  sheet.tri('green', [-0.5, 3.25, 0.14], [2.07, 3.25, 0.14], [0.8, 4.1, 0.14], [0, 0, 1]);
  sheet.addTo(p);
  p.ball('white', 0.3, 1.35, 4.35, 0.08, [1, 1, 0.15]);
}

function pots(p: Parts, look: number): void {
  for (let i = 0; i < 6; i++) {
    const x = -1.45 + i * 0.58;
    const big = (i + look) % 3 === 0 ? 1.35 : 1;
    p.post('roofTile', 0.17 * big, 0.11 * big, 0.3 * big, x, 0.15 * big, 0, 7);
    p.ball(i % 2 ? 'leaf' : 'leafLight', 0.2 * big, x, 0.42 * big, 0);
    if ((i + look) % 2) for (const d of [-0.1, 0.1]) p.ball(i % 4 < 2 ? 'red' : 'shirtPink', 0.06, x + d, 0.55 * big, 0.1);
  }
}

/** Of the poles for wires and bunting. Above the outside camera of a car (6.6 m), or the flags hang across the own car. */
const HEIGHT = 7.8;
/** The lowest wire hangs 1 m below the top of its poles, and seen from close by it is a black band. */
const WIRES_UP = 1.8;
const FLAGS: ModelColour[] = ['red', 'white', 'green', 'blue', 'shirtPink', 'plum'];

/** Two poles, and between them over the road either sagging wires or a string of flags. */
function across(p: Parts, road: Road, s: number, flags: boolean): void {
  const ends = (['left', 'right'] as const).map((side) => spot(road, s, side, 1.3));
  const [a, b] = [ends[0]!, ends[1]!];
  const top = flags ? HEIGHT : HEIGHT + WIRES_UP;
  for (const end of ends) p.box('wood', 0.16, top + 0.1, 0.16, end.x, end.y + top / 2, end.z);
  const at = (u: number, drop: number): Vertex => [
    a.x + (b.x - a.x) * u,
    a.y + (b.y - a.y) * u + top - drop - (flags ? 0.55 : 0.3) * 4 * u * (1 - u),
    a.z + (b.z - a.z) * u,
  ];
  const sheet = new Sheet();
  const [fx, fz] = [Math.sin(a.heading), -Math.cos(a.heading)];
  const both: Vertex[] = [[fx, 0, fz], [-fx, 0, -fz]];
  for (const drop of flags ? [0] : [0, 0.3, 0.75]) {
    for (let k = 0; k < 8; k++) {
      const [q, r] = [at(k / 8, drop), at((k + 1) / 8, drop)];
      for (const face of both) sheet.quad('wire', q, r, [r[0], r[1] + 0.03, r[2]], [q[0], q[1] + 0.03, q[2]], face);
    }
  }
  if (flags) {
    for (let i = 0; i < 18; i++) {
      const [q, r, tip] = [at((i + 0.15) / 18, 0), at((i + 0.85) / 18, 0), at((i + 0.5) / 18, 0.4)];
      for (const face of both) sheet.tri(FLAGS[i % FLAGS.length]!, q, r, tip, face);
    }
  }
  sheet.addTo(p);
}

/** Adds everything that stands beside or over these roads. */
export function addStreet(parts: Parts, roads: Road[], items: Street[]): void {
  for (const item of items) {
    const road = roads.find((r) => r.id === item.piece);
    if (!road) continue;
    if (!('side' in item)) {
      across(parts, road, item.s, item.kind === 'bunting');
      continue;
    }
    if (item.kind === 'sign') {
      const at = spot(road, item.s, item.side, 0.8);
      addSign(parts, item.sign, place(at.x, at.y, at.z, 0, (item.rev ? Math.PI : 0) - at.heading, 0));
      continue;
    }
    const own = new Parts();
    const look = item.look ?? 0;
    if (item.kind === 'shop') shop(own, look);
    else if (item.kind === 'teaStall') buildTeaStall(own);
    else if (item.kind === 'busStop') buildBusStop(own);
    else if (item.kind === 'hoarding') hoarding(own);
    else pots(own, look);
    const built = own.mesh(item.kind);
    parts.model(built.geometry, facingRoad(road, item.s, item.side, item.back ?? 2));
    built.geometry.dispose();
  }
}
