import { describe, expect, it } from 'vitest';
import * as long from '../../src/app/longRound.ts';
import type { Question, Topic } from '../../src/friends/questions.ts';

const TOPIC_NAMES: Topic[] = ['signs', 'waiting', 'hidden', 'controls', 'hills', 'parking', 'twoWheeler', 'busesWalkers'];
const pool: Question[] = Array.from({ length: 69 }, (_, i) => ({
  n: i + 1, rev: 1, topic: TOPIC_NAMES[i % 8], kind: 'choice', picture: null, options: 3, answer: 1, basis: 'advice', approved: false, reviewed: null,
}));
const byNumber = new Map(pool.map((q) => [q.n, q]));

const store = (): Storage => {
  const held = new Map<string, string>();
  return {
    getItem: (key: string) => held.get(key) ?? null,
    setItem: (key: string, value: string) => void held.set(key, value),
    removeItem: (key: string) => void held.delete(key),
  } as Storage;
};

describe('the long round', () => {
  it('needs a full round of questions', () => {
    expect(long.longAvailable(pool.slice(0, 29))).toBe(false);
    expect(long.longAvailable(pool.slice(0, 30))).toBe(true);
  });

  it('asks nothing about this game itself', () => {
    const mixed = pool.map((q) => (q.n <= 5 ? { ...q, basis: 'game' as const } : q));
    for (let i = 0; i < 20; i++) expect(long.dealLong(mixed, Math.random).filter((n) => n <= 5)).toEqual([]);
    expect(long.longAvailable(mixed.slice(0, 34))).toBe(false);
  });

  it('draws 30 different questions from every topic', () => {
    for (let seed = 0; seed < 20; seed++) {
      let at = seed;
      const dealt = long.dealLong(pool, () => ((at = (at * 31 + 7) % 101) / 101));
      expect(new Set(dealt).size).toBe(30);
      const topics = dealt.map((n) => byNumber.get(n)!.topic);
      for (const topic of TOPIC_NAMES) expect(topics.filter((t) => t === topic).length).toBeGreaterThanOrEqual(3);
    }
  });

  it('moves on when the time runs out, and keeps what was chosen', () => {
    let round = long.pick(long.newLong(long.dealLong(pool, Math.random), true), 1);
    round = long.tick(round, 29);
    expect(round).toMatchObject({ at: 0, left: 1 });
    round = long.tick(round, 1);
    expect(round).toMatchObject({ at: 1, left: 30 });
    expect(round.picks.slice(0, 2)).toEqual([1, null]);
    for (let i = 1; i < 30; i++) round = long.tick(round, 30);
    expect(round.done).toBe(true);
    expect(long.tick(round, 30)).toBe(round);
  });

  it('never moves on without a time limit', () => {
    const round = long.newLong(long.dealLong(pool, Math.random), false);
    expect(long.tick(round, 1000)).toBe(round);
  });

  it('counts by topic and lists the wrong ones', () => {
    let round = long.newLong(long.dealLong(pool, Math.random), false);
    for (let i = 0; i < 30; i++) {
      if (i < 20) round = long.pick(round, i < 18 ? 1 : 0);
      round = long.advance(round);
    }
    const score = long.longScore(round, byNumber);
    expect(score.right).toBe(18);
    expect(score.wrong).toHaveLength(12);
    expect(score.wrong.filter((w) => w.pick === null)).toHaveLength(10);
    expect(score.topics.reduce((sum, row) => sum + row.of, 0)).toBe(30);
    expect(score.topics.reduce((sum, row) => sum + row.right, 0)).toBe(18);
  });

  it('is there again later, unless it no longer fits', () => {
    const storage = store();
    const round = long.advance(long.newLong(long.dealLong(pool, Math.random), true));
    long.keepLong(round, storage);
    expect(long.keptLong(storage, byNumber)).toEqual(round);
    expect(long.keptLong(storage, new Map())).toBeNull();
    storage.setItem('driveaashan-long', '{"questions":[]}');
    expect(long.keptLong(storage, byNumber)).toBeNull();
    long.keepLong(null, storage);
    expect(long.keptLong(storage, byNumber)).toBeNull();
  });
});
