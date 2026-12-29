/** A scripted rider for the two-wheeler levels, on a scooter or a motorcycle. */
import { careful } from '../../../src/app/autopilot.ts';
import type { DriveInput, VehicleId } from '../../../src/sim/types.ts';
import type { Sim } from '../../../src/sim/world.ts';
import { input, loadLevel, sim } from '../scene.ts';
import { notes, starsOf } from '../summary.ts';

export { notes };

export const VEHICLES: VehicleId[] = ['scooter', 'motorcycle'];
/** Ten minutes of steps: no pass needs a tenth of it. */
const LIMIT = 36_000;

export function start(id: string, pass: string, vehicle: VehicleId): Sim {
  const spec = loadLevel(id).level.passes.find((p) => p.id === pass)!;
  return sim({ levelId: id, pass, variant: spec.variants[0].id, vehicle });
}

export type Rider = (run: Sim, step: number) => Partial<DriveInput>;

/** Both mirrors before moving, then the careful driver of "Watch me once". */
export const carefully: Rider = (run, step) =>
  step < 2 ? { brake: 0.5, look: step === 0 ? 'leftMirror' : 'rightMirror' } : careful(run);

/** The careful rider, held to walking pace. */
export const walking: Rider = (run, step) => (run.world.player.speed > 8 / 3.6 ? { brake: 0.2 } : carefully(run, step));

export function ride(run: Sim, rider: Rider = carefully): Sim {
  for (let i = 0; i < LIMIT && run.world.phase === 'driving'; i++) run.step(input(rider(run, i)));
  return run;
}

export const stars = (id: string, vehicle: VehicleId, rider: Rider = carefully): number => starsOf(id, (pass) => ride(start(id, pass, vehicle), rider));
