/** town.10: every pass is driven clean by the careful driver in all vehicles, and every route earns its stars. */
import { describe, expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import { judgeStars, type PassResult } from '../../../src/sim/stars.ts';
import type { Pass, VehicleId } from '../../../src/sim/types.ts';
import type { Sim } from '../../../src/sim/world.ts';
import { play, type Driver } from '../drivers.ts';
import { input, loadLevel, sim } from '../scene.ts';

const { level } = loadLevel('town.10');
const scenes = level.passes.flatMap((p) => p.variants.map((v) => [p.id, v.id] as const));
const run = (pass: string, variant: string, vehicle: VehicleId = 'small'): Sim => sim({ levelId: 'town.10', pass, variant, vehicle });
const go: Driver = () => input({ throttle: 1 });

function drive(scene: Sim, driver: Driver) {
  play(scene, driver, 200);
  const { phase, mistakes, rewinds, habits } = scene.world;
  return { phase, texts: mistakes.map((m) => m.text), rewinds, habits };
}

/** Every way from a pass to an end, through the boards. */
const routes = (pass: Pass): string[][] =>
  pass.next ? Object.values(pass.next).flatMap((id) => routes(level.passes.find((p) => p.id === id)!).map((rest) => [pass.id, ...rest])) : [[pass.id]];

test('three boards, two ways each: eight routes, one of them ending at night', () => {
  const all = routes(level.passes[0]!);
  expect(all).toHaveLength(8);
  expect(all.every((route) => route.length === 4)).toBe(true);
  expect(all.filter((route) => route.at(-1) === 'dark')).toHaveLength(4);
  expect(level.passes.every((p) => !p.prompted)).toBe(true);
});

describe.each(['small', 'larger', 'scooter', 'motorcycle', 'auto'] as const)('%s', (vehicle) => {
  test.each(scenes)('pass %s, %s: the careful driver finishes clean', (pass, variant) => {
    const { phase, texts } = drive(run(pass, variant, vehicle), careful);
    expect({ phase, texts }).toEqual({ phase: 'done', texts: [] });
  });
});

test.each(scenes)('pass %s, %s: holding Go does not finish', (pass, variant) => {
  expect(drive(run(pass, variant), go).phase).not.toBe('done');
});

describe('stars', () => {
  const results = new Map<string, PassResult>();
  const result = (id: string): PassResult => {
    let found = results.get(id);
    if (!found) {
      const { habits, rewinds, phase } = drive(run(id, level.passes.find((p) => p.id === id)!.variants[0]!.id), careful);
      results.set(id, (found = { pass: id, finished: phase === 'done', rewinds, habits, assisted: false }));
    }
    return found;
  };

  test.each(routes(level.passes[0]!).map((r) => [r.join(' '), r] as const))('%s earns three', (_, route) => {
    expect(judgeStars(level, route.map(result))).toBe(3);
  });

  test('a route stopped short of its end earns none', () => {
    expect(judgeStars(level, ['cake', 'lights', 'rail'].map(result))).toBe(0);
    expect(judgeStars(level, [result('dark')])).toBe(0);
  });

  test('one rewind leaves two, a second leaves one', () => {
    const route = ['cake', 'lights', 'rail', 'main'].map(result);
    expect(judgeStars(level, [{ ...route[0]!, rewinds: 1 }, ...route.slice(1)])).toBe(2);
    expect(judgeStars(level, [{ ...route[0]!, rewinds: 2 }, ...route.slice(1)])).toBe(1);
  });
});
