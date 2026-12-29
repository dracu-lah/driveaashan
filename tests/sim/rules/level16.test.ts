/** The mistake rows of level 1.6, each just over and just under. */
import { describe, expect, test } from 'vitest';
import { actors, fires, kmh, rule } from './context.ts';

const walking = { type: 'walker', heading: 'crossing', speed: 1.1, visible: true, u: 60 } as const;

describe('level 1.6', () => {
  test('did not give way to a walker on the crossing', () => {
    const of = rule('walkerNotGivenWay');
    const crossing = { from: 60, to: 63 };
    const enter = { prevU: 56.9, u: 57.1 };
    expect(fires(of, { ...enter, actors: actors(walking) }, 1 / 60, crossing)?.result).toBe('rewind');
    expect(fires(of, { ...enter, actors: actors({ ...walking, speed: 0 }) }, 1 / 60, crossing)).toBeNull();
    expect(fires(of, { prevU: 56.7, u: 56.9, actors: actors(walking) }, 1 / 60, crossing)).toBeNull();
  });

  test('over 15 km/h beside the bus or within 5 m of its front: noted until approved', () => {
    const bus = actors({ type: 'bus', heading: 'same', front: 7, rear: 2.5, u: 70 });
    const at = (front: number, speed: number, of = rule('busSpeed')) =>
      fires(of, { u: front - 3, speed: kmh(speed), actors: bus });
    expect(at(68, 15.1)?.result).toBe('note');
    expect(at(68, 14.9)).toBeNull();
    expect(at(67.4, 20)).toBeNull();
    expect(at(85.6, 20)).toBeNull();
    expect(at(81.9, 20)).not.toBeNull();
    expect(at(68, 20, rule('busSpeed', { approvedBy: 'instructor' }))?.result).toBe('rewind');
  });

  test('over the centre with oncoming traffic less than 6 s away', () => {
    const of = rule('passedIntoOncoming');
    const car = (seconds: number) => actors({ pace: 4, u: 56 + 4 * seconds });
    expect(fires(of, { rightOfCentre: 0.01, actors: car(5.9) })?.result).toBe('rewind');
    expect(fires(of, { rightOfCentre: 0.01, actors: car(6.1) })).toBeNull();
    expect(fires(of, { rightOfCentre: -0.01, actors: car(1) })).toBeNull();
  });

  test('horn at a walker already crossing', () => {
    const of = rule('hornAtWalker', { then: 'note' });
    expect(fires(of, { hornStarted: true, actors: actors(walking) })?.result).toBe('note');
    expect(fires(of, { hornStarted: true, actors: actors({ ...walking, speed: 0 }) })).toBeNull();
  });
});
