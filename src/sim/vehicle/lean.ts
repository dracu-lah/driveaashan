/**
 * Lean of a two-wheeler. The path still comes from
 * `steering.ts`: lean is what the rider's body does about it.
 */
import type { Vehicle } from '../types.ts';
import type { EyePoint } from './shape.ts';

export const GRAVITY = 9.81;
/** Seconds of first-order lag: the lean is all but reached after 0.35 s. E */
const LAG = 0.35 / 3;

/** Sideways acceleration of the path being steered, m/s^2, positive to the right. */
export function sidewaysOf(vehicle: Vehicle, speed: number, steer: number): number {
  return (speed * speed * Math.tan(steer)) / vehicle.wheelbase;
}

/** The lean one step later, radians, right positive. Never past what `ayMax` needs. */
export function stepLean(lean: number, vehicle: Vehicle, speed: number, steer: number, dt: number): number {
  const most = Math.atan(vehicle.ayMax / GRAVITY);
  const target = Math.max(-most, Math.min(most, Math.atan(sidewaysOf(vehicle, speed, steer) / GRAVITY)));
  return lean + (target - lean) * (1 - Math.exp(-dt / LAG));
}

/** Moves an upright eye from `eyePoint` to where the lean puts the rider's head. */
export function leanEye(eye: EyePoint, vehicle: Vehicle, lean: number): EyePoint {
  const side = vehicle.eye.height * Math.sin(lean);
  eye.x += side * Math.cos(eye.heading);
  eye.z += side * Math.sin(eye.heading);
  eye.y -= vehicle.eye.height * (1 - Math.cos(lean));
  return eye;
}
