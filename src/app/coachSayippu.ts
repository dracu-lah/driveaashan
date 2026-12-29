/**
 * "Sayippu drives, you brake": a game mode.
 * He steers and keeps his speed; the only control is the brake. Whether the
 * braking was in time is what the level's own rules say. No rule is added here.
 */
import type { DriveInput, TextKey } from '../sim/types.ts';
import type { Sim } from '../sim/world.ts';
import { careful } from './autopilot.ts';

/** What he drives at when nobody brakes, m/s. */
const CRUISE = 20 / 3.6;

export function sayippuDrives(run: Sim, brake: number): DriveInput {
  const { speed } = run.world.player;
  const throttle = brake > 0 ? 0 : Math.max(0, Math.min(1, CRUISE - speed));
  return { ...careful(run, true), throttle, brake };
}

/** What he says for his card, a different one each time. */
export const JOKES: readonly TextKey[] = ['coach.late', 'card.coach.joke2', 'card.coach.joke3'];

export type Reason = 'hidden' | 'walker' | 'vehicle';
export const REASONS: readonly Reason[] = ['hidden', 'walker', 'vehicle'];

export interface Round {
  level: string;
  pass: string;
  variant: string;
  /** Why this one is slowed for. */
  reason: Reason;
}

export const ROUNDS: readonly Round[] = [
  { level: '1.4', pass: 'B', variant: 'nothing', reason: 'hidden' },
  { level: '1.4', pass: 'C', variant: 'walker', reason: 'walker' },
  { level: '1.4', pass: 'C', variant: 'does-not-wait', reason: 'vehicle' },
];

export interface Page {
  signal: TextKey;
  sayippu: TextKey;
  bittu: TextKey;
  note: TextKey;
  /** The most careful of the three acts here. */
  safest: Choice;
}

/** What a horn or a flash might mean: the two learners guess, and no choice moves the car. */
export const PAGES: readonly Page[] = ([['flash', 'wait'], ['behind', 'look'], ['bend', 'slow']] as const).map(([name, safest]) => ({
  safest,
  signal: `coach.book.${name}.signal`,
  sayippu: `coach.book.${name}.sayippu`,
  bittu: `coach.book.${name}.bittu`,
  note: `coach.book.${name}.note`,
}));

export const CHOICES = ['wait', 'look', 'slow'] as const;
export type Choice = (typeof CHOICES)[number];
