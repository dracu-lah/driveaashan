/**
 * The picture of a question: a small piece of road built from our own signs and
 * models, drawn once to a still image. Nothing moves and no file is loaded.
 */
import { BoxGeometry, Color, Mesh, type Object3D, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Question } from '../friends/questions.ts';
import { makeAutoRickshaw, makeTrafficLorry, makeParkedCar, makeScooter, makeVan } from './traffic/cars.ts';
import { makePushcart } from './cast/vehicles.ts';
import { leafMaterial } from './clay.ts';
import { Parts, place } from './kit.ts';
import { buildTeaStall } from './landmarks/teaStall.ts';
import { kindGeometry, KINDS } from './road/plants.ts';
import { ROAD_COLOURS } from './road/roadMesh.ts';
import { addSign } from './road/signs.ts';
import { addAir } from './road/sky.ts';

const WIDTH = 480;
const HEIGHT = 320;
/** Where a bending road stops being straight. */
const BEND_FROM = -6;

interface Shot {
  from: [number, number, number];
  to: [number, number, number];
  rain?: boolean;
  /** Width of the road; the default has two lanes. */
  road?: number;
  /** The road bends away to the right of the driver behind a bank. */
  bend?: boolean;
  set(scene: Scene, ground: Parts): void;
}

function put(scene: Scene, model: Object3D, x: number, z: number, turn = 0, rise = 0): void {
  model.position.set(x, rise, z);
  model.rotation.y = turn;
  scene.add(model);
}

const SHOULDER = 0.45;

/** A flat piece of road in the driving road's own colours. */
function paved(ground: Parts, colour: number, width: number, y: number, length: number, x: number, z: number, turn = 0): void {
  const tint = new Color(colour);
  ground.add(new BoxGeometry(width, 0.02, length), 'white', place(x, y, z, 0, turn), () => tint);
}

/** Traffic keeps left: the driver looks along -z from x = -1.5. */
const DRIVER: Pick<Shot, 'from' | 'to'> = { from: [-2.4, 3.4, 8], to: [0, 0.6, -5] };
const AWAY = 0;
const ONCOMING = Math.PI;

const SIGN: Shot = {
  from: [-3.4, 1.9, 4.6],
  to: [-4, 1.55, 0],
  set() {},
};

function bendShot(rain: boolean): Shot {
  return { ...DRIVER, bend: true, rain, set: (scene) => put(scene, makeAutoRickshaw(), -1.5, -4, AWAY) };
}

/** By question number; a question not listed gets the plain road. */
const SHOTS: Record<number, Shot> = {
  11: {
    from: [-4.5, 3.6, 8],
    to: [0, 0.8, -2],
    road: 4,
    set(scene) {
      put(scene, makeParkedCar('small', 'teal'), -0.6, 2.5, AWAY);
      put(scene, makeParkedCar('larger', 'maroon'), 0.6, -6, ONCOMING);
    },
  },
  20: {
    from: [-3, 4.5, 11],
    to: [0, 0, -3],
    road: 4,
    set(scene, ground) {
      ground.box('concreteDeep', 2.6, 0.02, 5, -3, 0.01, 4);
      put(scene, makeParkedCar('small', 'teal'), -0.5, -0.5, AWAY);
      put(scene, makeParkedCar('larger', 'cream'), 0.4, -11, ONCOMING);
    },
  },
  21: {
    from: [0.6, 3.2, 7],
    to: [-3, 0.8, -4],
    set(scene) {
      put(scene, makePushcart(), -4, -3, AWAY);
      const stall = new Parts();
      buildTeaStall(stall);
      put(scene, stall.group('stall'), -6.4, -6, Math.PI / 2);
    },
  },
  22: bendShot(false),
  23: { ...DRIVER, bend: true, set() {} },
  24: bendShot(true),
  25: { ...DRIVER, bend: true, set() {} },
  26: { from: [-2, 6, 9], to: [0, 0, -6], bend: true, set: (scene) => put(scene, makeTrafficLorry(), 1.6, -13, ONCOMING) },
  27: {
    from: [1.6, 4.4, 8],
    to: [-1.2, 0.4, -2],
    set: (scene) => put(scene, makeParkedCar('small', 'teal'), -1.5, 0, AWAY),
  },
  28: {
    ...DRIVER,
    set(scene, ground) {
      ground.box('dark', 6, 0.02, 1.1, 0, 0.02, -4);
      put(scene, makeScooter(), -1.5, -5.6, AWAY, 0.14);
    },
  },
  31: {
    from: [1.6, 3, 8],
    to: [-1.5, 0.8, -3],
    set(scene) {
      put(scene, makeParkedCar('small', 'teal'), -2.2, 1.5, AWAY);
      put(scene, makeVan(), -2.3, -4.5, AWAY);
    },
  },
  37: {
    ...DRIVER,
    road: 4,
    set(scene, ground) {
      put(scene, makeAutoRickshaw(), 0.6, -5, ONCOMING);
      for (const x of [0.35, 0.85]) ground.box('lamp', 0.22, 0.22, 0.05, x, 1, -3.55);
    },
  },
};

