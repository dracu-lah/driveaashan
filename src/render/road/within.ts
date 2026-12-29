/** Hides what stands wholly beyond sight, so that far parts of a long drive cost no draw. */
import { Box3, type Object3D, Sphere } from 'three';
import { DAYLIGHT } from '../palette.ts';

/** Just past where the daylight fog ends. */
export const SIGHT = DAYLIGHT.fog.far + 5;

/** `objects` must stand in their places already. Call the result with the player's position. */
export function createWithin(objects: Object3D[]) {
  const box = new Box3();
  const spheres = objects.map((object) => {
    object.updateMatrixWorld(true);
    return { object, sphere: box.setFromObject(object).getBoundingSphere(new Sphere()) };
  });
  return (x: number, z: number): void => {
    for (const { object, sphere } of spheres) {
      object.visible = Math.hypot(sphere.center.x - x, sphere.center.z - z) - sphere.radius < SIGHT;
    }
  };
}
