import { describe, expect, test } from 'vitest';
import { CARS } from '../../../src/sim/vehicle/index.ts';
import { maxSteer, movePose, moveSteer, steerTarget } from '../../../src/sim/vehicle/steering.ts';
import { DT, makePlayer } from './drive.ts';

const deg = Math.PI / 180;

test.each([[CARS.small, 4.6], [CARS.larger, 4.8]])('turning circle of %o', (car, radius) => {
  const player = makePlayer();
  player.steer = car.deltaLock;
  let widest = 0;
  for (let i = 0; i < 2000; i++) {
    movePose(player, car, 1 * DT);
    widest = Math.max(widest, player.x);
  }
  // Outer front wheel, from the rear axle circle the path draws.
  const outer = Math.hypot(widest / 2 + car.trackFront / 2, car.wheelbase);
  expect(Math.abs(outer / radius - 1)).toBeLessThan(0.01);
});

describe('steering', () => {
  const car = CARS.small;

  test('response curve and grip limit', () => {
    expect(steerTarget(car, 1, 0)).toBe(car.deltaLock);
    expect(steerTarget(car, -0.5, 0)).toBeCloseTo(-car.deltaLock * 0.5 ** 1.5, 12);
    expect(maxSteer(car, 10)).toBeCloseTo(Math.atan((2.36 * 3.5) / 100), 12);
  });

  test('60 deg/s away from centre, 90 deg/s back', () => {
    expect(moveSteer(0, 1, DT)).toBeCloseTo(60 * deg * DT, 12);
    expect(moveSteer(20 * deg, 0, DT)).toBeCloseTo(20 * deg - 90 * deg * DT, 12);
    expect(moveSteer(-20 * deg, 20 * deg, DT)).toBeCloseTo(-20 * deg + 90 * deg * DT, 12);
    expect(moveSteer(0.9 * deg, -10 * deg, DT)).toBeCloseTo(-60 * deg * (DT - 0.01), 12);
  });
});
