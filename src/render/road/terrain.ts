/**
 * Ground, red soil edges, banks and laterite walls of one length of road.
 * The bank and wall faces come from `blockerOutlines`, so the picture hides
 * exactly what the sight test says is hidden.
 */
import { BufferAttribute, BufferGeometry, Color, type Matrix4 } from 'three';
import { distanceAt, findStation, lanePoint, pieceLength, sample, type LaneStation, type LanePoint } from '../../sim/road/lane.ts';
import { blockerOutlines, heightAt } from '../../sim/road/surface.ts';
import type { Blocker, Road } from '../../sim/types.ts';
import type { ModelColour, Parts } from '../kit.ts';
import { DAYLIGHT, GRASS, MODEL_COLOURS } from '../palette.ts';
import { beside, dropAt, HILL, riseAt, steep } from './slope.ts';

export type Vertex = [x: number, y: number, z: number];

/** Width of the drawn strip beside the firm edge of the road. */
export const VERGE = 2.2;
/** How far from the road the ground is drawn. */
const REACH = 36;
const CELL = 5;
/** Ground this near a joined road gives way to it. */
const CLEAR = 12;
const ROW = 2;

/** Hand-made faces, one list per colour, handed to `Parts` in one go. */
export class Sheet {
  private readonly tint: (x: number, z: number) => Color;

  constructor(tint: (x: number, z: number) => Color = grassAt) {
    this.tint = tint;
  }


  private readonly faces = new Map<ModelColour, number[]>();

  /** A triangle seen from the side that `facing` points to. */
  tri(colour: ModelColour, a: Vertex, b: Vertex, c: Vertex, facing: Vertex = [0, 1, 0]): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const dot = (uy * vz - uz * vy) * facing[0] + (uz * vx - ux * vz) * facing[1] + (ux * vy - uy * vx) * facing[2];
    let list = this.faces.get(colour);
    if (!list) this.faces.set(colour, (list = []));
    if (dot < 0) list.push(...a, ...c, ...b);
    else list.push(...a, ...b, ...c);
  }

  /** Corners in order round the face. */
  quad(colour: ModelColour, a: Vertex, b: Vertex, c: Vertex, d: Vertex, facing: Vertex = [0, 1, 0]): void {
    this.tri(colour, a, b, c, facing);
    this.tri(colour, a, c, d, facing);
  }

  addTo(parts: Parts, matrix?: Matrix4): void {
    for (const [colour, list] of this.faces) {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(list), 3));
      g.computeVertexNormals();
      parts.add(g, colour, matrix, colour === 'grass' ? this.tint : undefined);
    }
    this.faces.clear();
  }
}

/** A fixed number in [0, 1) for two whole numbers. */
export function hash(a: number, b: number): number {
  let x = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  return ((x ^ (x >>> 13)) >>> 0) / 4294967296;
}

/** Width of one soft patch of grass, metres. */
const PATCH = 9;
const light = new Color(GRASS.light);
const mid = new Color(GRASS.mid);
const deep = new Color(GRASS.deep);
const patch = new Color();

const ease = (v: number): number => v * v * (3 - 2 * v);

/** The ground turns into the plain floor's colour between these distances from the road, so its edge never shows. */
const FADE = { from: 18, to: 31 };
const floor = new Color(MODEL_COLOURS.grass);
const haze = new Color(DAYLIGHT.sky);
/** Ground this far under a mountain road is as hazy as it gets, metres, and how hazy that is. */
const HAZE = { deep: 14, share: 0.65 };

/** 0 by the road, 1 where the ground has become the floor. */
export const farness = (distance: number): number => ease(Math.max(0, Math.min(1, (distance - FADE.from) / (FADE.to - FADE.from))));

/** The colour of the ground `far` of the way out. The answer is reused. */
export const groundAt = (x: number, z: number, far: number): Color => grassAt(x, z).lerp(floor, far);

/** The colour of the grass at a place: slow, soft patches of light and deep. The answer is reused. */
export function grassAt(x: number, z: number): Color {
  const i = Math.floor(x / PATCH), k = Math.floor(z / PATCH);
  const u = ease(x / PATCH - i), v = ease(z / PATCH - k);
  const near = hash(i, k) * (1 - u) + hash(i + 1, k) * u;
  const far = hash(i, k + 1) * (1 - u) + hash(i + 1, k + 1) * u;
  const share = near * (1 - v) + far * v;
  return share < 0.5 ? patch.lerpColors(deep, mid, share * 2) : patch.lerpColors(mid, light, share * 2 - 1);
}

