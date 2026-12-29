/** Bad drivers of town.8. */
import type { LookTarget } from '../../../src/sim/types.ts';
import { pedalsAndGears } from '../gears.ts';
import type { Driver } from '../drivers.ts';

/** Metres right of centre kept in its own lane, and while beside the cart. */
const LANE = -1.4;
const OUT = 1.2;

/**
 * Passes the cart from `from` on at `kmh`, looking `looks` first, with full path
 * help: the steering input moves the line the help holds. It signals right to go
 * out and left to come back, unless `signals` is false.
 */
export function overtaker(from: number, kmh = 25, looks: LookTarget[] = [], signals = true, out = OUT): Driver {
  let held = LANE;
  let step = 0;
  return (run) => {
    const { player } = run.world;
    const u = run.progress.u;
    const cart = run.world.actors.find((a) => a.id === 'cart')!;
    const ahead = player.z - cart.z;
    const wants = u >= from && Math.hypot(cart.x - player.x, ahead) < 20;
    // It looks just before it moves out, and moves once it has looked.
    const looking = wants && step < looks.length * 20;
    const look = looking ? looks[Math.floor(step++ / 20)]! : null;
    const to = wants && !looking ? out : LANE;
    const move = u >= from ? Math.max(-1, Math.min(1, (to - held) * 4)) : 0;
    held += (move * 1.2) / 60;
    const slow = (u < from || looking) && Math.hypot(cart.x - player.x, ahead) < 9;
    const indicator = !signals || u < from ? null : wants ? 'right' : player.indicator === 'right' ? 'left' : null;
    return { ...pedalsAndGears(run, (slow ? 6 : kmh) / 3.6, false), steer: move, look, indicator };
  };
}
