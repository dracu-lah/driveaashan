import { describe, expect, test } from 'vitest';
import { createPath, pointOnPath } from '../../../src/sim/path.ts';
import { blockerOutlines } from '../../../src/sim/road/surface.ts';
import { CELL_ROWS, createBlocking, createSightState, createSweep, seenTo, sweepCells, vSafeFor } from '../../../src/sim/sight.ts';
import { ACTOR_SHAPES } from '../../../src/sim/traffic.ts';
import type { Outline, Point2 } from '../../../src/sim/types.ts';
import { CARS } from '../../../src/sim/vehicle/index.ts';
import { eyePoint, frontReach } from '../../../src/sim/vehicle/shape.ts';
import { careful, play } from '../../drive/drivers.ts';
import { level, roads, sim } from '../../drive/scene.ts';

/** Least sight with the rear axle driven along the lane, as worked out for each bend. */
function leastSight(rev: boolean): number {
  const car = CARS.small;
  const path = createPath(roads, [{ piece: 'P05', rev }]);
  const blocking = createBlocking(level.blockers.flatMap((b) => blockerOutlines(roads.P05, b)));
  const at = { x: 0, y: 0, z: 0, heading: 0 };
  let least = Infinity;
  for (let u = 1; u < path.length - 40; u += 0.5) {
    pointOnPath(path, u, -0.75, at);
    const player = { x: at.x, z: at.z, heading: at.heading, y: at.y };
    const eye = eyePoint(player, car, pointOnPath(path, u + car.eye.ahead, -0.4, at).y);
    least = Math.min(least, seenTo(path, blocking, eye, u + car.eye.ahead, 0) - u - frontReach(car));
  }
  return least;
}

/** A second, independent view test: points along the line, each tried against each outline. */
function crossesOutline(outlines: Outline[], eye: Point2 & { y: number }, x: number, y: number, z: number): boolean {
  const inside = (points: Point2[], px: number, pz: number) => {
    let odd = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i];
      const b = points[j];
      if (a.z > pz !== b.z > pz && px < ((b.x - a.x) * (pz - a.z)) / (b.z - a.z) + a.x) odd = !odd;
    }
    return odd;
  };
  for (let k = 0; k <= 1; k += 0.005) {
    const px = eye.x + (x - eye.x) * k;
    const pz = eye.z + (z - eye.z) * k;
    const height = eye.y + (y - eye.y) * k;
    if (outlines.some((o) => height < o.top && inside(o.points, px, pz))) return true;
  }
  return false;
}

describe('sight on P05', () => {
  test('least sight is within 1 m of the expected', () => {
    expect(Math.abs(leastSight(false) - 17.6)).toBeLessThan(1);
    expect(Math.abs(leastSight(true) - 16.6)).toBeLessThan(1);
  });

  test('vSafe stops within half the seen distance, less the gap', () => {
    const v = vSafeFor(17.6, level.defaults.vSafe);
    expect(1.5 * v + v ** 2 / 7).toBeCloseTo(17.6 / 2 - 2, 6);
    expect(vSafeFor(3, level.defaults.vSafe)).toBe(0);
  });

  test('a car behind the bank is never reported visible, nor one still tied', () => {
    for (const pass of level.passes) {
      for (const variant of pass.variants.filter((v) => v.actors.length > 0)) {
        let reported = 0;
        play(sim({ pass: pass.id, variant: variant.id }), careful, 120, ({ world }) => {
          for (const actor of world.actors) {
            if (actor.phase === 'tied') expect(actor.visible).toBe(false);
            if (!actor.visible || world.stepCount % 60 !== 0) continue;
            reported++;
            const eye = eyePoint(world.player, world.vehicle);
            // Some corner of its box or its middle, 1 m up, must be in the open.
            const { front, rear, width } = ACTOR_SHAPES[actor.type];
            const points = [[0, (front - rear) / 2], [-width / 2, front], [width / 2, front], [-width / 2, -rear], [width / 2, -rear]];
            const open = points.some(([side, along]) => {
              const px = actor.x + side * Math.cos(actor.heading) + along * Math.sin(actor.heading);
              const pz = actor.z + side * Math.sin(actor.heading) - along * Math.cos(actor.heading);
              return !crossesOutline(world.outlines, eye, px, actor.y + 1, pz);
            });
            expect(open, `${pass.id} ${variant.id}`).toBe(true);
          }
        });
        expect(reported).toBeGreaterThan(0);
      }
    }
  }, 60_000);

  test('the shading marks hidden road at the bend and open road on the straight', () => {
    const run = sim({ pass: 'A', variant: 'guided-car' });
    const hidden = run.world.sight.cells.filter((c) => c === 0).length;
    expect(hidden).toBeLessThan(run.world.sight.cells.length);
    const bend = sim({ pass: 'C', variant: 'nothing' });
    play(bend, careful, 10);
    const { cells, from, rowLength } = bend.world.sight;
    const rowOf = (metres: number) => Math.floor((bend.progress.u + metres - from) / rowLength) * 8 + 3;
    expect(cells[rowOf(5)]).toBe(1);
    expect(cells[rowOf(50)]).toBe(0);
  });

  test('a window kept or cut off gives the same cells as a fresh one', () => {
    const path = createPath(roads, [{ piece: 'P05' }]);
    const blocking = createBlocking(level.blockers.flatMap((b) => blockerOutlines(roads.P05, b)));
    const eyeAt = (u: number) => ({ ...pointOnPath(path, u, -0.4, { x: 0, y: 0, z: 0, heading: 0 }), u });
    const window = (sweep: ReturnType<typeof createSweep>, eye: ReturnType<typeof eyeAt>) => {
      const sight = createSightState();
      sweepCells(sweep, path, blocking, eye, eye.u, CELL_ROWS, sight);
      return sight.cells;
    };
    const used = createSweep();
    const here = eyeAt(40);
    const there = eyeAt(60);
    const first = window(used, here);
    expect(window(used, here)).toEqual(first);
    // Half a window from another eye, dropped, must not be taken for the one before.
    sweepCells(used, path, blocking, there, there.u, CELL_ROWS / 2, createSightState());
    used.row = 0;
    expect(window(used, here)).toEqual(first);
    expect(window(used, there)).toEqual(window(createSweep(), there));
  });
});
