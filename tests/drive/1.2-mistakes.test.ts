/** Level 1.2: each mistake. */
import { describe, expect, test } from 'vitest';
import type { Level } from '../../src/sim/types.ts';
import { careful, fast, play } from './drivers.ts';
import {
  brakesOnHump, drive, humpWise, level, roundsHumps, speedsUp, steersFor, tailgates, texts,
} from './drivers/1.2.ts';

describe('the mistakes of level 1.2', () => {
  // No source for the speed yet, so it only notes.
  test.each(['A', 'C'])('crossing fast in pass %s is noted', (pass) => {
    // Not so fast that it runs into the auto ahead.
    const driven = drive(pass, speedsUp(0, 24));
    expect(texts(driven)).toContain('hump.too_fast');
    expect(driven.run.world.phase).toBe('done');
  });

  test.each(['A', 'C'])('crossing fast rewinds in pass %s once an instructor approves it', (pass) => {
    const approved: Level = {
      ...level,
      rules: level.rules.map((r) => (r.type === 'humpSpeed' ? { ...r, then: 'rewind', approvedBy: 'instructor' } : r)),
    };
    const driven = drive(pass, fast, {}, approved);
    expect(driven.run.world.phase).toBe('rewind');
    expect(texts(driven)).toContain('hump.too_fast');
    driven.run.restart();
    play(driven.run, humpWise, 150);
    expect(driven.run.world.phase).toBe('done');
  });

  test('a fast driver is rewound at the school and restarts at the sign', () => {
    const driven = drive('B', fast);
    expect(driven.run.world.phase).toBe('rewind');
    expect(texts(driven)).toContain('hump.school_fast');
    driven.run.restart();
    expect(Math.abs(driven.run.world.player.s - 30)).toBeLessThan(1);
    play(driven.run, careful, 150);
    expect(driven.run.world.phase).toBe('done');
  });

  test.each(['A', 'C'])('braking on the hump in pass %s', (pass) => {
    expect(texts(drive(pass, brakesOnHump))).toContain('hump.ease_off');
  });

  test('speeding up between the humps', () => {
    expect(texts(drive('B', speedsUp(60)))).toContain('hump.another_close');
  });

  test.each(['A', 'B', 'C'])('going round the end of a hump in pass %s', (pass) => {
    const driven = drive(pass, roundsHumps, { pathHelp: 'off' });
    expect(driven.run.world.phase).toBe('rewind');
    expect(driven.run.world.mistakes.at(-1)).toMatchObject({ rule: 'wentRoundHump', text: 'hump.people_walk' });
    driven.run.restart();
    play(driven.run, steersFor(() => -1.4, 10), 150);
    expect(driven.run.world.phase).toBe('done');
  });

  test('staying too close to the auto', () => {
    expect(texts(drive('A', tailgates))).toContain('hump.leave_room');
  });
});