export function firmEdge(road: Road, s: number, sign: number): number {
  const u = distanceAt(road, s);
  const paved = sample(road, sign > 0 ? road.right : road.left, u);
  const shoulder = sign > 0 ? road.shoulderRight : road.shoulderLeft;
  return paved + (shoulder ? sample(road, shoulder, u) : 0);
}

const station: LaneStation = { s: 0, t: 0, index: 0 };
const point: LanePoint = { x: 0, z: 0, heading: 0 };

export interface Nearest {
  s: number;
  /** Metres beyond the firm edge. Negative on the road. */
  beyond: number;
  /** Straight distance to the centre line, also past the ends of the piece. */
  distance: number;
  /** Ground height there. */
  y: number;
  left: boolean;
}

/** A length of made ground left of the road, such as a yard. */
export interface Made {
  from: number;
  to: number;
}

/** How far the ground sinks under made ground, which falls with its distance from the road. */
const SUNK = 1;

export function nearest(road: Road, x: number, z: number): Nearest {
  const { s, t } = findStation(road, x, z, false, -1, station);
  lanePoint(road, s, 0, false, point);
  const distance = Math.hypot(x - point.x, z - point.z);
  const sign = t < 0 ? -1 : 1;
  const edge = firmEdge(road, s, sign);
  const beyond = Math.abs(t) - edge;
  const edgeY = heightAt(road, s, sign * edge);
  const y = beyond < VERGE ? edgeY - 0.12 * Math.max(0, beyond / VERGE) : edgeY - 0.12 + (sign > 0 ? -dropAt(road, s, beyond) : riseAt(road, s, beyond));
  return { s, beyond, distance, y, left: sign < 0 };
}

/** The verge: red soil at the edge of the road, then grass. */
function verge(sheet: Sheet, road: Road, from: number, to: number, made?: Made): void {
  const rows = Math.ceil((to - from) / ROW);
  const bands = [0, 0.45, 1.2, VERGE];
  for (const sign of [-1, 1]) {
    const row = (s: number): Vertex[] => {
      const edge = firmEdge(road, s, sign);
      const y = heightAt(road, s, sign * edge);
      return bands.map((out) => {
        const { x, z } = lanePoint(road, s, sign * (edge + out), false, point);
        const under = sign < 0 && out > 0 && made && s > made.from && s < made.to ? SUNK : 0;
        return [x, y - 0.005 - (0.115 * out) / VERGE - under, z];
      });
    };
    let last = row(from);
    for (let i = 1; i <= rows; i++) {
      const next = row(from + ((to - from) * i) / rows);
      for (let k = 0; k < bands.length - 1; k++) {
        sheet.quad(k === 0 ? 'soil' : 'grass', last[k], next[k], next[k + 1], last[k + 1]);
      }
      last = next;
    }
  }
}

/** A square grid of ground. Each cell belongs to the length of road nearest to it. */
function field(parts: Parts, road: Road, from: number, to: number, made?: Made, joined: Road[] = []): void {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let s = from; s <= to + 1; s += 5) {
    const { x, z } = lanePoint(road, Math.min(s, to), 0, false, point);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const heights = new Map<string, Vertex>();
  /** How far out each corner is, by `x,z`. */
  const far = new Map<string, number>();
  /** How far down a mountain road's valley each corner is, 0 to 1, by `x,z`. */
  const sunk = new Map<string, number>();
  const hill = !!HILL[road.id];
  const corner = (i: number, k: number): Vertex => {
    const key = `${i},${k}`;
    let v = heights.get(key);
    if (!v) {
      const x = i * CELL;
      const z = k * CELL;
      const near = nearest(road, x, z);
      // Under the road and the verge the ground sits low, out of their way.
      let distance = near.distance;
      for (const other of joined) distance = Math.min(distance, nearest(other, x, z).distance);
      const out = farness(distance);
      far.set(`${x},${z}`, out);
      const rise = near.beyond > 8 ? hash(i, k) * Math.min(0.7, (near.beyond - 8) / 14) * (1 - out) : 0;
      const under = made && near.left && near.s > made.from && near.s < made.to && near.beyond < 24;
      let y = under ? near.y - SUNK : near.beyond < VERGE ? near.y - 0.3 : near.y + rise;
      // Ground past the end of this piece stays under the road that carries on.
      for (const other of joined) {
        const next = nearest(other, x, z);
        if (next.distance < CLEAR) y = Math.min(y, next.beyond < VERGE ? next.y - 0.3 : next.y);
      }
      if (hill && !near.left) sunk.set(`${x},${z}`, Math.max(0, Math.min(1, (near.y - y) / HAZE.deep)));
      v = [x, y, z];
      heights.set(key, v);
    }
    return v;
  };
  const ground = new Sheet((x, z) => groundAt(x, z, far.get(`${x},${z}`) ?? 0).lerp(haze, HAZE.share * (sunk.get(`${x},${z}`) ?? 0)));
  const end = to >= pieceLength(road) - 0.01 ? to + 0.01 : to;
  for (let i = Math.floor((minX - REACH) / CELL); i * CELL < maxX + REACH; i++) {
    for (let k = Math.floor((minZ - REACH) / CELL); k * CELL < maxZ + REACH; k++) {
      const near = nearest(road, (i + 0.5) * CELL, (k + 0.5) * CELL);
      if (near.distance > REACH || near.s < from || near.s >= end) continue;
      const a = corner(i, k), b = corner(i + 1, k), c = corner(i + 1, k + 1), d = corner(i, k + 1);
      // The foot of a hillside is cut red earth: green on green, a slope reads as flat ground.
      const cut = !hill && near.left && near.beyond > 5 && near.distance < 13 && steep(road, near.s) > 0.5;
      const colour = cut ? 'laterite' : 'grass';
      ground.tri(colour, a, b, c);
      ground.tri(colour, a, c, d);
    }
  }
  ground.addTo(parts);
}

