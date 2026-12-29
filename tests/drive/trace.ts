/**
 * A run that remembers its inputs. When a check on it fails, the scene, the seed
 * and every input are saved, and `replay.ts` drives them again.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import type { DriveInput, SceneConfig } from '../../src/sim/types.ts';
import type { Sim } from '../../src/sim/world.ts';
import { play, type Driver } from './drivers.ts';
import { config, sim } from './scene.ts';

export const FIELDS = [
  'steer', 'throttle', 'brake', 'frontBrake', 'clutch', 'handbrake', 'gear', 'look', 'horn', 'indicator',
] as const satisfies readonly (keyof DriveInput)[];

/** One row of `FIELDS` for each step; null is a restart. */
export type Step = DriveInput[keyof DriveInput][] | null;

export interface Trace {
  scene: SceneConfig;
  driver: string;
  steps: Step[];
}

export function trace(part: Partial<SceneConfig>, name: string) {
  const saved: Trace = { scene: config(part), driver: name, steps: [] };
  const run = sim(saved.scene);
  const { scene } = saved;
  const file = `test-results/drive/${[scene.levelId, scene.pass, scene.variant, scene.vehicle, scene.gearbox, name, scene.seed].join('_')}.json`;
  return {
    run,
    file,
    play(driver: Driver, seconds?: number, each?: (run: Sim) => void): Sim {
      const recorded: Driver = (now) => {
        const sent = driver(now);
        saved.steps.push(FIELDS.map((key) => sent[key]));
        return sent;
      };
      return play(run, recorded, seconds, each);
    },
    restart(): void {
      saved.steps.push(null);
      run.restart();
    },
    /** Runs `assertions`; if one throws, saves the run and names the replay command. */
    check(assertions: () => void): void {
      try {
        assertions();
      } catch (error) {
        mkdirSync('test-results/drive', { recursive: true });
        writeFileSync(file, JSON.stringify(saved));
        if (error instanceof Error) error.message += `\nReplay: node tests/drive/replay.ts ${file}`;
        throw error;
      }
    },
  };
}
