/**
 * The road surface, built on the phone: indexed strips without
 * normals, one mesh for each chunk and material. Heights and widths come from
 * the same functions the wheels and the sight test read.
 */
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshLambertMaterial } from 'three';
import { lanePoint, pieceLength, sample, stationAt, type LanePoint } from '../../sim/road/lane.ts';
import { heightAt, widthsAt, type Widths } from '../../sim/road/surface.ts';
import type { Road } from '../../sim/types.ts';
import { MODEL_COLOURS, material as ground } from '../kit.ts';
import { grassAt } from './terrain.ts';

export const CHUNK = 100;
const TIGHT_RADIUS = 30;
const LINE_IN = 0.16;
const LINE_WIDTH = 0.12;
const LINE_LIFT = 0.01;
/** Verge and terrain beyond the firm edge: how far out and how far down. */
const VERGE: [out: number, down: number][] = [[0, 0], [2.5, 0.12], [12, 0.8]];

export const ROAD_COLOURS = {
  shoulder: 0xc08a62,
  asphalt: 0x5f5d69,
  worn: 0x6a6773,
  line: 0xfffaea,
};

/** In place of a colour: the grass, whose colour depends on where it is. */
export const GRASSY = -1;

interface RoadPaint {
  road: MeshLambertMaterial;
  lines: MeshLambertMaterial;
}

/** One point across a row: metres right of centre, metres above the road, colour, shade coordinate. */
type Across = [t: number, lift: number, colour: number, u: number];

const widths: Widths = { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 };
const point: LanePoint = { x: 0, z: 0, heading: 0 };

/** Distances along the piece at which rows are laid, closer on tight bends and humps. */
function rows(road: Road, from: number, to: number): number[] {
  const all = [from];
  for (let d = from; d < to; ) {
    const tight = Math.abs(sample(road, road.curvature, d)) > 1 / TIGHT_RADIUS;
    const s = stationAt(road, d);
    const hump = road.humps?.some((h) => s > h.s - 1 && s < h.s + h.length);
    d = Math.min(to, d + (tight || hump ? 0.5 : 1));
    all.push(d);
  }
  return all;
}

