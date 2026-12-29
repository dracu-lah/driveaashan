import { describe, expect, it } from 'vitest';
import { goHome, keepContest, keptContest, newContest, over, record, seat, totals, verdict, type Contest, type Try } from '../../src/app/turns.ts';
import type { Score } from '../../src/friends/score.ts';

const clean: Score = { unfinished: 0, touches: 0, looks: 0, corrections: 0, distance: 0 };
const tried = (change: Partial<Score> = {}): Try => ({ score: { ...clean, ...change }, points: [] });

function order(contest: Contest): number[] {
  const seats: number[] = [];
  for (; !over(contest); contest = record(contest, tried())) seats.push(seat(contest));
  return seats;
}

describe('turns on one phone', () => {
  it('moves the starter on by one each round', () => {
    expect(order(newContest([1, 2, 3], 'reverseBay', [7, 8, 9]))).toEqual([0, 1, 2, 1, 2, 0, 2, 0, 1]);
  });

  it('goes on without someone who has gone home, and keeps their tries', () => {
    let contest = record(record(newContest([1, 2], 'angledBay', [7, 8]), tried()), tried({ touches: 1 }));
    contest = goHome(contest);
    expect(seat(contest)).toBe(0);
    contest = record(contest, tried());
    expect(over(contest)).toBe(true);
    expect(totals(contest)[1]).toEqual({ ...clean, unfinished: 1, touches: 1 });
    expect(verdict(contest)).toMatchObject({ best: [0], by: 'unfinished', order: [0, 1] });
  });

  it('ends when everyone has gone home', () => {
    expect(over(goHome(goHome(newContest([1, 2], 'angledBay', [7]))))).toBe(true);
  });

  it('reads equal care as a draw and names what decided', () => {
    const both = record(record(newContest([1, 2], 'reverseBay', [7]), tried()), tried());
    expect(verdict(both)).toMatchObject({ best: [0, 1], by: null });
    const looked = record(record(newContest([1, 2], 'reverseBay', [7]), tried({ looks: 1 })), tried({ corrections: 4 }));
    expect(verdict(looked)).toMatchObject({ best: [1], by: 'looks' });
  });

  it('gives no winner when nobody parked, however carefully', () => {
    const none = record(record(newContest([1, 2], 'reverseBay', [7]), tried({ unfinished: 1 })), tried({ unfinished: 1, touches: 3 }));
    expect(verdict(none)).toMatchObject({ best: [], by: null, order: [0, 1] });
  });

  it('orders a round nobody parked in by who came nearest', () => {
    const out = (near: number): Try => ({ ...tried({ unfinished: 1 }), near });
    const contest = record(record(record(newContest([1, 2, 3], 'reverseBay', [7]), out(4)), out(1.2)), out(2.5));
    expect(verdict(contest)).toEqual({ best: [], by: null, order: [1, 2, 0], nearest: [1] });
  });

  it('leaves a round nobody parked in out of the reckoning', () => {
    let contest = newContest([1, 2], 'reverseBay', [7, 8]);
    for (const change of [{ unfinished: 1, touches: 5 }, { unfinished: 1 }, { touches: 1 }, {}]) contest = record(contest, tried(change));
    // Round two is begun by seat 1, so seat 0 touched nothing and seat 1 once.
    expect(totals(contest)).toEqual([clean, { ...clean, touches: 1 }]);
    expect(verdict(contest)).toMatchObject({ best: [0], by: 'touches' });
  });

  it('keeps a contest over a reload and drops a broken one', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    } as Storage;
    const contest = record(newContest([1, 2], 'narrowGate', [7]), tried());
    keepContest(contest, storage);
    expect(keptContest(storage)).toEqual(contest);
    for (const broken of ['{', '{"players":[1,999],"card":"x"}', 'null', '5']) {
      data.set('driveaashan-turns', broken);
      expect(keptContest(storage)).toBeNull();
    }
  });
});
