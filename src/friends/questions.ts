/** Road sense questions, as data. The words are in content/text/<lang>/quiz.json. */
import type { SignKind } from '../render/road/signs.ts';

export const TOPICS = {
  signs: 'signs',
  waiting: 'waiting',
  hidden: 'hidden',
  controls: 'controls',
  hills: 'hills',
  parking: 'parking',
  twoWheeler: 'two-wheelers',
  busesWalkers: 'buses-walkers',
} as const;
export type Topic = keyof typeof TOPICS;

export interface Question {
  /** Never used for another question. */
  n: number;
  /** Raised when the picture, an option or the answer changes in meaning. */
  rev: number;
  topic: Topic;
  kind: 'choice';
  picture: { sign: SignKind } | { level: string } | null;
  options: 2 | 3;
  /** Index of the right option. */
  answer: number;
  basis: 'law' | 'sign' | 'advice' | 'game';
  /** For basis "game": the stopping numbers the answer is calculated from. */
  game?: { level: string; seen: number };
  /** Why no source stands behind the answer. Never in a release. */
  unverified?: string;
  approved: boolean;
  /** The instructor's approval, which counts only for the `rev` that was read. */
  reviewed: null | { role: 'instructor'; date: string; rev: number };
}

export const OPTION_KEYS = ['a', 'b', 'c'] as const;

export function textKeys(question: Question): string[] {
  return ['q', ...OPTION_KEYS.slice(0, question.options), 'why'].map((part) => `quiz.${question.n}.${part}`);
}
