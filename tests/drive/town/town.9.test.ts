/** town.9: the careful driver finishes in the dark, each mistake is caught, and holding Go gets nowhere. */
import { describe, expect, test } from 'vitest';
import { careful, pedals } from '../../../src/app/autopilot.ts';
import { judgeStars, type PassResult } from '../../../src/sim/stars.ts';
import type { VehicleId } from '../../../src/sim/types.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import { play, type Driver } from '../drivers.ts';
import { input, loadLevel, sim } from '../scene.ts';

const { level } = loadLevel('town.9');
const scenes = level.passes.flatMap((p) => p.variants.map((v) => [p.id, v.id] as const));
const run = (pass: string, variant: string, vehicle: VehicleId = 'small'): Sim =>
  sim({ levelId: 'town.9', pass, variant, vehicle, pathHelp: 'full' });

function drive(scene: Sim, driver: Driver) {
  let stoodFor = 0;
  let longest = 0;
  play(scene, driver, 180, ({ world }) => {
    stoodFor = Math.abs(world.player.speed) < 0.1 ? stoodFor + DT : 0;
    longest = Math.max(longest, stoodFor);
  });
  const { phase, mistakes, rewinds, habits } = scene.world;
  return { phase, texts: mistakes.map((m) => m.text), rewinds, habits, longest };
}

const go: Driver = () => input({ throttle: 1 });
/** 30 km/h past everything, as if it were day. */
const hurried: Driver = (s) => ({ ...careful(s), throttle: 0, brake: 0, ...pedals(s.world.player.speed, 30 / 3.6) });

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
  test('high beam left on at the oncoming car', () => {
    const full: Driver = (s) => ({ ...careful(s), beam: 'high' });
    expect(drive(run('A', 'car'), full)).toMatchObject({ phase: 'rewind', texts: ['town.blinded'] });
  });

  test('driving on into the glare as before', () => {
    expect(drive(run('B', 'glare'), hurried)).toMatchObject({ phase: 'rewind', texts: ['town.night_walker'] });
  });

  test('faster than the dipped lights reach, past the cycle without lights', () => {
    const fast: Driver = (s) => ({ ...careful(s), brake: 0, ...pedals(s.world.player.speed, 38 / 3.6) });
    expect(drive(run('C', 'dark'), fast)).toMatchObject({ phase: 'rewind', texts: ['town.past_lights'] });
  });
});
