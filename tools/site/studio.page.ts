/** Draws the game's own models on a clear background: `?model=player` a vehicle, `?sign=hump` a road sign. */
import { Box3, type Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import * as cars from '../../src/render/traffic/cars.ts';
import { makeRiddenTwoWheeler } from '../../src/render/traffic/twoWheelers.ts';
import { makeAuto } from '../../src/render/vehicles/auto.ts';
import { makeBus } from '../../src/render/vehicles/bus.ts';
import { makeLorry } from '../../src/render/vehicles/lorry.ts';
import { Parts, place } from '../../src/render/kit.ts';
import { addSign, type SignKind } from '../../src/render/road/signs.ts';
import { addLights } from '../../src/render/road/sky.ts';

const MODELS: Record<string, () => Object3D> = {
  player: () => cars.makePlayerCar('small'),
  larger: () => cars.makePlayerCar('larger'),
  scooter: () => makeRiddenTwoWheeler('scooter').model,
  motorcycle: () => makeRiddenTwoWheeler('motorcycle').model,
  auto: () => makeAuto().car,
  bus: () => makeBus().car,
  lorry: () => makeLorry().car,
};

const canvas = document.querySelector('canvas')!;
const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setSize(innerWidth, innerHeight);

const scene = new Scene();
const [, sun] = addLights(scene);
sun.position.set(-4, 7, 5);

function signPost(kind: SignKind): Object3D {
  const parts = new Parts();
  addSign(parts, kind, place(0, 0, 0));
  return parts.mesh(kind);
}

const query = new URLSearchParams(location.search);
const sign = query.get('sign') as SignKind | null;
const model = sign ? signPost(sign) : MODELS[query.get('model') ?? 'player']();
scene.add(model);
const box = new Box3().setFromObject(model);
const centre = box.getCenter(new Vector3());
const radius = box.getSize(new Vector3()).length() / 2;

const camera = new PerspectiveCamera(24, innerWidth / innerHeight, 0.1, 500);
// A sign faces +z and is read from nearly straight on.
const from = (sign ? new Vector3(-0.15, 0.05, 1) : new Vector3(-1, 0.5, 0.85)).normalize();
camera.position.copy(centre).addScaledVector(from, radius / Math.sin((camera.fov * Math.PI) / 360));
camera.lookAt(centre);
renderer.render(scene, camera);
canvas.dataset.ready = '';
