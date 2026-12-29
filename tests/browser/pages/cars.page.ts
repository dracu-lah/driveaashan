/** Test page only, never built into the game. `?view=sheet|shapes|driver|seat`, `&car=larger`. */
import {
  Box3,
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { CarId } from '../../../src/sim/types.ts';
import { CARS } from '../../../src/sim/vehicle/index.ts';
import { makeCabin } from '../../../src/render/player/cabin.ts';
import * as cars from '../../../src/render/traffic/cars.ts';
import * as people from '../../../src/render/traffic/people.ts';
import { DAYLIGHT, MODEL_COLOURS } from '../../../src/render/palette.ts';
import { addLights } from '../../../src/render/road/sky.ts';

const MODELS: Record<string, () => Object3D> = {
  'player small': () => cars.makePlayerCar('small'),
  'player larger': () => cars.makePlayerCar('larger'),
  'parked small': () => cars.makeParkedCar('small'),
  'parked larger': () => cars.makeParkedCar('larger', 'maroon'),
  scooter: () => cars.makeScooter(),
  cycle: () => cars.makeCycle(),
  auto: () => cars.makeAutoRickshaw(),
  van: () => cars.makeVan(),
  lorry: () => cars.makeTrafficLorry(),
  bus: () => cars.makeTrafficBus(),
  'walker 1': () => people.makeWalker(0),
  'walker 2': () => people.makeWalker(1),
  'walker 3': () => people.makeWalker(2),
  'walker 4': () => people.makeWalker(3),
  child: () => people.makeWalker(4),
  'walker 6': () => people.makeWalker(5),
  dog: () => people.makeDog(),
};

const query = new URLSearchParams(location.search);
const view = query.get('view') ?? 'sheet';
const carId = (query.get('car') ?? 'small') as CarId;
const width = innerWidth;
const height = innerHeight;

const renderer = new WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: true });
renderer.setSize(width, height);
renderer.info.autoReset = false;

function lit(background: number): Scene {
  const scene = new Scene();
  scene.background = new Color(background);
  const sun = new DirectionalLight(0xfff1d8, 2.2);
  sun.position.set(-4, 6, -3);
  scene.add(new HemisphereLight(0xcfe3f2, 0x7a6a55, 1.6), sun);
  return scene;
}

function label(text: string, x: number, y: number): void {
  const span = document.createElement('span');
  span.textContent = text;
  span.style.left = `${x}px`;
  span.style.top = `${y}px`;
  document.body.append(span);
}

interface Stat {
  triangles: number;
  calls: number;
  size: [number, number, number];
  bodyWidth: number;
}

function measure(model: Object3D): Stat {
  const scene = lit(0);
  scene.add(model);
  const camera = new OrthographicCamera(-8, 8, 8, -8, 0.1, 100);
  camera.position.set(20, 8, -20);
  camera.lookAt(0, 0, 0);
  renderer.info.reset();
  renderer.render(scene, camera);
  const size = new Box3().setFromObject(model).getSize(new Vector3());
  // Width below the wing mirrors, which car widths leave out.
  let low = 0;
  model.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const p = o.geometry.getAttribute('position');
    const v = new Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      if (v.y < 0.9) low = Math.max(low, Math.abs(v.x));
    }
  });
  return { ...renderer.info.render, size: [size.x, size.y, size.z], bodyWidth: low * 2 };
}

function cell(x: number, y: number, w: number, h: number): void {
  renderer.setViewport(x, height - y - h, w, h);
  renderer.setScissor(x, height - y - h, w, h);
}

function sheet(): void {
  const columns = 5;
  const w = width / columns;
  const h = height / Math.ceil(Object.keys(MODELS).length / columns);
  Object.entries(MODELS).forEach(([name, make], i) => {
    const scene = lit(i % 2 ? 0xd5dadd : 0xdfe3e6);
    const model = make();
    scene.add(model);
    const box = new Box3().setFromObject(model);
    const centre = box.getCenter(new Vector3());
    const radius = box.getSize(new Vector3()).length() / 2;
    const camera = new PerspectiveCamera(22, w / h, 0.1, 200);
    const from = new Vector3(-0.75, 0.38, -0.65).normalize();
    camera.position.copy(centre).addScaledVector(from, radius * 5.6);
    camera.lookAt(centre);
    cell((i % columns) * w, Math.floor(i / columns) * h, w, h);
    renderer.render(scene, camera);
    label(name, (i % columns) * w + 6, Math.floor(i / columns) * h + 4);
  });
}

/** Flat black, 48 px tall: side view above, rear view below. */
function shapes(): void {
  const black = new MeshBasicMaterial({ color: 0 });
  renderer.setClearColor(0xdfe3e6);
  renderer.clear();
  for (const [row, side] of [true, false].entries()) {
    let x = 10;
    let y = 20 + row * 260;
    for (const [name, make] of Object.entries(MODELS)) {
      const scene = new Scene();
      scene.background = new Color(0xdfe3e6);
      scene.overrideMaterial = black;
      const model = make();
      scene.add(model);
      const box = new Box3().setFromObject(model);
      const centre = box.getCenter(new Vector3());
      const size = box.getSize(new Vector3());
      const px = 48 / size.y;
      const w = Math.ceil((side ? size.z : size.x) * px) + 4;
      if (x + Math.max(w, 70) > width) {
        x = 10;
        y += 80;
      }
      const camera = new OrthographicCamera(-w / 2 / px, w / 2 / px, 26 / px, -26 / px, 0.1, 100);
      camera.position.copy(centre).add(new Vector3(side ? -30 : 0, 0, side ? 0 : 30));
      camera.lookAt(centre);
      cell(x, y, w, 52);
      renderer.render(scene, camera);
      label(name, x, y + 54);
      x += Math.max(w, 70) + 16;
    }
  }
}

