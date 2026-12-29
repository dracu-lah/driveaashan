/** Forces and the automatic gearbox. Gears shown and heard are in `shift.ts`. */
import type { Vehicle, DriveInput, Gearbox, PlayerState } from '../types.ts';
import { gearForce } from './shift.ts';

const GRAVITY = 9.81;
const AIR_DENSITY = 1.2;
/** Below this speed R and P can be chosen: 0.5 km/h. */
export const SELECT_SPEED = 0.5 / 3.6;
/** The limiter fades the throttle out over this much speed: 3 km/h. */
const LIMIT_FADE = 3 / 3.6;

export interface DriveConditions {
  /** Road slope angle in radians, positive when the car's nose is uphill. */
  slope: number;
  /** Speed limiter in m/s, `Infinity` for none. */
  limit: number;
  /** 1 when dry. Rain lowers it. */
  brakeScale: number;
  /** Missing means automatic. */
  gearbox?: Gearbox;
}

/** Air resistance, N, with the sign of the speed. */
export function dragForce(car: Vehicle, speed: number): number {
  return 0.5 * AIR_DENSITY * car.cdA * speed * Math.abs(speed);
}

/** How much of the accelerator the speed limiter lets through. */
export function limitFade(speed: number, limit: number): number {
  return Math.max(0, Math.min(1, (limit - Math.abs(speed)) / LIMIT_FADE));
}

/**
 * The speed one step later. `drive` is the signed drive force and `brake` the
 * braking deceleration asked for. Rolling and brakes work against motion: they
 * can stop the car or hold it, never reverse it. Shared by both gearboxes.
 */
export function nextSpeed(car: Vehicle, speed: number, drive: number, brake: number, slope: number, dt: number): number {
  const free = (drive - dragForce(car, speed)) / car.mass - GRAVITY * Math.sin(slope);
  const resist = (car.rolling * GRAVITY + brake) * dt;
  const next = speed + free * dt;
  // At rest this also holds the car while `resist` covers the other forces.
  if (Math.abs(next) <= resist) return 0;
  return next - Math.sign(next) * resist;
}

/**
 * Applies one step of input to selector, pedals and speed. Returns the signed
 * distance travelled, for `movePose`.
 */
export function stepAutomatic(
  player: PlayerState,
  input: DriveInput,
  car: Vehicle,
  conditions: DriveConditions,
  dt: number,
): number {
  const before = player.speed;
  const still = Math.abs(before) < SELECT_SPEED;
  const request = input.gear;
  if (request === 'D' || request === 'N' || (still && (request === 'R' || request === 'P'))) {
    player.selector = request;
  }
  const selector = player.selector;

  player.throttle = input.throttle * limitFade(before, conditions.limit);
  player.brake = input.brake;
  player.clutch = 0;
  player.handbrake = input.handbrake;

  if (selector === 'P') {
    player.speed = 0;
    return 0;
  }

  const direction = selector === 'D' ? 1 : selector === 'R' ? -1 : 0;
  let force = Math.min(car.auto.fMax, car.auto.pMax / Math.max(1, Math.abs(before)));
  if (conditions.gearbox === 'choose' && direction === 1) force = Math.min(force, gearForce(car, player.gear, before));
  const drive = direction * player.throttle * force;
  const brake = (input.brake * car.brake + (input.handbrake ? car.handbrake : 0)) * conditions.brakeScale;
  player.speed = nextSpeed(car, before, drive, brake, conditions.slope, dt);
  return ((before + player.speed) / 2) * dt;
}
