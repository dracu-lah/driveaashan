/** The faults the review of the lights and the railway found. */
import { BufferAttribute, type Mesh } from 'three';
import { describe, expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import { nextTime } from '../../../src/app/nextTime.ts';
import { createGates } from '../../../src/render/town/gate.ts';
import { createLamps } from '../../../src/render/town/lamp.ts';
import { createFrame, createRecorder } from '../../../src/sim/recorder.ts';
import type { DriveInput } from '../../../src/sim/types.ts';
import { createSim, type Sim } from '../../../src/sim/world.ts';
import { pedalsAndGears } from '../../drive/gears.ts';
import { config, input } from '../../drive/scene.ts';
import { gate, lights, railway, signal, turning } from './scene.ts';

type Scene = ReturnType<typeof lights>;
const start = ({ level, roads }: Scene): Sim => createSim(config({ levelId: level.id, pass: 'A', variant: 'only' }), level, roads);

function drive(run: Sim, driver: (run: Sim) => DriveInput, seconds: number, until?: (run: Sim) => boolean): Sim {
  for (let i = 0; i < seconds * 60 && run.world.phase === 'driving' && !until?.(run); i++) run.step(driver(run));
  return run;
}

const at = (run: Sim, kmh: number): DriveInput => pedalsAndGears(run, kmh / 3.6, false);
const front = (run: Sim) => run.progress.u + 2.9;
const rules = (run: Sim) => run.world.mistakes.map((m) => m.rule);
const stands = (run: Sim) => run.world.player.speed < 0.05;
const state = (run: Sim) => run.world.lamps[0]!.state;

/** A scene begun at `s`, at `kmh`. */
function from<T extends Scene>(scene: T, s: number, kmh = 0): T {
  const pass = scene.level.passes[0]!;
  pass.start = { ...pass.start, s, kmh };
  pass.restart = { ...pass.restart, s };
  return scene;
}

describe('1: the excuse ends once the learner stops after all', () => {
  test('a red light', () => {
    const run = start(from(lights([signal('s1', { piece: 'town-l-stem', s: 66 }, 0.1, 40)]), 40, 30));
    drive(run, (r) => at(r, 30), 10, (r) => state(r) === 'amber');
    expect(run.town.crossings.open(0)).toBe(true);
    drive(run, () => input({ brake: 1 }), 5, stands);
    expect(front(run)).toBeLessThan(76);
    drive(run, () => input({ brake: 1 }), 5, (r) => state(r) === 'red');
    drive(run, (r) => at(r, 8), 20);
    expect(rules(run)).toEqual(['ranLine']);
  });

  test('a gate', () => {
    const scene = from(railway(), 100, 25);
    scene.level.passes[0]!.lamps = [gate({ piece: 'town-r-road', s: 123 })];
    scene.level.passes[0]!.beats = [];
    const run = start(scene);
    drive(run, (r) => at(r, 25), 10, (r) => state(r) === 'warning');
    expect(run.town.crossings.open(0)).toBe(true);
    drive(run, () => input({ brake: 1 }), 5, stands);
    expect(front(run)).toBeLessThan(132);
    drive(run, () => input({ brake: 1 }), 12, (r) => state(r) === 'shut');
    drive(run, (r) => at(r, 8), 20);
    expect(rules(run)).toEqual(['ranLine']);
    expect(front(run)).toBeLessThan(137);
  });
});

test('3: standing over the gate line, short of the rails, does not last for ever', () => {
  const scene = from(railway(), 100, 25);
  scene.level.passes[0]!.lamps = [gate({ piece: 'town-r-road', s: 125 })];
  scene.level.passes[0]!.beats = [{ when: { at: { piece: 'town-r-road', s: 101 } }, do: [{ send: 'train1', go: 'passPlayer' }] }];
  const run = drive(start(scene), (r) => (front(r) < 133 ? at(r, 20) : input({ brake: 1 })), 40);
  expect(rules(run)).toEqual(['ranLine']);
  expect(run.world.mistakes[0]!.text).toBe('town.ran_gate');
});

test('4: a pass may have a stop line before its lights', () => {
  const scene = lights();
  const [first, ...rest] = scene.level.passes[0]!.lines!;
  scene.level.passes[0]!.lines = [{ id: first!.id, at: first!.at, kind: 'stop' }, ...rest];
  const run = drive(start(scene), (r) => careful(r), 150);
  expect(rules(run)).toEqual([]);
  expect(run.world.phase).toBe('done');
});

const red = () => signal('s1', { piece: 'town-l-stem', s: 30 }, 0.1, 40);

describe('red before a left turn', () => {
  test('6: a left turn further on excuses nothing at a light that guards none', () => {
    const scene = from(turning(['w'], red()), 5);
    const [line] = scene.level.passes[0]!.lines!;
    scene.level.passes[0]!.lines = [{ ...line!, at: { piece: 'town-l-stem', s: 50 }, clear: { piece: 'town-l-stem', s: 55 } }];
    const run = start(scene);
    drive(run, (r) => at(r, 10), 20, (r) => front(r) > 46);
    drive(run, (r) => at(r, 4), 20, (r) => front(r) > 49);
    drive(run, () => input({ brake: 1 }), 3, stands);
    drive(run, () => input({ brake: 1 }), 2);
    expect(state(run)).toBe('red');
    drive(run, (r) => at(r, 8), 8);
    expect(rules(run)).toEqual(['ranLine']);
  });

  test('driving through is a mistake', () => {
    const run = drive(start(from(turning(['w'], red()), 20)), (r) => at(r, 10), 40);
    expect(rules(run)).toEqual(['ranLine']);
    expect(run.world.mistakes[0]!.text).toBe('town.ran_red');
    expect(nextTime(run.world, run.world.mistakes[0]!, 5).next).toBe('next.ran_red');
  });

  test('going on after a full stop is not', () => {
    const run = start(from(turning(['w'], red()), 20));
    drive(run, (r) => at(r, 10), 40, (r) => front(r) > 72);
    drive(run, (r) => at(r, 4), 20, (r) => front(r) > 75);
    drive(run, () => input({ brake: 1 }), 3, stands);
    drive(run, () => input({ brake: 1 }), 2);
    expect(state(run)).toBe('red');
    drive(run, (r) => at(r, 8), 8, (r) => front(r) > 80);
    expect(rules(run)).toEqual([]);
    expect(front(run)).toBeGreaterThan(80);
  });
});

describe('7: the check at an open crossing', () => {
  const stopped = (looks: ('leftShoulder' | 'rightShoulder' | 'leftMirror' | 'rightMirror')[]) => {
    const scene = from(railway(), 262);
    scene.level.passes[0]!.beats = [];
    const run = start(scene);
    drive(run, (r) => at(r, 5), 20, (r) => front(r) > 270);
    drive(run, () => input({ brake: 1 }), 3, stands);
    for (const look of looks) {
      run.step(input({ handbrake: true, look }));
      drive(run, () => input({ handbrake: true }), 1);
    }
    drive(run, () => input({ handbrake: true }), 4);
    return run;
  };

  test('mirrors do not show up the track', () => {
    expect(stopped(['leftMirror', 'rightMirror']).town.crossings.open(1)).toBe(false);
  });

  test('it holds while standing, and not for one who backs well away', () => {
    const run = stopped(['leftShoulder', 'rightShoulder']);
    expect(run.town.crossings.open(1)).toBe(true);
    drive(run, () => input({ handbrake: true }), 10);
    expect(run.town.crossings.open(1)).toBe(true);
    drive(run, () => input({ throttle: 0.5, gear: run.world.player.selector === 'R' ? null : 'R' }), 20, (r) => front(r) < 260);
    expect(run.town.crossings.open(1)).toBe(false);
  });
});

test('2: six lamps are recorded', () => {
  const lamps = Array.from({ length: 6 }, (_, i) => signal(`s${i + 1}`, { piece: 'town-l-stem', s: 30 }));
  const run = start(lights(lamps));
  run.step(input());
  const recorder = createRecorder();
  recorder.push(run.world, input());
  expect(recorder.read(0, createFrame()).lampCount).toBe(6);
});

test('5: lamps and gate are drawn from what is replayed, not from the live world', () => {
  const drawn = (mesh: Mesh) => ['position', 'color'].map((name) => (mesh.geometry.getAttribute(name) as BufferAttribute).array.join());
  for (const [scene, make] of [[lights(), createLamps], [railway(), createGates]] as const) {
    const run = start(scene);
    const { object, update } = make(run.town);
    const mesh = object.children[0] as Mesh;
    const now = run.world.lamps;
    update({ lamps: now, time: 0 });
    const live = drawn(mesh);
    update({ lamps: now.map(() => ({ state: run.town.pass.lines![0]!.kind === 'gate' ? 'shut' : 'red', since: 0 })), time: 9 });
    expect(drawn(mesh)).not.toEqual(live);
  }
});
