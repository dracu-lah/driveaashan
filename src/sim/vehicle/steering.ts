/** Steering and path. Angles in radians, positive to the right. */
import type { Vehicle, PlayerState } from '../types.ts';

const TURN_RATE = (60 * Math.PI) / 180;
const CENTRE_RATE = (90 * Math.PI) / 180;

/** Largest road-wheel angle at this speed. */
export function maxSteer(car: Vehicle, speed: number, ayMax = car.ayMax): number {
  return Math.min(car.deltaLock, Math.atan((car.wheelbase * ayMax) / (speed * speed)));
}

/** Road-wheel angle asked for by a steering input of -1 to 1. */
export function steerTarget(car: Vehicle, input: number, speed: number, ayMax = car.ayMax): number {
  const u = Math.max(-1, Math.min(1, input));
  return maxSteer(car, speed, ayMax) * Math.sign(u) * Math.abs(u) ** 1.5;
}

/** The input that asks for this road-wheel angle, for a drawn wheel to show who else is steering. */
export function steerInputFor(car: Vehicle, angle: number, speed: number): number {
  return Math.sign(angle) * Math.min(1, Math.abs(angle) / maxSteer(car, speed)) ** (1 / 1.5);
}

/** Path help: the angle that aims at a point `lookahead` metres away, `alpha` off the heading. */
export function aimSteer(car: Vehicle, alpha: number, lookahead: number): number {
  return Math.atan((2 * car.wheelbase * Math.sin(alpha)) / lookahead);
}

/** The road wheels after one step: 60 deg/s away from centre, 90 deg/s back to it. */
export function moveSteer(delta: number, target: number, dt: number): number {
  let time = dt;
  let from = delta;
  if (from !== 0 && (Math.sign(target) !== Math.sign(from) || Math.abs(target) < Math.abs(from))) {
    // Heading back: as far as the target, or as far as centre if it is on the other side.
    const stop = Math.sign(target) === Math.sign(from) ? target : 0;
    const need = Math.abs(from - stop) / CENTRE_RATE;
    if (need >= time) return from - Math.sign(from) * CENTRE_RATE * time;
    time -= need;
    from = stop;
  }
  const max = TURN_RATE * time;
  return from + Math.max(-max, Math.min(max, target - from));
}

/** Moves the rear axle `distance` metres (negative backward) along the current steering. */
export function movePose(player: PlayerState, car: Vehicle, distance: number): void {
  const turn = (distance * Math.tan(player.steer)) / car.wheelbase;
  const half = player.heading + turn / 2;
  player.x += distance * Math.sin(half);
  player.z -= distance * Math.cos(half);
  player.heading += turn;
}
