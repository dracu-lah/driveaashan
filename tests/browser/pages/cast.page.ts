/**
 * Test page only, never built into the game: the street-life cast.
 * `?view=line` (every model up close), `?view=seat&d=25` (each at its true size
 * from the driver's seat, `d` metres ahead), `?view=street` (one busy street),
 * `?view=one&id=cow&d=20`, `&t=` for another moment of the movement.
 */
import {
  Color,
  Box3,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  type Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Sphere,
  Vector3,
  WebGLRenderer,
} from 'three';
import { createBlobs } from '../../../src/render/blobs.ts';
import { CAST_LIST, type CastId } from '../../../src/render/cast/index.ts';
import { Parts } from '../../../src/render/kit.ts';
import { DAYLIGHT } from '../../../src/render/palette.ts';
import { addLights } from '../../../src/render/road/sky.ts';

const ids = Object.keys(CAST_LIST) as CastId[];
const query = new URLSearchParams(location.search);
const view = query.get('view') ?? 'line';
const moment = Number(query.get('t') ?? 1.3);
const distance = Number(query.get('d') ?? 25);
const EYE = 1.2;

/** How each one shows itself to the driver: turn about the upright axis. 0 is seen from behind. */
const TURN: Partial<Record<CastId, number>> = {
  schoolChildren: 0.5, crossingHelper: Math.PI, trafficPolice: Math.PI, umbrellaElder: 2.6, phoneWalker: 2.5,
  wheelchairUser: 1.2, headLoad: 0.7, roadWorker: 2.4, familyScooter: 0.85, deliveryRider: 0.45, fishSeller: 0.45,
  cow: 1.35, sleepingDog: 1.2, ambulance: 2.7, tipper: 0.3, goodsAuto: 0.5, pushcart: 0.4, parkedLorry: 0.3,
  coconutLeaf: 0.15,
};

const renderer = new WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.info.autoReset = false;

function lit(): Scene {
  const scene = new Scene();
  scene.background = new Color(DAYLIGHT.sky);
  addLights(scene);
  return scene;
}

/** A straight 7 m road with its verge, driver's lane on the left. */
function ground(scene: Scene): void {
  const paint = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const parts = new Parts();
  const flat = (colour: 'interior' | 'grass' | 'soil' | 'signWhite', w: number, x: number, y: number) => {
    const g = new PlaneGeometry(w, 240);
    g.rotateX(-Math.PI / 2);
    g.translate(x, y, -100);
    parts.add(g, colour);
  };
  flat('interior', 7, 0, -0.004);
  for (const s of [-1, 1]) {
    flat('soil', 0.9, s * 3.95, -0.006);
    flat('grass', 40, s * 24.4, -0.008);
    flat('signWhite', 0.1, s * 3.3, 0);
  }
  const mesh = parts.mesh('ground');
  mesh.material = paint;
  scene.add(mesh);
}

function build(id: CastId, turn = TURN[id] ?? 0): Object3D {
  const model = CAST_LIST[id].make();
  (model.userData.step as ((t: number) => void) | undefined)?.(moment);
  model.rotation.y = turn;
  return model;
}

function label(text: string, x: number, y: number): void {
  const span = document.createElement('span');
  span.textContent = text;
  span.style.left = `${x}px`;
  span.style.top = `${y}px`;
  document.body.append(span);
}

const drawn = (from: () => void) => {
  renderer.info.reset();
  from();
  return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
};

const stats: Record<string, { calls: number; triangles: number }> = {};

/** 5 by 5 cells; `frame` points the camera at one model in one cell. */
function grid(frame: (camera: PerspectiveCamera, model: Object3D, cellWidth: number, cellHeight: number) => void, road: boolean): void {
  const w = innerWidth / 5;
  const h = innerHeight / 5;
  renderer.setScissorTest(true);
  ids.forEach((id, i) => {
    const scene = lit();
    const model = build(id);
    scene.add(model);
    const x = (i % 5) * w;
    const y = Math.floor(i / 5) * h;
    renderer.setViewport(x, innerHeight - y - h, w, h);
    renderer.setScissor(x, innerHeight - y - h, w, h);
    const camera = new PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 200);
    frame(camera, model, w, h);
    stats[id] = drawn(() => renderer.render(scene, camera));
    if (road) {
      ground(scene);
      renderer.render(scene, camera);
    }
    label(id, x + 2, y + 1);
  });
  renderer.setScissorTest(false);
}

function close(camera: PerspectiveCamera, model: Object3D): void {
  const ball = new Box3().setFromObject(model).getBoundingSphere(new Sphere());
  camera.aspect = innerWidth / innerHeight;
  camera.fov = 30;
  const back = (ball.radius * 0.78) / Math.sin((15 * Math.PI) / 180);
  camera.position.set(ball.center.x, ball.center.y + back * 0.22, ball.center.z + back);
  camera.lookAt(ball.center);
  camera.updateProjectionMatrix();
}

/** A 5th of the driver's real picture, cut around the model: its size on a 640x360 screen. */
function seat(camera: PerspectiveCamera, model: Object3D, w: number, h: number, metres: number): void {
  model.position.set(-1.6, 0, -metres);
  camera.position.set(-1.45, EYE, 0);
  camera.lookAt(-1.45, EYE - 0.02, -10);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  const at = new Vector3(-1.6, Math.min(1.1, new Box3().setFromObject(model).max.y / 2), -metres).project(camera);
  const cx = ((at.x + 1) / 2) * innerWidth;
  const cy = ((1 - at.y) / 2) * innerHeight;
  camera.setViewOffset(innerWidth, innerHeight, cx - w / 2, cy - h / 2, w, h);
}

