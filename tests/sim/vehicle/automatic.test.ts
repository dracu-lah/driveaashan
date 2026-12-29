import { describe, expect, test } from 'vitest';
import { createSuspension, stepSuspension } from '../../../src/sim/vehicle/suspension.ts';
import { car, DT, makeInput, makePlayer, road, step } from './drive.ts';

const near = (actual: number, expected: number) => expect(Math.abs(actual / expected - 1), `${actual} vs ${expected}`).toBeLessThanOrEqual(0.05);

describe('an automatic car', () => {
  test.each([[0.3, 7.6], [0.6, 3.5], [1, 2.0]])('0 to 20 km/h at throttle %f', (throttle, seconds) => {
    const player = makePlayer();
    let steps = 0;
    while (player.speed < 20 / 3.6 && steps < 2000) {
      step(player, makeInput({ throttle }));
      steps++;
    }
    near(steps * DT, seconds);
  });

  test.each([[20, 0.3, 6.9], [20, 0.6, 3.5], [20, 1, 2.2], [40, 0.3, 27.4], [40, 0.6, 14.2], [40, 1, 8.6]])(
    'brake from %i km/h at %f',
    (kmh, brake, metres) => {
      const player = makePlayer(kmh);
      let distance = 0;
      for (let i = 0; i < 1200; i++) distance += step(player, makeInput({ brake }));
      expect(player.speed).toBe(0);
      near(distance, metres);
    },
  );
});

describe('stopping and holding', () => {
  test.each([0, 0.1, 0.15, -0.1, -0.15])('braking never moves the car backwards, slope %f', (grade) => {
    for (const brake of [0.3, 0.6, 1]) {
      const player = makePlayer(20);
      for (let i = 0; i < 1200; i++) {
        expect(step(player, makeInput({ brake }), road(grade))).toBeGreaterThanOrEqual(0);
        expect(player.speed).toBeGreaterThanOrEqual(0);
      }
      expect(player.speed).toBe(0);
    }
  });

  test('braking while reversing never moves the car forwards', () => {
    const player = makePlayer(-10);
    player.selector = 'R';
    for (let i = 0; i < 300; i++) expect(step(player, makeInput({ brake: 1 }), road(0.1))).toBeLessThanOrEqual(0);
    expect(player.speed).toBe(0);
  });

  test.each([{ brake: 0.3 }, { handbrake: true }, { gear: 'P' as const }])('holds on a slope with %o', (held) => {
    for (const grade of [0.15, -0.15]) {
      const player = makePlayer();
      for (let i = 0; i < 600; i++) step(player, makeInput(held), road(grade));
      expect(player.speed).toBe(0);
      expect(player.z).toBe(0);
    }
  });

  test('rolls back on a slope with nothing held', () => {
    const player = makePlayer();
    for (let i = 0; i < 60; i++) step(player, makeInput(), road(0.1));
    expect(player.speed).toBeLessThan(0);
  });
});

describe('selector and limiter', () => {
  test('R and P need the car almost still', () => {
    const player = makePlayer(5);
    step(player, makeInput({ gear: 'R' }));
    step(player, makeInput({ gear: 'P' }));
    expect(player.selector).toBe('D');
    player.speed = 0;
    step(player, makeInput({ gear: 'R', throttle: 0.5 }));
    expect(player.selector).toBe('R');
    expect(player.speed).toBeLessThan(0);
  });

  test('N gives no drive', () => {
    const player = makePlayer();
    step(player, makeInput({ gear: 'N', throttle: 1 }));
    expect(player.speed).toBe(0);
  });

  test('the limiter levels off at its speed', () => {
    const player = makePlayer();
    for (let i = 0; i < 1800; i++) step(player, makeInput({ throttle: 1 }), { slope: 0, limit: 40 / 3.6, brakeScale: 1 });
    expect(player.speed * 3.6).toBeGreaterThan(37);
    expect(player.speed * 3.6).toBeLessThanOrEqual(40);
  });
});

test('suspension moves the body only, within its limits, and stays still with reduced motion', () => {
  const player = makePlayer(30);
  const suspension = createSuspension();
  player.brake = 1;
  player.steer = 0.2;
  let pitch = 0;
  let roll = 0;
  for (let i = 0; i < 120; i++) {
    stepSuspension(suspension, player, car, 0, 0, false, DT);
    pitch = Math.min(pitch, player.pitch);
    roll = Math.min(roll, player.roll);
  }
  expect(pitch).toBeCloseTo((-2 * Math.PI) / 180, 6);
  expect(roll).toBeCloseTo((-3 * Math.PI) / 180, 6);
  expect([player.x, player.z, player.speed, player.steer]).toEqual([0, 0, 30 / 3.6, 0.2]);
  stepSuspension(suspension, player, car, 0.05, 0, false, DT);
  expect(player.heave).toBeLessThan(0);
  stepSuspension(suspension, player, car, 0.05, 0, true, DT);
  expect([player.pitch, player.roll, player.heave]).toEqual([0, 0, 0]);
});
