/**
 * Picture quality as numbers only: the pixel limits,
 * the frame pacing and the steps taken when frames are slow. No graphics here.
 */
export type Quality = 'low' | 'medium' | 'high';

const RATIO_LIMIT: Record<Quality, number> = { low: 1, medium: 1.25, high: 1.5 };
/** Most canvas pixels, so a tablet does not draw three times what a phone does. */
const PIXEL_CAP: Record<Quality, number> = { low: 0.5e6, medium: 0.9e6, high: 2.1e6 };
/** Pixel ratios to step down through. */
const RATIOS = [1.5, 1.25, 1, 0.8];
/** A 90 Hz screen keeps every frame only if drawing takes less than this. */
const FAST_WORK_MS = 10;
/** Drawn frames in one window, and the frames ignored after a change. */
const WINDOW = 45;
const SETTLE = 30;
const SCENE_START_MS = 2000;
const SLOW = 1.15;
const GAIN = 0.9;
/** Windows without a slow one before a scene counts as having room to spare. */
const CLEAN = 2;

export function pixelRatio(device: number, width: number, height: number, quality: Quality): number {
  return Math.min(device, RATIO_LIMIT[quality], Math.sqrt(PIXEL_CAP[quality] / (width * height)));
}

/** The screen's refresh time: the 10th percentile of the gaps, so that late frames do not count. */
export function refreshTime(gaps: ArrayLike<number>): number {
  return Float64Array.from(gaps).sort()[Math.floor(gaps.length / 10)]!;
}

/** Draw on every `n`th refresh: 60 pictures a second, or 30 on low. `workMs` is one frame's 90th percentile work. */
export function chooseEvery(refreshMs: number, quality: Quality, workMs = Infinity): number {
  const hz = 1000 / refreshMs;
  if (quality !== 'low' && hz > 75 && hz < 105) return workMs < FAST_WORK_MS ? 1 : 2;
  return Math.max(1, Math.round(hz / (quality === 'low' ? 30 : 60)));
}

/** What a step down changed, so it can be taken back. */
type Step = { kind: 'ratio'; from: number; to: number } | { kind: 'level'; from: Quality } | { kind: 'every'; from: number };

const key = (step: Step): string => (step.kind === 'ratio' ? `ratio:${step.to}` : `${step.kind}:${step.from}`);

/**
 * Lowers one thing at a time when frames are slow: first the pixel ratio, then
 * the level, then the pacing. Never raises while driving. `ratio` is the ceiling
 * saved from an earlier visit.
 */
export function createGovernor(start: Quality, ratio = Infinity) {
  let quality = start;
  let ceiling = ratio;
  let floor = 1;
  let refresh = 1000 / 60;
  let work = Infinity;
  const frames = new Float64Array(WINDOW);
  let count = 0;
  let age = 0;
  let skip = 0;
  let slow = 0;
  let clean = 0;
  let everSlow = false;
  let trial: { step: Step & { kind: 'ratio' }; before: number; worst: number; windows: number } | null = null;
  const lowered: Step[] = [];
  const closed = new Set<string>();
  let raised: Step | null = null;

  const every = (): number => Math.max(floor, chooseEvery(refresh, quality, work));

  function restart(): void {
    count = 0;
    slow = 0;
    skip = SETTLE;
  }

  function lowerLevel(): boolean {
    if (quality !== 'low') {
      lowered.push({ kind: 'level', from: quality });
      quality = quality === 'high' ? 'medium' : 'low';
      return true;
    }
    const slowest = chooseEvery(refresh, 'low');
    const next = Math.max(every() + 1, slowest);
    if (every() >= slowest) return false;
    lowered.push({ kind: 'every', from: floor });
    floor = next;
    return true;
  }

  /** `p75` of a full window, `effective` the pixel ratio now on screen. True if a setting changed. */
  function judge(p75: number, effective: number): boolean {
    const late = p75 > SLOW * refresh * every();
    if (late) everSlow = true;
    if (late && raised) {
      closed.add(key(raised));
      raised = null;
    }
    if (trial) {
      trial.worst = Math.max(trial.worst, p75);
      if (++trial.windows < 2) return false;
      const { step, before, worst } = trial;
      trial = null;
      if (worst <= before * GAIN) return false;
      // Pixels are not the limit.
      ceiling = step.from;
      closed.add(key(step));
      lowered.pop();
      lowerLevel();
      return true;
    }
    slow = late ? slow + 1 : 0;
    if (!late) clean++;
    if (slow < 2) return false;
    const next = RATIOS.find((r) => r < effective - 0.01);
    if (next !== undefined) {
      const step = { kind: 'ratio', from: ceiling, to: next } as const;
      if (!closed.has(key(step))) {
        ceiling = next;
        lowered.push(step);
        trial = { step, before: p75, worst: 0, windows: 0 };
        return true;
      }
    }
    return lowerLevel();
  }

  /** One drawn frame's interval. True if `quality`, `ratio` or `every` changed. */
  function push(interval: number, effective: number): boolean {
    if (age < SCENE_START_MS) {
      age += interval;
      return false;
    }
    if (skip > 0) {
      skip--;
      return false;
    }
    frames[count++] = interval;
    if (count < WINDOW) return false;
    count = 0;
    if (!judge(frames.sort()[Math.floor(WINDOW * 0.75)]!, effective)) return false;
    restart();
    return true;
  }

  /** Between scenes: the only time anything goes up, and by one step at most. */
  function newScene(workMs = work): void {
    work = workMs;
    const step = !everSlow && clean >= CLEAN ? lowered.at(-1) : undefined;
    raised = null;
    if (step && !closed.has(key(step))) {
      lowered.pop();
      if (step.kind === 'ratio') ceiling = step.from;
      else if (step.kind === 'level') quality = step.from;
      else floor = step.from;
      raised = step;
    }
    count = 0;
    age = 0;
    skip = 0;
    slow = 0;
    clean = 0;
    everSlow = false;
    trial = null;
  }

  /** A rebuilt graphics context starts again at the lowest level. */
  function dropToLow(): void {
    quality = 'low';
    lowered.length = 0;
    restart();
  }

  return {
    push,
    newScene,
    dropToLow,
    setRefresh(ms: number): void {
      refresh = ms;
    },
    get quality() {
      return quality;
    },
    /** Pixel ratio ceiling. */
    get ratio() {
      return ceiling;
    },
    get every() {
      return every();
    },
  };
}
