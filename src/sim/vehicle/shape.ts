/**
 * Where the parts of the player's vehicle are, from its data. Everything that
 * needs the eye, the front, the corners or the tyres asks here. Positions are
 * from the reference point, the middle of the rear axle.
 */
import { placeFootprint, type Footprint } from '../contact.ts';
import type { Vehicle, PlayerState, Point2 } from '../types.ts';
import { leanEye } from './eyeLean.ts';

/** Reference point to the frontmost point. */
export function frontReach(vehicle: Vehicle): number {
  return vehicle.wheelbase + vehicle.frontOverhang;
}

export function footprintOf(vehicle: Vehicle): Footprint {
  const half = vehicle.width / 2;
  const cut = vehicle.corner;
  const front = frontReach(vehicle);
  const back = -vehicle.rearOverhang;
  return [
    [-half + cut, front],
    [half - cut, front],
    [half, front - cut],
    [half, back + cut],
    [half - cut, back],
    [-half + cut, back],
    [-half, back + cut],
    [-half, front - cut],
  ];
}

/** Outer tyre edges, rear axle first. */
export function tyresOf(vehicle: Vehicle): Footprint {
  const front = vehicle.trackFront / 2 + vehicle.tyreWidth / 2;
  const rear = vehicle.trackRear / 2 + (vehicle.rearTyreWidth ?? vehicle.tyreWidth) / 2;
  return [
    [-rear, 0],
    [rear, 0],
    [-front, vehicle.wheelbase],
    [front, vehicle.wheelbase],
  ];
}

export interface EyePoint {
  x: number;
  y: number;
  z: number;
  heading: number;
}

/** The driver's eye. `ground` is the road height below it. A two-wheeler's lean moves it. */
export function eyePoint(
  player: Pick<PlayerState, 'x' | 'y' | 'z' | 'heading'> & Partial<Pick<PlayerState, 'lean'>>,
  vehicle: Vehicle,
  ground = player.y,
  out: EyePoint = { x: 0, y: 0, z: 0, heading: 0 },
): EyePoint {
  const { right, height, ahead } = vehicle.eye;
  const sin = Math.sin(player.heading);
  const cos = Math.cos(player.heading);
  out.x = player.x + right * cos + ahead * sin;
  out.z = player.z + right * sin - ahead * cos;
  out.y = ground + height;
  out.heading = player.heading;
  return leanEye(out, vehicle, player.lean ?? 0);
}

/** The outline used for contact, in world metres. Pass `out` to reuse it. */
export function playerOutline(player: PlayerState, vehicle: Vehicle, out?: Point2[], footprint = footprintOf(vehicle)): Point2[] {
  return placeFootprint(footprint, player.x, player.z, player.heading, out ?? footprint.map(() => ({ x: 0, z: 0 })));
}
