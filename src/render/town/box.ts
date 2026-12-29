/** The paved middle of a junction: asphalt, its painted kerb lines and the grass round its corners. */
import { BufferAttribute, BufferGeometry, Color, Group, Mesh, ShapeUtils, Vector2 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { inOutline, plantingPoints } from '../../sim/town/box.ts';
import type { Junction } from '../../sim/types.ts';
import { material } from '../kit.ts';
import { ROAD_COLOURS } from '../road/roadMesh.ts';
import { grassAt } from '../road/terrain.ts';

/** As the lines of the road: how far in from the edge, how wide, how high. */
const LINE_IN = 0.16;
const LINE_WIDTH = 0.12;
const LINE_LIFT = 0.01;
/** The grass reaches this far past the outline, in cells of `CELL` metres, this far under the road. */
const GRASS_OUT = 8;
const CELL = 2;
const UNDER = 0.03;
/** The corners of one cell, wound to look up. */
/** The planted middle of an island: its hedge and its top. */
const PLANT = 0x3f6b35;
const PLANT_TOP = 0x4f7f3e;
const CORNERS = [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]] as const;

const painted = material.clone();
painted.polygonOffset = true;
painted.polygonOffsetFactor = -2;
painted.polygonOffsetUnits = -2;

type Point = Junction['outline'][number];

/** Flat triangles seen from above, one colour a corner. */
function flat(corners: [x: number, y: number, z: number, colour: Color | number][]): BufferGeometry {
  const position = new Float32Array(corners.length * 3);
  const colour = new Float32Array(corners.length * 3);
  const tint = new Color();
  corners.forEach(([x, y, z, c], i) => {
    position.set([x, y, z], i * 3);
    tint.set(c).toArray(colour, i * 3);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setAttribute('color', new BufferAttribute(colour, 3));
  g.computeBoundingSphere();
  return g;
}

function floor(outline: Point[]): BufferGeometry {
  const points = outline.map(([x, z]) => new Vector2(x, z));
  // Wound so that the faces look up.
  const faces = ShapeUtils.triangulateShape(points, []).flatMap(([a, b, c]) => {
    const [p, q, r] = [points[a!]!, points[b!]!, points[c!]!];
    const up = (q.y - p.y) * (r.x - p.x) - (q.x - p.x) * (r.y - p.y) > 0;
    return up ? [p, q, r] : [p, r, q];
  });
  return flat(faces.map((p) => [p.x, 0, p.y, ROAD_COLOURS.asphalt]));
}

function grass({ outline, planting }: Junction): BufferGeometry {
  const xs = outline.map(([x]) => x);
  const zs = outline.map(([, z]) => z);
  const corners: Parameters<typeof flat>[0] = [];
  const at = (x: number, z: number) => corners.push([x, -UNDER, z, grassAt(x, z).clone()]);
  for (let x = Math.min(...xs) - GRASS_OUT; x < Math.max(...xs) + GRASS_OUT; x += CELL) {
    for (let z = Math.min(...zs) - GRASS_OUT; z < Math.max(...zs) + GRASS_OUT; z += CELL) {
      for (const [dx, dz] of CORNERS) at(x + dx * CELL, z + dz * CELL);
    }
  }
  if (planting) {
    const { x, z, height } = planting;
    plantingPoints(planting).forEach((a, i, all) => {
      const b = all[(i + 1) % all.length]!;
      corners.push([a.x, 0, a.z, PLANT], [b.x, height, b.z, PLANT], [b.x, 0, b.z, PLANT]);
      corners.push([a.x, 0, a.z, PLANT], [a.x, height, a.z, PLANT], [b.x, height, b.z, PLANT]);
      corners.push([x, height, z, PLANT_TOP], [b.x, height, b.z, PLANT_TOP], [a.x, height, a.z, PLANT_TOP]);
    });
  }
  return flat(corners);
}

/** A line just inside one run of the outline. */
function line(outline: Point[], run: Point[]): BufferGeometry {
  const sides = run.map(([x, z], i) => {
    const [ax, az] = run[Math.max(0, i - 1)]!;
    const [bx, bz] = run[Math.min(run.length - 1, i + 1)]!;
    const length = Math.hypot(bx - ax, bz - az);
    let [nx, nz] = [(az - bz) / length, (bx - ax) / length];
    // Halfway along the nearest step, so that an end of a run is judged clear of the mouth.
    const [mx, mz] = [(x + (i ? ax : bx)) / 2, (z + (i ? az : bz)) / 2];
    if (!inOutline(outline, mx + nx * LINE_IN, mz + nz * LINE_IN)) [nx, nz] = [-nx, -nz];
    return [LINE_IN - LINE_WIDTH / 2, LINE_IN + LINE_WIDTH / 2].map((d): [number, number] => [x + nx * d, z + nz * d]);
  });
  const corners: Parameters<typeof flat>[0] = [];
  for (let i = 1; i < sides.length; i++) {
    const [[a, b], [c, d]] = [sides[i - 1]!, sides[i]!];
    for (const [p, q, r] of [[a!, b!, c!], [b!, d!, c!]]) {
      const up = (q![1] - p![1]) * (r![0] - p![0]) - (q![0] - p![0]) * (r![1] - p![1]) > 0;
      for (const [x, z] of up ? [p!, q!, r!] : [p!, r!, q!]) corners.push([x, LINE_LIFT, z, ROAD_COLOURS.line]);
    }
  }
  return flat(corners);
}

export function buildBox(junction: Junction): Group {
  const { id, outline, edges } = junction;
  const box = new Group();
  box.name = id;
  box.add(
    new Mesh(mergeGeometries([floor(outline), grass(junction)]), material),
    new Mesh(mergeGeometries(edges.map((run) => line(outline, run))), painted),
  );
  for (const o of [box, ...box.children]) {
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  }
  return box;
}
