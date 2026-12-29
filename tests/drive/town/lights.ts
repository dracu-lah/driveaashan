/** Shared by the town.5 and town.7 drive tests. */
import { careful } from '../../../src/app/autopilot.ts';
import { frontReach } from '../../../src/sim/vehicle/shape.ts';
import type { VehicleId } from '../../../src/sim/types.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import { play, type Driver } from '../drivers.ts';
import { input, sim } from '../scene.ts';

export const run = (levelId: string, pass: string, variant: string, vehicle: VehicleId = 'small'): Sim =>
  sim({ levelId, pass, variant, vehicle, pathHelp: 'full' });

export function drive(scene: Sim, driver: Driver = careful) {
  let stoodFor = 0;
  let longest = 0;
  play(scene, driver, 200, ({ world }) => {
    stoodFor = Math.abs(world.player.speed) < 0.1 ? stoodFor + DT : 0;
    longest = Math.max(longest, stoodFor);
  });
  const { phase, mistakes, rewinds, habits } = scene.world;
  return { phase, texts: mistakes.map((m) => m.text), rewinds, habits, longest };
}

/** Never looks or waits, about 14 km/h. */
export const heedless: Driver = (s) =>
  input({ throttle: s.world.player.speed < 13 / 3.6 ? 0.5 : 0, brake: s.world.player.speed > 14 / 3.6 ? 0.4 : 0 });

/** Metres from the learner's front to the nearest road user straight ahead. */
function gapAhead({ world, town, progress }: Sim): number {
  const front = progress.u + frontReach(world.vehicle);
  const gaps = town.actors
    .filter((a) => !a.gone && a.spec.track === undefined && a.u > progress.u)
    .map((a) => a.u - a.shape.rear - front);
  return Math.min(Infinity, ...gaps);
}

/** Careful up to `from` metres along the path, then on at 14 km/h, stopping only behind someone. */
export const onwardFrom = (from: number): Driver => (s) =>
  s.progress.u < from ? careful(s) : gapAhead(s) < 3.5 ? input({ brake: 0.6 }) : heedless(s);
