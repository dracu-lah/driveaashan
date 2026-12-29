/** The mistake rows of level 1.5, each just over and just under. */
import { describe, expect, test } from 'vitest';
import { actors, context, fires, kmh, reversingOff, rule } from './context.ts';

describe('level 1.5', () => {
  test('reversed toward a person or scooter within 3 m', () => {
    const of = rule('reversedToward');
    const walker = (metres: number) => actors({ type: 'walker', ahead: -0.5 - metres, halfWidth: 0.25 });
    expect(fires(of, { backSpeed: 1, actors: walker(2.9) })?.result).toBe('rewind');
    expect(fires(of, { backSpeed: 1, actors: walker(3.1) })).toBeNull();
    expect(fires(of, { backSpeed: 0, actors: walker(1) })).toBeNull();
    expect(fires(of, { backSpeed: 1, actors: actors({ type: 'car', ahead: -2 }) })).toBeNull();
  });

  test('reversed without a look to each side and behind', () => {
    const of = rule('reversedWithoutLook', { then: 'note', looks: ['leftMirror', 'rightMirror', 'rear'] });
    const all = { leftMirror: 9, rightMirror: 9, rear: 9 };
    expect(fires(of, { ...reversingOff, looks: { last: all } })).toBeNull();
    expect(fires(of, { ...reversingOff, looks: { last: { ...all, rightMirror: 3.9 } } })?.result).toBe('note');
  });

  test('over 10 km/h for 1 s in the yard', () => {
    const of = rule('zoneSpeed', { then: 'note', zone: 'yard', kmh: 10, hold: 1 });
    expect(fires(of, { inYard: true, speed: kmh(10.1) }, 1.05)?.result).toBe('note');
    expect(fires(of, { inYard: true, speed: kmh(9.9) }, 2)).toBeNull();
    expect(fires(of, { speed: kmh(30) }, 2)).toBeNull();
  });

  test('pulled out with someone less than 5 s away', () => {
    const of = rule('joinedInFront');
    const bike = (seconds: number) => actors({ type: 'scooter', heading: 'same', pace: 4, front: 1.4, u: 49.5 - 1.4 - 4 * seconds });
    expect(fires(of, { joined: true, actors: bike(4.9) })?.result).toBe('rewind');
    expect(fires(of, { joined: true, actors: bike(5.1) })).toBeNull();
    expect(fires(of, { actors: bike(1) })).toBeNull();
  });

  test('joined without a right look in the 6 s before', () => {
    const of = rule('joinedWithoutLook', { then: 'note' });
    expect(fires(of, { joined: true, looks: { last: { rightMirror: 4.1 } } })).toBeNull();
    expect(fires(of, { joined: true, looks: { last: { rightMirror: 3.9 } } })?.result).toBe('note');
    expect(fires(of, { joined: true, looks: { last: { leftMirror: 9 } } })).not.toBeNull();
  });

  test('parked with a tyre outside the lines or over 10 degrees off', () => {
    const of = rule('notInBay', { then: 'mention' });
    const span = { from: 0, to: 0, bay: { x: 0, z: -1.2, heading: 0, width: 2.6, length: 5 } };
    const park = (degrees: number, x = 0) =>
      fires(of, { ...context(), parked: true, x, z: 0, heading: (degrees * Math.PI) / 180 }, 1 / 60, span);
    expect(park(0)).toBeNull();
    expect(park(0, 0.55)).toBeNull();
    expect(park(0, 0.65)?.result).toBe('mention');
    expect(park(9)).toBeNull();
    expect(park(11)).not.toBeNull();
    expect(park(180)).not.toBeNull();
  });
});
