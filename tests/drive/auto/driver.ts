/** A scripted driver for the auto-rickshaw levels. */
import { careful } from '../../../src/app/autopilot.ts';
import type { DriveInput } from '../../../src/sim/types.ts';
import type { Sim } from '../../../src/sim/world.ts';
import { input, sim } from '../scene.ts';
import { notes, passes, starsOf } from '../summary.ts';

export { notes, passes };

/** Ten minutes of steps: no pass needs a tenth of it. */
const LIMIT = 36_000;

export const start = (id: string, pass: string, variant?: string): Sim =>
  sim({ levelId: id, pass, variant: variant ?? passes(id).find((p) => p.pass === pass)!.variant, vehicle: 'auto' });

export type Driver = (run: Sim, step: number) => Partial<DriveInput>;

let looked = 0;
/** Both mirrors before every move off, then the careful driver of "Watch me once". */
export const carefully: Driver = (run, step) => {
  const given = careful(run);
  if (step === 0 || run.world.player.speed > 0.5) looked = 0;
  if (run.world.player.speed > 0.5 || looked >= 2 || (given.throttle === 0 && given.brake > 0.2)) return given;
  return { ...given, throttle: 0, brake: 0.5, look: looked++ === 0 ? 'leftMirror' : 'rightMirror' };
};

export function drive(run: Sim, driver: Driver = carefully): Sim {
  for (let i = 0; i < LIMIT && run.world.phase === 'driving'; i++) run.step(input(driver(run, i)));
  return run;
}

export const stars = (id: string, driver: Driver = carefully): number => starsOf(id, (pass) => drive(start(id, pass), driver));