/** Length of one kerb stone and of one level step of the wall, metres. */
const STONE = 1.5;
const STEP = 6;
/** The wall stands this far past the firm edge and this high over the middle of its step. */
const WALL = { out: VERGE + 0.2, high: 0.75, thick: 0.35 };

/** The striped kerb and the stepped wall of a graded road. `open` says where neither may stand. */
function gradeMarks(sheet: Sheet, road: Road, from: number, to: number, open: (s: number, sign: number) => boolean): void {
  const hill = HILL[road.id];
  for (const sign of [-1, 1]) {
    for (let s = Math.ceil(from / STONE) * STONE; s < to; s += STONE) {
      const end = Math.min(s + STONE, pieceLength(road));
      if (end <= s || steep(road, s) < 0.5 || open(s, sign)) continue;
      const corner = (at: number, out: number, up: number): Vertex => {
        const [x, y, z] = beside(road, at, sign * (firmEdge(road, at, sign) + out));
        return [x, y + up, z];
      };
      const colour = Math.round(s / STONE) % 2 ? 'signBlack' : 'signWhite';
      sheet.quad(colour, corner(s, 0, 0.16), corner(end, 0, 0.16), corner(end, 0.25, 0.16), corner(s, 0.25, 0.16));
      const inward = corner(s, -1, 0);
      const here = corner(s, 0, 0);
      sheet.quad(colour, corner(s, 0, -0.02), corner(end, 0, -0.02), corner(end, 0, 0.16), corner(s, 0, 0.16), [inward[0] - here[0], 0, inward[2] - here[2]]);
    }
  }
  // The wall keeps to the left of the centre line: its tops are level while the road climbs past them.
  // A mountain road has its cut bank there instead.
  for (let s = Math.ceil(from / STEP) * STEP; s < to; s += STEP) {
    const end = Math.min(s + STEP, pieceLength(road));
    if (hill || end - s < 1 || steep(road, (s + end) / 2) < 0.5 || open(s, -1) || open(end, -1)) continue;
    const at = (where: number, out: number): Vertex => beside(road, where, -(firmEdge(road, where, -1) + WALL.out + out));
    const a = at(s, 0), b = at(end, 0), c = at(end, WALL.thick), d = at(s, WALL.thick);
    const top = (a[1] + b[1]) / 2 + WALL.high;
    const foot = Math.min(a[1], b[1]) - 0.4;
    const on = (p: Vertex, y: number): Vertex => [p[0], y, p[2]];
    const toRoad: Vertex = [a[0] - d[0], 0, a[2] - d[2]];
    const rows = [foot, top - 0.62, top - 0.36, top - 0.1, top];
    const shades = ['laterite', 'lateriteLight', 'laterite', 'lateriteCap'] as const;
    for (let r = 0; r < shades.length; r++) {
      sheet.quad(shades[r]!, on(a, rows[r]!), on(b, rows[r]!), on(b, rows[r + 1]!), on(a, rows[r + 1]!), toRoad);
    }
    sheet.quad('lateriteCap', on(a, top), on(b, top), on(c, top), on(d, top));
    const along: Vertex = [b[0] - a[0], 0, b[2] - a[2]];
    sheet.quad('lateriteDeep', on(a, foot), on(d, foot), on(d, top), on(a, top), [-along[0], 0, -along[2]]);
    sheet.quad('lateriteDeep', on(b, foot), on(c, foot), on(c, top), on(b, top), along);
  }
}

