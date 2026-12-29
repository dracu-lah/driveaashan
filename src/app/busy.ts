/** The busy road: a drive of the busy road, and the instructor who watches each scene of it. */
import { createJudge, planDrive, type Judge } from '../sim/busy.ts';
import type { Mistake, TextKey } from '../sim/types.ts';
import type { Sim, SimOptions } from '../sim/world.ts';
import type { Scene } from './levelSession.ts';
import type { LoadedLevel } from './loader.ts';
import type { StopRest } from './stopRest.ts';

export interface Coach {
  /** For the next scene's sim. */
  sim(): SimOptions;
  start(run: Sim): void;
  /** After every step of the sim. */
  step(): Mistake | null;
  /** The line after a scene. */
  lesson(): TextKey;
}

interface BusyDrive {
  scenes: Scene[];
  roads: LoadedLevel['roads'];
  coach: Coach;
}

export function createBusyDrive({ level, roads }: LoadedLevel, seed: number, drive: number, only?: string, rest?: StopRest): BusyDrive {
  const legs = only ? [{ pass: only, variant: level.passes.find((p) => p.id === only)!.variants[0]!.id }] : planDrive(seed, level.passes, drive);
  const scenes = legs.map(({ pass, variant }) => ({ level, pass, variants: [variant] }));
  let run: Sim;
  let judge: Judge;
  // The instructor stops everything at most once a drive.
  let stopped = false;
  return {
    scenes,
    roads,
    coach: {
      sim: () => ({ doubleStopResting: stopped || !!rest?.resting }),
      start(next) {
        run = next;
        judge = createJudge(next);
      },
      step() {
        if (!stopped && run.world.doubleStop.stage !== 'none') {
          stopped = true;
          rest?.used();
        }
        return judge.step();
      },
      lesson: () => judge.lesson(),
    },
  };
}
