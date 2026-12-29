import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { DriveInput, Level, Road, SimEvent } from '../../../src/sim/types.ts';
import { createSim, DT } from '../../../src/sim/world.ts';
import { checkText, readTexts } from '../../../tools/text/check.ts';
import { config, input } from '../../drive/scene.ts';

const read = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const level = read<Level>('content/levels/drill.json');

test('every hint of the drill has its text', () => {
  const used = level.passes[0].beats.flatMap((b) => b.do.flatMap((a) => ('hint' in a ? [a.hint] : [])));
  expect(checkText(readTexts().texts, { used: [...used, level.title, level.errand], hints: [] })).toEqual([]);
});

test('the drill: stall, start again, move off and stop with the clutch down', () => {
  const sim = createSim(config({ levelId: 'drill', pass: 'A', variant: 'alone', gearbox: 'manual', pathHelp: 'full' }), level, {
    P01: read<Road>('roads/P01.json'),
  });
  const events: SimEvent[] = [];
  const run = (seconds: number, part: (t: number) => Partial<DriveInput>): void => {
    for (let i = 0; i < seconds / DT; i++) {
      sim.step(input(part(i * DT)));
      events.push(...sim.world.events);
    }
  };
  const { player } = sim.world;
  run(1, () => ({ clutch: 1, gear: null, handbrake: true }));
  run(DT, () => ({ clutch: 1, gear: 1, handbrake: true }));
  run(1, () => ({ clutch: 0, handbrake: true }));
  expect(events.filter((e) => e.type === 'stall')).toHaveLength(1);
  run(1, () => ({ clutch: 1, handbrake: true }));
  expect(player.stalled).toBe(false);
  run(1.5, (t) => ({ clutch: Math.max(0.5, 1 - t), throttle: 0.2, handbrake: true }));
  run(5, (t) => ({ clutch: Math.max(0, 0.5 - t / 3), throttle: 0.2 }));
  expect(player.speed).toBeGreaterThan(1);
  run(10, () => ({ throttle: 0.3 }));
  run(4, () => ({ clutch: 1, brake: 0.6 }));
  expect(player.speed).toBe(0);
  expect(events.filter((e) => e.type === 'stall')).toHaveLength(1);
  expect(events.some((e) => e.type === 'mistake')).toBe(false);
  expect(sim.world.phase).toBe('driving');
  expect(events.filter((e) => e.type === 'hint').map((e) => e.type === 'hint' && e.text)).toContain('drill.real_bite');
});
