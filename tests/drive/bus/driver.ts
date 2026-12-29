/** A scripted driver for the bus and lorry levels. */
import { careful } from '../../../src/app/autopilot.ts';
import type { DriveInput } from '../../../src/sim/types.ts';
import type { Sim } from '../../../src/sim/world.ts';
import { input, loadLevel, sim } from '../scene.ts';
import { notes, passes, starsOf } from '../summary.ts';

export { notes, passes };

/** Ten minutes of steps: no pass needs a tenth of it. */
const LIMIT = 36_000;

export const start = (id: string, pass: string, variant?: string): Sim => {
  const { level } = loadLevel(id);
  return sim({ levelId: id, pass, variant: variant ?? passes(id).find((p) => p.pass === pass)!.variant, vehicle: level.defaults.vehicle });
};

export type Driver = (run: Sim, step: number) => Partial<DriveInput>;

/** Both mirrors once it could move off, then the careful driver of "Watch me once". */
export function carefully(): Driver {
  let looked = 0;
  return (run, step) => {
    const given = careful(run);
    const moving = run.world.player.speed > 0.5;
    const shut = run.world.player.door === 'closed' && given.door === null;
    if (step === 0) looked = 0;
    if (moving) looked = 0;
    if (moving || looked >= 2 || !shut || (given.throttle === 0 && given.brake > 0.2)) return given;
    return { ...given, throttle: 0, brake: 0, look: looked++ === 0 ? 'leftMirror' : 'rightMirror' };
  };
}

/** The careless one for a long vehicle: `base`, but turning before the rear wheels are past the corner. */
export const turningEarly = (base: Driver): Driver => (run, step) => ({ ...base(run, step), steer: run.world.player.t > -1.5 ? -0.07 : 0.02 });

export function drive(run: Sim, driver: Driver = carefully()): Sim {
  for (let i = 0; i < LIMIT && run.world.phase === 'driving'; i++) run.step(input(driver(run, i)));
  return run;
}

export const stars = (id: string): number => starsOf(id, (pass) => drive(start(id, pass)));
