/** Level 2w.1, before you roll. */
import { describe, expect, test } from 'vitest';
import { carefully, notes, ride, stars, start, VEHICLES, walking } from './rider.ts';

describe.each(VEHICLES)('2w.1 on the %s', (vehicle) => {
  test('a careful rider gets no note and 3 stars', () => {
    for (const pass of ['A', 'B']) {
      const run = ride(start('2w.1', pass, vehicle), walking);
      expect([run.world.phase, notes(run)]).toEqual(['done', []]);
    }
    expect(stars('2w.1', vehicle, walking)).toBe(3);
  });

  test('a rider who moves off without looking is rewound, and holding Go misses the star', () => {
    const blind = ride(start('2w.1', 'B', vehicle), () => ({ throttle: 1 }));
    expect([blind.world.phase, notes(blind)]).toEqual(['rewind', ['bike.look_first']]);
    const hasty = ride(start('2w.1', 'B', vehicle), (_, step) => (step < 2 ? carefully(_, step) : { throttle: 1 }));
    expect(notes(hasty)).toContain('bike.missed_box');
    expect(stars('2w.1', vehicle, () => ({ throttle: 1 }))).toBeLessThan(3);
  });
});
