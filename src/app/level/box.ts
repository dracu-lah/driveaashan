/** The stop box: a line and a lit control from short of it until the car stands in it. */
import { pathU } from '../../sim/path.ts';
import { frontReach } from '../../sim/vehicle/shape.ts';
import { DT } from '../../sim/world.ts';
import { hint } from './hud.ts';
import { isWarmup, type State } from './state.ts';

/** Metres either side of the box that still count, as the sim judges it (src/sim/needs.ts). */
export const BOX_MARGIN = 2;
/** Metres before the box within which a stop is a try at it. */
const TRY = 60;
/** Seconds at rest before a short stop is told. */
const SHORT_AFTER = 0.6;
/** Metres a second: moving, and at rest. */
const MOVING = 1;
const REST = 0.2;

export function boxOf({ run }: State): { from: number; to: number } | null {
  const box = run.pass.stopIn ?? run.pass.mustStop;
  if (!box) return null;
  return { from: pathU(run.path, box.piece, box.from), to: pathU(run.path, box.piece, box.to) };
}

export function coachBox(s: State): void {
  const box = boxOf(s);
  const { world, progress, pass } = s.run;
  const speed = Math.abs(world.player.speed);
  s.moved ||= speed > MOVING;
  if (!box || s.boxed || !s.moved || s.phase !== 'driving') return;
  const front = progress.u + frontReach(world.vehicle);
  // A box that ends the pass wants the front in it, as the sim does (src/sim/ending.ts).
  const from = pass.stopIn ? box.from : box.from - BOX_MARGIN;
  const short = front < from;
  s.rested = speed < REST ? s.rested + DT : 0;
  if (speed < REST && !short && front <= box.to + BOX_MARGIN) {
    s.boxed = true;
    if (s.values.hint?.key === 'drive.stop_here') s.values.hint = null;
  } else if (short && s.rested >= SHORT_AFTER && box.from - front < TRY) {
    s.stays = 'drive.more_forward';
    hint(s, s.stays);
    s.values.glow = 'accelerator';
    s.glowUntil = world.time + 2 * DT;
  } else if (speed > MOVING && front >= box.from - BOX_MARGIN && front <= box.to && (pass.prompted || isWarmup(s))) {
    s.stays = null;
    if (s.values.hint?.key !== 'drive.stop_here') hint(s, 'drive.stop_here');
    s.values.glow = 'brake';
    s.glowUntil = world.time + 2 * DT;
  }
}
