/** One clip of "Spot the danger": a recorded careful drive, run from the level's start to the clip's. */
import type { Clip } from '../../sim/spot.ts';
import type { Level, PieceId, Road } from '../../sim/types.ts';
import { createSim } from '../../sim/world.ts';
import { demoKey, replay, type Demos } from '../demos.ts';

export interface ClipDrive {
  run: ReturnType<typeof createSim>;
  /** Steps driven since the pass began. */
  readonly at: number;
  /** One step on. False once the recording is over. */
  step(): boolean;
  /** Runs on to `step` without a picture. */
  seek(step: number): void;
}

export function driveClip(clip: Clip, level: Level, roads: Record<PieceId, Road>, demos: Demos): ClipDrive {
  const demo = demos[demoKey(clip.level, clip.pass, clip.variant, 'small')];
  if (!demo) throw new Error(`No recorded drive for clip ${clip.id}`);
  const own = Object.fromEntries(level.roads.map((id) => [id, roads[id]!]));
  const run = createSim(
    { levelId: clip.level, pass: clip.pass, variant: clip.variant, seed: 1, vehicle: 'small', gearbox: 'auto', pathHelp: demo.pathHelp, assisted: false },
    level,
    own,
  );
  const next = replay(demo.frames);
  let at = 0;
  const step = (): boolean => {
    const input = next();
    if (!input) return false;
    run.step(input);
    at++;
    return true;
  };
  const seek = (to: number): void => {
    while (at < to && step());
  };
  seek(clip.start);
  return {
    run,
    get at() {
      return at;
    },
    step,
    seek,
  };
}
