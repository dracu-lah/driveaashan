/**
 * The hill opposite the transformer: a steep green side, a quarried laterite
 * face and one climbing road. Built from stations along the road, so it follows
 * the road's shape.
 */
import { CylinderGeometry, IcosahedronGeometry, type Mesh } from 'three';
import type { Road } from '../../sim/types.ts';
import { Parts, place } from '../kit.ts';
import { hash, Sheet, type Vertex } from '../road/terrain.ts';
import { type Side, spot } from './place.ts';

/** Stations of the grid's columns, measured back from the landmark station. */
const COLUMNS = [-45, -38, -30, -22, -14, -8, 0, 8, 16, 24, 32, 40, 48, 58, 70, 82, 95, 108];
/** The quarry lies between these. */
const QUARRY = { from: -8, to: 40 };
/** Metres behind the foot line, height of the green side, height where quarried. */
const PROFILE: [deep: number, green: number, cut: number][] = [
  [0, 0, 0], [0.7, 1.5, 6], [3.5, 3.5, 6.4], [4.2, 4.5, 12], [7, 7, 12.4], [7.7, 8, 17.5],
  [13, 14, 21], [24, 26, 29], [36, 35, 36], [52, 29, 29], [68, 0, 0],
];
/** Faces of the cut are the rows that start at these, ledges the rows between. */
const FACES = [0, 2, 4];
const CUT_ROWS = 5;
/**
 * The climbing road: station from the landmark, metres behind the foot line,
 * metres above the ground. It ramps up across the quarry face, then lies on the
 * hill (no height given) and bends over the shoulder.
 */
const CLIMB: [along: number, deep: number, up: number][] = [
  [44, -12.5, 0], [34, -8, 0.6], [22, -5, 6], [10, -3, 11.5], [-2, -0.5, 16.5], [-10, 6, 20.5], [-18, 14, 0], [-26, 24, 0], [-30, 34, 0],
];
const climbDeep = (along: number) => between(along, CLIMB.map(([a, d]): [number, number] => [a, d]).reverse());

const between = (x: number, list: [number, number][]) => {
  let i = 0;
  while (i < list.length - 2 && x > list[i + 1][0]) i++;
  const [a, va] = list[i], [b, vb] = list[i + 1];
  return va + (vb - va) * Math.min(1, Math.max(0, (x - a) / (b - a)));
};

/** Metres past the firm edge where the slope starts. The quarry face runs slantwise. */
const foot = (along: number) =>
  between(along, [[-45, 14], [-14, 16], [-8, 42], [40, 14], [108, 13]]);

const smooth = (x: number) => x * x * (3 - 2 * x);
/** The hill rises from nothing at both ends. */
const fade = (along: number) => smooth(Math.min(1, Math.max(0, Math.min((along + 45) / 28, (108 - along) / 40))));
const quarried = (along: number) => along >= QUARRY.from && along <= QUARRY.to;

function rise(column: number, row: number): number {
  const along = COLUMNS[column];
  const [, green, cut] = PROFILE[row];
  const rough = row > CUT_ROWS && row < PROFILE.length - 1 ? (hash(column, row) - 0.5) * 4 : 0;
  return ((quarried(along) ? cut : green) + rough) * fade(along);
}

/** Height at any place on the slope, straight between the grid's points. */
function heightOn(along: number, deep: number): number {
  const columns = COLUMNS.map((c, i): [number, number] => [
    c,
    between(deep, PROFILE.map(([d], row): [number, number] => [d, rise(i, row)])),
  ]);
  return deep <= 0 ? 0 : between(along, columns);
}

export function buildHill(road: Road, station: number, side: Side): Mesh {
  const parts = new Parts();
  const sheet = new Sheet();
  const end = road.stations.original.at(-1)!;
  const clamp = (s: number) => Math.max(0, Math.min(end, s));
  const at = (along: number, deep: number, up: number): Vertex => {
    const p = spot(road, clamp(station + along), side, foot(along) + deep);
    return [p.x, p.y + up, p.z];
  };
  const toRoad = (along: number): Vertex => {
    const near = spot(road, clamp(station + along), side, 0), far = spot(road, clamp(station + along), side, 10);
    return [(near.x - far.x) / 10, 0.6, (near.z - far.z) / 10];
  };
  const corner = (c: number, r: number) => at(COLUMNS[c], PROFILE[r][0], rise(c, r));
  const shades = ['laterite', 'lateriteLight', 'lateriteDeep'] as const;
  const greens = ['leafDeep', 'grassWet', 'leafDeep', 'leaf'] as const;

  for (let c = 0; c < COLUMNS.length - 1; c++) {
    const a = COLUMNS[c], b = COLUMNS[c + 1];
    const stone = quarried(a) || quarried(b);
    for (let r = 0; r < PROFILE.length - 1; r++) {
      const facing = toRoad(a);
      if (stone && r < CUT_ROWS && FACES.includes(r)) {
        // Blocks of different shades, two by three in each face.
        const low: Vertex[] = [], high: Vertex[] = [];
        for (let k = 0; k <= 3; k++) {
          const mix = (p: Vertex, q: Vertex): Vertex => [p[0] + ((q[0] - p[0]) * k) / 3, p[1] + ((q[1] - p[1]) * k) / 3, p[2] + ((q[2] - p[2]) * k) / 3];
          low.push(mix(corner(c, r), corner(c + 1, r)));
          high.push(mix(corner(c, r + 1), corner(c + 1, r + 1)));
        }
        const half = (p: Vertex, q: Vertex): Vertex => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
        for (let k = 0; k < 3; k++) {
          const m = half(low[k], high[k]), n = half(low[k + 1], high[k + 1]);
          sheet.quad(shades[Math.floor(hash(c * 3 + k, r) * 3)], low[k], low[k + 1], n, m, facing);
          sheet.quad(shades[Math.floor(hash(c * 3 + k, r + 31) * 3)], m, n, high[k + 1], high[k], facing);
        }
        continue;
      }
      const colour = stone && r < CUT_ROWS ? (hash(c, r) < 0.5 ? 'lateriteCap' : 'soil') : greens[Math.floor(hash(c, r + 7) * greens.length)];
      sheet.quad(colour, corner(c, r), corner(c + 1, r), corner(c + 1, r + 1), corner(c, r + 1), facing);
    }
    // The floor of the quarry, red and bare, in front of its face.
    if (stone) {
      const near = (along: number): Vertex => at(along, Math.min(0, 9 - foot(along)), 0.04);
      sheet.quad('soil', near(a), near(b), at(b, 0, 0.04), at(a, 0, 0.04));
    }
  }
  climbingRoad(sheet, parts, at, toRoad);
  sheet.addTo(parts);
  trees(parts, at);
  blocks(parts, at);
  return parts.mesh('hill');
}

