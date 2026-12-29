import { describe, expect, it } from 'vitest';
import { createFollower, trackOf } from '../../src/app/followPath.ts';
import { createFriendCar } from '../../src/render/traffic/friendCar.ts';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';

/** Ten metres ahead, then back five, a quarter metre at a time. */
const way = [
  ...Array.from({ length: 41 }, (_, i) => ({ x: 0, z: -i / 4, heading: 0 })),
  ...Array.from({ length: 20 }, (_, i) => ({ x: 0, z: -10 + (i + 1) / 4, heading: 0 })),
];
const AHEAD = 6;
const at = (z: number) => Object.freeze({ x: 0, z });

describe('a friend path, by distance', () => {
  const track = trackOf(way);

  it('counts both directions and holds at the ends', () => {
    expect(track.length).toBeCloseTo(15);
    expect(track.at(12).z).toBeCloseTo(-8);
    expect(track.at(-3).z).toBeCloseTo(0);
    expect(track.at(99).z).toBeCloseTo(-5);
  });

  it('turns the short way round and ignores numbers that are none', () => {
    const turning = trackOf([{ x: 0, z: 0, heading: 3.1 }, { x: Number.NaN, z: 0, heading: 0 }, { x: 1, z: 0, heading: -3.1 }]);
    expect(turning.length).toBe(1);
    expect(Math.abs(turning.at(0.5).heading)).toBeCloseTo(Math.PI, 1);
    expect(trackOf([]).at(1)).toEqual({ x: 0, z: 0, heading: 0 });
  });

  it('stays ahead, waits when the player waits, and starts again after a jump', () => {
    const follow = createFollower(track, false, AHEAD);
    expect(follow(at(0)).cars[0]!.z).toBeCloseTo(-AHEAD);
    expect(follow(at(-1)).cars[0]!.z).toBeCloseTo(-AHEAD - 1);
    expect(follow(at(-1)).cars[0]!.z).toBeCloseTo(-AHEAD - 1);
    expect(follow(at(20)).cars[0]!.z).toBeCloseTo(-AHEAD);
  });

  it('stands still for reduced motion', () => {
    const follow = createFollower(track, true, AHEAD);
    const first = follow(at(0));
    expect(follow(at(-1))).toBe(first);
    expect(first.cars).toHaveLength(3);
  });
});

describe('the friend car on the ground', () => {
  const car = createFriendCar(VEHICLES.small);
  const pose = { x: 0, z: 0, heading: 0 };

  it('is one flat mesh, so one draw', () => {
    car.draw([pose], [pose, { x: 0, z: -1, heading: 0 }], (x) => 2 - Math.abs(x));
    expect(car.mesh.children).toHaveLength(0);
    // Eight edges of the outline and a piece for each wheel.
    expect(car.mesh.geometry.drawRange.count).toBe(12 * 6);
    const at = car.mesh.geometry.getAttribute('position');
    for (let i = 0; i < 12 * 4; i++) expect(at.getY(i)).toBeCloseTo(2.06 - Math.abs(at.getX(i)));
  });

  it('holds the longest still picture', () => {
    const still = createFollower(trackOf(way), true, AHEAD)(at(0));
    car.draw(still.cars, still.along, () => 0);
    expect(car.mesh.geometry.drawRange.count).toBeLessThan(car.mesh.geometry.index!.count);
  });
});
