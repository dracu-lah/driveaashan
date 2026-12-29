/** town.4: the careful driver finishes clean, and each thing taught is caught when left out. */
import { describe, expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import { judgeStars, type PassResult } from '../../../src/sim/stars.ts';
import type { VehicleId } from '../../../src/sim/types.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import { go, rolling, stopsAt } from '../drivers/town.4.ts';
import { play, type Driver } from '../drivers.ts';
import { loadLevel, sim } from '../scene.ts';

const { level } = loadLevel('town.4');
const scenes = level.passes.flatMap((p) => p.variants.map((v) => [p.id, v.id] as const));
const run = (pass: string, variant: string, vehicle: VehicleId = 'small'): Sim => sim({ levelId: 'town.4', pass, variant, vehicle });

function drive(scene: Sim, driver: Driver) {
  let stoodFor = 0;
  let longest = 0;
  play(scene, driver, 90, ({ world }) => {
    stoodFor = Math.abs(world.player.speed) < 0.1 ? stoodFor + DT : 0;
    longest = Math.max(longest, stoodFor);
  });
  const { phase, mistakes, rewinds, habits } = scene.world;
  return { phase, texts: mistakes.map((m) => m.text), rewinds, habits, longest };
}

describe.each(['small', 'larger'] as const)('%s car', (vehicle) => {
  test.each(scenes)('pass %s, %s: the careful driver finishes clean', (pass, variant) => {
    const { phase, texts, longest } = drive(run(pass, variant, vehicle), careful);
    expect({ phase, texts }).toEqual({ phase: 'done', texts: [] });
    expect(longest).toBeLessThan(40);
  });

  test.each(scenes)('pass %s, %s: holding Go does not finish', (pass, variant) => {
    expect(drive(run(pass, variant, vehicle), go).phase).toBe('rewind');
  });
});

test('three careful passes earn three stars', () => {
  const runs: PassResult[] = level.passes.map((p) => {
    const { habits, rewinds, phase } = drive(run(p.id, p.variants[0]!.id), careful);
    return { pass: p.id, finished: phase === 'done', rewinds, habits, assisted: false };
  });
  expect(judgeStars(level, runs)).toBe(3);
});

describe('caught', () => {
  test.each(['left', 'right'])('driving over the crossing past someone from the %s', (side) => {
    expect(drive(run('A', side), rolling(20))).toMatchObject({ phase: 'rewind', texts: ['town.let_cross'] });
  });

  test('driving into the stopped lorry', () => {
    expect(drive(run('B', 'van'), rolling(20))).toMatchObject({ phase: 'rewind', texts: ['town.lorry_touched'] });
  });

  test.each(['small', 'larger'] as const)('standing on the stripes behind the queue, %s', (vehicle) => {
    expect(drive(run('C', 'queue', vehicle), stopsAt(153))).toMatchObject({ phase: 'rewind', texts: ['town.on_crossing'] });
  });
});

/** Stops at `u`, waits there, then drives on once the lorry has gone. */
test.each([129, 139])('waiting behind the lorry at %i: the child is over before it moves, and no card', (u) => {
  const scene = run('B', 'van');
  const actor = (id: string) => scene.world.actors.find((a) => a.id === id)!;
  let sent = false;
  let gone = false;
  play(scene, (s) => (gone ? careful(s) : stopsAt(u)(s)), 90, () => {
    sent ||= actor('child').speed > 0;
    if (!gone && actor('van').speed > 0) {
      gone = true;
      // Sent, and over already: the zebra is empty when the line says to go.
      expect([sent, actor('child').speed]).toEqual([true, 0]);
    }
  });
  expect([gone, scene.world.mistakes, scene.world.phase]).toEqual([true, [], 'done']);
});
