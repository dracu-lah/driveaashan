/**
 * A wheel turned by a thumb on the screen: the steering follows the change of the thumb's angle
 * round the hub, so it does not matter where on the wheel the thumb lands. Angles in degrees,
 * positive clockwise, which steers right.
 */

// A game control: a real steering wheel turns several times this far.
export const WHEEL_LOCK = 120;
/** A handlebar turns less far than a wheel. */
export const BARS_LOCK = 75;
/** A thumb that only rests must not steer. */
const DEAD = 2;
/** Smallest radius that counts, px and share of the wheel's: nearer the hub a pixel is a large angle. */
const HUB_PX = 14;
const HUB_SHARE = 0.25;

export interface Turn {
  move(x: number, y: number): void;
  /** -1 to 1. */
  readonly steer: number;
}

/** A thumb lands at (x, y) on a wheel with its hub at (cx, cy). */
export function createTurn(cx: number, cy: number, radius: number, lock: number, x: number, y: number): Turn {
  const hub = Math.max(HUB_PX, radius * HUB_SHARE);
  // From the middle there is no circle to turn, and a handlebar has no rim under
  // it: there a thumb slides to the side it wants, the wheel's radius for full lock.
  if (Math.hypot(x - cx, y - cy) < hub || (lock === BARS_LOCK && y - cy > hub)) return createSlide(x, radius, lock);
  let angle = 0;
  /** Where the thumb last counted, from the hub; null near the hub. */
  let last: [number, number] | null = null;
  const move = (px: number, py: number): void => {
    const to: [number, number] = [px - cx, py - cy];
    if (Math.hypot(...to) < hub) {
      last = null;
      return;
    }
    // A flick straight across the hub would read as half a turn either way.
    if (last && distanceToHub(last, to) >= hub) {
      const [ax, ay] = last;
      const change = (Math.atan2(ax * to[1] - ay * to[0], ax * to[0] + ay * to[1]) * 180) / Math.PI;
      angle = Math.max(-lock, Math.min(lock, angle + change));
    }
    last = to;
  };
  move(x, y);
  return {
    move,
    get steer(): number {
      return Math.sign(angle) * Math.max(0, (Math.abs(angle) - DEAD) / (lock - DEAD));
    },
  };
}

function createSlide(from: number, radius: number, lock: number): Turn {
  // The same rest as when turning, in pixels.
  const dead = (DEAD / lock) * radius;
  let across = 0;
  return {
    move: (x) => void (across = x - from),
    get steer(): number {
      return Math.sign(across) * Math.min(1, Math.max(0, (Math.abs(across) - dead) / (radius - dead)));
    },
  };
}

/** From the hub to the straight line between two thumb places. */
function distanceToHub([ax, ay]: [number, number], [bx, by]: [number, number]): number {
  const dx = bx - ax;
  const dy = by - ay;
  const along = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(ax + along * dx, ay + along * dy);
}
