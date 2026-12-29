/** town.6: the careful driver finishes, each mistake is caught, and holding Go gets nowhere. */
import { describe, expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import { judgeStars, type PassResult } from '../../../src/sim/stars.ts';
import type { VehicleId } from '../../../src/sim/types.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import { play, type Driver } from '../drivers.ts';
import { input, loadLevel, sim } from '../scene.ts';

const { level } = loadLevel('town.6');
const scenes = level.passes.flatMap((p) => p.variants.map((v) => [p.id, v.id] as const));
const run = (pass: string, variant: string, vehicle: VehicleId = 'small'): Sim =>
  sim({ levelId: 'town.6', pass, variant, vehicle, pathHelp: 'full' });

function drive(scene: Sim, driver: Driver) {
  let stoodFor = 0;
  let longest = 0;
  play(scene, driver, 120, ({ world }) => {
    stoodFor = Math.abs(world.player.speed) < 0.1 ? stoodFor + DT : 0;
    longest = Math.max(longest, stoodFor);
  });
  const { phase, mistakes, rewinds, habits } = scene.world;
  return { phase, texts: mistakes.map((m) => m.text), rewinds, habits, longest };
}

const go: Driver = () => input({ throttle: 1 });
/** Never stops: up the arm as usual, then gently in, and on round. */
const rolling: Driver = (s) => {
  const speed = s.world.player.speed;
  const want = (s.progress.u < 60 ? 20 : 12) / 3.6;
  return { ...careful(s), throttle: Math.max(0, Math.min(1, want - speed)), brake: speed > want + 0.1 ? 0.4 : 0 };
};

describe.each(['small', 'larger'] as const)('%s car', (vehicle) => {
  test.each(scenes)('pass %s, %s: the careful driver finishes clean', (pass, variant) => {
    const { phase, texts, longest } = drive(run(pass, variant, vehicle), careful);
    expect({ phase, texts }).toEqual({ phase: 'done', texts: [] });
    expect(longest).toBeLessThan(40);
  });

  test('holding Go finishes no pass', () => {
    for (const [pass, variant] of scenes) {
      expect(drive(run(pass, variant, vehicle), go).phase).toBe('rewind');
    }
  });
});

test('three careful passes earn three stars', () => {
  const runs: PassResult[] = level.passes.map((p) => {
    const scene = run(p.id, p.variants[0]!.id);
    const { habits, rewinds, phase } = drive(scene, careful);
    return { pass: p.id, finished: phase === 'done', rewinds, habits, assisted: false };
  });
  expect(judgeStars(level, runs)).toBe(3);
});

describe('caught', () => {
  test.each([['A', 'car'], ['B', 'two'], ['C', 'cars']])('pass %s: going in without waiting', (pass, variant) => {
    expect(drive(run(pass!, variant!), rolling)).toMatchObject({ phase: 'rewind', texts: ['town.circle_first'] });
  });

  test('leaving without the left signal', () => {
    const silent: Driver = (s) => ({ ...careful(s), indicator: s.world.player.indicator === 'off' ? null : 'off' });
    expect(drive(run('A', 'nothing'), silent).texts).toEqual(['town.signal_exit']);
  });
});
