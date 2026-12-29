/**
 * Test page only, never built into the game: each landmark from the
 * driver's seat, 60 m before it, to judge by eye.
 * `?kind=masjid&view=place|alone&zoom=1`, `&s=` to drive elsewhere.
 */
import {
  Box3,
  type BufferGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  Sphere,
  WebGLRenderer,
} from 'three';
import P16json from '../../../roads/P16.json';
import contentJson from '../../../content/scenery/P16.json';
import { lanePoint, type LanePoint } from '../../../src/sim/road/lane.ts';
import { heightAt } from '../../../src/sim/road/surface.ts';
import type { Road } from '../../../src/sim/types.ts';
import { CARS } from '../../../src/sim/vehicle/index.ts';
import { Parts } from '../../../src/render/kit.ts';
import { buildLandmarks, type LandmarkContent, sceneryOptions, stationOf } from '../../../src/render/landmarks/index.ts';
import { addAir } from '../../../src/render/road/sky.ts';
import { buildChunk, CHUNK } from '../../../src/render/road/roadMesh.ts';
import { buildScenery } from '../../../src/render/road/scenery.ts';
import { Sheet } from '../../../src/render/road/terrain.ts';

const road = P16json as unknown as Road;
const content = contentJson as LandmarkContent;
const length = road.stations.original.at(-1)!;

const query = new URLSearchParams(location.search);
const chosen = content.landmarks.find((l) => l.kind === query.get('kind')) ?? content.landmarks[0];
const alone = query.get('view') === 'alone';
const zoom = query.get('zoom') === '1';
const station = stationOf(road, chosen.kind);
const at = Number(query.get('s') ?? Math.max(0, station - 60));

const renderer = new WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);

const scene = new Scene();
addAir(scene);

const paint = () => new MeshLambertMaterial({ vertexColors: true, flatShading: true });
const roadPaint = { road: paint(), lines: paint() };

const chunks: { from: number; to: number; road: Group; scenery?: Group }[] = [];
for (let from = 0; from < road.length; from += CHUNK) {
  const to = Math.min(road.length, from + CHUNK);
  const chunk = { from, to, road: buildChunk(road, from, to, roadPaint), scenery: undefined as Group | undefined };
  if (!alone) chunk.scenery = buildScenery(road, from, Math.min(length, to), sceneryOptions(content));
  chunks.push(chunk);
  scene.add(chunk.road, ...(chunk.scenery ? [chunk.scenery] : []));
}

const landmarks = buildLandmarks(road, content);
scene.add(landmarks.group);
if (alone) {
  for (const walker of landmarks.walkers) walker.visible = false;
  // Bare ground in place of the scenery.
  const parts = new Parts();
  const sheet = new Sheet();
  const corner = (s: number, t: number): [number, number, number] => {
    const p = lanePoint(road, s, t, false, { x: 0, z: 0, heading: 0 });
    return [p.x, heightAt(road, s, 0) - 0.2, p.z];
  };
  for (let s = 0; s < length - 10; s += 10) sheet.quad('grass', corner(s, -70), corner(s + 10, -70), corner(s + 10, 70), corner(s, 70));
  sheet.addTo(parts);
  scene.add(parts.mesh('ground'));
}

const camera = new PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 250);
const eye = Object.values(CARS)[0].eye;
const point: LanePoint = { x: 0, z: 0, heading: 0 };

const LANE = -1.75 + eye.right;

function eyeAt(s: number): [number, number, number] {
  const from = lanePoint(road, s, LANE, false, point);
  return [from.x, heightAt(road, s, LANE) + eye.height, from.z];
}

