/** town.3, two crossings with no signs: the careful driver finishes and each mistake is caught. */
import { describe, expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import { judgeStars, type PassResult } from '../../../src/sim/stars.ts';
import type { VehicleId } from '../../../src/sim/types.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import { play, type Driver } from '../drivers.ts';
import { input, loadLevel, sim } from '../scene.ts';

const { level } = loadLevel('town.3');
const scenes = level.passes.flatMap((p) => p.variants.map((v) => [p.id, v.id] as const));
const run = (pass: string, variant: string, vehicle: VehicleId = 'small'): Sim =>
  sim({ levelId: 'town.3', pass, variant, vehicle, pathHelp: 'full' });

function drive(scene: Sim, driver: Driver) {
  let stoodFor = 0;
  let longest = 0;
  play(scene, driver, 150, ({ world }) => {
    stoodFor = Math.abs(world.player.speed) < 0.1 ? stoodFor + DT : 0;
    longest = Math.max(longest, stoodFor);
  });
  const { phase, mistakes, rewinds, habits } = scene.world;
  return { phase, texts: mistakes.map((m) => m.text), rewinds, habits, longest };
}

/** Never looks or waits: 14 km/h over both crossings. */
const heedless: Driver = (s) =>
  input({ throttle: s.world.player.speed < 13 / 3.6 ? 0.5 : 0, brake: s.world.player.speed > 14 / 3.6 ? 0.4 : 0 });

describe.each(['small', 'larger'] as const)('%s car', (vehicle) => {
  test.each(scenes)('pass %s, %s: the careful driver finishes clean', (pass, variant) => {
    const { phase, texts, longest } = drive(run(pass, variant, vehicle), careful);
    expect({ phase, texts }).toEqual({ phase: 'done', texts: [] });
    expect(longest).toBeLessThan(40);
  });

  test.each([['A', 'right', 'town.from_right'], ['B', 'cars', 'town.did_not_wait'], ['C', 'hidden', 'town.from_right']])(
    'pass %s, %s: driving straight through is caught',
    (pass, variant, text) => {
      expect(drive(run(pass, variant, vehicle), heedless)).toMatchObject({ phase: 'rewind', texts: [text] });
    },
  );
});

test('three careful passes earn three stars', () => {
  const runs: PassResult[] = level.passes.map((p) => {
    const scene = run(p.id, p.variants[0]!.id);
    const { habits, rewinds, phase } = drive(scene, careful);
    return { pass: p.id, finished: phase === 'done', rewinds, habits, assisted: false };
  });
  expect(judgeStars(level, runs)).toBe(3);
});

test.each(['small', 'larger'] as const)('holding Go finishes no pass in a %s car', (vehicle) => {
  for (const [pass, variant] of scenes) {
    expect(drive(run(pass, variant, vehicle), () => input({ throttle: 1 }))).toMatchObject({ phase: 'rewind' });
  }
});

test('a crossing taken at 20 km/h is noted and not rewound', () => {
  const brisk: Driver = (s) =>
    input({ throttle: s.world.player.speed < 20 / 3.6 ? 0.5 : 0, brake: s.world.player.speed > 21 / 3.6 ? 0.4 : 0 });
  expect(drive(run('A', 'nothing'), brisk)).toMatchObject({ phase: 'done', texts: ['town.no_signs_slow'], rewinds: 0 });
});

test('the car that should wait does stop for a learner who waits', () => {
  const scene = run('B', 'cars');
  let stood = false;
  play(scene, careful, 150, ({ world }) => {
    const waiter = world.actors.find((a) => a.id === 'waiter')!;
    stood ||= waiter.speed === 0 && waiter.x > -40 && world.time > 6;
  });
  expect(stood).toBe(true);
});