type At = (along: number, deep: number, up: number) => Vertex;

/** Where the road leaves the quarry ramp and lies on the hill itself. */
const SHOULDER = -6;

/**
 * Seen from below, a hill road shows as its retaining wall, its guard stones and
 * the cut above it, so those carry the picture.
 */
function climbingRoad(sheet: Sheet, parts: Parts, at: At, toRoad: (along: number) => Vertex): void {
  const steps = 8;
  let last: Vertex[] | undefined;
  for (let leg = 0; leg < CLIMB.length - 1; leg++) {
    const [a0, d0, u0] = CLIMB[leg], [a1, d1, u1] = CLIMB[leg + 1];
    for (let i = leg ? 1 : 0; i <= steps; i++) {
      const k = i / steps;
      const along = a0 + (a1 - a0) * k;
      const deep = d0 + (d1 - d0) * k;
      const up = (along < SHOULDER ? heightOn(along, deep) : u0 + (u1 - u0) * k) + 0.4;
      const wall = Math.max(0, up - 1.8);
      // Earth slope, retaining wall, road, and the cut into the slope behind.
      const row = [
        at(along, deep - 5 - up * 0.2, Math.min(wall, heightOn(along, deep - 5 - up * 0.2))),
        at(along, deep - 2.5, wall),
        at(along, deep - 2.4, up),
        at(along, deep + 2.4, up),
        at(along, deep + 3, up + 1.8 * Math.min(1, up / 3)),
      ];
      if (last) {
        const colours = ['soil', 'concrete', 'interior', 'lateriteLight'] as const;
        colours.forEach((colour, n) => sheet.quad(colour, last![n], row[n], row[n + 1], last![n + 1], toRoad(along)));
      }
      last = row;
      if (i % 2 === 0) {
        const [x, y, z] = at(along, deep - 2.3, up + 0.3);
        parts.box('signWhite', 0.6, 0.6, 0.6, x, y, z);
      }
    }
  }
}

function trees(parts: Parts, at: At): void {
  for (let i = 0; i < 340; i++) {
    const along = -42 + hash(i, 1) * 146;
    const deep = hash(i, 2) * 50;
    const onRoad = along > CLIMB[CLIMB.length - 1][0] && along < CLIMB[0][0] && Math.abs(deep - climbDeep(along)) < 7;
    if (onRoad || (quarried(along) && deep < 13) || fade(along) < 0.15) continue;
    const size = 0.9 + hash(i, 3) * 1.5;
    const [x, y, z] = at(along, deep, heightOn(along, deep) + size * 0.35);
    const colour = hash(i, 4) < 0.45 ? 'leafDeep' : hash(i, 4) < 0.8 ? 'leaf' : 'leafLight';
    parts.add(new IcosahedronGeometry(size, 0).scale(1, 0.8, 1), colour, place(x, y, z, 0, i, 0));
  }
  // Palms along the skyline and the foot break the outline.
  for (let i = 0; i < 16; i++) {
    const along = -30 + i * 8.5;
    const deep = i % 2 ? 34 : -2;
    if (quarried(along) && deep < 0) continue;
    const [x, y, z] = at(along, deep, heightOn(along, deep));
    parts.add(new CylinderGeometry(0.12, 0.2, 5, 4, 1, true), 'palmTrunk', place(x, y + 2.3, z));
    parts.add(new IcosahedronGeometry(1.9, 0).scale(1, 0.35, 1), i % 3 ? 'leaf' : 'leafLight', place(x, y + 5, z, 0, i, 0));
  }
}

/** Cut blocks stacked on the quarry floor. */
function blocks(parts: Parts, at: At): void {
  for (let i = 0; i < 26; i++) {
    const along = 2 + (i % 9) * 3.6 + hash(i, 9);
    const deep = -3 - (i % 3) * 1.6;
    const [x, y, z] = at(along, deep, 0.35 + (i % 5 === 0 ? 0.55 : 0));
    parts.box(i % 2 ? 'laterite' : 'lateriteLight', 1.2, 0.55, 0.7, x, y, z, 0, hash(i, 11), 0);
  }
}