export function stage(question: Question): { scene: Scene; shot: Shot } {
  const sign = question.picture && 'sign' in question.picture ? question.picture.sign : null;
  const shot = sign ? SIGN : (SHOTS[question.n] ?? { ...DRIVER, set() {} });
  const scene = new Scene();
  addAir(scene, { rain: shot.rain });
  const ground = new Parts();
  const width = shot.road ?? 6;
  ground.box('grass', 200, 0.1, 200, 0, -0.07, 0);
  const straight = shot.bend ? 34 : 120;
  const middle = shot.bend ? BEND_FROM + straight / 2 : 0;
  paved(ground, ROAD_COLOURS.shoulder, width + 2 * SHOULDER, -0.01, straight, 0, middle);
  paved(ground, ROAD_COLOURS.asphalt, width, 0, straight, 0, middle);
  for (const side of [-1, 1]) ground.box('white', 0.12, 0.01, straight, side * (width / 2 - 0.16), 0.02, middle);
  if (shot.bend) curve(scene, ground, width);
  for (let z = shot.bend ? BEND_FROM : -48; z < 12; z += 4) ground.box('white', 0.12, 0.01, 1.8, 0, 0.02, z);
  if (sign) addSign(ground, sign, place(-width / 2 - 1, 0, 0));
  scene.add(ground.mesh('ground'));
  shot.set(scene, ground);
  const extra = ground.triangles ? ground.mesh('extra') : null;
  if (extra) scene.add(extra);
  plants(scene, width);
  return { scene, shot };
}

/** The road goes on to the right, behind a thicket that hides what comes. */
function curve(scene: Scene, ground: Parts, width: number): void {
  for (let d = 0; d < 24; d += 1) {
    const x = 0.045 * d * d;
    const turn = -Math.atan(0.09 * d);
    const z = BEND_FROM - d;
    paved(ground, ROAD_COLOURS.shoulder, width + 2 * SHOULDER, -0.008 + d * 0.0001, 2.2, x, z, turn);
    paved(ground, ROAD_COLOURS.asphalt, width, 0.002 + d * 0.0001, 2.2, x, z, turn);
    for (const side of [-1, 1]) {
      const out = side * (width / 2 - 0.16);
      ground.box('white', 0.12, 0.01, 2.2, x + out * Math.cos(turn), 0.02, z - out * Math.sin(turn), 0, turn);
    }
  }
  for (const [x, z, size] of [[5.5, -6, 1], [6.5, -9, 1.3], [8.5, -12, 1.5], [6, -3, 0.8], [11, -13, 1.5], [9, -7, 1.4]]) {
    const thicket = new Mesh(kindGeometry('grove'), leafMaterial);
    thicket.scale.setScalar(size);
    put(scene, thicket, x, z, x);
  }
}

/** Trees and bushes along both sides, at fixed places so the picture never changes. */
function plants(scene: Scene, width: number): void {
  for (let i = 0; i < 18; i++) {
    const side = i % 2 ? 1 : -1;
    const plant = new Mesh(kindGeometry(KINDS[(i * 3) % KINDS.length]), leafMaterial);
    put(scene, plant, side * (width / 2 + 5 + ((i * 7) % 9)), 4 - i * 3 - ((i * 5) % 4), i);
  }
}

export function createPictures() {
  const cache = new Map<number, string>();
  let renderer: WebGLRenderer | null = null;
  return {
    /** An image address, or null for a question without a picture or without WebGL. */
    of(question: Question): string | null {
      if (!question.picture) return null;
      const made = cache.get(question.n);
      if (made) return made;
      try {
        renderer ??= new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      } catch {
        return null;
      }
      renderer.setSize(WIDTH, HEIGHT, false);
      const { scene, shot } = stage(question);
      const camera = new PerspectiveCamera(45, WIDTH / HEIGHT, 0.1, 400);
      camera.position.set(...shot.from);
      camera.lookAt(...shot.to);
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL('image/png');
      cache.set(question.n, url);
      return url;
    },
    destroy(): void {
      renderer?.dispose();
      renderer?.forceContextLoss();
      renderer = null;
      cache.clear();
    },
  };
}
