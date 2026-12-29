/** town.7: the careful driver finishes every pass clean, in both cars, and the stars can be earned. */
import { describe, expect, test } from 'vitest';
import { judgeStars, type PassResult } from '../../../src/sim/stars.ts';
import { input, loadLevel } from '../scene.ts';
import { drive, run } from './lights.ts';

const { level } = loadLevel('town.7');
const scenes = level.passes.flatMap((p) => p.variants.map((v) => [p.id, v.id] as const));

describe.each(['small', 'larger'] as const)('%s car', (vehicle) => {
  test.each(scenes)('pass %s, %s: the careful driver finishes clean', (pass, variant) => {
    const { phase, texts, longest } = drive(run('town.7', pass, variant, vehicle));
    expect({ phase, texts }).toEqual({ phase: 'done', texts: [] });
    expect(longest).toBeLessThan(40);
  });

  test.each(scenes)('pass %s, %s: holding Go is stopped or noted', (pass, variant) => {
    const { texts } = drive(run('town.7', pass, variant, vehicle), () => input({ throttle: 1 }));
    expect(texts).not.toEqual([]);
  });
});

test('three careful passes earn three stars', () => {
  const runs: PassResult[] = level.passes.map((p) => {
    const { habits, rewinds, phase } = drive(run('town.7', p.id, p.variants[0]!.id));
    return { pass: p.id, finished: phase === 'done', rewinds, habits, assisted: false };
  });
  expect(judgeStars(level, runs)).toBe(3);
});
