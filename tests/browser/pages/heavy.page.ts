/**
 * Test page only, never built into the game. The bus, the lorry and the small
 * goods carrier on the P05 bend.
 * `?vehicle=bus|lorry|goodsCarrier&view=cab|front|rear|tilted|top|shapes`.
 * `window.show(state)` changes the player's state and draws again.
 */
import { Box3, Color, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { createBlindAreas } from '../../../src/render/road/blindAreas.ts';
import { makeTrafficBus, makeTrafficLorry } from '../../../src/render/traffic/cars.ts';
import { createCameras } from '../../../src/render/player/cameras.ts';
import { createControlsView, PANEL } from '../../../src/render/player/controlsView.ts';
import { createGreyScene } from '../../../src/render/greyScene.ts';
import { createMirrors } from '../../../src/render/player/mirrors.ts';
import { createRenderer } from '../../../src/render/renderer.ts';
import { createTraces } from '../../../src/render/road/traces.ts';
import { loadVehicle, vehiclePart } from '../../../src/render/vehicles/index.ts';
import { pointOnPath } from '../../../src/sim/path.ts';
import { slopeAt } from '../../../src/sim/road/surface.ts';
import type { Level, Pass, PlayerState, Road } from '../../../src/sim/types.ts';
import { coachPose } from '../../../src/sim/vehicle/coach.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { createSim } from '../../../src/sim/world.ts';
import P05 from '../../../roads/P05.json';
import level14 from '../../sim/rules/level14.json';

const query = new URLSearchParams(location.search);
const id = (query.get('vehicle') ?? 'bus') as 'bus' | 'lorry' | 'goodsCarrier';
const view = query.get('view') ?? 'cab';
const vehicle = VEHICLES[id];
const canvas = document.querySelector('canvas')!;
const road = P05 as unknown as Road;

/** Ours above the ones in traffic, as black shapes from the side, 48 px high. */
async function shapes(): Promise<void> {
  const ids = ['bus', 'lorry', 'goodsCarrier'] as const;
  for (const kind of ids) await loadVehicle(kind);
  const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(innerWidth, innerHeight, false);
  const scene = new Scene();
  scene.background = new Color(0xffffff);
  scene.overrideMaterial = new MeshBasicMaterial({ color: 0x000000 });
  const models = [...ids.map((kind) => vehiclePart(kind)!.make().car), makeTrafficBus(), makeTrafficLorry()];
  const sizes = models.map((m) => new Box3().setFromObject(m).getSize(new Vector3()).toArray());
  // 48 px for 3.2 m.
  const perPixel = 3.2 / 48;
  const camera = new OrthographicCamera(0, innerWidth * perPixel, innerHeight * perPixel - 1, -1, -60, 60);
  models.forEach((model, i) => {
    model.rotation.y = -Math.PI / 2;
    model.position.set(8 + (i % 3) * 13, i < 3 ? 6 : 0, 0);
    scene.add(model);
  });
  renderer.render(scene, camera);
  Object.assign(window, { report: { sizes } });
  document.body.dataset.ready = 'true';
}

async function drive(): Promise<void> {
  await loadVehicle(id);
  const base = { ...(level14 as unknown as Level), rules: [] };
  const passA = base.passes[0] as Pass;
  const start = { piece: 'P05', s: 34, t: -1.6, kmh: 0 };
  const level: Level = {
    ...base,
    passes: [{ ...passA, path: [{ piece: 'P05' }], start, restart: start, beats: [], bend: undefined, camera: [], variants: [{ id: 'empty', weight: 1, actors: [] }] }],
  };
  const sim = createSim(
    { levelId: level.id, pass: passA.id, variant: 'empty', seed: 1, vehicle: id, gearbox: 'auto', pathHelp: 'full', assisted: false },
    level,
    { P05: road },
  );
  const { world, path, progress } = sim;

  const renderer = createRenderer(canvas, 'medium');
  const grey = createGreyScene({ path, outlines: world.outlines, vehicle, actors: world.actors });
  const cabin = grey.scene.getObjectByName(`${id}Cab`)!;
  const traces = createTraces(vehicle);
  const blind = createBlindAreas(vehicle);
  grey.scene.add(traces.mesh, blind.mesh);
  const mirrors = createMirrors({ renderer, scene: grey.scene, car: cabin as never, cabin: cabin as never, others: grey.others });
  const panel = createControlsView(vehicle.gearControl, { longLever: id !== 'goodsCarrier' });
  const cameras = createCameras(vehicle);
  const aspect = canvas.clientWidth / canvas.clientHeight;
  renderer.resize(canvas.clientWidth, canvas.clientHeight);
  cameras.resize(aspect);
  cameras.setView(view === 'cab' ? 'driver' : 'tilted', true);
  const orbit = new PerspectiveCamera(35, aspect, 0.3, 300);
  const coach = coachPose(world.player, vehicle.gearControl);
  Object.assign(world.player, { air: vehicle.air?.full ?? 0, gear: 1 });
  const rest: Partial<PlayerState> = {};

  /** Follows the path, turning with it, so that the traces have something to show. */
  const at = { x: 0, y: 0, z: 0, heading: 0 };
  for (let u = progress.u - 22; u <= progress.u; u += 0.3) {
    pointOnPath(path, u, -1.6, at);
    Object.assign(world.player, at);
    traces.update(world.player);
  }

  function draw(state: Partial<PlayerState> = rest): Record<string, unknown> {
    const { player } = world;
    Object.assign(player, state);
    const inside = view === 'cab';
    const bend = pointOnPath(path, progress.u + 12, 0, at).heading - player.heading;
    cameras.update(1, player, slopeAt(road, player.s, player.rev), Math.atan2(Math.sin(bend), Math.cos(bend)));
    grey.update(player, world.actors, world.sight, inside, false, 0);
    blind.update(player, slopeAt(road, player.s, player.rev));
    blind.mesh.visible = query.has('blind');
    let camera = cameras.camera;
    if (view === 'top') {
      orbit.position.set(player.x, player.y + 45, player.z);
      orbit.up.set(Math.sin(player.heading), 0, -Math.cos(player.heading));
      orbit.lookAt(player.x, player.y, player.z);
      camera = orbit;
    }
    if (view === 'front' || view === 'rear') {
      const sin = Math.sin(player.heading);
      const cos = Math.cos(player.heading);
      const middle = vehicle.wheelbase / 2;
      const long = vehicle.length * 1.25 + 3;
      const [f, r] = view === 'front' ? [long * 0.75, -long * 0.65] : [-long * 0.7, -long * 0.6];
      orbit.position.set(player.x + (middle + f) * sin + r * cos, player.y + long * 0.3, player.z - (middle + f) * cos + r * sin);
      orbit.lookAt(player.x + middle * sin, player.y + 1.2, player.z - middle * cos);
      camera = orbit;
    }
    mirrors.prepare(performance.now(), world.actors, {}, inside);
    renderer.renderer.render(grey.scene, camera);
    const main = renderer.stats();
    coachPose(player, vehicle.gearControl, coach);
    panel.update(coach);
    if (inside) renderer.within({ x: 12, y: 128, width: PANEL.width, height: PANEL.height }, () => renderer.renderer.render(panel.scene, panel.camera));
    return { main, programs: renderer.renderer.info.programs?.length };
  }

  await mirrors.warmUp([cameras.camera]);
  renderer.newScene();
  draw();
  Object.assign(window, { show: (state: Partial<PlayerState>) => (draw(state), draw(state)), report: draw() });
  document.body.dataset.ready = 'true';
}

if (view === 'shapes') void shapes();
else void drive();
