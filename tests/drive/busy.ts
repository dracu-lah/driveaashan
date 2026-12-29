/** Every variant of every scene of the busy road in one vehicle, each with several drivers. */
import { describe, expect, test } from 'vitest';
import { BUSY_PAIRS, BUSY_SCENES, createJudge } from '../../src/sim/busy.ts';
import type { SimEvent, VehicleId } from '../../src/sim/types.ts';
import { play, type Driver } from './drivers.ts';
import { careful, careless } from './drivers/busy.ts';
import { loadLevel, sim } from './scene.ts';

/** Drivers, each made from a seed (drivers/busy.ts). */
const SEEDS = 8;

export function drivePass(vehicle: VehicleId, pass: string, variant: string, driver: Driver) {
  const run = sim({ levelId: 'busy', vehicle, pass, variant });
  const judge = createJudge(run);
  const events: SimEvent[] = [];
  play(run, driver, 120, ({ world }) => {
    judge.step();
    events.push(...world.events);
  });
  return { run, events, lesson: judge.lesson() };
}

/** The scenes in two halves, for a test file each. */
const SCENES = [...Object.keys(BUSY_SCENES), ...BUSY_PAIRS];
export const HALVES = [SCENES.filter((_, i) => i % 2 === 0), SCENES.filter((_, i) => i % 2 === 1)] as const;

export function busyFairness(vehicle: VehicleId, scenes: readonly string[] = SCENES): void {
  const { level } = loadLevel('busy');
  describe.each(scenes)(`%s, ${vehicle}`, (id) => {
    const { variants } = level.passes.find((p) => p.id === id)!;
    const cases = variants.flatMap((v) => Array.from({ length: SEEDS }, (_, i) => [v.id, i + 1] as const));

    test('a careful driver gets through without contact or the instructor', () => {
      for (const [variant, seed] of cases) {
        const { run, events, lesson } = drivePass(vehicle, id, variant, careful(seed));
        const at = `${variant} driver ${seed} at ${run.world.time.toFixed(1)} s, u ${run.progress.u.toFixed(0)}`;
        expect(events.filter((e) => e.type === 'contact' || e.type === 'doubleStop'), at).toEqual([]);
        expect(run.world.mistakes.filter((m) => m.result === 'rewind'), at).toEqual([]);
        expect(run.world.phase, at).toBe('done');
        expect(lesson, at).toMatch(/\.good$/);
      }
    }, 120_000);

    test('a careless driver gets the lesson', () => {
      for (const [variant, seed] of cases) {
        const { run, lesson } = drivePass(vehicle, id, variant, careless(seed, id.includes('squeeze')));
        const at = `${variant} driver ${seed} at ${run.world.time.toFixed(1)} s`;
        expect(lesson, at).toMatch(/\.poor$|^busy\.stop\./);
      }
    }, 120_000);
  });
}
