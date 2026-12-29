/** The mistake rows of level 1.2, each just over and just under. */
import { describe, expect, test } from 'vitest';
import { actors, fires, kmh, rule } from './context.ts';

/** The front wheels reach a hump at 52.4. */
const onto = { prevU: 49.9, u: 50.1, wheelbase: 2.4, humps: [{ from: 52.4, to: 56 }] };
const onIt = { u: 51, wheelbase: 2.4, humps: [{ from: 52.4, to: 56 }] };

describe('level 1.2', () => {
  test('crossed a hump over 20 km/h: noted until approved', () => {
    expect(fires(rule('humpSpeed'), { ...onto, speed: kmh(20.1) })?.result).toBe('note');
    expect(fires(rule('humpSpeed'), { ...onto, speed: kmh(19.9) })).toBeNull();
    expect(fires(rule('humpSpeed', { approvedBy: 'instructor' }), { ...onto, speed: kmh(20.1) })?.result).toBe('rewind');
  });

  test('braking over 30% on a hump above 8 km/h', () => {
    const of = rule('brakingOnHump', { then: 'note' });
    expect(fires(of, { ...onIt, u: 50.5, brake: 0.31, speed: kmh(8.1) })?.result).toBe('note');
    expect(fires(of, { ...onIt, u: 50.5, brake: 0.29, speed: kmh(20) })).toBeNull();
    expect(fires(of, { ...onIt, u: 50.5, brake: 1, speed: kmh(7.9) })).toBeNull();
    expect(fires(of, { ...onIt, u: 49, brake: 1, speed: kmh(20) })).toBeNull();
  });

  test('over 25 km/h between humps and past the school', () => {
    const span = { from: 40, to: 60 };
    const between = rule('zoneSpeed', { then: 'note', kmh: 25 });
    expect(fires(between, { speed: kmh(25.1) }, 1 / 60, span)?.result).toBe('note');
    expect(fires(between, { speed: kmh(24.9) }, 2, span)).toBeNull();
    expect(fires(between, { speed: kmh(40), u: 61 }, 2, span)).toBeNull();
    const school = rule('zoneSpeed', { kmh: 25, hold: 1 });
    expect(fires(school, { speed: kmh(25.1) }, 1.05, span)?.result).toBe('rewind');
    expect(fires(school, { speed: kmh(25.1) }, 1, span)).toBeNull();
  });

  test('a tyre off the road within 5 m of a hump', () => {
    const of = rule('wentRoundHump');
    expect(fires(of, { ...onIt, u: 45.1, pastEdge: 0.01 })?.result).toBe('rewind');
    expect(fires(of, { ...onIt, u: 44.9, pastEdge: 0.01 })).toBeNull();
    expect(fires(of, { ...onIt, pastEdge: -0.01 })).toBeNull();
  });

  test('less than 1.5 s behind the auto for 2 s over 10 km/h: noted', () => {
    const speed = 5;
    const auto = (seconds: number) => actors({ type: 'auto', heading: 'same', t: -1, rear: 0.5, u: 53 + 0.5 + speed * seconds });
    const of = rule('tooClose');
    expect(fires(of, { speed, actors: auto(1.4) }, 2.05)?.result).toBe('note');
    expect(fires(of, { speed, actors: auto(1.6) }, 3)).toBeNull();
    expect(fires(of, { speed, actors: auto(1.4) }, 2)).toBeNull();
    expect(fires(of, { speed: kmh(9.9), actors: auto(0.1) }, 3)).toBeNull();
  });
});
