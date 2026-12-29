import { DoubleSide, type Group, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { describe, expect, test } from 'vitest';
import { buildSideRoad, buildYard } from '../../../src/render/road/junctionMesh.ts';
import { buildChunk } from '../../../src/render/road/roadMesh.ts';
import { scan } from '../../../tools/privacy/check.ts';
import { edgeT, type GroundPoint, mouthSpan, sideRoadOutline, yardOutline } from '../../../src/sim/road/junction.ts';
import { lanePoint } from '../../../src/sim/road/lane.ts';
import type { Road } from '../../../src/sim/types.ts';
import { p03, p11, read, side, yard } from './load.ts';

const paint = new MeshBasicMaterial({ side: DoubleSide });
const ray = new Raycaster();
const down = new Vector3(0, -1, 0);

/** Height of the drawn surface at `s, t`, or NaN where nothing is drawn. */
function drawn(road: Road, meshes: Mesh[], s: number, t: number): number {
  const p = lanePoint(road, s, t, false, { x: 0, z: 0, heading: 0 });
  ray.set(new Vector3(p.x, 50, p.z), down);
  return ray.intersectObjects(meshes, false)[0]?.point.y ?? NaN;
}

function inside(polygon: GroundPoint[], s: number, t: number): boolean {
  let hit = false;
  polygon.forEach(([as, at], i) => {
    const [bs, bt] = polygon[(i + 1) % polygon.length];
    if (at > t !== bt > t && s < as + ((bs - as) * (t - at)) / (bt - at)) hit = !hit;
  });
  return hit;
}

const floorOf = (group: Group) => group.getObjectByName('floor') as Mesh;

describe.each([
  { name: 'yard', road: p11, floor: floorOf(buildYard(p11, yard)), outline: yardOutline(p11, yard), way: 'left' as const },
  { name: 'side road', road: p03, floor: floorOf(buildSideRoad(p03, side)), outline: sideRoadOutline(p03, side), way: 'right' as const },
])('$name', ({ road, floor, outline, way }) => {
  floor.material = paint;
  const chunk = buildChunk(road, 0, 200, { road: paint as never, lines: paint as never });
  const tarmac = chunk.children[0] as Mesh;
  const sign = way === 'left' ? -1 : 1;
  const stations = outline.map((p) => p[0]);
  const [from, to] = [Math.min(...stations), Math.max(...stations)];

  test('meets the road with no gap or step over 1 cm', () => {
    let joined = 0;
    for (let s = from + 0.05; s < to; s += 0.5) {
      const edge = edgeT(road, s, way);
      if (!inside(outline, s, edge + sign * 0.005)) continue;
      const onRoad = drawn(road, [tarmac], s, edge - sign * 0.005);
      const off = drawn(road, [floor], s, edge + sign * 0.005);
      expect(Math.abs(off - onRoad), `s ${s}`).toBeLessThanOrEqual(0.01);
      joined++;
    }
    expect(joined).toBeGreaterThan(8);
  });

  test('has no hole, height step or slope break between 0.5 m samples', () => {
    const ts = outline.map((p) => p[1]);
    let samples = 0;
    for (let s = from + 0.25; s < to; s += 0.5) {
      let row: number[] = [];
      for (let t = Math.min(...ts) + 0.25; t < Math.max(...ts); t += 0.5) {
        // A step out of the outline starts a new run of neighbours.
        if (!inside(outline, s, t)) {
          row = [];
          continue;
        }
        const y = drawn(road, [floor], s, t);
        expect(y, `${s} ${t}`).not.toBeNaN();
        row.push(y);
        samples++;
        const [a, b, c] = [row.at(-3), row.at(-2), row.at(-1)!];
        if (b !== undefined) expect(Math.abs(c - b), `${s} ${t}`).toBeLessThanOrEqual(0.0105);
        // 3 percentage points per metre is 7.5 mm of second difference over 0.5 m.
        if (a !== undefined) expect(Math.abs(c - 2 * b! + a), `${s} ${t}`).toBeLessThanOrEqual(0.0076);
      }
    }
    expect(samples).toBeGreaterThan(100);
  });
});

test('the side road mouth is clear of every hump of level 1.2 and of the school sign', () => {
  const { from, to } = mouthSpan(p03, side);
  const end = p03.stations.original.at(-1)!;
  // Level 1.2: H1 at 90 m; on the way back H2 55, H3 80, H4 145 and the sign at 30.
  const humps = [90, end - 55 - 3.6, end - 80 - 3.6, end - 145 - 3.6];
  for (const s of humps) expect(s + 3.6 <= from || s >= to, `hump at ${s}, mouth ${from} to ${to}`).toBe(true);
  const school = end - 30;
  expect(school < from || school > to).toBe(true);
});

test.each(['yard', 'P03-junction'])('roads/%s.json holds no place data', (id) => {
  expect(scan(new URL('../../..', import.meta.url).pathname, []).filter((f) => f.file === `roads/${id}.json`)).toEqual([]);
  const data = read<object>(`roads/${id}.json`);
  const numbers = JSON.stringify(data).match(/-?\d+(\.\d+)?/g)!.map(Number);
  expect(Math.max(...numbers.map(Math.abs))).toBeLessThan(300);
  expect(numbers.filter((n) => String(n).split('.')[1]?.length > 2)).toEqual([]);
});
