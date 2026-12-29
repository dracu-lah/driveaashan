/** Level 1.2: the driver who slows for the humps, on every variant. */
import { describe, expect, test } from 'vitest';
import { judgeStars, type PassResult } from '../../src/sim/stars.ts';
import { drive, humpWise, level, variantsOf } from './drivers/1.2.ts';

describe('a driver who slows for the humps', () => {
  const runs = level.passes.flatMap((pass) =>
    pass.variants.map((v) => ({ pass: pass.id, variant: v.id, ...drive(pass.id, humpWise, { variant: v.id }) })),
  );

  test('finishes every variant with nothing noted', () => {
    for (const { pass, variant, run } of runs) {
      expect(run.world.mistakes, `${pass} ${variant}`).toEqual([]);
      expect(run.world.phase, `${pass} ${variant}`).toBe('done');
    }
  });

  test.each(variantsOf('C'))('gets three stars with %s', (variant) => {
    const results: PassResult[] = level.passes.map((pass) => {
      const { world } = runs.find((r) => r.pass === pass.id && (pass.id !== 'C' || r.variant === variant))!.run;
      return { pass: pass.id, finished: true, rewinds: world.rewinds, assisted: false, habits: world.habits };
    });
    expect(judgeStars(level, results)).toBe(3);
  });

  test('hears each hint in order, and only those', () => {
    const hints = runs
      .filter((r, i) => runs.findIndex((o) => o.pass === r.pass) === i)
      .flatMap((r) => r.events.flatMap((e) => (e.type === 'hint' ? [e.text] : [])));
    expect(hints).toEqual([
      'hump.watch_auto',
      'hump.brake_before',
      'hump.slow_enough',
      'hump.roll_over',
      'hump.smooth',
      'hump.two_humps',
      'arrive.go_gently',
    ]);
  });
});
