/** The rules of a scooter or motorcycle, just over and just under each limit. */
import { describe, expect, test } from 'vitest';
import { createCourse, followCourse } from '../../../src/sim/course.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { riderSight } from '../../../src/sim/vehicle/twoWheeler.ts';
import { actors, fires, rule } from './context.ts';

const rider = { vehicle: VEHICLES.scooter, halfWidth: 0.35, front: 1.5, rear: 0.3, u: 100, t: -1 };

describe('gripLost and footDown', () => {
  test('fire on their event and not without it', () => {
    expect(fires(rule('gripLost'), { ...rider, events: [{ type: 'gripLost' }] })?.rule).toBe('gripLost');
    expect(fires(rule('gripLost'), rider)).toBeNull();
    expect(fires(rule('footDown'), { ...rider, events: [{ type: 'footDown' }] })?.rule).toBe('footDown');
    expect(fires(rule('footDown'), rider)).toBeNull();
  });

  test('a foot down counts on the course only', () => {
    const events = [{ type: 'footDown' } as const];
    const on = (off: number, along = 10) => fires(rule('footDown'), { ...rider, events, course: { along, off, done: false } });
    expect(on(0.99)).not.toBeNull();
    expect(on(1.01)).toBeNull();
    expect(on(0, 0.4)).toBeNull();
  });
});

describe('outsidePath', () => {
  const at = (off: number, done = false) => fires(rule('outsidePath'), { ...rider, course: { along: 10, off, done } });

  test('fires just over the lane and not just under', () => {
    expect(at(1.01)).not.toBeNull();
    expect(at(0.99)).toBeNull();
    expect(at(3, true)).toBeNull();
  });

  test('the place moves along the line, so a short cut leaves it', () => {
    const course = createCourse([{ x: 0, z: 0 }, { x: 0, z: -10 }, { x: 10, z: -10 }, { x: 10, z: 0 }]);
    const place = { along: 0, off: 0, done: false };
    for (let z = 0; z >= -2; z -= 0.5) followCourse(course, 0, z, place);
    expect(place.off).toBeCloseTo(0);
    followCourse(course, 10, -2, place);
    expect(place.off).toBeGreaterThan(5);
  });
});

describe('satInBlindSpot', () => {
  const bus = (t: number) => actors({ type: 'bus', heading: 'same', t, u: 100, front: 8, rear: 2, halfWidth: 1.25 });
  /** `gap` metres between the sides of bus and rider. */
  const beside = (gap: number, seconds: number) =>
    fires(rule('satInBlindSpot', { then: 'note' }), { ...rider, actors: bus(-1 + 0.35 + 1.25 + gap) }, seconds);

  test('fires just over its time beside a bus, and not just under', () => {
    expect(beside(1, 3.05)).not.toBeNull();
    expect(beside(1, 2.95)).toBeNull();
  });

  test('a wider gap is out of it', () => {
    expect(beside(1.99, 4)).not.toBeNull();
    expect(beside(2.01, 4)).toBeNull();
  });

  test('a car beside the rider is not judged', () => {
    const car = actors({ type: 'car', heading: 'same', t: 0, u: 100 });
    expect(fires(rule('satInBlindSpot'), { ...rider, actors: car }, 4)).toBeNull();
  });
});

describe('the safe speed of a rider', () => {
  const params = { delay: 1.5, brake: 3.5, share: 0.5, gap: 2 };

  test('plans on gentler braking than a car, and less in rain; a car is unchanged', () => {
    expect(riderSight(VEHICLES.scooter, params, false)).toEqual({ params: { ...params, brake: 3 }, brakeScale: undefined });
    expect(riderSight(VEHICLES.scooter, params, true).brakeScale).toBeCloseTo(0.57, 2);
    expect(riderSight(VEHICLES.small, params, true)).toEqual({ params });
  });
});