/** A strip from `near(s)` to `far(s)` along a left-hand bend. `t` is metres right of centre. */
function strip(near: [t: number, y: number], far: [t: number, y: number], colour: number): Mesh {
  const points: number[] = [];
  const at = (s: number, [t, y]: [number, number]): number[] => {
    const radius = 22;
    const a = Math.max(0, s - 8) / radius;
    const x = a ? radius * (Math.cos(a) - 1) : 0;
    const z = -Math.min(s, 8) - radius * Math.sin(a);
    return [x + t * Math.cos(a) + 0.4, y, z - t * Math.sin(a)];
  };
  for (let s = -4; s < 40; s += 1) {
    const [a, b, c, d] = [at(s, near), at(s, far), at(s + 1, near), at(s + 1, far)];
    points.push(...a, ...b, ...c, ...c, ...b, ...d);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(points, 3));
  g.computeVertexNormals();
  return new Mesh(g, new MeshLambertMaterial({ color: colour, side: 2, flatShading: true }));
}

function driver(): number {
  const scene = lit(0xbfd3e0);
  scene.add(
    strip([-60, -0.02], [60, -0.02], 0x55763a),
    strip([-1.9, 0], [1.9, 0], 0x55515a),
    strip([-1.85, 0.01], [-1.73, 0.01], 0xf6ecd2),
    strip([1.73, 0.01], [1.85, 0.01], 0xf6ecd2),
    strip([-2.9, 0], [-3.3, 2], 0xc9603a),
    strip([-3.3, 2], [-6, 2.3], 0x3f8f46),
  );
  const auto = cars.makeAutoRickshaw();
  auto.position.set(0.2, 0, -15);
  auto.rotation.y = Math.PI - 0.25;
  const walker = people.makeWalker(1);
  walker.position.set(2.6, 0, -11);
  const cabin = makeCabin(carId);
  scene.add(auto, walker, cabin);

  const { eye } = CARS[carId];
  const camera = new PerspectiveCamera(60, width / height, 0.1, 200);
  camera.position.set(eye.right, eye.height, -eye.ahead);
  renderer.render(scene, camera);

  // Highest point of the dashboard and wheel on screen, -1 bottom to 1 top.
  let highest = -1;
  const v = new Vector3();
  cabin.traverse((o) => {
    if (!(o instanceof Mesh) || (o.name !== 'dash' && o.name !== 'wheel')) return;
    const p = o.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      if (v.z > -camera.near) continue;
      v.applyMatrix4(camera.projectionMatrix);
      if (Math.abs(v.x) <= 1) highest = Math.max(highest, v.y);
    }
  });
  return highest;
}

/** Each vehicle as the driver sees it: its true size on a 640x360 screen, in the game's light. */
function seat(): void {
  const names = ['bus', 'lorry', 'auto', 'van', 'parked small', 'scooter'];
  const rows: [metres: number, turn: number][] = [[15, Math.PI - 0.2], [15, 0.2], [25, Math.PI - 0.5], [40, Math.PI]];
  const [w, h] = [width / names.length, height / rows.length];
  rows.forEach(([metres, turn], row) => {
    names.forEach((name, i) => {
      const scene = lit(DAYLIGHT.sky);
      scene.children = [];
      addLights(scene);
      const road = new Mesh(new PlaneGeometry(400, 400), new MeshLambertMaterial({ color: MODEL_COLOURS.grass }));
      const tar = new Mesh(new PlaneGeometry(7, 400), new MeshLambertMaterial({ color: 0x5f5d69 }));
      road.rotation.x = tar.rotation.x = -Math.PI / 2;
      road.position.y = -0.02;
      const model = MODELS[name]!();
      model.position.set(0, 0, -metres);
      model.rotation.y = turn;
      scene.add(road, tar, model);
      const camera = new PerspectiveCamera(60, 16 / 9, 0.3, 200);
      camera.position.set(0, 1.2, 0);
      camera.updateMatrixWorld();
      const at = new Vector3(0, 1.1, -metres).project(camera);
      camera.setViewOffset(640, 360, ((at.x + 1) / 2) * 640 - w / 2, ((1 - at.y) / 2) * 360 - h / 2, w, h);
      cell(i * w, row * h, w, h);
      renderer.render(scene, camera);
      label(`${name} ${metres} m`, i * w + 3, row * h + 2);
    });
  });
}

let dashTop: number | null = null;
if (view === 'driver') dashTop = driver();
else if (view === 'seat') {
  renderer.setScissorTest(true);
  seat();
}
else {
  renderer.setScissorTest(true);
  if (view === 'shapes') {
    renderer.setScissorTest(false);
    renderer.setClearColor(0xdfe3e6);
    renderer.clear();
    renderer.setScissorTest(true);
    renderer.autoClear = false;
    shapes();
  } else sheet();
}

renderer.setScissorTest(false);
const canvas = renderer.domElement;
const shot = canvas.toDataURL();
const stats = Object.fromEntries(Object.entries(MODELS).map(([name, make]) => [name, measure(make())]));
const cabin = measure(makeCabin(carId));
// Measuring draws over the canvas, so put the picture back.
const picture = new Image();
picture.src = shot;
picture.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:${height}px`;
await picture.decode();
canvas.after(picture);
Object.assign(window, { report: { stats: { ...stats, cabin }, dashTop } });
document.body.dataset.ready = 'true';
