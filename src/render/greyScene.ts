/**
 * The picture of one pass: light and sky, road, solid outlines, the player's
 * vehicle and the other road users. Everything it shows is read from the
 * simulation.
 */
import {
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PlaneGeometry,
  Scene,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Path } from '../sim/path.ts';
import { slopeAt } from '../sim/road/surface.ts';
import { isPassenger } from '../sim/stops.ts';
import { createPaving, junctionsOn } from '../sim/town/box.ts';
import type { Town } from '../sim/town/town.ts';
import type { Recorded } from './town/sheet.ts';
import type { ActorState, CarParams, Outline, PlayerState, SightState } from '../sim/types.ts';
import { createBlobs } from './blobs.ts';
import { makeCabin } from './player/cabin.ts';
import { drawActor } from './cast/drawn.ts';
import * as cars from './traffic/cars.ts';
import { createFade } from './fade.ts';
import { createPlayerBike, type RideLook } from './player/playerBike.ts';
import { vehiclePart } from './vehicles/index.ts';
import { type ModelColour, Parts } from './kit.ts';
import { MIRROR_LAYER } from './player/mirrors.ts';
import { buildChunk, buildLeadIn, CHUNK } from './road/roadMesh.ts';
import { createSightShade } from './road/sightShade.ts';
import { standStill } from './still.ts';
import { buildBox } from './town/box.ts';
import { createGates } from './town/gate.ts';
import { createLamps } from './town/lamp.ts';
import { createNight } from './town/night.ts';
import { addAir } from './road/sky.ts';
import { createWithin } from './road/within.ts';
import { createBlindAreas } from './road/blindAreas.ts';
import { createTraces } from './road/traces.ts';

/** Radians of steering wheel for one radian at the road wheels. */
const WHEEL_RATIO = 14;
/** The floor runs this far past the roads, metres. */
const BEYOND = 750;
/** Road users further than this are a few pixels and are not drawn, metres. */
const STREET = 110;
/** The roads off the path are merged by squares this wide, metres. */
const SQUARE = 120;
/** Banks reach this far under their foot, so the falling verge leaves no gap. */
const SINK = 1;

const SOLID: Record<Outline['type'], [side: ModelColour, top: ModelColour]> = {
  bank: ['brown', 'green'],
  wall: ['silver', 'greyHair'],
  vehicle: ['dark', 'dark'],
  building: ['cream', 'maroon'],
};

/** An outline pushed up from its foot to its top. Its points run out along one face and back along the other. */
function solid(parts: Parts, { type, points, bottom, top }: Outline): void {
  const [side, cap] = SOLID[type];
  const low = bottom - SINK;
  const n = points.length;
  const face = (corners: [i: number, y: number][], colour: ModelColour) => {
    const data = new Float32Array([0, 1, 2, 0, 2, 3].flatMap((k) => {
      const [i, y] = corners[k]!;
      return [points[i]!.x, y, points[i]!.z];
    }));
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(data, 3));
    parts.add(g, colour);
  };
  // Seen from above the points may run either way, so each face is added both ways.
  const both = (corners: [number, number][], colour: ModelColour) => {
    face(corners, colour);
    face([...corners].reverse(), colour);
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    both([[i, low], [j, low], [j, top], [i, top]], side);
  }
  for (let i = 0; i < n / 2 - 1; i++) both([[i, top], [i + 1, top], [n - 2 - i, top], [n - 1 - i, top]], cap);
}

interface GreySceneSpec {
  path: Path;
  outlines: Outline[];
  vehicle: CarParams;
  actors: ActorState[];
  /** The street-life look of each road user that has one; the rest get the plain model of their type. */
  looks?: Record<string, string>;
  rain?: boolean;
  /** Lines and areas a level draws to teach with. */
  picture?: { traces?: boolean; blindAreas?: boolean };
  /** The evening sun, low ahead of a driver going north. */
  lowSun?: boolean;
  /** `Sim.town`: its lamps, gates and night are drawn from it. */
  town?: Town;
}

