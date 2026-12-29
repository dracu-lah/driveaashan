import { describe, expect, it } from 'vitest';
import { readLink, writeLink, type RunLink } from '../../src/friends/link.ts';
import type { PathPoint } from '../../src/friends/path.ts';
import { add, changes, compare, decides, score } from '../../src/friends/score.ts';

/** A straight drive facing north: each leg in cm, forward positive. */
function legs(...cm: number[]): PathPoint[] {
  const points = [{ x: 0, z: 0, h: 0 }];
  for (const leg of cm) {
    for (let left = Math.abs(leg); left > 0; left -= 10) {
      const last = points.at(-1)!;
      points.push({ x: 0, z: last.z - (Math.sign(leg) * Math.min(10, left)) / 2, h: 0 });
    }
  }
  return points;
}

const way = (points: PathPoint[], touches: unknown[] = [], looked: boolean[] = []) => ({ points, touches, looked });
const aim = { needed: 1, bay: { x: 0, z: -100 } };

describe('one way of counting', () => {
  it('counts a change after 30 cm the other way, not a small roll', () => {
    expect(changes(legs(300, -20, 100))).toBe(0);
    expect(changes(legs(300, -30))).toBe(1);
    expect(changes(legs(300, -100, 100, -100))).toBe(3);
  });

  it('takes off what the bay needs and counts looks and distance', () => {
    expect(score(way(legs(300, -130), [1], [false, true]), aim)).toEqual({ unfinished: 0, touches: 1, looks: 1, corrections: 0, distance: 3 });
    expect(score(way(legs(200)), aim).distance).toBe(0);
    expect(score(way(legs(205)), aim).distance).toBe(0);
    expect(score(way(legs(230)), { ...aim, middle: 1 }).distance).toBe(13);
  });

  it('lets the first difference decide, in this order', () => {
    const base = score(way(legs(200)), aim);
    const order = ['unfinished', 'touches', 'looks', 'corrections', 'distance'] as const;
    order.forEach((key, i) => {
      const worse = { ...base, [key]: base[key] + 1 };
      for (const later of order.slice(i + 1)) worse[later] = 0;
      const better = { ...base, ...Object.fromEntries(order.slice(i + 1).map((k) => [k, 9])) };
      expect(decides(better, worse)).toBe(key);
      expect(compare(better, worse)).toBeLessThan(0);
    });
    expect(compare(base, { ...base })).toBe(0);
    expect(decides(base, base)).toBeNull();
  });

  it('puts a try that was not finished after a finished one, and adds rounds', () => {
    const done = score(way(legs(200), [1, 2, 3]), aim);
    const stopped = score(way(legs(200)), aim, false);
    expect(compare(done, stopped)).toBeLessThan(0);
    expect(add(done, stopped)).toEqual({ unfinished: 1, touches: 3, looks: 0, corrections: 0, distance: 0 });
  });

  it('gives the same result after a trip through a link', () => {
    const run: RunLink = {
      kind: 'run', card: 'reverseBay', seed: 7, vehicle: 'small', gearbox: 'auto', fingerprint: 1, nickname: 3,
      touches: [{ point: 2, object: 'car' }], looked: [false], points: legs(300, -100, 60, -100),
    };
    const read = readLink(writeLink(run)!);
    expect(read.ok && read.link.kind === 'run' && score(read.link, aim)).toEqual(score(run, aim));
  });
});