/** Heights of the colour rows of a face, as shares of its height. */
const ROWS = [0, 0.3, 0.55, 0.8, 1];

/**
 * A laterite cutting (`bank`) or a block wall (`wall`). The face stands on the
 * outline's front line and ends exactly at its top.
 */
function face(sheet: Sheet, road: Road, blocker: Blocker, from: number, to: number): void {
  const outlines = blockerOutlines(road, blocker);
  const span = (blocker.to - blocker.from) / outlines.length;
  const shades = ['laterite', 'lateriteLight', 'lateriteDeep'] as const;
  const wall = blocker.type === 'wall';
  outlines.forEach((outline, i) => {
    const middle = blocker.from + span * (i + 0.5);
    if (middle < from || middle >= to) return;
    const { bottom, top, points } = outline;
    const half = points.length / 2;
    const front = points.slice(0, half);
    const back = points.slice(half).reverse();
    const toRoad: Vertex = [front[2].x - back[2].x, 0, front[2].z - back[2].z];
    const at = (p: { x: number; z: number }, y: number): Vertex => [p.x, y, p.z];
    const foot = bottom - 0.4;
    for (let c = 0; c < half - 1; c++) {
      for (let r = 0; r < ROWS.length - 1; r++) {
        const low = r === 0 ? foot : bottom + (top - bottom) * ROWS[r];
        const high = bottom + (top - bottom) * ROWS[r + 1];
        const lip = r === ROWS.length - 2;
        // A wall has courses of blocks; a cutting has upright spade marks.
        const shade = wall ? shades[(c + r * 2 + i) % 3] : shades[Math.floor(hash(i * 4 + c, r < 2 ? 0 : 1) * 3)];
        const colour = lip ? (wall ? 'lateriteCap' : hash(i, c) < 0.5 ? 'grassWet' : 'leafDeep') : shade;
        sheet.quad(colour, at(front[c], low), at(front[c + 1], low), at(front[c + 1], high), at(front[c], high), toRoad);
      }
      sheet.quad(wall ? 'lateriteCap' : 'grass', at(front[c], top), at(front[c + 1], top), at(back[c + 1], top), at(back[c], top));
      // Ground behind, falling away from the top.
      const fall = wall ? 0 : 2.5;
      const beyond = (k: number): Vertex => {
        const x = back[k].x + (back[k].x - front[k].x) * fall;
        const z = back[k].z + (back[k].z - front[k].z) * fall;
        return [x, wall ? foot : nearest(road, x, z).y - 0.2, z];
      };
      const away: Vertex = [-toRoad[0], wall ? 0 : 1, -toRoad[2]];
      sheet.quad(wall ? 'lateriteDeep' : 'grass', at(back[c], top), at(back[c + 1], top), beyond(c + 1), beyond(c), away);
    }
    const along: Vertex = [front[half - 1].x - front[0].x, 0, front[half - 1].z - front[0].z];
    const cap = (k: number, low: number, high: number, facing: Vertex) =>
      sheet.quad('lateriteDeep', at(front[k], low), at(back[k], low), at(back[k], high), at(front[k], high), facing);
    const against: Vertex = [-along[0], 0, -along[2]];
    if (i === 0) cap(0, foot, top, against);
    const next = outlines[i + 1];
    if (!next) cap(half - 1, foot, top, along);
    else cap(half - 1, Math.min(top, next.top), Math.max(top, next.top), top > next.top ? along : against);
  });
}

/** Ground, verge, banks and walls with `from <= s < to`, added to `parts`. */
export function buildGround(
  parts: Parts, road: Road, from: number, to: number, blockers: Blocker[] = [], made?: Made, joined?: Road[],
  open: (s: number, sign: number) => boolean = () => false,
): void {
  const sheet = new Sheet();
  field(parts, road, from, to, made, joined);
  verge(sheet, road, from, to, made);
  const shut = (s: number, sign: number): boolean => open(s, sign) || (sign < 0 && !!made && s > made.from && s < made.to);
  gradeMarks(sheet, road, from, to, shut);
  if (HILL[road.id]) mountain(parts, sheet, road, from, to, shut);
  for (const blocker of blockers) {
    if (blocker.type === 'bank' || blocker.type === 'wall') face(sheet, road, blocker, from, to);
  }
  sheet.addTo(parts);
}

