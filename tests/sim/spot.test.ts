import { describe, expect, it } from 'vitest';
import { gradeAt, pickRound, ROUND, scoreClip, tally, type Clip, type Danger } from '../../src/sim/spot.ts';

const danger = (from: number, to: number): Danger => ({ actor: 'a', from, to, line: 'l' });
const one = { dangers: [danger(100, 399)] };
const two = { dangers: [danger(100, 399), danger(350, 649)] };

describe('a tap in the window', () => {
  it('is early, in time or late by the third it falls in', () => {
    expect([100, 199, 200, 299, 300, 399].map((at) => gradeAt(one.dangers[0]!, at))).toEqual(['early', 'early', 'inTime', 'inTime', 'late', 'late']);
    expect(gradeAt(one.dangers[0]!, 99)).toBe('missed');
    expect(gradeAt(one.dangers[0]!, 400)).toBe('missed');
  });

  it('earns more the earlier it is', () => {
    expect([150, 250, 350].map((at) => scoreClip(one, [at]).points)).toEqual([3, 2, 1]);
  });

  it('counts once for a danger', () => {
    expect(scoreClip(one, [150, 160])).toEqual({ grades: ['early'], stray: 0, tooMany: false, points: 3 });
  });
});

describe('a tap at nothing', () => {
  it('counts against', () => {
    expect(scoreClip(one, [20, 150])).toEqual({ grades: ['early'], stray: 1, tooMany: false, points: 2 });
  });

  it('is not one that only came too late', () => {
    expect(scoreClip(one, [430])).toEqual({ grades: ['tooLate'], stray: 0, tooMany: false, points: 0 });
  });

  it('is any tap in a quiet clip', () => {
    expect(scoreClip({ dangers: [] }, [50])).toMatchObject({ stray: 1, points: 0 });
  });
});

describe('tapping all the time', () => {
  it('earns nothing for the clip', () => {
    const taps = Array.from({ length: 20 }, (_, i) => i * 30);
    expect(scoreClip(one, taps)).toMatchObject({ grades: ['uncounted'], tooMany: true, points: 0 });
    expect(scoreClip(two, [110, 200, 360, 500, 600])).toMatchObject({ tooMany: true, points: 0 });
  });
});

describe('two dangers', () => {
  it('each take a tap of their own where the windows overlap', () => {
    expect(scoreClip(two, [360, 370]).grades).toEqual(['late', 'early']);
  });

  it('add up over a round as counts', () => {
    expect(tally([scoreClip(two, [110]), scoreClip({ dangers: [] }, [5])])).toMatchObject({ early: 1, inTime: 0, late: 0, missed: 0, tooEarly: 1, stray: 1, points: 3 });
  });
});

describe('a round', () => {
  const clips: Clip[] = [0, 2, 2, 2, ...Array<number>(9).fill(1)].map((n, i) => ({
    id: `c${i}`, level: 'l', pass: 'p', variant: 'v', start: 0, end: 900, dangers: Array.from({ length: n }, () => danger(1, 2)),
  }));

  it('is ten different clips, one quiet and two with two dangers', () => {
    for (let seed = 1; seed < 20; seed++) {
      let x = seed;
      const round = pickRound(clips, () => (x = (x * 16807) % 2147483647) / 2147483647);
      expect(new Set(round.map((c) => c.id)).size).toBe(ROUND);
      expect([0, 1, 2].map((n) => round.filter((c) => c.dangers.length === n).length)).toEqual([1, 7, 2]);
    }
  });
});
