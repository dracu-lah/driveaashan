/**
 * The yard and side-road ground of junction.ts as meshes: cut into 1 m cells,
 * so the height is followed, with a sloped apron down to the verge.
 */
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, ShapeUtils, Vector2 } from 'three';
import {
  type Bay, edgeT, type GroundPoint, resolve, type SideRoad, sideRoadHeight, sideRoadOutline, type YardLayout, yardOutline,
} from '../../sim/road/junction.ts';
import { lanePoint, type LanePoint } from '../../sim/road/lane.ts';
import { heightAt } from '../../sim/road/surface.ts';
import type { Road } from '../../sim/types.ts';
import { material } from '../kit.ts';
import { GRASSY, ROAD_COLOURS } from './roadMesh.ts';
import { grassAt } from './terrain.ts';

const CELL = 1;
const LINE_LIFT = 0.01;
const LINE_HALF = { paint: 0.06, stop: 0.15 };
/** How far the apron reaches out and down, to end under the verge. */
const APRON = { out: 2, down: 0.9 };

type Height = (s: number, t: number) => number;
const point: LanePoint = { x: 0, z: 0, heading: 0 };

/** The part of `polygon` where `axis` is on the `keep` side of `at`. */
function clip(polygon: GroundPoint[], axis: 0 | 1, at: number, keep: 1 | -1): GroundPoint[] {
  const out: GroundPoint[] = [];
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    const da = (a[axis] - at) * keep;
    const db = (b[axis] - at) * keep;
    if (da >= 0) out.push(a);
    if (da * db < 0) {
      const k = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
    }
  });
  return out;
}

/** Cells of the polygon between each pair of 1 m grid lines, as triangles. */
function cells(polygon: GroundPoint[]): GroundPoint[][] {
  const triangles: GroundPoint[][] = [];
  const range = (axis: 0 | 1) => {
    const values = polygon.map((p) => p[axis]);
    return [Math.floor(Math.min(...values) / CELL) * CELL, Math.max(...values)];
  };
  const [s0, s1] = range(0);
  const [t0, t1] = range(1);
  for (let s = s0; s < s1; s += CELL) {
    const column = clip(clip(polygon, 0, s, 1), 0, s + CELL, -1);
    for (let t = t0; t < t1; t += CELL) {
      const cell = clip(clip(column, 1, t, 1), 1, t + CELL, -1);
      if (cell.length < 3) continue;
      for (const face of ShapeUtils.triangulateShape(cell.map((p) => new Vector2(...p)), [])) {
        triangles.push(face.map((i) => cell[i]));
      }
    }
  }
  return triangles;
}

class Ground {
  private position: number[] = [];
  private colour: number[] = [];
  private tint = new Color();
  private road: Road;

  constructor(road: Road) {
    this.road = road;
  }

  corner([s, t]: GroundPoint, y: number): [number, number, number] {
    lanePoint(this.road, s, t, false, point);
    return [point.x, y, point.z];
  }

  /** Always facing up, whichever way the corners run. */
  triangle(a: number[], b: number[], c: number[], hex: number): void {
    const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    this.tint.set(hex);
    for (const corner of up < 0 ? [a, c, b] : [a, b, c]) {
      this.position.push(...corner);
      const paint = hex === GRASSY ? grassAt(corner[0], corner[2]) : this.tint;
      this.colour.push(paint.r, paint.g, paint.b);
    }
  }

  fill(polygon: GroundPoint[], height: Height, hex: number, lift = 0): void {
    for (const face of cells(polygon)) {
      const [a, b, c] = face.map((p) => this.corner(p, height(p[0], p[1]) + lift));
      this.triangle(a, b, c, hex);
    }
  }

  mesh(name: string): Mesh {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.colour), 3));
    g.computeBoundingSphere();
    const mesh = new Mesh(g, material);
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}

