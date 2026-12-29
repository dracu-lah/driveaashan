/** town.2: the careful driver finishes, each mistake is caught, and holding Go gets nowhere. */
import { describe, expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import { judgeStars, type PassResult } from '../../../src/sim/stars.ts';
import type { VehicleId } from '../../../src/sim/types.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import { play, type Driver } from '../drivers.ts';
import { input, loadLevel, sim } from '../scene.ts';

const { level } = loadLevel('town.2');
const scenes = level.passes.flatMap((p) => p.variants.map((v) => [p.id, v.id] as const));
const run = (pass: string, variant: string, vehicle: VehicleId = 'small'): Sim =>
  sim({ levelId: 'town.2', pass, variant, vehicle, pathHelp: 'full' });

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

const go: Driver = () => input({ throttle: 1 });
/** Signals nothing, never stops: walking pace through the turn. */
const rolling: Driver = (s) =>
  input({ throttle: s.world.player.speed < 10 / 3.6 ? 0.5 : 0, brake: s.world.player.speed > 11 / 3.6 ? 0.4 : 0 });
/** Waits at the mouth until `now`, then turns. */
function impatient(now: (s: Sim) => boolean): Driver {
  let stopped = false;
  let going = false;
  return (s) => {
    const gap = 83 - s.progress.u - 3;
    stopped ||= gap < 1 && s.world.player.speed < 0.05;
    going ||= stopped && now(s);
    const speed = s.world.player.speed;
    const want = going ? 12 / 3.6 : stopped || gap < 0.4 ? 0 : Math.min(15 / 3.6, Math.sqrt(2 * gap));
    return input({ indicator: 'right', ...(want <= speed - 0.1 || want === 0 ? { brake: 0.6 } : { throttle: Math.min(1, want - speed) }) });
  };
}
const actor = (s: Sim, id: string) => s.world.actors.find((a) => a.id === id)!;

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
  test('turning across the oncoming car', () => {
    const near = (s: Sim): boolean => actor(s, 'car').x < 17;
    expect(drive(run('A', 'car'), impatient(near))).toMatchObject({ phase: 'rewind', texts: ['town.made_brake_oncoming'] });
  });

  test('turning close behind the bus', () => {
    const justPast = (s: Sim): boolean => actor(s, 'bus').x < -11;
    expect(drive(run('B', 'bus'), impatient(justPast))).toMatchObject({ phase: 'rewind', texts: ['town.bus_hid'] });
  });

  test('turning without the right signal', () => {
    const silent: Driver = (s) => ({ ...careful(s), indicator: null });
    expect(drive(run('A', 'nothing'), silent).texts).toEqual(['town.signal_turn_right']);
  });

  test('waiting out by the kerb, not near the middle line', () => {
    const wide: Driver = (s) => ({ ...careful(s), ...(s.progress.u < 60 && s.world.player.t > -1.8 && { steer: -0.3 }) });
    expect(drive(run('A', 'nothing'), wide).texts).toContain('town.near_middle');
  });

  test('not stopping for the person crossing', () => {
    // Waits for the traffic as the careful driver does, then rolls on.
    const heedless: Driver = (s) => (actor(s, 'scooter').x > -11 ? careful(s) : rolling(s));
    expect(drive(run('C', 'all'), heedless).texts).toContain('town.walker');
  });
});
