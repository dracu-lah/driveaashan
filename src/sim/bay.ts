/** A painted parking bay: where it lies, and whether a vehicle is in it. */
import { pathU, pointOnPath, type Path } from './path.ts';
import type { Bay } from './types.ts';

/** Its middle and the direction it points, in the world. */
export interface PlacedBay {
  x: number;
  z: number;
  heading: number;
  width: number;
  length: number;
  oneWay?: boolean;
}

/** Heading error that still counts as straight. */
const STRAIGHT = (10 * Math.PI) / 180 + 1e-9;

export function placeBay(path: Path, { piece, s, t, angle, width, length, oneWay }: Bay): PlacedBay {
  const middle = pointOnPath(path, pathU(path, piece, s), t, { x: 0, y: 0, z: 0, heading: 0 });
  return { x: middle.x, z: middle.z, heading: middle.heading + (angle * Math.PI) / 180, width, length, oneWay };
}

/** How far a heading is from the bay's line, either way round unless the bay is one way. */
export function offBay(bay: PlacedBay, heading: number): number {
  const off = heading - bay.heading;
  return Math.abs(bay.oneWay ? Math.atan2(Math.sin(off), Math.cos(off)) : Math.atan(Math.tan(off)));
}

/** Straight enough, with every wheel inside. */
export function inBay(
  bay: PlacedBay,
  x: number,
  z: number,
  heading: number,
  tyres: readonly (readonly [right: number, ahead: number])[],
): boolean {
  if (offBay(bay, heading) > STRAIGHT) return false;
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  const baySin = Math.sin(bay.heading);
  const bayCos = Math.cos(bay.heading);
  return tyres.every(([right, forward]) => {
    const dx = x + right * cos + forward * sin - bay.x;
    const dz = z + right * sin - forward * cos - bay.z;
    return Math.abs(dx * bayCos + dz * baySin) <= bay.width / 2 && Math.abs(dx * baySin - dz * bayCos) <= bay.length / 2;
  });
}
