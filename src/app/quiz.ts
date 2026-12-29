/**
 * Road questions for one to four people on one phone. Plain data and rules: no screen, no sound and no clock.
 */
import { OPTION_KEYS, type Question } from '../friends/questions.ts';
import { NAME_COUNT } from '../friends/names.ts';
import { LANGS, type Lang, type Lines } from './i18n.ts';

export const MAX_PLAYERS = 4;
export const ROUND_LENGTHS = [5, 10];
/** A release with fewer approved questions than this shows no entry. */
const MIN_RELEASE = 20;
const STORE = 'driveaashan-quiz';

/** `pass` hides everything chosen so far; `reveal` comes only when all have chosen. */
export type Phase = 'pass' | 'ask' | 'reveal' | 'end';

export interface Quiz {
  /** Nickname numbers, in seating order. */
  players: number[];
  /** Question numbers. */
  questions: number[];
  at: number;
  /** How many have chosen on the question at `at`. */
  turn: number;
  /** `picks[question][player]`: the chosen option. */
  picks: (number | null)[][];
  phase: Phase;
}

/** In a release only questions approved in both languages, and none at all below `MIN_RELEASE`. */
export function playable(questions: Question[], texts: Record<Lang, Lines>, release: boolean): Question[] {
  if (!release) return questions;
  const approved = questions.filter((q) => q.approved && !q.unverified
    && LANGS.every((lang) => ['q', ...OPTION_KEYS.slice(0, q.options), 'why'].every((part) => texts[lang][`quiz.${q.n}.${part}`]?.approved)));
  return approved.length < MIN_RELEASE ? [] : approved;
}

function shuffle<T>(list: T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The questions of one round: two in five with a picture, the rest spread over
 * topics, and none from `seen` while enough others are left.
 */
export function deal(pool: Question[], count: number, random: () => number, seen: ReadonlySet<number> = new Set()): number[] {
  const mixed = shuffle(pool, random).sort((a, b) => Number(seen.has(a.n)) - Number(seen.has(b.n)));
  const picked = mixed.filter((q) => q.picture).slice(0, Math.round((count * 2) / 5));
  const topics = new Set(picked.map((q) => q.topic));
  const rest = mixed.filter((q) => !picked.includes(q));
  const fresh = rest.filter((q) => !topics.has(q.topic) && !!topics.add(q.topic));
  for (const question of [...fresh, ...rest.filter((q) => !fresh.includes(q))]) {
    if (picked.length >= count) break;
    picked.push(question);
  }
  return shuffle(picked, random).map((q) => q.n);
}

export function newQuiz(players: number[], questions: number[]): Quiz {
  return {
    players,
    questions,
    at: 0,
    turn: 0,
    picks: questions.map(() => players.map(() => null)),
    phase: players.length > 1 ? 'pass' : 'ask',
  };
}

/** Whose turn it is. The first to choose moves on by one each question. */
export const chooser = (quiz: Quiz): number => (quiz.at + quiz.turn) % quiz.players.length;

export function ready(quiz: Quiz): Quiz {
  return quiz.phase === 'pass' ? { ...quiz, phase: 'ask' } : quiz;
}

export function choose(quiz: Quiz, option: number): Quiz {
  if (quiz.phase !== 'ask') return quiz;
  const picks = quiz.picks.map((row) => [...row]);
  picks[quiz.at][chooser(quiz)] = option;
  const turn = quiz.turn + 1;
  return { ...quiz, picks, turn, phase: turn < quiz.players.length ? 'pass' : 'reveal' };
}

export function next(quiz: Quiz): Quiz {
  if (quiz.phase !== 'reveal') return quiz;
  if (quiz.at + 1 >= quiz.questions.length) return { ...quiz, phase: 'end' };
  return { ...quiz, at: quiz.at + 1, turn: 0, phase: quiz.players.length > 1 ? 'pass' : 'ask' };
}

/** A round with a friend's choices beside one's own, once these are shown. */
export function withFriend(quiz: Quiz, friend: { name: number; picks: number[] }): Quiz {
  return { ...quiz, players: [...quiz.players, friend.name], picks: quiz.picks.map((row, i) => [...row, friend.picks[i] ?? null]) };
}

/** How many questions have been revealed. */
export const answered = (quiz: Quiz): number => quiz.at + (quiz.phase === 'reveal' || quiz.phase === 'end' ? 1 : 0);

/** Ends early with what has been revealed; null when nothing has been. */
export function stop(quiz: Quiz): Quiz | null {
  const count = answered(quiz);
  return count ? { ...quiz, at: count - 1, questions: quiz.questions.slice(0, count), picks: quiz.picks.slice(0, count), phase: 'end' } : null;
}

export interface Score {
  /** Right choices of each player, over the revealed questions. */
  each: number[];
  together: number;
  of: number;
  /** Questions somebody missed. */
  missed: number[];
}

export function score(quiz: Quiz, answers: ReadonlyMap<number, Question>): Score {
  const each = quiz.players.map(() => 0);
  const missed: number[] = [];
  const count = answered(quiz);
  for (let i = 0; i < count; i++) {
    const { answer } = answers.get(quiz.questions[i])!;
    quiz.picks[i].forEach((pick, player) => (each[player] += Number(pick === answer)));
    if (quiz.picks[i].some((pick) => pick !== answer)) missed.push(quiz.questions[i]);
  }
  return { each, together: each.reduce((a, b) => a + b, 0), of: count * quiz.players.length, missed };
}

export function keep(quiz: Quiz | null, storage: Storage): void {
  if (quiz) storage.setItem(STORE, JSON.stringify(quiz));
  else storage.removeItem(STORE);
}

const whole = (value: unknown, below: number): boolean => Number.isInteger(value) && (value as number) >= 0 && (value as number) < below;

/** The round kept before a reload, if it still fits the questions of this build. */
export function kept(storage: Storage, pool: ReadonlyMap<number, Question>): Quiz | null {
  try {
    const q = JSON.parse(storage.getItem(STORE) ?? 'null') as Quiz | null;
    const fits = q !== null
      && q.players.length >= 1 && q.players.length <= MAX_PLAYERS && q.players.every((id) => whole(id, NAME_COUNT))
      && q.questions.length >= 1 && q.questions.every((n) => pool.has(n))
      && whole(q.at, q.questions.length) && whole(q.turn, q.players.length + 1)
      && q.picks.length === q.questions.length && q.picks.every((row) => row.length === q.players.length)
      && ['pass', 'ask', 'reveal', 'end'].includes(q.phase);
    return fits ? q : null;
  } catch {
    return null;
  }
}
