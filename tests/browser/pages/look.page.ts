/**
 * Test page only, never built into the game: town.1 with the car waiting at the
 * mouth of the side road and one road user on the main road. `?type=car|bus|scooter`.
 */
import { Vector3 } from 'three';
import { loadLevel } from '../../../src/app/loader.ts';
import { copy, snapshot } from '../../../src/app/snapshot.ts';
import { createStage } from '../../../src/app/scene/stage.ts';
import type { Side } from '../../../src/render/player/peek.ts';
import type { DriveInput, View } from '../../../src/sim/types.ts';
import { createSim } from '../../../src/sim/world.ts';

const type = new URLSearchParams(location.search).get('type') ?? 'car';
const { level, roads } = await loadLevel('town.1');
const pose = { piece: 'town-t1-stem', s: 79.9, t: -1.5, kmh: 0 };
const pass = level.passes[0]!;
const variant = pass.variants.find((v) => v.actors.some((a) => a.id === 'car'))!;
const other = { ...variant.actors.find((a) => a.id === 'car')!, type: type as 'car' };
const sim = createSim(
  { levelId: level.id, pass: pass.id, variant: variant.id, seed: 1, vehicle: 'small', gearbox: 'auto', pathHelp: 'full', assisted: false },
  { ...level, passes: [{ ...pass, start: pose, restart: pose, variants: [{ ...variant, actors: [other] }] }] },
  roads,
);
const hold: DriveInput = {
  steer: 0, throttle: 0, brake: 1, frontBrake: 0, clutch: 0, handbrake: true, gear: null, look: null,
  horn: false, indicator: null, holdSpeed: false, door: null,
};
for (let i = 0; i < 12; i++) sim.step(hold);
const { world } = sim;

let held: Side = 0;
let still = false;
const stage = createStage(document.querySelector('canvas')!, {
  quality: 'medium',
  mirrors: () => ({}),
  driving: () => true,
  title: () => false,
  reducedMotion: () => still,
  held: () => held,
  watching: () => false,
  coach: () => ({ visible: false }) as never,
  onContext: () => {},
  failed: () => {},
});
stage.load(sim);
await stage.shown;

const before = snapshot();
const after = snapshot();
/** Where the other road user stands: metres right of the car and north of the main road's middle. */
const at = { right: 20, z: 1.5, shown: true };

/** `frames` frames as the game loop would draw them. */
function draw(view: View, frames: number): void {
  copy(before, world.player, world.actors);
  const actor = before.actors[0]!;
  actor.x = world.player.x + at.right;
  actor.z = at.z;
  // Traffic from the right goes west, from the left east.
  actor.heading = at.right > 0 ? -Math.PI / 2 : Math.PI / 2;
  actor.visible = at.shown;
  copy(after, before.player, before.actors);
  for (let i = 0; i < frames; i++) stage.draw(before, after, 1, view, world, 1 / 60);
}

Object.assign(window, {
  look: {
    draw,
    set(next: { side?: Side; right?: number; z?: number; shown?: boolean; still?: boolean; speed?: number }) {
      held = next.side ?? held;
      still = next.still ?? still;
      world.player.speed = next.speed ?? world.player.speed;
      Object.assign(at, next);
    },
    /** The other road user's middle on the screen: -1 to 1 both ways is inside. */
    where() {
      const actor = before.actors[0]!;
      const point = new Vector3(actor.x, actor.y + 0.8, actor.z).project(stage.camera);
      return { x: point.x, y: point.y, z: point.z };
    },
    stats: () => stage.stats(),
  },
});
draw('tilted', 90);
document.body.dataset.ready = 'true';
