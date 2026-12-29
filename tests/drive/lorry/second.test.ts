/** Levels lorry.5 to lorry.8, empty and full. */
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { LevelScenery } from '../../../src/app/scene/dressing.ts';
import { judgeStars, type PassResult } from '../../../src/sim/stars.ts';
import { lanePoint } from '../../../src/sim/road/lane.ts';
import { frontReach } from '../../../src/sim/vehicle/shape.ts';
import { drive, notes, passes, start, type Driver } from '../bus/driver.ts';
import { backOut } from '../bus/yard.ts';
import { loadLevel } from '../scene.ts';
import { finish, patient } from '../bus/finish.ts';
import { backToBox, outcome } from './reverse.ts';

/** Puts `load` in every variant, or leaves the level's own. */
function loaded(id: string, load: string | undefined, use: () => void): void {
  const variants = loadLevel(id).level.passes.flatMap((p) => p.variants);
  const own = variants.map((v) => v.load);
  if (load !== undefined) for (const v of variants) v.load = load === 'empty' ? undefined : load;
  try {
    use();
  } finally {
    variants.forEach((v, i) => (v.load = own[i]));
  }
}

describe.each(['lorry.5', 'lorry.6', 'lorry.7', 'lorry.8'])('%s', (id) => {
  test.each(['empty', 'full'])('a careful driver gets 3 stars, %s', (load) => {
    loaded(id, load, () => {
      const results = new Map<string, PassResult>();
      for (const { pass, variant } of passes(id)) {
        const run = finish(id, pass, variant);
        expect([pass, variant, ...outcome(run)]).toEqual([pass, variant, 'done', []]);
        results.set(pass, { pass, finished: true, rewinds: run.world.rewinds, assisted: false, habits: [...run.world.habits] });
      }
      expect(judgeStars(loadLevel(id).level, [...results.values()])).toBe(3);
    });
  });
});

/** Where the helper of this pass stands, in the frame of the road. */
function helperAt(pass: string): { x: number; z: number } {
  const { stands } = JSON.parse(readFileSync('content/scenery/lorry.6.json', 'utf8')) as LevelScenery;
  const { s, t } = stands!.find((stand) => stand.passes!.includes(pass))!;
  return lanePoint(loadLevel('lorry.6').roads.P02!, s, t, false, { x: 0, z: 0, heading: 0 });
}

/** Both mirrors, then off without waiting for anyone. */
const hasty: Driver = (_, step) => (step === 0 ? { look: 'leftMirror' } : step === 1 ? { look: 'rightMirror' } : { throttle: 0.6 });

test('lorry.5: moving off with someone under the screen is caught', () => {
  expect(outcome(drive(start('lorry.5', 'A', 'walker'), hasty))).toEqual(['rewind', ['lorry.person_front']]);
});

test('lorry.5: moving off beside a rider is caught', () => {
  expect(outcome(drive(start('lorry.5', 'B', 'rider'), hasty))).toEqual(['rewind', ['lorry.rider_left']]);
});

test('lorry.5: backing at a person is caught', () => {
  expect(outcome(backToBox('lorry.5', 'C', 'walker', { wait: false }))).toEqual(['rewind', ['lorry.person_behind']]);
});

test('lorry.5: backing without the mirrors is noted', () => {
  expect(notes(backToBox('lorry.5', 'C', 'clear', { look: false }))).toEqual(['lorry.look_back']);
});

test('lorry.6: backing without the mirrors is noted', () => {
  const run = start('lorry.6', 'B');
  drive(run, () => ({ gear: 'R', throttle: 0.2 }));
  expect(notes(run)).toContain('lorry.look_back');
});

test('lorry.6: the helper is never behind the lorry', () => {
  for (const pass of ['A', 'B']) {
    const helper = helperAt(pass);
    const run = backOut('lorry.6', pass, 'lorry', (world) => {
      const { player, vehicle } = world;
      const dx = helper.x - player.x;
      const dz = helper.z - player.z;
      const ahead = dx * Math.sin(player.heading) - dz * Math.cos(player.heading);
      const right = dx * Math.cos(player.heading) + dz * Math.sin(player.heading);
      expect(ahead < -vehicle.rearOverhang && ahead > -vehicle.rearOverhang - 6 && Math.abs(right) < vehicle.width / 2 + 0.5).toBe(false);
    });
    expect(run.run.world.phase).toBe('done');
  }
});

test.each([['lorry.7', 'B'], ['lorry.7', 'C'], ['lorry.8', 'C']])('%s %s: driving at the low gate stops short of it', (id, pass) => {
  const run = drive(start(id, pass), () => ({ throttle: 0.6 }));
  expect([run.world.phase, notes(run)]).toEqual(['rewind', ['lorry.too_tall']]);
  const gate = loadLevel(id).level.props.find((p) => p.type === 'heightGate' && p.passes!.includes(pass))!;
  expect(run.progress.u + frontReach(run.world.vehicle)).toBeLessThan(gate.s - 0.5);
});

test('every gate that is driven under clears the lorry, and every other is lower than it', () => {
  for (const id of ['lorry.7', 'lorry.8']) {
    const { level } = loadLevel(id);
    for (const gate of level.props.filter((p) => p.type === 'heightGate')) {
      const run = drive(start(id, gate.passes![0]!), patient());
      const under = run.progress.u + frontReach(run.world.vehicle) > gate.s;
      expect(gate.height! > run.world.vehicle.height).toBe(under);
    }
  }
});

test('lorry.8: a careless start beside the rider is caught', () => {
  const run = drive(start('lorry.8', 'A', 'rider'), hasty);
  expect(notes(run)).toContain('lorry.rider_left');
});
