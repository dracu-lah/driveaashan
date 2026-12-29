/**
 * A look over a shoulder turns the picture to that side. Picture only: the sim
 * records the look itself. Here are which side is being looked to, how far the
 * view has swung and how far it may swing.
 */
import type { LookTarget } from '../../sim/types.ts';

/** Left, ahead, right. */
export type Side = -1 | 0 | 1;

/** A short press is seen this long, seconds of the sim. */
export const GLANCE_SECONDS = 1;
const SWING_SECONDS = 0.3;
const DEGREE = Math.PI / 180;
/**
 * How far round each view turns: `still` at walking pace, `moving` at road speed,
 * where the road ahead has to stay in the picture to keep the lane by.
 */
const SWING = { tilted: { still: 62 * DEGREE, moving: 18 * DEGREE }, driver: { still: 63 * DEGREE, moving: 20 * DEGREE } };
/** Metres a second: the whole swing up to `slow`, the small one from `fast`. */
const SPEED = { slow: 2, fast: 8 };

/** The side looked to: the one held, or else the latest short look. */
export function lookSide(last: Partial<Record<LookTarget, number>>, time: number, held: Side): Side {
  if (held) return held;
  const left = last.leftShoulder ?? -Infinity;
  const right = last.rightShoulder ?? -Infinity;
  const age = time - Math.max(left, right);
  return age >= 0 && age < GLANCE_SECONDS ? (right > left ? 1 : -1) : 0;
}

export function createPeek() {
  let at = 0;
  return {
    /** Moves on by a frame and gives the swing, -1 left to 1 right. With `cut` it does not swing. */
    update(side: Side, dt: number, cut: boolean): number {
      const change = dt / SWING_SECONDS;
      at = cut ? side : at < side ? Math.min(side, at + change) : Math.max(side, at - change);
      return Math.sign(at) * at * at * (3 - 2 * Math.abs(at));
    },
  };
}

/** How far round the view is, radians to the right. */
export function swing(view: keyof typeof SWING, amount: number, speed: number): number {
  const fast = Math.max(0, Math.min(1, (Math.abs(speed) - SPEED.slow) / (SPEED.fast - SPEED.slow)));
  const { still, moving } = SWING[view];
  return amount * (still + (moving - still) * fast);
}