/** Slopes down and outward from every edge of the outline that is not on the road. */
function apron(ground: Ground, road: Road, outline: GroundPoint[], height: Height): void {
  const area = outline.reduce((sum, [s, t], i) => {
    const [ns, nt] = outline[(i + 1) % outline.length];
    return sum + s * nt - ns * t;
  }, 0);
  const onRoad = ([s, t]: GroundPoint) => Math.abs(t - edgeT(road, s, t < 0 ? 'left' : 'right')) < 0.01;
  const low = (v: GroundPoint, out: GroundPoint) => ground.corner([v[0] + out[0], v[1] + out[1]], height(...v) - APRON.down);
  /** Outward offset of an edge, or nothing for one that lies on the road. */
  const outward = (i: number): GroundPoint | undefined => {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    if (onRoad(a) && onRoad(b)) return undefined;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const turn = Math.sign(area) * APRON.out / length;
    return [(b[1] - a[1]) * turn, (a[0] - b[0]) * turn];
  };
  outline.forEach((a, i) => {
    const out = outward(i);
    if (!out) return;
    const b = outline[(i + 1) % outline.length];
    const before = outward((i + outline.length - 1) % outline.length);
    // Fills the wedge between this edge's slope and the last one's.
    if (before) ground.triangle(ground.corner(a, height(...a)), low(a, before), low(a, out), GRASSY);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.ceil(length / CELL);
    const rim = Array.from({ length: steps + 1 }, (_, k): GroundPoint => [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps]);
    for (let k = 0; k < steps; k++) {
      const [p, q] = [rim[k], rim[k + 1]];
      const top = [p, q].map((v) => ground.corner(v, height(...v)));
      const foot = [p, q].map((v) => low(v, out));
      ground.triangle(top[0], top[1], foot[0], GRASSY);
      ground.triangle(top[1], foot[1], foot[0], GRASSY);
    }
  });
}

function line(ground: Ground, a: GroundPoint, b: GroundPoint, half: number, height: Height): void {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const s = (-(b[1] - a[1]) / length) * half;
  const t = ((b[0] - a[0]) / length) * half;
  ground.fill([[a[0] + s, a[1] + t], [b[0] + s, b[1] + t], [b[0] - s, b[1] - t], [a[0] - s, a[1] - t]], height, ROAD_COLOURS.line, LINE_LIFT);
}

/** The two sides and the far end of a bay, in `s` and `t`. */
function bayLines(bay: Bay): [GroundPoint, GroundPoint][] {
  const angle = (bay.angle * Math.PI) / 180;
  const [ds, dt] = [Math.cos(angle), Math.sin(angle)];
  const corner = (along: number, across: number): GroundPoint => [
    bay.s + along * ds - across * dt,
    bay.t + along * dt + across * ds,
  ];
  const [l, w] = [bay.length / 2, bay.width / 2];
  return [[corner(-l, -w), corner(l, -w)], [corner(l, -w), corner(l, w)], [corner(l, w), corner(-l, w)]];
}

export function buildYard(road: Road, layout: YardLayout): Group {
  const height: Height = (s, t) => heightAt(road, s, t);
  const outline = yardOutline(road, layout);
  const floor = new Ground(road);
  const edge = new Ground(road);
  const paint = new Ground(road);
  floor.fill(outline, height, ROAD_COLOURS.worn);
  apron(edge, road, outline, height);
  for (const [a, b] of layout.bays.flatMap(bayLines)) line(paint, a, b, LINE_HALF.paint, height);
  for (const { kind, points } of layout.lines) {
    for (let i = 1; i < points.length; i++) line(paint, resolve(road, points[i - 1]), resolve(road, points[i]), LINE_HALF[kind], height);
  }
  const group = new Group();
  group.name = layout.id;
  group.add(floor.mesh('floor'), edge.mesh('apron'), paint.mesh('paint'));
  return group;
}

export function buildSideRoad(road: Road, side: SideRoad): Group {
  const height: Height = (s, t) => sideRoadHeight(road, side, s, t);
  const outline = sideRoadOutline(road, side);
  const floor = new Ground(road);
  const edge = new Ground(road);
  floor.fill(outline, height, ROAD_COLOURS.shoulder);
  apron(edge, road, outline, height);
  const group = new Group();
  group.name = side.id;
  group.add(floor.mesh('floor'), edge.mesh('apron'));
  return group;
}
