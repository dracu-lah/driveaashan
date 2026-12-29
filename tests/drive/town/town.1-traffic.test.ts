/** town.1 with its traffic: the careful driver finishes, each mistake is caught, and a drive repeats. */
import { describe, expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import { judgeStars, type PassResult } from '../../../src/sim/stars.ts';
import type { ActorState, DriveInput, PathHelp, VehicleId } from '../../../src/sim/types.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import { play, type Driver } from '../drivers.ts';
import { input, loadLevel, sim } from '../scene.ts';
import { frontReach } from '../../../src/sim/vehicle/shape.ts';

const { level } = loadLevel('town.1');
const scenes = level.passes.flatMap((p) => p.variants.map((v) => [p.id, v.id] as const));
const run = (pass: string, variant: string, vehicle: VehicleId = 'small', pathHelp: PathHelp = 'full'): Sim =>
  sim({ levelId: 'town.1', pass, variant, vehicle, pathHelp });

/** Half length and half width, m, a little inside the real ones. */
const SIZE: Record<string, readonly [number, number]> = { car: [1.8, 0.75], cycle: [0.8, 0.25], scooter: [0.8, 0.3] };
const goneIds = new Set<string>();
/** Two boxes overlap unless some side of either keeps them apart. */
function touch(a: ActorState, b: ActorState): boolean {
  const axes = [a.heading, a.heading + Math.PI / 2, b.heading, b.heading + Math.PI / 2];
  return axes.every((axis) => {
    const x = Math.sin(axis);
    const z = -Math.cos(axis);
    const reach = [a, b].reduce((sum, { type, heading }) => {
      const [long, wide] = SIZE[type]!;
      return sum + long * Math.abs(Math.cos(heading - axis)) + wide * Math.abs(Math.sin(heading - axis));
    }, 0);
    return Math.abs((b.x - a.x) * x + (b.z - a.z) * z) < reach;
  });
}

function drive(scene: Sim, driver: Driver) {
  let stoodFor = 0;
  let longest = 0;
  let overlapped = false;
  play(scene, driver, 90, ({ world }) => {
    stoodFor = Math.abs(world.player.speed) < 0.1 ? stoodFor + DT : 0;
    longest = Math.max(longest, stoodFor);
    // Whatever track each is on. One that has left the road stays where it ended.
    const about = world.actors.filter((a) => !goneIds.has(a.id));
    overlapped ||= about.some((a, i) => about.slice(i + 1).some((b) => touch(a, b)));
  });
  const { phase, mistakes, rewinds, habits } = scene.world;
  return { phase, texts: mistakes.map((m) => m.text), rewinds, habits, longest, overlapped };
}

/** Holds Go, whatever is there. */
const go: Driver = () => input({ throttle: 1 });
const signalled = (s: Sim) => (s.progress.u > 50 && s.world.player.indicator === 'off' ? ('left' as const) : null);
/** Drives at `kmh` and never stops or looks. */
const rolling = (kmh: number): Driver => (s) =>
  input({
    throttle: s.world.player.speed < kmh / 3.6 ? 0.5 : 0,
    brake: s.world.player.speed > kmh / 3.6 + 0.3 ? 0.4 : 0,
    indicator: signalled(s),
  });
/** Stops with the front `short` metres before the STOP line, stands 2 s, then rolls through. */
function stopsShort(short: number): Driver {
  let since = Infinity;
  return (s) => {
    const gap = 85.8 - short - s.progress.u - frontReach(s.world.vehicle);
    const speed = s.world.player.speed;
    if (gap < 0.3 && speed < 0.05) since = Math.min(since, s.world.time);
    const want = s.world.time - since > 2 ? 12 / 3.6 : gap < 0.2 ? 0 : Math.min(12 / 3.6, Math.sqrt(2 * gap));
    const pedal = want <= speed - 0.1 || want === 0 ? { brake: 0.6 } : { throttle: Math.min(1, want - speed) };
    return input({ ...pedal, indicator: signalled(s) });
  };
}
/** The careful driver, hard against the left edge, and back out for the corner. */
const hugsLeft: Driver = (s) => {
  const { u } = s.progress;
  const { t } = s.world.player;
  return { ...careful(s), steer: u < 60 ? (t > -1.85 ? -0.25 : 0) : u < 80 && t < -1.2 ? 0.25 : 0 };
};
/** Rolls through at 12 km/h and looks to each side just before the mouth, if `looks`. */
const rollsThrough = (looks: boolean): Driver => (s) => ({
  ...rolling(12)(s),
  look: !looks ? null : s.progress.u > 70 && s.progress.u < 75 ? 'leftShoulder' : s.progress.u >= 75 && s.progress.u < 80 ? 'rightMirror' : null,
});
/** Stops at the line, then pulls out as `now` says, without looking. */
function impatient(now: (s: Sim) => boolean, steer = 0): Driver {
  let stopped = false;
  let going = false;
  let since = Infinity;
  return (s) => {
    const gap = 85.8 - s.progress.u - 3;
    stopped ||= gap < 1 && s.world.player.speed < 0.05;
    if (stopped) since = Math.min(since, s.world.time);
    going ||= s.world.time - since > 0.9 && now(s);
    const speed = s.world.player.speed;
    const want = going ? 8 / 3.6 : stopped || gap < 0.4 ? 0 : Math.min(15 / 3.6, Math.sqrt(2 * gap));
    const pedal = want <= speed - 0.1 || want === 0 ? { brake: 0.6 } : { throttle: Math.min(1, want - speed) };
    return input({ ...pedal, steer: going && s.world.player.t > -1.5 ? steer : 0, indicator: signalled(s) });
  };
}
const actor = (s: Sim, id: string) => s.world.actors.find((a) => a.id === id)!;
/** The car from the right is close. */
const carClose = (s: Sim): boolean => actor(s, 'car').x < 16 && actor(s, 'car').x > 6;
/** The cycle is riding up, close behind on the left. */
const cycleClose = (s: Sim): boolean => actor(s, 'cycle').z - s.world.player.z < 5 && actor(s, 'cycle').speed > 3;

describe.each(['small', 'larger'] as const)('%s car', (vehicle) => {
  test.each(scenes)('pass %s, %s: the careful driver finishes clean', (pass, variant) => {
    const { phase, texts, longest, overlapped } = drive(run(pass, variant, vehicle), careful);
    expect({ phase, texts, overlapped }).toEqual({ phase: 'done', texts: [], overlapped: false });
    expect(longest).toBeLessThan(40);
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
  test('running the stop line', () => {
    expect(drive(run('B', 'nothing'), rolling(12))).toMatchObject({ phase: 'rewind', texts: ['town.stop_line'] });
  });

  test('pulling out in front of the car from the right', () => {
    expect(drive(run('A', 'cars'), impatient(carClose))).toMatchObject({ phase: 'rewind', texts: ['town.made_brake'] });
  });

  test('moving left across the cycle as it rides up', () => {
    expect(drive(run('B', 'cycle'), impatient(cycleClose, -0.2))).toMatchObject({ phase: 'rewind', texts: ['town.made_cycle_brake'] });
  });

  // The other passes may be driven through when the road is empty: the stop line is what holds Go back.
  test.each(['small', 'larger'] as const)('holding Go does not get a %s car past the STOP sign', (vehicle) => {
    for (const variant of ['cycle', 'nothing']) expect(drive(run('B', variant, vehicle), go).phase).toBe('rewind');
  });
});

describe('the mouth of the junction', () => {
  const unstopped = [['A', 'cars'], ['A', 'nothing'], ['C', 'scooter'], ['C', 'nothing']] as const;

  test.each(unstopped)('pass %s, %s: nobody passes it at 35 km/h', (pass, variant) => {
    const { phase, texts } = drive(run(pass, variant), rolling(35));
    expect(phase).toBe('rewind');
    expect(texts).toContain('town.slow_mouth');
  });

  test.each(['small', 'larger'] as const)('holding Go does not get a %s car past a junction', (vehicle) => {
    for (const [pass, variant] of unstopped) expect(drive(run(pass, variant, vehicle), go).phase).toBe('rewind');
  });

  test.each(['A', 'C'])('pass %s: slowing and rolling through is right', (pass) => {
    expect(drive(run(pass, 'nothing'), rolling(12))).toMatchObject({ phase: 'done', texts: [] });
  });

  test('the looks count there, with no stop made', () => {
    expect(drive(run('C', 'nothing'), rollsThrough(true)).habits[0]).toBe(true);
    expect(drive(run('C', 'nothing'), rollsThrough(false)).habits[0]).toBe(false);
  });

  test('stopping well short of the STOP line is not stopping at it', () => {
    for (const variant of ['cycle', 'nothing']) {
      expect(drive(run('B', variant), stopsShort(5.5)).texts).toContain('town.stop_line');
    }
    expect(drive(run('B', 'nothing'), stopsShort(0.8)).texts).toEqual([]);
  });

  test('no signal is noted', () => {
    const silent: Driver = (s) => ({ ...rolling(12)(s), indicator: null });
    expect(drive(run('C', 'nothing'), silent)).toMatchObject({ phase: 'done', texts: ['town.signal_left'] });
  });

  test.each(['small', 'larger'] as const)('a %s car hard against the left edge does not meet the cycle', (vehicle) => {
    const scene = run('B', 'cycle', vehicle);
    let left = 0;
    play(scene, hugsLeft, 90, ({ world, progress }) => {
      if (progress.u < 60) left = Math.min(left, world.player.t);
    });
    expect(left).toBeLessThan(-1.7);
    expect({ phase: scene.world.phase, texts: scene.world.mistakes.map((m) => m.text) }).toEqual({ phase: 'done', texts: [] });
  });
});

test('same seed and inputs drive the same way, also after a restart', () => {
  const scene = run('B', 'cycle');
  const inputs: DriveInput[] = [];
  const state = () => JSON.stringify([scene.world.player.x, scene.world.player.z, scene.world.actors]);
  const bad = impatient(cycleClose);
  play(scene, (s) => (inputs.push(bad(s)), inputs.at(-1)!), 90);
  const replay = () => {
    scene.restart();
    const seen: string[] = [];
    for (const each of inputs) {
      scene.step(each);
      seen.push(state());
    }
    return seen.join();
  };
  expect(replay()).toBe(replay());
});
