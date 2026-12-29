/** What the scripted drivers of every family report about a drive. */
import { judgeStars, type PassResult } from '../../src/sim/stars.ts';
import type { Sim } from '../../src/sim/world.ts';
import { loadLevel } from './scene.ts';

export const notes = (run: Sim): string[] => run.world.mistakes.map((m) => m.text);

export const passes = (id: string): { pass: string; variant: string }[] =>
  loadLevel(id).level.passes.flatMap((p) => p.variants.map((v) => ({ pass: p.id, variant: v.id })));

/** The stars of a level, every pass driven to its end by `drive`. */
export function starsOf(id: string, drive: (pass: string) => Sim): number {
  const { level } = loadLevel(id);
  const runs: PassResult[] = level.passes.map(({ id: pass }) => {
    const run = drive(pass);
    return { pass, finished: run.world.phase === 'done', rewinds: run.world.rewinds, assisted: false, habits: [...run.world.habits] };
  });
  return judgeStars(level, runs);
}
