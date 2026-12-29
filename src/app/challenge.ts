/**
 * A friend's link: what it asks for, whether it can be compared here, and the
 * link that answers it. A link is input from a stranger: it is read by
 * `readLink` alone and nothing is stored until the player says so.
 */
import { isCard, type CardFacts, type CardId } from '../friends/cards.ts';
import { runLink, type QuizLink, type RunLink } from '../friends/link.ts';
import type { Question } from '../friends/questions.ts';
import { checkPath } from '../friends/path.ts';
import { score, type Score } from '../friends/score.ts';
import { VEHICLES } from '../sim/vehicle/index.ts';
import type { VehicleId } from '../sim/types.ts';
import type { Attempt, Setup } from './attempt.ts';

/** The vehicles a bay is offered for. */
const VEHICLE_IDS: readonly string[] = ['small', 'larger'];

/** Whether this game can set up what the link names. */
export const playable = (card: string, vehicle: string): boolean => isCard(card) && VEHICLE_IDS.includes(vehicle);

export function setupOf({ card, seed, vehicle, gearbox }: RunLink): Setup {
  return { card: card as CardId, seed, vehicle: vehicle as VehicleId, gearbox };
}

export type Judged = { ok: true; score: Score } | { ok: false; why: 'rebuilt' | 'way' };

/** Their result, worked out here from their way. */
export function judge(run: RunLink, facts: CardFacts): Judged {
  if (run.fingerprint !== facts.fingerprint) return { ok: false, why: 'rebuilt' };
  if (checkPath(run, facts.ground, VEHICLES[run.vehicle as VehicleId])) return { ok: false, why: 'way' };
  return { ok: true, score: score(run, facts.aim) };
}

/** The link for a finished try; an invitation when the way does not fit in one. */
export function answer(setup: Setup, tried: Attempt, facts: CardFacts, nickname: number): { fragment: string | null; invitation: boolean } {
  const { card, seed, vehicle, gearbox } = setup;
  if (!tried.whole) return runLink({ kind: 'run', card, seed, vehicle, gearbox, fingerprint: facts.fingerprint, nickname, touches: [], looked: [], points: [] });
  return runLink({
    kind: 'run', card, seed, vehicle, gearbox, fingerprint: facts.fingerprint, nickname,
    touches: tried.way.touches.slice(0, 15), looked: tried.way.looked, points: tried.way.points,
  });
}

/** The questions of a friend's link that are still the ones they answered. */
export function sameQuestions({ answers }: QuizLink, pool: Question[]): { questions: number[]; picks: number[]; changed: number } {
  const same = answers.filter((a) => pool.some((q) => q.n === a.question && q.rev === a.rev && a.choice < q.options));
  return { questions: same.map((a) => a.question), picks: same.map((a) => a.choice), changed: answers.length - same.length };
}
