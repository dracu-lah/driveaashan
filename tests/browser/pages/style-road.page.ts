/**
 * Test page only, never built into the game: one road, one camera, drawn by the game's own code.
 * `?view=tilted|driver&s=46`.
 */
import { Group, InstancedMesh, type Mesh, MeshLambertMaterial, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import P05json from '../../../roads/P05.json';
import { lanePoint } from '../../../src/sim/road/lane.ts';
import { heightAt } from '../../../src/sim/road/surface.ts';
import type { Road } from '../../../src/sim/types.ts';
import { createBlobs } from '../../../src/render/blobs.ts';
import { makeAutoRickshaw, makePlayerCar } from '../../../src/render/traffic/cars.ts';
import { makeWalker } from '../../../src/render/traffic/people.ts';
import { buildChunk, CHUNK } from '../../../src/render/road/roadMesh.ts';
import { buildScenery, type SceneryOptions } from '../../../src/render/road/scenery.ts';
import { addAir } from '../../../src/render/road/sky.ts';
import { firmEdge } from '../../../src/render/road/terrain.ts';
import { type BuildProfile, PROFILES } from '../../../tools/roads/profiles.ts';

const road = P05json as unknown as Road;
const options: SceneryOptions = {
  seed: 7,
  blockers: [(PROFILES.P05 as BuildProfile).blockers![0]!],
  props: [{ id: 'bend', type: 'sign.bendRight', piece: 'P05', s: 58, side: 'left' }],
  houses: [
    { s: 62, side: 'right', kind: 'tiled', back: 4 },
    { s: 74, side: 'left', kind: 'flat', paint: 'plasterBlue', back: 6 },
    { s: 144, side: 'left', kind: 'tiled', paint: 'plasterPink', back: 4 },
  ],
  rubber: [{ from: 90, to: 118, side: 'left' }],
  poles: 'left',
};

const query = new URLSearchParams(location.search);
const view = query.get('view') ?? 'tilted';
const at = Number(query.get('s') ?? 46);

const renderer = new WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);

const scene = new Scene();
addAir(scene);
const paint = () => new MeshLambertMaterial({ vertexColors: true, flatShading: true });
const roadPaint = { road: paint(), lines: paint() };
roadPaint.lines.polygonOffset = true;
roadPaint.lines.polygonOffsetFactor = -2;
roadPaint.lines.polygonOffsetUnits = -2;

const chunks: { triangles: number; calls: number }[] = [];
for (let from = 0; from < road.length; from += CHUNK) {
  const to = Math.min(road.length, from + CHUNK);
  const chunk = new Group();
  chunk.add(buildChunk(road, from, to, roadPaint), buildScenery(road, from, to, options));
  scene.add(chunk);
  const count = { triangles: 0, calls: 0 };
  // Plants, ground and shade: limited to 12 draws and 12,000 triangles to keep phones fast.
  chunk.children[0]!.name = 'road';
  chunk.traverse((o) => {
    if (o.parent?.name === 'road') return;
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    count.calls++;
    count.triangles += (mesh.geometry.index!.count / 3) * (mesh instanceof InstancedMesh ? mesh.count : 1);
  });
  chunks.push(count);
}

const car = makePlayerCar('small');
const auto = makeAutoRickshaw();
const walkers = [makeWalker(0), makeWalker(1)];
const models = [car, auto, ...walkers];
const blobs = createBlobs(models);
const stand = (model: Group, s: number, t: number, turn = 0) => {
  const p = lanePoint(road, s, t, false, { x: 0, z: 0, heading: 0 });
  model.position.set(p.x, heightAt(road, s, t), p.z);
  model.rotation.y = -p.heading + turn;
};
stand(car, at, -1.5);
stand(auto, at + 19, 1.4, Math.PI);
stand(walkers[0]!, at + 11, -(firmEdge(road, at + 11, -1) + 0.7));
stand(walkers[1]!, at + 12.2, -(firmEdge(road, at + 12.2, -1) + 1.1));
models.forEach((model, i) => blobs.update(i, model, 1));
if (view === 'driver') car.visible = false;
scene.add(...models, blobs.mesh);

const camera = new PerspectiveCamera(view === 'driver' ? 60 : 50, innerWidth / innerHeight, 0.3, 200);
const look = (s: number, t: number, up: number, ahead: number, aheadUp: number) => {
  const a = lanePoint(road, s, t, false, { x: 0, z: 0, heading: 0 });
  camera.position.set(a.x, heightAt(road, s, t) + up, a.z);
  const b = lanePoint(road, s + ahead, 0, false, { x: 0, z: 0, heading: 0 });
  camera.lookAt(b.x, heightAt(road, s + ahead) + aheadUp, b.z);
};
if (view === 'driver') look(at, -0.9, 1.25, 25, 0.9);
else look(at - 9, -2.2, 5.2, 24, 0.4);

renderer.render(scene, camera);
const { calls, triangles } = renderer.info.render;
Object.assign(window, { report: { calls, triangles, programs: renderer.info.programs!.length, chunks } });
document.body.dataset.ready = 'true';
