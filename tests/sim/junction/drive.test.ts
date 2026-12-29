import { DoubleSide, type Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { describe, expect, test } from 'vitest';
import { buildYard } from '../../../src/render/road/junctionMesh.ts';
import { buildChunk } from '../../../src/render/road/roadMesh.ts';
import { findStation, lanePoint } from '../../../src/sim/road/lane.ts';
import { heightAt } from '../../../src/sim/road/surface.ts';
import type { Level } from '../../../src/sim/types.ts';
import { CARS } from '../../../src/sim/vehicle/index.ts';
import { tyresOf } from '../../../src/sim/vehicle/shape.ts';
import { createSim } from '../../../src/sim/world.ts';
import { p11, yard } from './load.ts';
import { follow, park, path } from './route.ts';

const bay = yard.bays.find((b) => b.id === 'far4')!;

const level: Level = {
  schema: 1, id: 'yard-test', title: 'x', errand: 'x', cargo: 'x', roads: ['P11'], profile: {}, blockers: [], props: [],
  defaults: { vehicle: 'small', otherSpeedKmh: 30, otherDelay: 1, otherBrake: 5, vSafe: { delay: 1, brake: 5, share: 1, gap: 2 } },
  passes: [{
    id: 'A', prompted: false, path: [{ piece: 'P11' }],
    start: { piece: 'P11', s: 90, t: -1.4, kmh: 10 }, restart: { piece: 'P11', s: 90, t: -1.4, kmh: 10 },
    camera: [], beats: [], variants: [{ id: 'empty', weight: 1, actors: [] }], end: { piece: 'P11', s: 200 },
    yard: { piece: 'P11', from: 104, to: 166 },
  }],
  rules: [{ type: 'notInBay', bay: { piece: 'P11', ...bay }, then: 'note', text: 'x' }],
  stars: { safe: { passes: ['A'], rewinds: 0 }, careful: [] },
};

const paint = new MeshBasicMaterial({ side: DoubleSide });
const chunk = buildChunk(p11, 80, 200, { road: paint, lines: paint } as never);
const floor = buildYard(p11, yard).getObjectByName('floor') as Mesh;
const ground = [floor, chunk.children[0] as Mesh, chunk.children[2] as Mesh];
for (const mesh of ground) mesh.material = paint;

const ray = new Raycaster();
const down = new Vector3(0, -1, 0);

describe.each(['small', 'larger'] as const)('the %s car in the yard', (id) => {
  test('drives in, parks, reverses out, stops at the exit line and joins the road', () => {
    const car = CARS[id];
    const run = createSim(
      { levelId: level.id, pass: 'A', variant: 'empty', seed: 1, vehicle: id, gearbox: 'auto', pathHelp: 'off', assisted: false },
      level,
      { P11: p11 },
    );
    const { player } = run.world;
    const station = { s: 0, t: 0, index: 0 };
    let worst = 0;
    let lastY = player.y;
    let worstStep = 0;
    /** Every tyre stands on drawn ground at the height the wheels use. */
    const onGround = () => {
      for (const [right, forward] of tyresOf(car)) {
        const x = player.x + right * Math.cos(player.heading) + forward * Math.sin(player.heading);
        const z = player.z + right * Math.sin(player.heading) - forward * Math.cos(player.heading);
        ray.set(new Vector3(x, 50, z), down);
        const hit = ray.intersectObjects(ground, false)[0];
        expect(hit, `gap under a tyre at ${x} ${z}`).toBeDefined();
        findStation(p11, x, z, false, -1, station);
        worst = Math.max(worst, Math.abs(hit.point.y - heightAt(p11, station.s, station.t)));
      }
      worstStep = Math.max(worstStep, Math.abs(player.y - lastY));
      lastY = player.y;
    };
    const drive = (gear: 'D' | 'R', points: [number, number][]) => follow(run, p11, car, { gear, points }, onGround);
    const at = () => findStation(p11, player.x, player.z, false, -1, station);
    /** Heading away from the road's, at the car. */
    const degrees = () => {
      const road = lanePoint(p11, at().s, 0, false, { x: 0, z: 0, heading: 0 }).heading;
      return (Math.atan2(Math.sin(player.heading - road), Math.cos(player.heading - road)) * 180) / Math.PI;
    };

    const approach = path([90, -1.4], 0, [18], [7, -45], [7.5], [7, 45], [129.35 - 123.2]);
    const intoBay = path(approach.at(-1)!, 0, [6, -45], [3.95]);
    drive('D', [...approach, ...intoBay.slice(1)]);
    park(run);
    expect(degrees()).toBeCloseTo(bay.angle, -1);
    expect(run.world.mistakes, 'every tyre is inside the bay').toEqual([]);

    drive('R', [...intoBay].reverse().concat(path(intoBay[0], 180, [1.5]).slice(1)));
    expect(Math.abs(degrees())).toBeLessThan(5);

    at();
    const exit = path([station.s, station.t], 0, [150.2 - station.s], [6, 45], [2.66]);
    drive('D', exit);
    // The nose is just short of the middle of the stop line, and the car is still off the road.
    const [a, b] = yard.lines.find((l) => l.kind === 'stop')!.points as [number, number][];
    const middle = lanePoint(p11, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, false, { x: 0, z: 0, heading: 0 });
    const nose = car.wheelbase + car.frontOverhang;
    const gap =
      (middle.x - player.x) * Math.sin(player.heading) - (middle.z - player.z) * Math.cos(player.heading) - nose;
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThan(0.8);
    expect(player.speed).toBeCloseTo(0, 1);
    expect(at().t + car.width / 2).toBeLessThan(-2.75);

    at();
    drive('D', path([station.s, station.t], 45, [5.2], [7, -45], [14]));
    at();
    expect(station.t).toBeCloseTo(-1.4, 0);
    expect(station.t + car.width / 2).toBeLessThan(0);
    expect(station.t - car.width / 2).toBeGreaterThan(-2.75);
    expect(Math.abs(degrees())).toBeLessThan(5);

    expect(worst, 'drawn ground against wheel height').toBeLessThanOrEqual(0.01);
    expect(worstStep, 'height change in one step').toBeLessThanOrEqual(0.01);
    expect(run.world.mistakes).toEqual([]);
    expect(run.world.rewinds).toBe(0);
  }, 120_000);
});
