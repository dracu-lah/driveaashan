/** The practice grounds against the smallest sizes a vehicle gets through without a correction. */
import { describe, expect, it } from 'vitest';
import { buildGround, placeGround, SHAPES, type GroundShape } from '../../../src/sim/road/grounds.ts';
import { turning } from '../../../src/sim/road/turning.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';

const shapes = Object.keys(SHAPES) as GroundShape[];

/** R, Ro, kerbside gap, crank by wheels and by body, aisle for a bay of 1.5 W, half turn. */
const TABLE: [string, number[]][] = [
  ['small', [3.3, 5.0, 4.8, 2.55, 2.91, 3.68, 9.0]],
  ['larger', [3.37, 5.34, 5.31, 2.79, 3.27, 3.93, 9.6]],
  ['auto', [2.07, 3.53, 3.62, 1.6, 2.23, 2.63, 6.3]],
  ['bus', [7.26, 11.42, 12.83, 5.4, 6.9, 8.74, 20.0]],
  ['lorry', [7.74, 11.0, 11.97, 5.35, 6.1, 8.24, 20.0]],
];

describe('smallest sizes', () => {
  it.each(TABLE)('agree with the table for the %s', (id, expected) => {
    const size = turning(VEHICLES[id]);
    const found = [size.r, size.outer, size.kerbGap, size.crankWheels, size.crankBody, size.aisle(1.5 * size.width), size.halfTurn];
    // The half turn is given to 0.1 m.
    found.forEach((value, i) => expect(Math.abs(value - expected[i])).toBeLessThan(i === 6 ? 0.06 : 0.02));
  });
});

describe('buildGround', () => {
  it.each(['small', 'larger', 'auto', 'bus', 'lorry'])('builds every shape for the %s, none verified', (id) => {
    for (const shape of shapes) {
      const ground = buildGround(shape, VEHICLES[id]);
      expect(ground.verified).toBe(false);
      expect(ground.places.length).toBeGreaterThan(0);
      const points = [...ground.lines.flat(), ...ground.posts, ...ground.kerbs.flat(), ground.start];
      expect(points.flat().every(Number.isFinite)).toBe(true);
    }
  });

  it('refuses a layout smaller than the vehicle needs', () => {
    for (const shape of shapes) expect(() => buildGround(shape, VEHICLES.small, -0.1)).toThrow();
  });

  it.each(shapes)('lays the %s left of the road, and swaps sides when mirrored', (shape) => {
    for (const mirror of [false, true]) {
      const { layout, start } = placeGround({ shape, piece: 'P02', s: 200, mirror }, VEHICLES.bus);
      const all = [...(layout.posts ?? []), ...(layout.kerbs ?? []).flat(), ...layout.lines.flatMap((l) => l.points)];
      expect(all.every(([, t]) => (t as number) < -3.5)).toBe(true);
      expect(start.t).toBeLessThan(-3.5);
    }
  });
});
