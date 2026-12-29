/**
 * What neither the windscreen nor the mirrors show: a wedge beside and behind
 * the driver on each side. A shoulder look on that side shows it. Sizes are
 * guesses, not measured.
 */
import type { PathPoint } from './path.ts';
import type { LookState, Point2 } from './types.ts';

/** How far behind the eye the wedge reaches. */
const BACK = 6;
/** Metres out from the car's side that a mirror gains for each metre back. */
const MIRROR_SPREAD = 0.2;
/** Beyond this far out from the side, the side window shows it. */
const REACH = 4;
/** Seconds a shoulder look stays fresh. */
const FRESH = 1.5;

/** True if every corner and the middle of `outline` lies in an unchecked wedge. */
export function inBlindSpot(
  outline: Point2[],
  eye: PathPoint,
  middle: Point2,
  heading: number,
  halfWidth: number,
  looks: LookState,
  time: number,
): boolean {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  for (let i = -1; i < outline.length; i++) {
    const x = i < 0 ? (outline[0].x + outline[2].x) / 2 : outline[i].x;
    const z = i < 0 ? (outline[0].z + outline[2].z) / 2 : outline[i].z;
    const behind = -((x - eye.x) * sin - (z - eye.z) * cos);
    const right = (x - middle.x) * cos + (z - middle.z) * sin;
    const out = Math.abs(right) - halfWidth;
    if (behind <= 0 || behind > BACK || out <= MIRROR_SPREAD * behind || out > REACH) return false;
    const looked = looks.last[right > 0 ? 'rightShoulder' : 'leftShoulder'];
    if (looked !== undefined && time - looked <= FRESH) return false;
  }
  return true;
}