type Spot = [id: CastId, x: number, z: number, turn?: number];

/** Left lane ahead of the driver, right lane oncoming; nothing hides a nearer lesson. */
const STREET: Spot[] = [
  ['openDrain', -4.4, -9, 0], ['schoolChildren', -4.1, -15], ['pothole', -2.6, -13], ['phoneWalker', -5.6, -21, 2.6],
  ['crossingHelper', -3.5, -24], ['wheelchairUser', -4.6, -31, 0.9], ['pushcart', -3.0, -40, 0], ['parkedLorry', -2.4, -54, 0],
  ['familyScooter', -1.5, -25, 0.3], ['speedBreaker', -1.75, -20], ['goodsAuto', -1.0, -33, 0.3],
  ['sleepingDog', 0.5, -13], ['trafficPolice', 0.2, -28], ['cow', 2.2, -35, 1.35], ['deliveryRider', 0.6, -46, Math.PI],
  ['coconutLeaf', 2.4, -16], ['ambulance', 1.8, -22, Math.PI - 0.15], ['tipper', 1.9, -50, Math.PI - 0.12], ['barricade', 4.2, -27, 0],
  ['umbrellaElder', 4.6, -18], ['roadWorker', 4.8, -23], ['dugEdge', 3.6, -33, 0], ['fishSeller', 4.0, -41, Math.PI - 0.5],
  ['headLoad', 5.2, -37], ['levelCrossing', 0, -68, 0],
];

function street(): void {
  const scene = lit();
  ground(scene);
  const placed = STREET.map(([id, x, z, turn]) => ({ model: build(id, turn ?? TURN[id] ?? 0), x, z }));
  // Blob sizes are read while the models still stand unturned at the origin.
  const solid = placed.map((p) => p.model).filter((model) => new Box3().setFromObject(model).max.y > 0.35);
  const turns = solid.map((model) => model.rotation.y);
  for (const model of solid) model.rotation.y = 0;
  const blobs = createBlobs(solid);
  solid.forEach((model, i) => (model.rotation.y = turns[i]!));
  for (const { model, x, z } of placed) {
    model.position.set(x, 0, z);
    scene.add(model);
  }
  solid.forEach((model, i) => blobs.update(i, model, 1));
  scene.add(blobs.mesh);
  const camera = new PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 250);
  camera.position.set(-1.45, EYE, 0);
  camera.lookAt(-1.45, EYE - 0.55, -10);
  stats.street = drawn(() => renderer.render(scene, camera));
}

function one(): void {
  const scene = lit();
  ground(scene);
  const id = (query.get('id') ?? 'cow') as CastId;
  const model = build(id);
  model.position.set(-1.6, 0, -distance);
  scene.add(model);
  const camera = new PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 250);
  camera.position.set(-1.45, EYE, 0);
  camera.lookAt(-1.45, EYE - 0.4, -10);
  stats[id] = drawn(() => renderer.render(scene, camera));
}

if (view === 'line') grid(close, false);
else if (view === 'seat') grid((camera, model, w, h) => seat(camera, model, w, h, distance), true);
else if (view === 'street') street();
else one();

/** Moving every part for a while must not build anything or leave anything behind. */
function move(): { geometries: number; programs: number; moved: number } {
  const all = ids.map((id) => CAST_LIST[id].make());
  const scene = lit();
  const camera = new PerspectiveCamera(60, 2, 0.3, 900);
  camera.position.set(0, 3, 30);
  all.forEach((model, i) => {
    model.position.x = (i - 12) * 2;
    scene.add(model);
  });
  const pose = () => {
    const values: number[] = [];
    scene.traverse((o) => {
      values.push(o.rotation.x, o.rotation.z, o.scale.y, o.visible ? 1 : 0);
      if (o instanceof InstancedMesh) values.push(...(o.instanceMatrix.array as Float32Array));
    });
    return values;
  };
  renderer.render(scene, camera);
  const before = pose();
  for (let t = 0; t < 20; t += 0.11) for (const model of all) (model.userData.step as ((s: number) => void) | undefined)?.(t);
  renderer.render(scene, camera);
  const geometries = renderer.info.memory.geometries;
  for (const model of all) (model.userData.step as ((s: number) => void) | undefined)?.(7.35);
  renderer.render(scene, camera);
  const after = pose();
  return {
    geometries: renderer.info.memory.geometries - geometries,
    programs: renderer.info.programs!.length,
    moved: after.filter((value, i) => Math.abs(value - before[i]!) > 0.01).length,
  };
}

const triangles = (model: Object3D) => {
  let sum = 0;
  model.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const g = o.geometry;
    sum += ((g.index?.count ?? g.getAttribute('position').count) / 3) * (o instanceof InstancedMesh ? o.count : 1);
  });
  return sum;
};

const draws = (model: Object3D) => {
  let sum = 0;
  model.traverse((o) => {
    if (o instanceof Mesh) sum++;
  });
  return sum;
};

const table = ids.map((id) => {
  const model = CAST_LIST[id].make();
  return { id, draws: draws(model), triangles: triangles(model) };
});

Object.assign(window, { report: { stats, table, programs: renderer.info.programs!.length }, move });
document.body.dataset.ready = 'true';
