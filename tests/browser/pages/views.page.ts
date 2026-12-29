/** Test page only, never built into the game. `?scene=P01|P05|P05rev&view=tilted|driver|reveal|top`. */
import { PerspectiveCamera, Vector3 } from 'three';
import { createCameras, type CarView } from '../../../src/render/player/cameras.ts';
import { createGreyScene } from '../../../src/render/greyScene.ts';
import { createRenderer } from '../../../src/render/renderer.ts';
import { LOOKED } from '../../../src/render/road/sightShade.ts';
import { pointOnPath, widthsOnPath } from '../../../src/sim/path.ts';
import { CELL_COLUMNS, CELL_ROWS } from '../../../src/sim/sight.ts';
import { slopeAt } from '../../../src/sim/road/surface.ts';
import type { DriveInput, Level, Pass, Road } from '../../../src/sim/types.ts';
import { createSim } from '../../../src/sim/world.ts';
import P01 from '../../../roads/P01.json';
import P05 from '../../../roads/P05.json';
import runin from '../../../roads/runin-P05.json';
import level14 from '../../sim/rules/level14.json';

const base = level14 as unknown as Level;
const roads = { P01, P05, 'runin-P05': runin } as unknown as Record<string, Road>;
const [passA, passB, passC] = base.passes as [Pass, Pass, Pass];

/** Fixed scenes: where the car stands, what stands in the way and who is hidden behind it. */
const SCENES: Record<string, { level: Level; pass: string; variant: string }> = {
  P05: stand(passA, { piece: 'P05', s: 48, t: -0.75 }, 'wide-lorry', passB.variants),
  P05rev: stand(passC, { piece: 'P05', rev: true, s: 96, t: -0.75 }, 'waits', passC.variants),
  P01: stand(
    { ...passB, path: [{ piece: 'P01' }], bend: undefined, camera: [], beats: [], end: { piece: 'P01', s: 180 } },
    { piece: 'P01', s: 20, t: -1.8 },
    'parked',
    [{
      id: 'parked',
      weight: 1,
      actors: [{ id: 'other', type: 'car', heading: 'oncoming', parkedAt: { piece: 'P01', s: 75 }, after: 'stopAndWait' }],
    }],
    [{ id: 'wall', type: 'wall', piece: 'P01', from: 34, to: 62, side: 'right', back: -2.4, height: 2 }],
  ),
};

function stand(
  pass: Pass,
  at: { piece: string; rev?: boolean; s: number; t: number },
  variant: string,
  variants: Pass['variants'],
  blockers = base.blockers,
): { level: Level; pass: string; variant: string } {
  const pose = { ...at, kmh: 0 };
  return { level: { ...base, blockers, passes: [{ ...pass, start: pose, restart: pose, variants }] }, pass: pass.id, variant };
}

const query = new URLSearchParams(location.search);
const name = query.get('scene') ?? 'P05';
const view = (query.get('view') ?? 'tilted') as CarView;
const { level, pass, variant } = SCENES[name]!;
const sim = createSim(
  { levelId: level.id, pass, variant, seed: 1, vehicle: 'small', gearbox: 'auto', pathHelp: 'full', assisted: false },
  level,
  roads,
);
const hold: DriveInput = {
  steer: 0, throttle: 0, brake: 1, frontBrake: 0, clutch: 0, handbrake: true, gear: null, look: null,
  horn: false, indicator: null, holdSpeed: false, door: null,
};
for (let i = 0; i < 12; i++) sim.step(hold);
const { world, path, progress } = sim;

const canvas = document.querySelector('canvas')!;
const renderer = createRenderer(canvas, 'medium');
const grey = createGreyScene({
  path, outlines: world.outlines, vehicle: world.vehicle, actors: world.actors,
});
const cameras = createCameras(world.vehicle);
renderer.resize(canvas.clientWidth, canvas.clientHeight);
cameras.resize(canvas.clientWidth / canvas.clientHeight);
const other = world.actors[0]!;
cameras.setReveal(other.x, other.y, other.z);

