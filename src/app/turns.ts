/**
 * A parking contest on one phone: who is next,
 * what each try counted and who took most care. Plain data: no screen, no clock.
 */
import { NAME_COUNT } from '../friends/names.ts';
import { isCard, type CardId } from '../friends/cards.ts';
import type { PathPoint } from '../friends/path.ts';
import { add, compare, decides, type Measure, type Score } from '../friends/score.ts';

export const ROUNDS = [1, 2, 3];
const STORE = 'driveaashan-turns';

export interface Try {
  score: Score;
  points: PathPoint[];
  /** Metres: how close to the goal the car came. Orders those who never got in. */
  near?: number;
}

export interface Contest {
  /** Nickname numbers, in seating order. */
  players: number[];
  card: CardId;
  /** One seed for each round, the same for everyone. */
  seeds: number[];
  round: number;
  /** How many of this round's order have had their place. */
  turn: number;
  /** Seats that have gone home. */
  gone: number[];
  /** `tries[round][seat]`. */
  tries: (Try | null)[][];
}

export function newContest(players: number[], card: CardId, seeds: number[]): Contest {
  return { players, card, seeds, round: 0, turn: 0, gone: [], tries: seeds.map(() => players.map(() => null)) };
}

/** The one who starts moves on by one each round. */
const seatAt = (contest: Contest, turn: number): number => (contest.round + turn) % contest.players.length;

export const over = (contest: Contest): boolean => contest.round >= contest.seeds.length;

/** Whose try it is. */
export const seat = (contest: Contest): number => seatAt(contest, contest.turn);

/** On to the next seat that is still here, or to the end. */
function advance(contest: Contest): Contest {
  let next = { ...contest, turn: contest.turn + 1 };
  for (;;) {
    if (next.turn >= next.players.length) next = { ...next, round: next.round + 1, turn: 0 };
    if (over(next) || next.gone.length >= next.players.length) return { ...next, round: over(next) ? next.round : next.seeds.length };
    if (!next.gone.includes(seat(next))) return next;
    next = { ...next, turn: next.turn + 1 };
  }
}

export function record(contest: Contest, result: Try): Contest {
  if (over(contest)) return contest;
  const tries = contest.tries.map((row) => [...row]);
  tries[contest.round]![seat(contest)] = result;
  return advance({ ...contest, tries });
}

export function goHome(contest: Contest): Contest {
  return over(contest) ? contest : advance({ ...contest, gone: [...contest.gone, seat(contest)] });
}

const NONE: Score = { unfinished: 0, touches: 0, looks: 0, corrections: 0, distance: 0 };
/** A round missed after going home counts as not finished. */
const MISSED: Score = { ...NONE, unfinished: 1 };

/** Added over the rounds somebody parked in: a round nobody parked in has no winner. */
export function totals(contest: Contest): Score[] {
  const counted = contest.tries.filter((row) => row.some(parked));
  return contest.players.map((_, at) => counted.reduce((sum, row) => add(sum, row[at]?.score ?? MISSED), NONE));
}

const parked = (tried: Try | null | undefined): boolean => tried != null && !tried.score.unfinished;

export interface Verdict {
  /** Seats that took most care, all of them in a draw; none when nobody parked. */
  best: number[];
  /** What set the best apart from the next; null in a draw or with no best. */
  by: Measure | null;
  /** Everyone who had a try: those who parked by care, then the others by how near they came. */
  order: number[];
  /** Seats that came nearest; only when nobody parked. */
  nearest: number[];
}

export function verdict(contest: Contest): Verdict {
  const sums = totals(contest);
  // Only somebody who got into the bay can have parked best.
  const order = sums.map((_, at) => at)
    .filter((at) => contest.tries.some((row) => parked(row[at])))
    .sort((a, b) => compare(sums[a]!, sums[b]!));
  const best = order.filter((at) => compare(sums[at]!, sums[order[0]!]!) === 0);
  const rest = sums.map((_, at) => at).filter((at) => !best.includes(at)).sort((a, b) => compare(sums[a]!, sums[b]!));
  // Said and ordered to 10 cm: closer than that nobody can tell apart.
  const near = sums.map((_, at) => Math.round(Math.min(...contest.tries.map((row) => row[at]?.near ?? Infinity)) * 10));
  const others = sums.map((_, at) => at)
    .filter((at) => !order.includes(at) && contest.tries.some((row) => row[at]))
    .sort((a, b) => near[a]! - near[b]!);
  return {
    best,
    by: best.length === 1 && rest.length ? decides(sums[best[0]!]!, sums[rest[0]!]!) : null,
    order: [...order, ...others],
    nearest: best.length ? [] : others.filter((at) => near[at] === near[others[0]!]),
  };
}

export function keepContest(contest: Contest | null, storage: Storage): void {
  if (contest) storage.setItem(STORE, JSON.stringify(contest));
  else storage.removeItem(STORE);
}

/** The contest kept before a reload, if it still makes sense. */
export function keptContest(storage: Storage): Contest | null {
  try {
    const c = JSON.parse(storage.getItem(STORE) ?? 'null') as Contest | null;
    const fits = c !== null
      && c.players.length >= 2 && c.players.length <= 4 && c.players.every((id) => Number.isInteger(id) && id >= 0 && id < NAME_COUNT)
      && isCard(c.card) && ROUNDS.includes(c.seeds.length) && c.tries.length === c.seeds.length
      && c.tries.every((row) => row.length === c.players.length)
      && c.round >= 0 && c.turn >= 0 && c.turn < c.players.length && Array.isArray(c.gone);
    return fits ? c : null;
  } catch {
    return null;
  }
}
