/**
 * Test page only, never built into the game.
 * `?view=signs&d=40` every road sign at its true size from the driver's seat,
 * `d` metres ahead. `?view=street&cam=tilted&s=62` the draft junction with the
 * game's own scene, `s` metres up the side road, with eight road users added.
 * `cam` is `tilted`, `driver`, `mirror` or `over`.
 */
import { Color, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { loadLevel } from '../../../src/app/loader.ts';
import { addPathScenery } from '../../../src/app/scene/pathScenery.ts';
import { createCameras } from '../../../src/render/player/cameras.ts';
import { drawActor } from '../../../src/render/cast/drawn.ts';
import { createGreyScene } from '../../../src/render/greyScene.ts';
import { Parts, place } from '../../../src/render/kit.ts';
import { MIRROR_LAYER } from '../../../src/render/player/mirrors.ts';
import { DAYLIGHT } from '../../../src/render/palette.ts';
import { createRenderer } from '../../../src/render/renderer.ts';
import { addSign, SIGN_KINDS } from '../../../src/render/road/signs.ts';
import { addLights } from '../../../src/render/road/sky.ts';
import { lanePoint } from '../../../src/sim/road/lane.ts';
import { slopeAt } from '../../../src/sim/road/surface.ts';
import type { ActorType, DriveInput } from '../../../src/sim/types.ts';
import { createSim } from '../../../src/sim/world.ts';

const query = new URLSearchParams(location.search);
const canvas = document.querySelector('canvas')!;
const done = (report: object) => {
  Object.assign(window, { report });
  document.body.dataset.ready = 'true';
};

/** Six across; every cell is cut from the driver's full picture, so a sign keeps its true size. */
function signs(distance: number): void {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(devicePixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);
  const columns = 5;
  const rows = Math.ceil(SIGN_KINDS.length / columns);
  const w = Math.floor(innerWidth / columns);
  const h = Math.floor(innerHeight / rows);
  renderer.setScissorTest(true);
  const cells = SIGN_KINDS.map((kind, i) => {
    const scene = new Scene();
    scene.background = new Color(DAYLIGHT.sky);
    addLights(scene);
    const parts = new Parts();
    addSign(parts, kind, place(0, 0, -distance));
    scene.add(parts.mesh(kind));
    const camera = new PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 250);
    camera.position.set(0, 1.2, 0);
    camera.lookAt(0, 1.2, -10);
    camera.updateMatrixWorld();
    const centre = (0.5 - (1.86 - 1.2) / distance / Math.tan(Math.PI / 6) / 2) * innerHeight;
    camera.setViewOffset(innerWidth, innerHeight, innerWidth / 2 - w / 2, centre - h / 2, w, h);
    const x = (i % columns) * w;
    const y = Math.floor(i / columns) * h;
    renderer.setViewport(x, innerHeight - y - h, w, h);
    renderer.setScissor(x, innerHeight - y - h, w, h);
    renderer.render(scene, camera);
    return { kind, x, y, w, h };
  });
  done({ cells });
}

async function street(): Promise<void> {
  const { level, roads } = await loadLevel('town.1');
  const stem = 'town-t1-stem';
  const s = Number(query.get('s') ?? 62);
  const pass = level.passes[0]!;
  const at = { piece: stem, s, t: -1.5, kmh: 0 };
  const sign = (kind: string, station: number) => ({ id: `${kind}${station}`, type: `sign.${kind}` as const, piece: stem, s: station, side: 'left' as const });
  const sim = createSim(
    { levelId: level.id, pass: pass.id, variant: pass.variants[0]!.id, seed: 1, vehicle: 'small', gearbox: 'auto', pathHelp: 'full', assisted: false },
    { ...level, passes: [{ ...pass, start: at, restart: at }], props: [sign('sideRoadRight', 30), sign('pedestrianCrossing', 58), sign('giveWay', 76)] },
    roads,
  );
  const hold: DriveInput = {
    steer: 0, throttle: 0, brake: 1, frontBrake: 0, clutch: 0, handbrake: true, gear: null, look: null,
    horn: false, indicator: null, holdSpeed: false, door: null,
  };
  for (let i = 0; i < 12; i++) sim.step(hold);
  const { world, path } = sim;

  const renderer = createRenderer(canvas, 'low');
  const grey = createGreyScene({ path, outlines: world.outlines, vehicle: world.vehicle, actors: world.actors, town: sim.town });
  const dressing = addPathScenery(grey.scene, sim);
  const users: [ActorType, road: string, s: number, t: number][] = [
    ['car', 'town-t1-west', 20, -1.5], ['scooter', 'town-t1-west', 9, 1.5], ['lorry', 'town-t1-east', 40, -1.5], ['bus', 'town-t1-east', 18, 1.5],
    ['auto', 'town-t1-stem', 70, 1.5], ['cycle', 'town-t1-east', 6, -2], ['walker', 'town-t1-west', 5, -2], ['car', 'town-t1-west', 36, 1.5],
  ];
  for (const [type, road, station, t] of users) {
    const point = lanePoint(roads[road]!, station, t, false, { x: 0, z: 0, heading: 0 });
    const { model } = drawActor(type);
    model.position.set(point.x, 0, point.z);
    model.rotation.y = -point.heading + (t > 0 ? Math.PI : 0);
    model.traverse((o) => o.layers.enable(MIRROR_LAYER));
    grey.scene.add(model);
  }

  const which = query.get('cam') ?? 'tilted';
  const player = world.player;
  const cameras = createCameras(world.vehicle);
  renderer.resize(canvas.clientWidth, canvas.clientHeight);
  cameras.resize(canvas.clientWidth / canvas.clientHeight);
  let camera = cameras.camera;
  if (which === 'over' || which === 'mirror') {
    camera = new PerspectiveCamera(which === 'over' ? 55 : 40, canvas.clientWidth / canvas.clientHeight, 0.5, which === 'over' ? 250 : 120);
    camera.position.set(0, which === 'over' ? 26 : 1.2, which === 'over' ? 42 : -2);
    camera.lookAt(0, 1, which === 'over' ? 2 : 40);
    if (which === 'mirror') camera.layers.set(MIRROR_LAYER);
  } else {
    cameras.setView(which as 'tilted' | 'driver', true);
    cameras.update(0, player, slopeAt(roads[player.piece]!, player.s, player.rev), 0);
  }
  grey.update(player, world.actors, world.sight, which === 'driver', false);
  camera.updateMatrixWorld();
  dressing.step(0, player, camera);
  await renderer.warmUp(grey.scene, [camera]);
  renderer.draw(grey.scene, camera);
  done({ stats: renderer.stats() });
}

if (query.get('view') === 'signs') signs(Number(query.get('d') ?? 40));
else await street();