export function createGreyScene({ path, outlines, vehicle, actors, looks, picture, rain = false, lowSun = false, town }: GreySceneSpec) {
  const scene = new Scene();
  const lights = addAir(scene, { rain, lowSun, night: town?.world.light === 'night' });
  // A mirror needs the same lights, or three would build other programs for it.
  const inMirrors = (object: Object3D) => object.traverse((o) => o.layers.enable(MIRROR_LAYER));
  lights.forEach(inMirrors);

  const shade = createSightShade();
  const chunks: Object3D[] = [];
  // A turn is paved by its junction's box. Arms off the path are drawn too, with no hidden road on them.
  const arms = createPaving(path).arms.filter((arm) => !path.pieces.some((p) => p.road.id === arm.id));
  const roads = [...path.pieces.filter((p) => !p.road.turn), ...arms.map((road) => ({ road, rev: false, start: -1e6 }))];
  const paintFor = (piece: (typeof roads)[number]) => ({ road: shade.material(piece), lines: shade.material(piece, true) });
  // No road of an arm is ever hidden, so all arms share one paint, and near ones are one mesh.
  const armPaint = arms.length ? paintFor(roads.at(-1)!) : undefined;
  const armSquares = new Map<string, Object3D[]>();
  for (const piece of roads) {
    const arm = arms.includes(piece.road);
    const paint = arm ? armPaint! : paintFor(piece);
    for (let from = 0; from < piece.road.length; from += CHUNK) {
      const chunk = buildChunk(piece.road, from, Math.min(piece.road.length, from + CHUNK), paint);
      inMirrors(chunk);
      if (!arm) {
        scene.add(chunk);
        chunks.push(chunk);
        continue;
      }
      const row = Math.floor(from / piece.road.step);
      const key = `${Math.floor(piece.road.x[row]! / SQUARE)},${Math.floor(piece.road.z[row]! / SQUARE)}`;
      armSquares.set(key, [...(armSquares.get(key) ?? []), chunk]);
    }
  }
  for (const near of armSquares.values()) {
    const merged = new Group();
    merged.add(...standStill(near));
    scene.add(merged);
    chunks.push(merged);
  }

  for (const junction of junctionsOn(path)) {
    const box = buildBox(junction);
    inMirrors(box);
    scene.add(box);
  }

  const traces = picture?.traces ? createTraces(vehicle) : undefined;
  const blind = picture?.blindAreas ? createBlindAreas(vehicle) : undefined;
  if (blind) blind.mesh.visible = true;
  for (const drawn of [traces, blind]) if (drawn) scene.add(drawn.mesh);

  const fixed = new Parts();
  const [first] = path.pieces;
  const leadIn = buildLeadIn(first!.road, first!.rev);
  inMirrors(leadIn);
  scene.add(leadIn);
  chunks.push(leadIn);
  for (const outline of outlines) solid(fixed, outline);
  // One flat floor under the lowest road, so no gap shows the sky.
  const xs = roads.flatMap((p) => p.road.x);
  const zs = roads.flatMap((p) => p.road.z);
  const [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const floor = new PlaneGeometry(east - west + 2 * BEYOND, south - north + 2 * BEYOND);
  floor.rotateX(-Math.PI / 2);
  floor.translate((west + east) / 2, Math.min(...path.pieces.flatMap((p) => p.road.y)) - 1.5, (north + south) / 2);
  fixed.add(floor, 'grass');
  const still = fixed.mesh('solids');
  still.matrixAutoUpdate = false;
  inMirrors(still);
  scene.add(still);

  // A two-wheeler or a loaded part moves itself; a car is moved here.
  const own = vehicle.id === 'scooter' || vehicle.id === 'motorcycle' ? createPlayerBike(vehicle.id) : vehiclePart(vehicle.model)?.make();
  const car = own?.car ?? cars.makePlayerCar(vehicle.id);
  const cabin = own?.cabin ?? makeCabin(vehicle.id);
  car.rotation.order = 'YXZ';
  cabin.rotation.order = 'YXZ';
  cabin.visible = false;
  // Two small white lamps at the back, lit in reverse.
  const rear = new Box3().setFromObject(car).max.z + 0.02;
  const lit = mergeGeometries([-0.55, 0.55].map((x) => new BoxGeometry(0.22, 0.12, 0.05).translate(x, 0.8, rear)));
  lit.setAttribute('color', new BufferAttribute(new Float32Array(lit.getAttribute('position').count * 3).fill(1), 3));
  lit.deleteAttribute('normal');
  lit.deleteAttribute('uv');
  // Vertex colours and no fog, like the sky, so that the two share one shader program.
  const lamps = new Mesh(lit, new MeshBasicMaterial({ vertexColors: true, fog: false }));
  lamps.visible = false;
  // Only the car shows its reverse lamps.
  if (!own) car.add(lamps);
  scene.add(car, cabin);

  const others = actors.map((actor) => {
    const { model, step } = drawActor(actor.type, looks?.[actor.id], isPassenger(actor.after));
    model.rotation.order = 'YXZ';
    inMirrors(model);
    scene.add(model);
    return { id: actor.id, model, step };
  });
  const blobs = createBlobs([car, ...others.map((o) => o.model)]);
  scene.add(blobs.mesh);
  const fades = others.map((o) => createFade(o.model));
  // Never seen: it only lets warm-up compile the fading program, also for mirrors.
  if (fades[0]) {
    const warm = new Mesh(fades[0].mesh.geometry, fades[0].material);
    warm.visible = false;
    inMirrors(warm);
    scene.add(warm);
  }

  const furniture = town ? [createLamps(town), createGates(town)] : [];
  for (const { object } of furniture) {
    inMirrors(object);
    scene.add(object);
  }
  const night = town && createNight(town, scene, lights);
  night?.objects.forEach(inMirrors);

  const near = createWithin(chunks);

  // A road user of another road stands on a piece that the learner's path has not.
  const standing = [path, ...Object.values(town?.tracks.paths ?? {})].flatMap((each) => each.pieces);

  function put(model: Object3D, pose: PlayerState | ActorState): void {
    const road = standing.find((p) => p.road.id === pose.piece)!.road;
    model.position.set(pose.x, pose.y, pose.z);
    model.rotation.set(Math.atan(slopeAt(road, pose.s, pose.rev)), -pose.heading, 0);
  }

  function putCar(player: PlayerState): void {
    put(car, player);
    cabin.position.copy(car.position);
    cabin.rotation.copy(car.rotation);
    lamps.visible = player.selector === 'R';
    // Suspension moves the body only; the wheels stay on the road.
    const body = car.getObjectByName('body')!;
    body.position.y = player.heave;
    body.rotation.set(player.pitch, 0, -player.roll);
    const wheels = car.userData.wheels as Object3D[];
    wheels[0]!.rotation.y = wheels[1]!.rotation.y = -player.steer;
    (cabin.userData.wheel as Mesh).rotation.z = -player.steer * WHEEL_RATIO;
  }

  /**
   * `inside` draws the cabin instead of the outside of the car. `revealAll`
   * draws road users the driver cannot see; only a paused or finished scene may.
   */
  function update(
    player: PlayerState,
    states: ActorState[],
    sight: SightState,
    inside: boolean,
    revealAll: boolean,
    dt = 1 / 60,
    ride?: RideLook,
    bright = false,
    lit: Recorded | undefined = town && { lamps: town.world.lamps, time: town.world.time },
  ): void {
    shade.update(sight);
    if (lit) for (const piece of furniture) piece.update(lit);
    night?.update(player, states, dt, revealAll, bright);
    near(player.x, player.z);
    if (own) own.update(player, ride);
    else putCar(player);
    // A heavy vehicle is long enough for the slope to move the driver's eye off the cab.
    if (vehicle.family === 'heavy') {
      const road = path.pieces.find((p) => p.road.id === player.piece)!.road;
      car.rotation.x = cabin.rotation.x = Math.atan(slopeAt(road, player.s, player.rev));
      blind?.update(player, slopeAt(road, player.s, player.rev));
    }
    traces?.update(player);
    car.visible = !inside;
    cabin.visible = inside;
    blobs.update(0, car, 1);
    for (let i = 0; i < others.length; i++) {
      const { model, step } = others[i]!;
      const state = states[i]!;
      put(model, state);
      step(state, dt);
      const close = Math.hypot(state.x - player.x, state.z - player.z) < STREET;
      blobs.update(i + 1, model, fades[i]!.update((state.visible || revealAll) && close, dt));
    }
  }

  return { scene, shade, car, cabin, others, update };
}
