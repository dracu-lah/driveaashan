/**
 * Test page only, never built into the game. The bus or the auto drives to a stop
 * by itself: one person waits and waves, one rides along and gets down, then it
 * drives on. `?vehicle=bus|auto`, and `&at=seconds` to stand still at that moment.
 */
import { PerspectiveCamera } from 'three';
import { createGreyScene } from '../../../src/render/greyScene.ts';
import { createRenderer } from '../../../src/render/renderer.ts';
import { loadVehicle } from '../../../src/render/vehicles/index.ts';
import { doorOf } from '../../../src/sim/stops.ts';
import type { ActorSpec, DriveInput, Level, Road, SceneConfig } from '../../../src/sim/types.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { createSim, DT } from '../../../src/sim/world.ts';

const query = new URLSearchParams(location.search);
const id = query.get('vehicle') === 'auto' ? 'auto' : 'bus';
const vehicle = VEHICLES[id];
const STOP = 60;
const WIDTH = 5.5;
const t = -WIDTH / 2 + 0.3 + vehicle.width / 2;
const person = (name: string, after: 'board' | 'alight', along: number): ActorSpec => ({
  id: name, type: 'walker', heading: 'same', side: 'left', after,
  parkedAt: { piece: 'S', s: STOP + doorOf(vehicle).ahead + along },
});

/** A straight road north, so station `s` is at `z = -s`. */
function road(length: number): Road {
  const all = (value: number): number[] => Array<number>(length + 1).fill(value);
  return {
    schema: 1, id: 'S', step: 1, length, x: all(0), z: Array.from({ length: length + 1 }, (_, i) => -i), y: all(0),
    heading: all(0), curvature: all(0), left: all(WIDTH / 2), right: all(WIDTH / 2),
    stations: { original: [0, length], smoothed: [0, length] }, crossfall: 0,
  };
}

const start = { piece: 'S', s: STOP - 28, t, kmh: 0 };
const level: Level = {
  schema: 1, id: 'stops', title: 'x', errand: 'x', cargo: 'x', roads: ['S'], profile: {}, blockers: [], props: [], rules: [],
  stars: { safe: { passes: ['A'], rewinds: 0 }, careful: [] },
  defaults: { vehicle: id, otherSpeedKmh: 15, otherDelay: 1, otherBrake: 3.5, vSafe: { delay: 1.5, brake: 3.5, share: 0.5, gap: 2 } },
  passes: [{
    id: 'A', prompted: false, path: [{ piece: 'S' }], start, restart: start, camera: [], beats: [], end: { piece: 'S', s: 190 },
    variants: [{ id: 'v', weight: 1, actors: [person('off', 'alight', -1), person('on', 'board', 1.5)] }],
  }],
};
const config: SceneConfig = {
  levelId: level.id, pass: 'A', variant: 'v', seed: 1, vehicle: id, gearbox: 'auto', pathHelp: 'off', assisted: false,
};

await loadVehicle(id);
const sim = createSim(config, level, { S: road(200) });
const { world, path } = sim;
const canvas = document.querySelector('canvas')!;
const words = document.querySelector('p')!;
const renderer = createRenderer(canvas, 'medium');
const grey = createGreyScene({ path, outlines: world.outlines, vehicle, actors: world.actors });
const camera = new PerspectiveCamera(40, canvas.clientWidth / canvas.clientHeight, 0.3, 300);
renderer.resize(canvas.clientWidth, canvas.clientHeight);

let done = 0;
let waited = 0;

function step(): string {
  const { player } = world;
  const ahead = STOP - player.s;
  const stopped = Math.abs(player.speed) < 0.1;
  const there = ahead < 0.6;
  const drive: DriveInput = {
    steer: 0, throttle: 0, brake: 0, frontBrake: 0, clutch: 0, gear: null, handbrake: false, look: null,
    horn: false, indicator: null, holdSpeed: false, door: null,
  };
  if (there && done === 0 && stopped) {
    waited += DT;
    if (waited > 1) drive.door = 'open';
    if (waited > 9) done = 1;
  }
  if (done === 1) drive.door = 'closed';
  const going = done === 1 || !there;
  const want = done === 1 ? 4 : Math.min(4, Math.sqrt(2 * 0.8 * Math.max(0, ahead)));
  drive.throttle = going && player.speed < want ? 0.4 : 0;
  drive.brake = !going || player.speed > want + 0.3 ? 0.6 : 0;
  sim.step(drive);
  return `${Math.round(Math.abs(player.speed) * 3.6)} km/h, door ${player.door}`;
}

const said: string[] = [];
function draw(status: string): void {
  const { player } = world;
  const side = doorOf(vehicle).ahead;
  // From beyond the kerb, a little ahead of the step.
  camera.position.set(-11, 4.5, -(STOP + side + 8));
  camera.lookAt(-2, 1, -(STOP + side - 1));
  grey.update(player, world.actors, world.sight, false, false, DT);
  renderer.renderer.render(grey.scene, camera);
  words.textContent = [status, ...said].join(' | ');
}

function advance(): string {
  const status = step();
  for (const event of world.events) {
    if (event.type === 'board') said.push('one got on');
    if (event.type === 'alight') said.push('one got down');
  }
  return status;
}

const at = Number(query.get('at') ?? 0);
let status = '';
for (let i = 0; i < at / DT; i++) {
  status = advance();
  grey.update(world.player, world.actors, world.sight, false, false, DT);
}

if (query.has('at')) draw(status);
else renderer.renderer.setAnimationLoop(() => draw(advance()));
document.body.dataset.ready = 'true';
