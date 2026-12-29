/**
 * The long round: one player, many questions, a time for each, no answers until
 * the end. Plain data and rules: no screen and no clock.
 */
import type { Question, Topic } from '../friends/questions.ts';

export const LONG_COUNT = 30;
export const SECONDS = 30;
/** How many right the real learner's test asks for, of as many questions. */
export const REAL_PASS = 18;
const STORE = 'driveaashan-long';

export interface LongRound {
  /** Question numbers. */
  questions: number[];
  /** The chosen option of each; null where none was chosen. */
  picks: (number | null)[];
  at: number;
  /** Seconds left for the question at `at`. */
  left: number;
  timed: boolean;
  done: boolean;
}

/** A short round is never dealt: with too few questions there is no long round. */
export const longAvailable = (pool: readonly Question[]): boolean => pool.filter((q) => q.basis !== 'game').length >= LONG_COUNT;

function shuffle<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * One from each topic in turn until there are enough, none twice. Questions about
 * this game itself stay out: the real test asks none.
 */
export function dealLong(pool: readonly Question[], random: () => number): number[] {
  const piles = new Map<Topic, number[]>();
  const real = pool.filter((q) => q.basis !== 'game');
  for (const q of shuffle(real, random)) piles.set(q.topic, [...(piles.get(q.topic) ?? []), q.n]);
  const turns = shuffle([...piles.values()], random);
  const picked: number[] = [];
  while (picked.length < Math.min(LONG_COUNT, real.length)) {
    for (const pile of turns) if (pile.length && picked.length < LONG_COUNT) picked.push(pile.pop()!);
  }
  return shuffle(picked, random);
}

export function newLong(questions: number[], timed: boolean): LongRound {
  return { questions, picks: questions.map(() => null), at: 0, left: SECONDS, timed, done: false };
}

export function pick(round: LongRound, option: number): LongRound {
  return round.done ? round : { ...round, picks: round.picks.map((old, i) => (i === round.at ? option : old)) };
}

/** To the next question, or to the end. What is chosen by then counts. */
export function advance(round: LongRound): LongRound {
  if (round.done) return round;
  if (round.at + 1 >= round.questions.length) return { ...round, left: 0, done: true };
  return { ...round, at: round.at + 1, left: SECONDS };
}

/** Time gone by on the question at `at`; when none is left the round moves on. */
export function tick(round: LongRound, seconds: number): LongRound {
  if (round.done || !round.timed) return round;
  return seconds < round.left ? { ...round, left: round.left - seconds } : advance(round);
}

export interface LongScore {
  right: number;
  /** In the order the topics first came up. */
  topics: { topic: Topic; right: number; of: number }[];
  wrong: { question: Question; pick: number | null }[];
}

export function longScore(round: LongRound, questions: ReadonlyMap<number, Question>): LongScore {
  const topics = new Map<Topic, { topic: Topic; right: number; of: number }>();
  const wrong: LongScore['wrong'] = [];
  round.questions.forEach((n, i) => {
    const question = questions.get(n)!;
    const row = topics.get(question.topic) ?? { topic: question.topic, right: 0, of: 0 };
    topics.set(question.topic, row);
    row.of++;
    if (round.picks[i] === question.answer) row.right++;
    else wrong.push({ question, pick: round.picks[i] });
  });
  return { right: round.questions.length - wrong.length, topics: [...topics.values()], wrong };
}

export function keepLong(round: LongRound | null, storage: Storage): void {
  try {
    if (round) storage.setItem(STORE, JSON.stringify(round));
    else storage.removeItem(STORE);
  } catch {
    // A full or closed store only means the round is not there later.
  }
}

const whole = (value: unknown, below: number): boolean => Number.isInteger(value) && (value as number) >= 0 && (value as number) < below;

/** The round kept from before, if it still fits the questions of this build. */
export function keptLong(storage: Storage, pool: ReadonlyMap<number, Question>): LongRound | null {
  try {
    const r = JSON.parse(storage.getItem(STORE) ?? 'null') as LongRound | null;
    const fits = r !== null
      && r.questions.length === LONG_COUNT && new Set(r.questions).size === LONG_COUNT && r.questions.every((n) => pool.has(n))
      && r.picks.length === LONG_COUNT && r.picks.every((p, i) => p === null || whole(p, pool.get(r.questions[i])!.options))
      && whole(r.at, LONG_COUNT) && typeof r.left === 'number' && r.left >= 0 && r.left <= SECONDS
      && typeof r.timed === 'boolean' && typeof r.done === 'boolean';
    return fits ? r : null;
  } catch {
    return null;
  }
}
