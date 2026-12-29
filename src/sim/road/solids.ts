/** The posts and kerbs of a yard as solid outlines, for the contact test. */
import type { Outline, Road } from '../types.ts';
import { resolve, type LayoutPoint, type YardLayout } from './junction.ts';
import { lanePoint } from './lane.ts';
import { heightAt } from './surface.ts';

/** Half the side of a post, half the thickness of a kerb, and their heights, m. */
export const POST = { half: 0.06, height: 0.9 };
export const KERB = { half: 0.08, height: 0.25 };

export function yardSolids(road: Road, layout: YardLayout): Outline[] {
  const point = { x: 0, z: 0, heading: 0 };
  const world = (at: LayoutPoint) => {
    const [s, t] = resolve(road, at);
    const { x, z } = lanePoint(road, s, t, false, point);
    return { x, z, y: heightAt(road, s, t) };
  };
  const posts = (layout.posts ?? []).map((at, i): Outline => {
    const { x, z, y } = world(at);
    const d = POST.half;
    return {
      id: `post:${i}`, type: 'wall', bottom: y, top: y + POST.height,
      points: [{ x: x - d, z: z - d }, { x: x + d, z: z - d }, { x: x + d, z: z + d }, { x: x - d, z: z + d }],
    };
  });
  const kerbs = (layout.kerbs ?? []).flatMap((points, k) =>
    points.slice(1).map((next, i): Outline => {
      const [a, b] = [world(points[i]), world(next)];
      const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = (-(b.z - a.z) / length) * KERB.half;
      const nz = ((b.x - a.x) / length) * KERB.half;
      return {
        id: `kerb:${k}:${i}`, type: 'wall', bottom: a.y, top: a.y + KERB.height,
        points: [{ x: a.x + nx, z: a.z + nz }, { x: b.x + nx, z: b.z + nz }, { x: b.x - nx, z: b.z - nz }, { x: a.x - nx, z: a.z - nz }],
      };
    }),
  );
  return [...posts, ...kerbs];
}