/** A mountain road's cut bank stands this far past the left firm edge, and is this high and more. */
const BANK = { out: 1.4, high: 3.4, more: 2 };
/** Marker stones on the falling side, and the parapet that comes in at a narrow place. */
const MARKERS = { out: VERGE + 0.2, apart: 3, parapet: 0.35, high: 0.8 };

/** The cut bank, the marker stones or parapet, and treetops below the edge. */
function mountain(parts: Parts, sheet: Sheet, road: Road, from: number, to: number, open: (s: number, sign: number) => boolean): void {
  const narrow = (s: number): boolean => !!HILL[road.id]?.narrow.some(([a, b]) => s >= a && s < b);
  /** The corners of the bank's face at one place, from its foot outward. It tapers into an opening. */
  const profile = (s: number): Vertex[] => {
    const shut = open(s - STEP / 2, -1) || open(s + STEP / 2, -1);
    const high = shut ? 0.2 : BANK.high + BANK.more * hash(Math.round(s / STEP), 7);
    const edge = firmEdge(road, s, -1);
    // Cut unevenly, or a long face reads as a painted strip.
    const jut = shut ? 0 : 0.7 * hash(Math.round(s / STEP), 11);
    return ([[jut, -0.4], [1.8 + jut, high * 0.75], [2.8, high], [5.5, high + 0.6], [8.5, riseAt(road, s, BANK.out + 8.5) - 0.4]] as const).map(([out, up]) => {
      const [x, y, z] = beside(road, s, -(edge + BANK.out + out));
      return [x, y + up, z];
    });
  };
  for (let s = Math.ceil(from / STEP) * STEP; s < to; s += STEP) {
    const end = Math.min(s + STEP, pieceLength(road));
    if (end - s < 1 || steep(road, (s + end) / 2) < 0.5 || open((s + end) / 2, -1)) continue;
    const a = profile(s);
    const b = profile(end);
    const at = beside(road, s, 0);
    const toRoad: Vertex = [at[0] - a[0]![0], 1.5, at[2] - a[0]![2]];
    const faces = Math.round(s / STEP) % 2 ? (['laterite', 'lateriteDeep', 'grass', 'grass'] as const) : (['lateriteLight', 'laterite', 'grass', 'grass'] as const);
    faces.forEach((colour, i) => sheet.quad(colour, a[i]!, b[i]!, b[i + 1]!, a[i + 1]!, toRoad));
    // Scrub on the lip draws the edge against the grass behind it.
    const [x, y, z] = a[2]!;
    parts.ball('leafDeep', 0.6 + 0.5 * hash(Math.round(s / STEP), 13), x, y + 0.2, z, [1.3, 0.8, 1.3]);
  }
  for (let s = Math.ceil(from / MARKERS.apart) * MARKERS.apart; s < to; s += MARKERS.apart) {
    const end = Math.min(s + MARKERS.apart, pieceLength(road));
    if (end - s < 1 || steep(road, s) < 0.5) continue;
    const edge = firmEdge(road, s, 1);
    if (!open(s, 1)) {
      const [x, y, z] = beside(road, s, edge + (narrow(s) ? MARKERS.parapet : MARKERS.out));
      if (narrow(s)) {
        const [nx, ny, nz] = beside(road, end, firmEdge(road, end, 1) + MARKERS.parapet);
        const road0 = beside(road, s, 0);
        const inward: Vertex = [road0[0] - x, 0, road0[2] - z];
        for (const [low, high, colour] of [[-0.3, 0.55, 'signWhite'], [0.55, MARKERS.high, 'signBlack']] as const) {
          sheet.quad(colour, [x, y + low, z], [nx, ny + low, nz], [nx, ny + high, nz], [x, y + high, z], inward);
        }
      } else {
        parts.box('signWhite', 0.35, 0.6, 0.35, x, y + 0.3, z);
        parts.box('signBlack', 0.4, 0.2, 0.4, x, y + 0.7, z);
      }
    }
    // Treetops of the valley, their crowns under the road.
    for (let i = 0; i < 2; i++) {
      const k = Math.round(s / MARKERS.apart);
      const beyond = 6 + 13 * hash(k, i);
      const [x, y, z] = beside(road, s + MARKERS.apart * hash(i, k), edge + beyond);
      const size = 1.8 + 1.4 * hash(k + 3, i);
      parts.ball(i ? 'leaf' : 'leafDeep', size, x, y - Math.min(dropAt(road, s, beyond), 0.6 + size + 1.5 * hash(k, 5 + i)), z, [1.1, 0.95, 1.1]);
    }
  }
}
