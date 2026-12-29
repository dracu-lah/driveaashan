/** The arrival stretch, P16: quiet zone, landmark stations and the view to the bus stop. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createPath, pathU, pointOnPath } from '../../../src/sim/path.ts';
import { pieceLength } from '../../../src/sim/road/lane.ts';
import { blockerOutlines } from '../../../src/sim/road/surface.ts';
import { createBlocking, roadSeen } from '../../../src/sim/sight.ts';
import type { Road } from '../../../src/sim/types.ts';
import { CARS } from '../../../src/sim/vehicle/index.ts';

const road = JSON.parse(readFileSync(new URL('../../../roads/P16.json', import.meta.url), 'utf8')) as Road;
const path = createPath({ P16: road }, [{ piece: 'P16' }]);
/** Middle of the left lane. */
const LANE = -1.75;

/** Whether both lanes are seen all the way from 265 to 340 m, with a wall along one side. */
function viewClear(side: 'left' | 'right', back: number): boolean {
  const wall = { id: 'wall', type: 'bank' as const, piece: 'P16', from: 250, to: 360, side, back, height: 3 };
  const blocking = createBlocking(blockerOutlines(road, wall));
  return Object.values(CARS).every((car) => {
    const eyeU = pathU(path, 'P16', 265);
    const eye = pointOnPath(path, eyeU, LANE + car.eye.right, { x: 0, y: 0, z: 0, heading: 0 });
    eye.y += car.eye.height;
    for (let u = eyeU + 1; u <= pathU(path, 'P16', 340); u++) {
      if (![-3.5, LANE, 0, -LANE, 3.5].every((t) => roadSeen(path, blocking, eye, eyeU, u, t))) return false;
    }
    return true;
  });
}

describe('P16', () => {
  it('holds the quiet zone and the landmarks in the order of the drive', () => {
    expect(road.quiet).toEqual({ from: 110, to: 260 });
    expect(road.landmarks!.map((l) => [l.kind, l.s])).toEqual([
      ['transformerStop', 60],
      ['masjid', 170],
      ['teaStall', 215],
      ['busStop', 330],
    ]);
    expect(road.landmarks!.every((l) => l.unconfirmed)).toBe(true);
    expect(pieceLength(road)).toBeGreaterThan(400);
  });

  it('shows the bus stop from 265 m when the inside of the bend is kept open', () => {
    const { side, back, from, to } = road.keepClear!;
    expect(from).toBeLessThanOrEqual(265);
    expect(to).toBeGreaterThanOrEqual(340);
    expect(viewClear(side, back)).toBe(true);
    expect(viewClear(side === 'right' ? 'left' : 'right', 0.5)).toBe(true);
    expect(viewClear(side, back / 2)).toBe(false);
  });
});
