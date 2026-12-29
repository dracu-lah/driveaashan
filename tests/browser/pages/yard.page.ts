/** Test page only, never built into the game. `?view=top|tilted|exit|junction|junction-top|bays|bays-top|bays-mark`. */
import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import P03json from '../../../roads/P03.json';
import junction from '../../../roads/P03-junction.json';
import P02json from '../../../roads/P02.json';
import P11json from '../../../roads/P11.json';
import baysJson from '../../../roads/yard-bays.json';
import yardJson from '../../../roads/yard.json';
import { makeParkedCar, makePlayerCar } from '../../../src/render/traffic/cars.ts';
import { buildSideRoad, buildYard } from '../../../src/render/road/junctionMesh.ts';
import { material } from '../../../src/render/kit.ts';
import { addAir } from '../../../src/render/road/sky.ts';
import { buildChunk } from '../../../src/render/road/roadMesh.ts';
import type { SideRoad, YardLayout } from '../../../src/sim/road/junction.ts';
import { lanePoint } from '../../../src/sim/road/lane.ts';
import { heightAt } from '../../../src/sim/road/surface.ts';
import type { Road } from '../../../src/sim/types.ts';

const view = new URLSearchParams(location.search).get('view') ?? 'top';
const atSide = view.startsWith('junction');
const atBays = view.startsWith('bays');
const road = (atSide ? P03json : atBays ? P02json : P11json) as unknown as Road;
const yard = (atBays ? baysJson : yardJson) as unknown as YardLayout;

const renderer = new WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: true });
renderer.setSize(innerWidth, innerHeight);
const scene = new Scene();
addAir(scene);
scene.add(buildChunk(road, atSide ? 40 : atBays ? 0 : 60, atSide ? 140 : 200, { road: material, lines: material }));
scene.add(atSide ? buildSideRoad(road, junction as SideRoad) : buildYard(road, yard));

const spot = (s: number, t: number) => lanePoint(road, s, t, false, { x: 0, z: 0, heading: 0 });

function stand(car: ReturnType<typeof makePlayerCar>, s: number, t: number, degrees: number): void {
  const p = spot(s, t);
  car.position.set(p.x, heightAt(road, s, t), p.z);
  car.rotation.y = -(p.heading + (degrees * Math.PI) / 180);
  scene.add(car);
}

if (atBays) {
  for (const bay of yard.bays.filter((b) => /-[ac]$/.test(b.id))) {
    // A car is drawn from its rear axle, 1.2 m behind the middle of its bay.
    const turn = (bay.angle * Math.PI) / 180;
    stand(makeParkedCar('small'), bay.s - 1.2 * Math.cos(turn), bay.t - 1.2 * Math.sin(turn), bay.angle);
  }
} else if (!atSide) {
  for (const id of ['far2', 'far5', 'near3']) {
    const bay = yard.bays.find((b) => b.id === id)!;
    stand(makeParkedCar('small'), bay.s, bay.t, bay.angle);
  }
  const bay = yard.bays.find((b) => b.id === 'far4')!;
  stand(makePlayerCar('small'), bay.s, bay.t, bay.angle);
  // Waiting at the exit line, rear axle behind it.
  stand(makePlayerCar('larger', 'maroon'), 156.3, -7.2, 45);
}

const camera = new PerspectiveCamera(50, innerWidth / innerHeight, 0.3, 500);
const look = (from: [number, number, number], to: [number, number]) => {
  const a = spot(from[0], from[1]);
  camera.position.set(a.x, from[2], a.z);
  const b = spot(to[0], to[1]);
  camera.lookAt(b.x, heightAt(road, to[0], to[1]), b.z);
};
const VIEWS: Record<string, [[number, number, number], [number, number]]> = {
  top: [[134.9, -7, 58], [135, -7]],
  tilted: [[96, 6, 17], [130, -11]],
  exit: [[171, -9, 6], [152, -6]],
  junction: [[62, -4, 7], [84, 5]],
  'junction-top': [[81.9, 4, 34], [82, 4]],
  bays: [[20, 4, 18], [70, -13]],
  'bays-top': [[63.9, -11, 62], [64, -11]],
  'bays-mark': [[102, -1, 9], [134, -12]],
};
look(...VIEWS[view]);
renderer.render(scene, camera);
document.body.dataset.ready = 'true';
