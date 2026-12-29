/** Test page only, never built into the game. `?quality=low|medium|high&view=driver|tilted`. */
import { PerspectiveCamera, Scene } from 'three';
import { createCameras, type CarView } from '../../../src/render/player/cameras.ts';
import { createGreyScene } from '../../../src/render/greyScene.ts';
import { createMirrors, type MirrorId, type OpenMirrors } from '../../../src/render/player/mirrors.ts';
import { createRenderer, type Quality } from '../../../src/render/renderer.ts';
import { pointOnPath } from '../../../src/sim/path.ts';
import type { ActorState, ActorType, Level, Road } from '../../../src/sim/types.ts';
import { createSim } from '../../../src/sim/world.ts';
import P05 from '../../../roads/P05.json';
import runin from '../../../roads/runin-P05.json';
import level14 from '../../sim/rules/level14.json';

const roads = { P05, 'runin-P05': runin } as unknown as Record<string, Road>;
const level = level14 as unknown as Level;
const query = new URLSearchParams(location.search);
const quality = (query.get('quality') ?? 'medium') as Quality;
const view = (query.get('view') ?? 'driver') as CarView;
const pass = level.passes[0]!;
const sim = createSim(
  { levelId: level.id, pass: pass.id, variant: pass.variants[0]!.id, seed: 1, vehicle: 'small', gearbox: 'auto', pathHelp: 'full', assisted: false },
  level,
  roads,
);
const { world, path } = sim;
const player = world.player;
// Well along the road, so there is road behind the car to see.
pointOnPath(path, 70, -0.75, player);

/** A road user `behind` metres behind the car and `right` metres to its right. */
function actor(id: string, type: ActorType, behind: number, right: number, visible: boolean): ActorState {
  const sin = Math.sin(player.heading);
  const cos = Math.cos(player.heading);
  return {
    ...world.actors[0]!,
    id,
    type,
    x: player.x - behind * sin + right * cos,
    y: player.y,
    z: player.z + behind * cos + right * sin,
    heading: player.heading,
    visible,
  };
}

const actors = [
  actor('behind', 'scooter', 14, 0, true),
  actor('unseen', 'bus', 20, 0, false),
  actor('right', 'auto', 12, 3, true),
  actor('left', 'lorry', 16, -4, true),
  actor('ahead', 'car', -20, 0, true),
  actor('beside', 'cycle', -1.5, -2.5, true),
];

const canvas = document.querySelector('canvas')!;
const events: boolean[] = [];
const renderer = createRenderer(canvas, quality, { onContext: (lost) => events.push(lost) });
const grey = createGreyScene({ path, outlines: world.outlines, vehicle: world.vehicle, actors });
const cameras = createCameras(world.vehicle);
renderer.resize(canvas.clientWidth, canvas.clientHeight);
cameras.resize(canvas.clientWidth / canvas.clientHeight);
const mirrors = createMirrors({
  renderer,
  scene: grey.scene,
  car: grey.car,
  cabin: grey.cabin,
  others: grey.others,
  roadMirror: { x: player.x, y: player.y + 2.5, z: player.z, heading: player.heading + Math.PI },
});

const PLACES: Record<MirrorId, { x: number; y: number; width: number; height: number }> = {
  leftMirror: { x: 10, y: 10, width: 180, height: 96 },
  insideMirror: { x: 230, y: 10, width: 180, height: 96 },
  rightMirror: { x: 450, y: 10, width: 180, height: 96 },
  roadMirror: { x: 230, y: 130, width: 180, height: 96 },
};

const corner = new Scene();
const cornerCamera = new PerspectiveCamera();
let now = 0;

/** One picture as the game loop draws it, over as many refreshes as the pacing takes. */
function frame(ids: MirrorId[] = [], withInset = false, ms = 1000 / 60) {
  const before = mirrors.stats().passes;
  let due = false;
  for (let i = 0; i < 4 && !due; i++) due = renderer.frame((now += ms));
  if (!due) return null;
  const open: OpenMirrors = Object.fromEntries(ids.map((id) => [id, PLACES[id]]));
  cameras.update(ms / 1000, player, 0, 0);
  grey.update(player, actors, world.sight, cameras.inside, false, ms / 1000);
  mirrors.prepare(now, actors, open, cameras.inside);
  renderer.draw(grey.scene, cameras.camera);
  const main = renderer.stats();
  mirrors.show(open);
  const inset = withInset && renderer.inset(corner, cornerCamera, { x: 500, y: 250, width: 100, height: 80 });
  return { passes: mirrors.stats().passes - before, main, mirrorCalls: mirrors.stats().calls, inset };
}

/** Brightness of the pixel at a share of a mirror's frame, read straight after a frame. */
function pixels(id: MirrorId): number[] {
  frame([id]);
  const gl = renderer.renderer.getContext();
  const place = PLACES[id];
  const out: number[] = [];
  const one = new Uint8Array(4);
  for (const share of [0.1, 0.5, 0.9]) {
    const x = (place.x + place.width / 2) * renderer.pixelRatio;
    const y = gl.drawingBufferHeight - (place.y + place.height * share) * renderer.pixelRatio;
    gl.readPixels(Math.round(x), Math.round(y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
    out.push(one[0]! + one[1]! + one[2]!);
  }
  return out;
}

cameras.setView(view, true);
cameras.update(0, player, 0, 0);
grey.update(player, actors, world.sight, false, false);
await mirrors.warmUp([cameras.camera]);
renderer.newScene();
const warm = renderer.stats();

Object.assign(window, {
  test: {
    warm,
    ids: mirrors.ids,
    events,
    frame,
    pixels,
    shows: () => Object.fromEntries(mirrors.ids.map((id) => [id, mirrors.shows(id)])),
    state: () => ({ quality: renderer.quality, ratio: renderer.pixelRatio, programs: renderer.stats().programs }),
    opacity: (i: number, visible: boolean, dt: number) => {
      actors[i]!.visible = visible;
      grey.update(player, actors, world.sight, false, false, dt);
      const mesh = grey.others[i]!.model.children[0] as unknown as { material: { opacity: number } };
      return mesh.material.opacity;
    },
    lose: () => renderer.renderer.forceContextLoss(),
    restore: () => renderer.renderer.forceContextRestore(),
  },
});
document.body.dataset.ready = 'true';
