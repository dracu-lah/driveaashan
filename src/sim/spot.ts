/**
 * "Spot the danger": how the taps of one clip are judged. Times are steps of the
 * drive. A danger's window runs from its first visible clue to the moment a
 * careful driver has to act. Nothing here is about how fast anyone drives.
 */

export interface Danger {
  /** The road user ringed afterwards. */
  actor: string;
  from: number;
  to: number;
  /** Text key of the line that names the first clue. */
  line: string;
}

export interface Clip {
  id: string;
  level: string;
  pass: string;
  variant: string;
  start: number;
  end: number;
  dangers: Danger[];
}

/**
 * 'missed' is for somebody who did not tap at all. Who tapped outside the window
 * was too early or too late, and so many taps leave the danger 'uncounted'.
 */
type Grade = 'early' | 'inTime' | 'late' | 'missed' | 'tooEarly' | 'tooLate' | 'uncounted';

export interface ClipResult {
  /** One for each danger, in the clip's order. */
  grades: Grade[];
  /** Taps made while there was nothing to see. */
  stray: number;
  /** So many taps that the clip counts for nothing. */
  tooMany: boolean;
  points: number;
}

/** A tap this soon after a window is too late to earn, but is not a tap at nothing. */
export const AFTER = 90;
/** More taps than the dangers and this many spare earn nothing. */
const SPARE_TAPS = 2;
const POINTS: Record<Grade, number> = { early: 3, inTime: 2, late: 1, missed: 0, tooEarly: 0, tooLate: 0, uncounted: 0 };

/** Which third of the window a step is in. */
export function gradeAt(danger: Danger, step: number): Grade {
  if (step < danger.from || step > danger.to) return 'missed';
  const third = Math.floor(((step - danger.from) / (danger.to - danger.from + 1)) * 3);
  return third === 0 ? 'early' : third === 1 ? 'inTime' : 'late';
}

/** On which side of its window the nearest tap fell. */
function offBy({ from, to }: Danger, taps: readonly number[]): 'tooEarly' | 'tooLate' {
  const off = (tap: number) => Math.max(from - tap, tap - to);
  const near = taps.reduce((best, tap) => (off(tap) < off(best) ? tap : best));
  return near < from ? 'tooEarly' : 'tooLate';
}

export function scoreClip(clip: Pick<Clip, 'dangers'>, taps: readonly number[]): ClipResult {
  const grades: Grade[] = clip.dangers.map(() => 'missed');
  const used = new Set<number>();
  let stray = 0;
  for (const tap of taps) {
    const open = clip.dangers.map((danger, i) => (tap >= danger.from && tap <= danger.to + AFTER ? i : -1)).filter((i) => i >= 0);
    if (!open.length) {
      stray++;
      continue;
    }
    // Where two windows overlap, a tap goes to the first danger not yet noticed.
    const at = open.find((i) => !used.has(i) && tap <= clip.dangers[i]!.to);
    if (at === undefined) continue;
    used.add(at);
    grades[at] = gradeAt(clip.dangers[at]!, tap);
  }
  const tooMany = taps.length > clip.dangers.length + SPARE_TAPS;
  if (tooMany) grades.fill('uncounted');
  else if (taps.length) {
    clip.dangers.forEach((danger, i) => {
      if (grades[i] === 'missed') grades[i] = offBy(danger, taps);
    });
  }
  const earned = grades.reduce((sum, grade) => sum + POINTS[grade], 0);
  return { grades, stray, tooMany, points: tooMany ? 0 : Math.max(0, earned - stray) };
}

/** What a round adds up to. Shown as counts, never as a mark. */
export interface Tally {
  early: number;
  inTime: number;
  late: number;
  missed: number;
  /** Absent in a best round saved before these were counted. */
  tooEarly?: number;
  tooLate?: number;
  uncounted?: number;
  stray: number;
  points: number;
}

export function tally(results: readonly ClipResult[]): Tally {
  const sum = { early: 0, inTime: 0, late: 0, missed: 0, tooEarly: 0, tooLate: 0, uncounted: 0, stray: 0, points: 0 };
  for (const result of results) {
    for (const grade of result.grades) sum[grade]++;
    sum.stray += result.stray;
    sum.points += result.points;
  }
  return sum;
}

export const ROUND = 10;
const DOUBLES = 2;

/** Ten clips: one with no danger, two with two, the rest with one, in a drawn order. */
export function pickRound(clips: readonly Clip[], random: () => number): Clip[] {
  const shuffled = (list: Clip[]): Clip[] => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j]!, list[i]!];
    }
    return list;
  };
  const having = (count: number) => shuffled(clips.filter((clip) => clip.dangers.length === count));
  const round = [...having(0).slice(0, 1), ...having(2).slice(0, DOUBLES)];
  return shuffled([...round, ...having(1).slice(0, ROUND - round.length)]);
}
