/** The mistake rows of level 1.3, each just over and just under. */
import { describe, expect, test } from 'vitest';
import { actors, fires, kmh, reversingOff, rule } from './context.ts';

const place = { from: 40, to: 58 };

describe('level 1.3', () => {
  test('drove past the last place with a vehicle in view for 1.5 s: noted until approved', () => {
    const past = { prevU: 57.9, u: 58.1, speed: kmh(5.1) };
    const seen = (seconds: number) => actors({ visible: true, seenAt: 10 - seconds, u: 80 });
    const of = rule('droveIntoNarrow');
    expect(fires(of, { ...past, actors: seen(1.6) }, 1 / 60, place)?.result).toBe('note');
    expect(fires(of, { ...past, actors: seen(1.4) }, 1 / 60, place)).toBeNull();
    expect(fires(of, { ...past, speed: kmh(4.9), actors: seen(3) }, 1 / 60, place)).toBeNull();
    const approved = rule('droveIntoNarrow', { approvedBy: 'instructor' });
    expect(fires(approved, { ...past, actors: seen(3) }, 1 / 60, place)?.result).toBe('rewind');
  });

  test('reversed without a rear look: a rewind only with someone within 8 m', () => {
    const of = rule('reversedWithoutLook', { text: 'someone', elseText: 'look' });
    const at = (metres: number) => actors({ ahead: -metres });
    expect(fires(of, { ...reversingOff, actors: at(7.9) })).toMatchObject({ result: 'rewind', text: 'someone' });
    expect(fires(of, { ...reversingOff, actors: at(8.1) })).toMatchObject({ result: 'note', text: 'look' });
    expect(fires(of, { ...reversingOff, looks: { last: { rear: 4.1 } } })).toBeNull();
    expect(fires(of, { ...reversingOff, looks: { last: { rear: 3.9 } } })).not.toBeNull();
    expect(fires(of, { prevBacked: 0.4, backed: 0.49 })).toBeNull();
  });

  test('over 6 km/h backward for more than 0.5 s', () => {
    const of = rule('reverseSpeed', { then: 'note' });
    expect(fires(of, { backSpeed: kmh(6.1) }, 0.55)?.result).toBe('note');
    expect(fires(of, { backSpeed: kmh(6.1) }, 0.5)).toBeNull();
    expect(fires(of, { backSpeed: kmh(5.9) }, 2)).toBeNull();
  });

  test('stopped more than 3 m into their place', () => {
    const of = rule('blockedPlace', { approvedBy: 'instructor' });
    const other = actors({ visible: true });
    const at = (overlap: number) => fires(of, { stopped: true, u: place.from + overlap - 3, actors: other }, 1 / 60, place);
    expect(at(3.1)?.result).toBe('rewind');
    expect(at(2.9)).toBeNull();
  });

  test('horn overuse to push through, with the other in view', () => {
    const horn = { pressedAt: 8.4, releasedAt: -1, recent: [8.4] };
    const of = rule('hornToPush', { then: 'note' });
    expect(fires(of, { horn, actors: actors({ visible: true }) })?.result).toBe('note');
    expect(fires(of, { horn })).toBeNull();
    expect(fires(of, { horn: { ...horn, pressedAt: 8.6 }, actors: actors({ visible: true }) })).toBeNull();
  });
});
