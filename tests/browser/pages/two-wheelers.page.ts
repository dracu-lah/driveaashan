/**
 * Test page only, never built into the game. The simulation rides a scripted
 * run: away, through the P05 bend, brake, foot down.
 * `?vehicle=scooter|motorcycle&view=rider|tilted|replay|shapes&t=seconds`,
 * with `look=leftShoulder` and `motion=reduced`.
 */
import { Box3, Color, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { createCameras } from '../../../src/render/player/cameras.ts';
import { createControlsView, PANEL } from '../../../src/render/player/controlsView.ts';
import { createGreyScene } from '../../../src/render/greyScene.ts';
import { createMirrors } from '../../../src/render/player/mirrors.ts';
import { createRenderer } from '../../../src/render/renderer.ts';
import { makeRiderView } from '../../../src/render/player/riderView.ts';
import { makeRiddenTwoWheeler, type TwoWheelerId } from '../../../src/render/traffic/twoWheelers.ts';
import { pointOnPath } from '../../../src/sim/path.ts';
import { slopeAt } from '../../../src/sim/road/surface.ts';
import type { DriveInput, Level, LookTarget, Pass, Road } from '../../../src/sim/types.ts';
import { coachPose } from '../../../src/sim/vehicle/coach.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { createSim } from '../../../src/sim/world.ts';
import P05 from '../../../roads/P05.json';
import level14 from '../../sim/rules/level14.json';

const query = new URLSearchParams(location.search);
const id = (query.get('vehicle') ?? 'motorcycle') as TwoWheelerId;
const view = query.get('view') ?? 'rider';
const vehicle = VEHICLES[id];
const canvas = document.querySelector('canvas')!;

/** Both vehicles as black shapes from the side and the back, 48 px high. */
function shapes(): void {
  const renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(innerWidth, innerHeight, false);
  const scene = new Scene();
  scene.background = new Color(0xffffff);
  scene.overrideMaterial = new MeshBasicMaterial({ color: 0x000000 });
  const sizes: Record<string, [number, number, number]> = {};
  (['scooter', 'motorcycle'] as const).forEach((kind, i) => {
    const bare = makeRiddenTwoWheeler(kind, 'teal', false).model;
    sizes[kind] = new Box3().setFromObject(bare).getSize(new Vector3()).toArray();
    [bare, makeRiddenTwoWheeler(kind).model].forEach((model, ridden) => {
      model.rotation.y = -Math.PI / 2;
      model.position.set(i * 3 + 1, ridden ? 0 : 2.2, 0);
      scene.add(model);
    });
  });
  // 48 px for the rider's 1.7 m.
  const perPixel = 1.7 / 48;
  const camera = new OrthographicCamera(0, innerWidth * perPixel, innerHeight * perPixel - 0.3, -0.3, -20, 20);
  renderer.render(scene, camera);
  Object.assign(window, { report: { sizes } });
  document.body.dataset.ready = 'true';
}

async function ride(): Promise<void> {
  const base = { ...(level14 as unknown as Level), rules: [] };
  const passA = base.passes[0] as Pass;
  const start = { piece: 'P05', s: 30, t: -1.5, kmh: 0 };
  const level: Level = {
    ...base,
    passes: [{ ...passA, path: [{ piece: 'P05' }], start, restart: start, beats: [], bend: undefined, camera: [], variants: [{ id: 'empty', weight: 1, actors: [] }] }],
  };
  const sim = createSim(
    { levelId: level.id, pass: passA.id, variant: 'empty', seed: 1, vehicle: id, gearbox: 'auto', pathHelp: 'full', assisted: false },
    level,
    { P05 } as unknown as Record<string, Road>,
  );
  const { world, path, progress } = sim;
  const input: DriveInput = {
    steer: 0, throttle: 0, brake: 0, frontBrake: 0, clutch: 0, handbrake: false, gear: null, look: null,
    horn: false, indicator: null, holdSpeed: false, door: null,
  };
  const reducedMotion = query.get('motion') === 'reduced';
  const look = query.get('look') as LookTarget | null;

  const renderer = createRenderer(canvas, 'medium');
  const grey = createGreyScene({ path, outlines: world.outlines, vehicle: VEHICLES.small, actors: world.actors });
  const outside = makeRiddenTwoWheeler(id);
  const rider = makeRiderView(id);
  grey.scene.add(outside.model, rider.cabin);
  const mirrors = createMirrors({ renderer, scene: grey.scene, car: rider.cabin, cabin: rider.cabin, others: grey.others });
  const panel = createControlsView(vehicle.gearControl);
  const cameras = createCameras(vehicle, reducedMotion);
  renderer.resize(canvas.clientWidth, canvas.clientHeight);
  cameras.resize(canvas.clientWidth / canvas.clientHeight);
  cameras.setView(view === 'rider' ? 'driver' : 'tilted', true);
  // Where the gear coach puts it.
  const panelAt = { x: 12, y: 128, width: PANEL.width, height: PANEL.height };
  const replay = new PerspectiveCamera(40, canvas.clientWidth / canvas.clientHeight, 0.2, 300);

  /** Away until 9 s, then both brakes, the front one first. */
  function drive(seconds: number): void {
    for (let steps = 0; world.time < seconds - 1e-6 && steps < 2000; steps++) {
      const t = world.time;
      input.throttle = t < 9 ? (world.player.speed < 7 ? 0.7 : 0.15) : 0;
      input.frontBrake = t >= 9 ? 0.5 : 0;
      input.brake = t >= 9.6 ? 0.4 : 0;
      sim.step(input);
    }
  }

  const coach = coachPose(world.player, vehicle.gearControl);
  function draw(): Record<string, unknown> {
    const { player } = world;
    const road = P05 as unknown as Road;
    const bend = pointOnPath(path, progress.u + 12, 0, { x: 0, y: 0, z: 0, heading: 0 }).heading - player.heading;
    cameras.update(1, player, slopeAt(road, player.s, player.rev), Math.atan2(Math.sin(bend), Math.cos(bend)));
    grey.update(player, world.actors, world.sight, false, false, 0);
    grey.car.visible = false;
    outside.update(player, look);
    outside.model.visible = !cameras.inside;
    coachPose(player, vehicle.gearControl, coach);
    const hands = { front: input.frontBrake, rear: input.brake, clutch: coach.clutch, throttle: player.throttle };
    rider.update(player, hands, reducedMotion);
    rider.cabin.visible = cameras.inside;
    let camera = cameras.camera;
    if (view === 'replay') {
      // From beside and behind, low.
      const sin = Math.sin(player.heading);
      const cos = Math.cos(player.heading);
      replay.position.set(player.x - 3.2 * sin - 2.6 * cos, player.y + 1.7, player.z + 3.2 * cos - 2.6 * sin);
      replay.lookAt(player.x + 0.6 * sin, player.y + 0.8, player.z - 0.6 * cos);
      camera = replay;
    }
    mirrors.prepare(performance.now(), world.actors, {}, cameras.inside);
    renderer.renderer.render(grey.scene, camera);
    const main = renderer.stats();
    panel.update(coach, { ...hands, footDown: player.footDown });
    // `inset` would refuse: the page has no frame loop to end the mirror frame.
    renderer.within(panelAt, () => renderer.renderer.render(panel.scene, panel.camera));
    return {
      main,
      panel: renderer.stats(),
      player: {
        kmh: player.speed * 3.6, lean: player.lean, footDown: player.footDown, gear: player.gear,
        part: coach.part, front: input.frontBrake, rear: input.brake,
      },
    };
  }

  await mirrors.warmUp([cameras.camera]);
  renderer.newScene();
  const show = (seconds: number) => {
    drive(seconds);
    // A glass is drawn once it is live, then the picture shows it.
    draw();
    return draw();
  };
  Object.assign(window, { show, report: show(Number(query.get('t') ?? 5)) });
  document.body.dataset.ready = 'true';
}

if (view === 'shapes') shapes();
else void ride();