/** Joins each row to the next; `across` lists the points left to right. */
function strip(road: Road, at: number[], across: (s: number, d: number) => Across[]): BufferGeometry {
  const position: number[] = [];
  const colour: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const tint = new Color();
  let width = 0;
  at.forEach((d, row) => {
    const s = stationAt(road, d);
    const points = across(s, d);
    width = points.length;
    for (const [t, lift, hex, u] of points) {
      lanePoint(road, s, t, false, point);
      position.push(point.x, heightAt(road, s, t) + lift, point.z);
      if (hex === GRASSY) tint.copy(grassAt(point.x, point.z));
      else tint.set(hex);
      colour.push(tint.r * 255, tint.g * 255, tint.b * 255, 255);
      uv.push(u, d);
    }
    if (!row) return;
    for (let i = 0; i < width - 1; i++) {
      const a = (row - 1) * width + i;
      index.push(a, a + 1, a + width, a + 1, a + width + 1, a + width);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('color', new BufferAttribute(new Uint8Array(colour), 4, true));
  g.setAttribute('roadUv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(new BufferAttribute(new Uint16Array(index), 1));
  g.computeBoundingSphere();
  return g;
}

function paved(road: Road, at: number[]): BufferGeometry {
  return strip(road, at, (s) => {
    const { left, right, shoulderLeft, shoulderRight } = widthsAt(road, s, false, widths);
    const across = (t: number, hex: number): Across => [t, 0, hex, (t + left) / (left + right)];
    return [
      across(-left - shoulderLeft, shoulderLeft ? ROAD_COLOURS.shoulder : ROAD_COLOURS.asphalt),
      across(-left, ROAD_COLOURS.asphalt),
      across(-left / 2, ROAD_COLOURS.worn),
      across(0, ROAD_COLOURS.asphalt),
      across(right / 2, ROAD_COLOURS.worn),
      across(right, ROAD_COLOURS.asphalt),
      across(right + shoulderRight, shoulderRight ? ROAD_COLOURS.shoulder : ROAD_COLOURS.asphalt),
    ];
  });
}

function edgeLine(road: Road, at: number[], side: -1 | 1): BufferGeometry {
  return strip(road, at, (s) => {
    const { left, right } = widthsAt(road, s, false, widths);
    const centre = side * ((side < 0 ? left : right) - LINE_IN);
    return [-LINE_WIDTH / 2, LINE_WIDTH / 2].map((half): Across => {
      const t = centre + half;
      return [t, LINE_LIFT, ROAD_COLOURS.line, (t + left) / (left + right)];
    });
  });
}

function verge(road: Road, at: number[], side: -1 | 1): BufferGeometry {
  return strip(road, at, (s, d) => {
    const { left, right, shoulderLeft, shoulderRight } = widthsAt(road, s, false, widths);
    const edge = side < 0 ? left + shoulderLeft : right + shoulderRight;
    const bend = sample(road, road.curvature, d) * side;
    // On the inside of a bend the terrain stops short of the centre of the turn.
    const reach = bend > 0 ? Math.max(0, 0.9 / bend - edge) : Infinity;
    const out = VERGE.map(([away, down]): Across => [
      side * (edge + Math.min(away, reach)),
      -down - road.crossfall * 0.1,
      GRASSY,
      0,
    ]);
    out[0]![1] = 0;
    return side < 0 ? out.reverse() : out;
  });
}

/** Both sides or lines as one geometry. Each strip numbers its own vertices from 0. */
function join(a: BufferGeometry, b: BufferGeometry): BufferGeometry {
  const g = new BufferGeometry();
  for (const name of Object.keys(a.attributes)) {
    const first = a.getAttribute(name) as BufferAttribute;
    const second = b.getAttribute(name) as BufferAttribute;
    const Type = first.array.constructor as Uint8ArrayConstructor;
    const array = new Type(first.array.length + second.array.length);
    array.set(first.array);
    array.set(second.array, first.array.length);
    g.setAttribute(name, new BufferAttribute(array, first.itemSize, first.normalized));
  }
  const shift = a.getAttribute('position').count;
  g.setIndex(new BufferAttribute(new Uint16Array([...a.index!.array, ...[...b.index!.array].map((i) => i + shift)]), 1));
  g.computeBoundingSphere();
  a.dispose();
  b.dispose();
  return g;
}

/** Road, lines and ground from `from` to `to` metres along the piece, measured from its near end. */
export function buildChunk(road: Road, from: number, to: number, paint: RoadPaint): Group {
  const at = rows(road, from, to);
  const land = join(verge(road, at, -1), verge(road, at, 1));
  land.deleteAttribute('roadUv');
  const chunk = new Group();
  chunk.name = `${road.id}:${from}`;
  chunk.add(
    new Mesh(paved(road, at), paint.road),
    new Mesh(join(edgeLine(road, at, -1), edgeLine(road, at, 1)), paint.lines),
    new Mesh(land, ground),
  );
  for (const o of [chunk, ...chunk.children]) {
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  }
  return chunk;
}

/** Road drawn behind the start of a path, so that it runs out of the picture. */
const LEAD_IN = 25;
/** Width of its red soil edges, as beside the rest of the road. */
const SOIL = 0.45;

/**
 * The road behind the end a path starts from, as one mesh: the cross section there drawn straight
 * and level for `LEAD_IN` metres, like the ground around it. Drawn only; nothing drives on it.
 */
export function buildLeadIn(road: Road, rev: boolean): Mesh {
  const d = rev ? pieceLength(road) : 0;
  const at = [d, d];
  const soil = (side: -1 | 1): BufferGeometry =>
    strip(road, at, (s) => {
      const { left, right, shoulderLeft, shoulderRight } = widthsAt(road, s, false, widths);
      const edge = side < 0 ? left + shoulderLeft : right + shoulderRight;
      const out: Across[] = [[side * edge, 0.005, MODEL_COLOURS.soil, 0], [side * (edge + SOIL), -0.015, MODEL_COLOURS.soil, 0]];
      return side < 0 ? out.reverse() : out;
    });
  // Both rows of a strip lie on the start; one of them is drawn out behind it.
  const { heading } = lanePoint(road, stationAt(road, d), 0, false, point);
  const reach = rev ? LEAD_IN : -LEAD_IN;
  const x = reach * Math.sin(heading), z = -reach * Math.cos(heading);
  const drawn = (g: BufferGeometry): BufferGeometry => {
    const position = g.getAttribute('position');
    const half = position.count / 2;
    for (let i = rev ? half : 0; i < (rev ? position.count : half); i++) {
      position.setXYZ(i, position.getX(i) + x, position.getY(i), position.getZ(i) + z);
    }
    g.deleteAttribute('roadUv');
    return g;
  };
  const both = (side: (s: -1 | 1) => BufferGeometry) => join(drawn(side(-1)), drawn(side(1)));
  const land = both((side) => verge(road, at, side));
  const lines = both((side) => edgeLine(road, at, side));
  const edges = both(soil);
  const mesh = new Mesh(join(land, join(join(drawn(paved(road, at)), lines), edges)), ground);
  mesh.name = 'leadIn';
  mesh.matrixAutoUpdate = false;
  return mesh;
}