const player = world.player;
const road = roads[player.piece]!;
const slope = slopeAt(road, player.s, player.rev);
const here = { x: 0, y: 0, z: 0, heading: 0 };
const bend = pointOnPath(path, progress.u + 12, 0, here).heading - player.heading;
const turn = Math.atan2(Math.sin(bend), Math.cos(bend));

/** One frame as the game loop would draw it. */
function draw(dt: number): void {
  cameras.update(dt, player, slope, turn);
  grey.update(player, world.actors, world.sight, cameras.inside, cameras.view === 'reveal');
  renderer.draw(grey.scene, cameras.camera);
}

cameras.setView(view, true);
cameras.update(0, player, slope, turn);
grey.update(player, world.actors, world.sight, false, false);
await renderer.warmUp(grey.scene, [cameras.camera]);
const warm = renderer.stats();
draw(1);
const stats = renderer.stats();

/** Brightness of the road at the middle of each cell that is on screen, split by what the simulation says. */
function probe(): { seen: number[]; hidden: number[] } {
  // Straight down from high enough to take in the road far past the car.
  const above = new PerspectiveCamera(50, canvas.clientWidth / canvas.clientHeight, 1, 500);
  above.position.set(player.x, player.y + 110, player.z - 1);
  above.lookAt(player.x, player.y, player.z - 1);
  draw(0);
  // Without walls and banks every cell of road is in the open.
  const solids = grey.scene.getObjectByName('solids')!;
  solids.visible = false;
  renderer.draw(grey.scene, above);
  solids.visible = true;
  const gl = renderer.renderer.getContext();
  const result = { seen: [] as number[], hidden: [] as number[] };
  const { cells, from, rowLength } = world.sight;
  const widths = { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 };
  const at = new Vector3();
  const pixel = new Uint8Array(4);
  // Road past the looked distance is drawn plain on purpose.
  for (let row = 1; row < Math.min(LOOKED, CELL_ROWS) - 1; row++) {
    const u = from + (row + 0.5) * rowLength;
    // Nearer than this the car itself is in the way.
    if (u < progress.u + 6 || u > path.length) continue;
    widthsOnPath(path, u, widths);
    const width = (widths.left + widths.right) / CELL_COLUMNS;
    for (let c = 1; c < CELL_COLUMNS - 1; c++) {
      const index = row * CELL_COLUMNS + c;
      const value = cells[index]!;
      // Cells on the edge of the shadow are left out: their pixel may belong to the neighbour.
      if ([-CELL_COLUMNS, CELL_COLUMNS, -1, 1].some((d) => cells[index + d] !== value)) continue;
      pointOnPath(path, u, -widths.left + (c + 0.5) * width, here);
      at.set(here.x, here.y, here.z);
      at.project(above);
      if (Math.abs(at.x) > 0.95 || Math.abs(at.y) > 0.95) continue;
      const x = Math.round(((at.x + 1) / 2) * gl.drawingBufferWidth);
      const y = Math.round(((at.y + 1) / 2) * gl.drawingBufferHeight);
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      result[value ? 'seen' : 'hidden'].push(pixel[0]! + pixel[1]! + pixel[2]!);
    }
  }
  return result;
}

/** Moves through all four views for `frames` frames. */
function tour(frames: number): void {
  const views: CarView[] = ['tilted', 'driver', 'top', 'reveal'];
  for (let i = 0; i < frames; i++) {
    cameras.setView(views[Math.floor(i / 60) % views.length]!);
    draw(1 / 60);
  }
}

function textureMatches(): boolean {
  return world.sight.cells.every((cell, i) => grey.shade.data[i] === cell * 255);
}

Object.assign(window, {
  views: {
    warm, stats, probe, tour, textureMatches,
    read: () => renderer.stats(),
    hidden: world.actors.map((a) => !a.visible),
    drawn: () => grey.others.map((o) => o.model.visible),
  },
});
draw(0);
document.body.dataset.ready = 'true';
