import { describe, expect, it } from 'vitest';
import { quizAvailable, quizPool } from '../../src/app/quizData.ts';
import * as quiz from '../../src/app/quiz.ts';
import { NAME_COUNT, nameOf, suggestName } from '../../src/friends/names.ts';
import { nextRandom, seedRng } from '../../src/sim/rng.ts';
import { readQuestionData } from '../../tools/content/questions.ts';

const seeded = (seed: number) => {
  const holder = { rng: 0 };
  seedRng(holder, seed);
  return () => nextRandom(holder);
};
const pool = quizPool(false);
const byNumber = new Map(pool.map((q) => [q.n, q]));
const storage = (): Storage => {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  } as Storage;
};

describe('release', () => {
  it('has no unapproved question, so the way to the questions is hidden', () => {
    expect(pool.length).toBe(readQuestionData().questions.length);
    expect(quizPool(true)).toEqual([]);
    expect(quizAvailable(true)).toBe(false);
    expect(quizAvailable(false)).toBe(true);
  });

  it('shows approved questions only, and only from 20 on', () => {
    const { texts, questions } = readQuestionData();
    for (const lines of Object.values(texts)) for (const line of Object.values(lines)) line.approved = true;
    const approve = (count: number) => questions.map((q, i) => ({ ...q, unverified: undefined, approved: i < count }));
    expect(quiz.playable(approve(19), texts, true)).toEqual([]);
    expect(quiz.playable(approve(20), texts, true)).toHaveLength(20);
    texts.ml[`quiz.${questions[0].n}.why`].approved = false;
    expect(quiz.playable(approve(21), texts, true)).toHaveLength(20);
  });
});

describe('a round', () => {
  it('deals five different questions, two with a picture, without repeating while it can', () => {
    for (let seed = 0; seed < 50; seed++) {
      const random = seeded(seed);
      const first = quiz.deal(pool, 5, random);
      expect(new Set(first).size).toBe(5);
      expect(first.filter((n) => byNumber.get(n)!.picture).length).toBeGreaterThanOrEqual(2);
      const second = quiz.deal(pool, 5, random, new Set(first));
      expect(second.filter((n) => first.includes(n))).toEqual([]);
    }
  });

  it('reveals only when all have chosen, and lets another one begin each time', () => {
    let q = quiz.newQuiz([1, 2, 3], quiz.deal(pool, 5, seeded(1)));
    const first: number[] = [];
    while (q.phase !== 'end') {
      first.push(quiz.chooser(q));
      for (let i = 0; i < 3; i++) {
        expect(q.phase).toBe('pass');
        expect(quiz.choose(q, 0)).toBe(q);
        q = quiz.choose(quiz.ready(q), byNumber.get(q.questions[q.at])!.answer);
      }
      expect(q.phase).toBe('reveal');
      q = quiz.next(q);
    }
    expect(first).toEqual([0, 1, 2, 0, 1]);
    expect(quiz.score(q, byNumber)).toEqual({ each: [5, 5, 5], together: 15, of: 15, missed: [] });
  });

  it('needs no passing alone, and notes what was missed', () => {
    let q = quiz.newQuiz([1], quiz.deal(pool, 5, seeded(2)));
    const { answer } = byNumber.get(q.questions[0])!;
    q = quiz.choose(q, (answer + 1) % 3);
    expect(q.phase).toBe('reveal');
    expect(quiz.score(q, byNumber)).toEqual({ each: [0], together: 0, of: 1, missed: [q.questions[0]] });
  });

  it('stops early with only what was revealed', () => {
    let q = quiz.newQuiz([1, 2], quiz.deal(pool, 5, seeded(3)));
    expect(quiz.stop(q)).toBeNull();
    q = quiz.choose(quiz.ready(q), 0);
    q = quiz.choose(quiz.ready(q), 1);
    q = quiz.next(q);
    q = quiz.stop(q)!;
    expect(q.phase).toBe('end');
    expect(quiz.score(q, byNumber).of).toBe(2);
  });

  it('goes on after a reload, and drops a round that no longer fits', () => {
    const store = storage();
    const q = quiz.choose(quiz.ready(quiz.newQuiz([1, 2], quiz.deal(pool, 5, seeded(4)))), 2);
    quiz.keep(q, store);
    expect(quiz.kept(store, byNumber)).toEqual(q);
    expect(quiz.kept(store, new Map())).toBeNull();
    store.setItem('driveaashan-quiz', '{"players":');
    expect(quiz.kept(store, byNumber)).toBeNull();
    quiz.keep(null, store);
    expect(quiz.kept(store, byNumber)).toBeNull();
  });
});

describe('nicknames', () => {
  it('are 32 different one-word names in both languages, and any link number has one', () => {
    expect(NAME_COUNT).toBe(32);
    for (const lang of ['en', 'ml'] as const) {
      expect(new Set(Array.from({ length: NAME_COUNT }, (_, id) => nameOf(id, lang))).size).toBe(NAME_COUNT);
      expect(nameOf(255, lang)).toBe(nameOf(255 % NAME_COUNT, lang));
    }
  });

  it('that are suggested are never already taken', () => {
    const random = seeded(5);
    const taken: number[] = [];
    for (let i = 0; i < NAME_COUNT; i++) taken.push(suggestName(random, taken));
    expect(new Set(taken).size).toBe(NAME_COUNT);
  });
});
