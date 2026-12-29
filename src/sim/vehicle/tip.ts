/**
 * Tipping of a three-wheeler. A bend taken
 * too fast lifts the inner rear wheel a little; easing off sets it down. It
 * never rolls over.
 */
import type { PlayerState, SimEvent, Vehicle } from '../types.ts';
import { GRAVITY, sidewaysOf } from './lean.ts';

/** Seconds over the limit before the wheel leaves the road. */
const LIFT_AFTER = 0.15;
/** Most a wheel lifts, radians. */
export const MOST_LIFT = (6 * Math.PI) / 180;
/** Radians per second up and down. G */
const LIFT_RATE = 0.3;

/**
 * Sideways acceleration that lifts the inner wheel, m/s^2, while slowing at
 * `braking` m/s^2: with one front wheel, braking moves the weight to where the
 * vehicle is narrow. `cg.ahead` is measured from the rear axle.
 */
export function tipLimit(vehicle: Vehicle, braking: number): number {
  const { height, ahead } = vehicle.cg!;
  const length = vehicle.wheelbase;
  const behindFront = (length - ahead) / length;
  return (GRAVITY * vehicle.trackRear * (behindFront - (height * braking) / (GRAVITY * length))) / (2 * height);
}

/** How near tipping: 1 is the limit. For the gauge. */
export function tipShare(vehicle: Vehicle, speed: number, steer: number, braking: number): number {
  return Math.abs(sidewaysOf(vehicle, speed, steer)) / tipLimit(vehicle, braking);
}

/**
 * One step of the lifted wheel. `player.lift` is positive for the right wheel,
 * which lifts in a right bend. `player.overFor` times the excess.
 */
export function stepLift(player: PlayerState, vehicle: Vehicle, braking: number, dt: number, events: SimEvent[]): void {
  const sideways = sidewaysOf(vehicle, player.speed, player.steer);
  const over = Math.abs(sideways) > tipLimit(vehicle, braking);
  player.overFor = over ? player.overFor + dt : 0;
  if (over && player.overFor < LIFT_AFTER) return;
  if (over && player.lift === 0) events.push({ type: 'wheelLift' });
  const target = over ? Math.sign(sideways) * MOST_LIFT : 0;
  const reach = LIFT_RATE * dt;
  player.lift += Math.max(-reach, Math.min(reach, target - player.lift));
}
