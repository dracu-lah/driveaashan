/**
 * The frame loop: the game moves in steps of 1/60 s
 * whatever the screen does, and pictures are drawn between the last two steps.
 */
import { DT } from '../sim/world.ts';

const MAX_STEPS = 6;
/** The pace of "Bigger and slower": about three quarters leaves time to read and still feels like driving. */
export const SLOWER = 0.75;
/** A longer gap between frames is dropped, not caught up. */
const MAX_GAP = 0.1;

export interface LoopOptions {
  step(): void;
  /** Game seconds for each real second: under 1 makes the whole drive slower. Absent is 1. */
  pace?(): number;
  /** `alpha` is how far the picture is between the last two steps, `dt` the seconds it covers. */
  draw(alpha: number, dt: number): void;
  /** False skips this screen refresh, to hold a steady pace (`renderer.frame`). */
  accept?(now: number): boolean;
  /** Called once each time the page is hidden. The loop is already paused. */
  onHidden?(): void;
  page?: Document;
  requestFrame?(callback: (now: number) => void): number;
  cancelFrame?(id: number): void;
}

export function createLoop(options: LoopOptions) {
  const request = options.requestFrame ?? ((callback) => requestAnimationFrame(callback));
  const cancel = options.cancelFrame ?? ((id) => cancelAnimationFrame(id));
  const page = options.page ?? document;
  let frameId: number | null = null;
  let paused = false;
  let last: number | null = null;
  let owed = 0;

  function frame(now: number): void {
    frameId = request(frame);
    if (options.accept && !options.accept(now)) return;
    const dt = last === null ? 0 : Math.min((now - last) / 1000, MAX_GAP);
    last = now;
    if (!paused) owed += dt * (options.pace?.() ?? 1);
    // The slack keeps a 60 Hz screen at exactly one step a frame.
    for (let n = 0; owed >= DT - 1e-4 && n < MAX_STEPS; n++) {
      options.step();
      owed -= DT;
    }
    // Run slow rather than freeze.
    if (owed >= DT) owed = 0;
    options.draw(Math.max(0, Math.min(1, owed / DT)), dt);
  }

  const pause = (): void => {
    paused = true;
    owed = 0;
  };
  const onVisibility = (): void => {
    if (page.visibilityState !== 'hidden') {
      last = null;
      return;
    }
    pause();
    options.onHidden?.();
  };
  page.addEventListener('visibilitychange', onVisibility);

  return {
    get paused() {
      return paused;
    },
    start(): void {
      frameId ??= request(frame);
    },
    pause,
    resume(): void {
      paused = false;
    },
    destroy(): void {
      if (frameId !== null) cancel(frameId);
      frameId = null;
      page.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