/** The driver's view at station `s`. `aim` turns the head towards a station and offset. */
function drive(s: number, aim?: { x: number; y: number; z: number }): void {
  const [x, y, z] = eyeAt(s);
  camera.position.set(x, y, z);
  if (aim) camera.lookAt(aim.x, aim.y, aim.z);
  else {
    const ahead = lanePoint(road, Math.min(length, s + 30), LANE, false, point);
    camera.lookAt(ahead.x, y - 0.4, ahead.z);
  }
  for (const chunk of chunks) {
    const near = chunk.from < s + 190 && chunk.to > s - 30;
    chunk.road.visible = near;
    if (chunk.scenery) chunk.scenery.visible = near;
  }
  content.landmarks.forEach((place, i) => {
    const ahead = stationOf(road, place.kind) - s;
    landmarks.marks[i].visible = alone ? place === chosen : ahead < 190 && ahead > -70;
  });
  renderer.render(scene, camera);
}

/** Turns and narrows the view so the chosen landmark fills most of it. */
function closer() {
  const mark = landmarks.marks[content.landmarks.indexOf(chosen)];
  const bounds = new Box3().setFromObject(mark).getBoundingSphere(new Sphere());
  const distance = bounds.center.distanceTo(camera.position.set(...eyeAt(at)));
  camera.fov = Math.min(60, (2 * Math.atan((bounds.radius * 0.6) / distance) * 180) / Math.PI);
  camera.updateProjectionMatrix();
  // Aimed below its middle, so the panel does not cover its foot.
  return bounds.center.setY(bounds.center.y - bounds.radius * 0.2);
}

const count = (g: BufferGeometry) => (g.index?.count ?? g.getAttribute('position').count) / 3;

/** The worst of the whole drive, one frame every 5 m. Car and cabin not included. */
function worst() {
  const most = { calls: 0, triangles: 0, programs: 0, vertices: 0 };
  for (let s = 0; s <= length; s += 5) {
    landmarks.step(s / 8);
    drive(s);
    most.calls = Math.max(most.calls, renderer.info.render.calls);
    most.triangles = Math.max(most.triangles, renderer.info.render.triangles);
    let vertices = 0;
    scene.traverseVisible((o) => {
      const mesh = o as Mesh;
      if (mesh.geometry) vertices += mesh.geometry.getAttribute('position').count * (mesh instanceof InstancedMesh ? mesh.count : 1);
    });
    most.vertices = Math.max(most.vertices, vertices);
  }
  most.programs = renderer.info.programs!.length;
  landmarks.step(1);
  return most;
}

const report = () => ({
  worst: worst(),
  marks: content.landmarks.map((place, i) => {
    let triangles = 0;
    landmarks.marks[i].traverse((o) => {
      const mesh = o as Mesh;
      if (mesh.geometry) triangles += count(mesh.geometry) * (mesh instanceof InstancedMesh ? mesh.count : 1);
    });
    return { kind: place.kind, station: stationOf(road, place.kind), triangles };
  }),
});

function link(nav: Element, text: string, change: Record<string, string>, current: boolean): void {
  const a = document.createElement('a');
  const next = new URLSearchParams(query);
  next.delete('s');
  for (const [key, value] of Object.entries(change)) next.set(key, value);
  a.href = `?${next}`;
  a.textContent = text;
  a.setAttribute('aria-current', String(current));
  nav.append(a);
}

document.querySelector('h1')!.textContent = `${chosen.label}, ${Math.round(station - at)} m ahead`;
document.querySelector('p')!.textContent = chosen.question;
const [kinds, views] = document.querySelectorAll('nav');
for (const place of content.landmarks) link(kinds, place.label, { kind: place.kind }, place === chosen);
link(views, 'In place', { view: 'place' }, !alone);
link(views, 'Alone', { view: 'alone' }, alone);
link(views, zoom ? 'Back to 60 m' : 'Look closer', { zoom: zoom ? '0' : '1' }, zoom);

Object.assign(window, { report });
landmarks.step(1.4);
drive(at, zoom ? closer() : undefined);
document.body.dataset.ready = 'true';

if (!navigator.webdriver) {
  renderer.setAnimationLoop((ms) => {
    landmarks.step(ms / 1000);
    renderer.render(scene, camera);
  });
}
