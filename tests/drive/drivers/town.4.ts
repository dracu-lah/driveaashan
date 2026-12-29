/** Bad drivers of town.4, each breaking one thing the level teaches. */
import type { Sim } from '../../../src/sim/world.ts';
import { pedalsAndGears } from '../gears.ts';
import type { Driver } from '../drivers.ts';
import { input } from '../scene.ts';

/** Holds Go, whatever is there. */
export const go: Driver = () => input({ throttle: 1 });
/** Drives at `kmh` and never stops for anyone. */
export const rolling = (kmh: number): Driver => (s: Sim) => pedalsAndGears(s, kmh / 3.6, false);
/** Creeps to a stop with the front at `u`. */
export const stopsAt = (u: number): Driver => (s) =>
  pedalsAndGears(s, Math.min(15 / 3.6, Math.sqrt(2 * Math.max(0, u - s.progress.u - 2.8))), false);
