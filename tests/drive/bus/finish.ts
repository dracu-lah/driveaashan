/** How the careful driver finishes each pass of a bus or lorry level: forward, backing into a box, or the yard. */
import type { Sim } from '../../../src/sim/world.ts';
import { backToBox } from '../lorry/reverse.ts';
import { loadLevel } from '../scene.ts';
import { carefully, drive, start, type Driver } from './driver.ts';
import { backOut } from './yard.ts';

const BACKING = new Set(['lorry.5 C', 'lorry.7 C']);
/** Driven on a practice ground, which has no path help. */
export const YARD = new Set(['bus.7 A', 'bus.7 B', 'lorry.6 A', 'lorry.6 B', 'lorry.8 D']);

/** `began` hears of the run before its first step. */
export function finish(id: string, pass: string, variant: string, began?: (run: Sim) => void): Sim {
  if (YARD.has(`${id} ${pass}`)) return backOut(id, pass, loadLevel(id).level.defaults.vehicle, undefined, began).run;
  if (BACKING.has(`${id} ${pass}`)) return backToBox(id, pass, variant, { began });
  const run = start(id, pass, variant);
  began?.(run);
  return drive(run, patient());
}

/** The careful driver, who lets a rider get well ahead before the mirrors and moving off. */
export function patient(): Driver {
  const go = carefully();
  return (run, step) => {
    const { player } = run.world;
    const rider = run.world.actors.find((a) => a.id === 'rider');
    if (rider && player.speed < 0.5 && Math.hypot(rider.x - player.x, rider.z - player.z) < 30) return { brake: 0.6 };
    return go(run, step);
  };
}
