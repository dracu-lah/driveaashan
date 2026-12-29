/**
 * The camera of a "Spot the danger" clip. Nobody steers, so there is no cabin: the
 * eye stands just ahead of the bonnet, at the driver's height, with a long enough
 * lens to make someone far off out on a phone.
 */
import type { PerspectiveCamera } from 'three';
import type { PlayerState, Vehicle } from '../../sim/types.ts';
import { eyePoint, frontReach } from '../../sim/vehicle/shape.ts';

/** Focal length as a multiple of the screen's shorter side, so both ways up show people the same size. */
const FOCAL = 2;
/** How far down the screen the horizon stands, as a share of the height. */
export const CLIP_HORIZON = 0.45;
/** How far the view turns into a bend, radians. */
const LOOK_INTO = (12 * Math.PI) / 180;
/** Metres from the eye to past the front of the vehicle. */
const CLEAR = 0.2;

export function aimClip(
  camera: PerspectiveCamera, vehicle: Vehicle, pose: PlayerState, slope: number, bend: number, width: number, height: number,
): void {
  const forward = frontReach(vehicle) - vehicle.eye.ahead + CLEAR;
  const eye = eyePoint(pose, vehicle, pose.y + slope * frontReach(vehicle));
  const x = eye.x + forward * Math.sin(pose.heading);
  const z = eye.z - forward * Math.cos(pose.heading);
  const yaw = pose.heading + Math.max(-LOOK_INTO, Math.min(LOOK_INTO, bend));
  camera.up.set(0, 1, 0);
  camera.position.set(x, eye.y, z);
  camera.lookAt(x + 10 * Math.sin(yaw), eye.y + 10 * slope, z - 10 * Math.cos(yaw));
  camera.near = 0.3;
  camera.zoom = 1;
  camera.aspect = width / height;
  camera.fov = (Math.atan(height / 2 / (FOCAL * Math.min(width, height))) * 360) / Math.PI;
  // Also updates the projection.
  camera.setViewOffset(width, height, 0, (0.5 - CLIP_HORIZON) * height, width, height);
  camera.updateMatrixWorld();
}
