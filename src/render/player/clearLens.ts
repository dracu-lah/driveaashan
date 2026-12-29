/**
 * Takes a plant out of the picture while its crown is between the camera and the own vehicle, or
 * the camera is in it. Only the picture: what hides a road user is the simulation's business, and
 * it is no plant.
 */
import { type BufferGeometry, Line3, type Matrix4, Vector3 } from 'three';

/** Plants this tall can come between the chase camera and the road. */
const TALL = 2;
/** The top this much of a plant is its crown, metres. */
const CROWN = 2;
/** Room kept between the lens and a crown, metres. */
const MARGIN = 1.5;
/** The last share of the way to the vehicle is left alone: what stands there stands beside it. */
const CLEAR_OF_CAR = 0.85;

interface Crown {
  at: Vector3;
  reach: number;
}

/** The crown of one stood plant; nothing for one too low to matter. */
export function crownOf(geometry: BufferGeometry, stands: Matrix4): Crown | null {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  if (box.max.y < TALL) return null;
  const at = new Vector3((box.min.x + box.max.x) / 2, Math.max(box.max.y - CROWN / 2, box.max.y / 2), (box.min.z + box.max.z) / 2).applyMatrix4(stands);
  return { at, reach: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 };
}

const sight = new Line3();
const nearest = new Vector3();

/** `car` is the point on the road under the own vehicle. */
export function inTheWay({ at, reach }: Crown, lens: Vector3, car: { x: number; y: number; z: number }): boolean {
  if (lens.distanceTo(at) < reach + MARGIN) return true;
  sight.start.copy(lens);
  sight.end.set(car.x, car.y + 1, car.z);
  const along = sight.closestPointToPointParameter(at, true);
  return along < CLEAR_OF_CAR && sight.at(along, nearest).distanceTo(at) < reach;
}
