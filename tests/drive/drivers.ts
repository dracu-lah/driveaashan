/**
 * The headless drivers for the drive tests. They read what a player could see,
 * never the variant list, and return a normal `DriveInput`.
 */
import { nextRandom, seedRng } from '../../src/sim/rng.ts';
import type { DriveInput, LookTarget } from '../../src/sim/types.ts';
import { DT, type Sim } from '../../src/sim/world.ts';
import { pedalsAndGears } from './gears.ts';
import { input } from './scene.ts';

export type Driver = (run: Sim) => DriveInput;

/** The horn is pressed while the bend line is this far ahead, metres. */
const hornHere = ({ progress }: Sim): boolean => {
  const toBend = progress.lineU - progress.u;
  return toBend < 30 && toBend > 28;
};

/** Slow enough for what it can see, one short horn, and stops for traffic ahead. */
export function careful(run: Sim): DriveInput {
  const { world } = run;
  let speed = Math.min(20 / 3.6, 0.95 * world.sight.vSafe);
  for (const actor of world.actors) {
    const gap = Math.hypot(actor.x - world.player.x, actor.z - world.player.z);
    const ahead = (actor.x - world.player.x) * Math.sin(world.player.heading) -
      (actor.z - world.player.z) * Math.cos(world.player.heading);
    const beside = actor.speed === 0 && Math.abs(-actor.t - world.player.t) > 1.7;
    if (actor.visible && ahead > 0 && gap < 25 && !beside) speed = 0;
  }
  return pedalsAndGears(run, speed, hornHere(run));
}

/** Holds 30 km/h whatever happens. */
export function fast(run: Sim): DriveInput {
  return pedalsAndGears(run, 30 / 3.6, false);
}

/** Horns, then keeps its speed. */
export function hornTruster(run: Sim): DriveInput {
  return pedalsAndGears(run, 30 / 3.6, hornHere(run));
}

/** Legal inputs at random, each held for up to 2 s. The same seed drives the same way. */
export function random(seed: number): Driver {
  const rng = { rng: 0 };
  seedRng(rng, seed);
  const next = (): number => nextRandom(rng);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)];
  let held = input();
  let left = 0;
  return ({ world }) => {
    if (left-- > 0) return { ...held, gear: null, look: null, indicator: null };
    left = Math.floor((next() * 2) / DT);
    const manual = world.config.gearbox === 'manual';
    held = input({
      steer: next() * 2 - 1,
      throttle: next(),
      brake: next() < 0.25 ? next() : 0,
      clutch: manual && next() < 0.3 ? next() : 0,
      handbrake: next() < 0.05,
      gear: next() < 0.15 ? pick(manual ? (['up', 'down', 'N', 'R'] as const) : (['D', 'N', 'R', 'P', 'up', 'down'] as const)) : null,
      look: next() < 0.2 ? pick<LookTarget>(world.vehicle.looks) : null,
      horn: next() < 0.15,
      indicator: next() < 0.1 ? pick(['off', 'left', 'right'] as const) : null,
    });
    return held;
  };
}

/** Drives until the scene ends, rewinds or `seconds` pass. */
export function play(run: Sim, driver: Driver, seconds = 90, each?: (run: Sim) => void): Sim {
  for (let i = 0; i < seconds / DT && run.world.phase === 'driving'; i++) {
    run.step(driver(run));
    each?.(run);
  }
  return run;
}
