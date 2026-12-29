import { expect, test } from 'vitest';
import { createPath, locate } from '../../src/sim/path.ts';
import { createSim } from '../../src/sim/world.ts';
import type { Level } from '../../src/sim/types.ts';
import { bareTown1, keptLeft, through, turner } from '../drive/drivers/town.1.ts';
import { play } from '../drive/drivers.ts';
import { config } from '../drive/scene.ts';

const { level, roads } = bareTown1();
// Keeping left and the kerb are about the pass's own road, so they stay quiet on another one.
const marked: Level = {
  ...level,
  rules: [
    { type: 'wrongArm', then: 'rewind', text: 'town.wrong_arm' },
    { type: 'rightHalf', then: 'rewind', text: 'road.right_half' },
    { type: 'offRoad', by: 0.2, then: 'rewind', text: 'town.kerb' },
  ],
};

/** Pass A turns left; `taken` is the pass whose road the driver follows. */
function drive(taken: number, line = keptLeft) {
  const run = createSim(config({ levelId: 'town.1', pass: 'A', variant: 'nothing', pathHelp: 'off' }), marked, roads);
  const path = createPath(roads, level.passes[taken]!.path);
  const where = { u: 0, t: 0, index: 0, s: 0, pathIndex: 0, roadIndex: 0 };
  const driver = turner(line);
  play(run, (sim) => driver({ ...sim, path, progress: { ...sim.progress, u: locate(path, sim.world.player.x, sim.world.player.z, where).u } }), 60);
  return run.world;
}

test('the wrong road brings the car back and costs nothing', () => {
  const world = drive(1, through(-2.2));
  expect(world.mistakes.filter((m) => m.result === 'rewind').map((m) => [m.rule, m.free])).toEqual([['wrongArm', true]]);
  expect(world.rewinds).toBe(0);
});

test('the right road is never wrong', () => {
  expect(drive(0).mistakes.map((m) => m.rule)).not.toContain('wrongArm');
});
