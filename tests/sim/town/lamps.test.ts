/** The town's lamps, and that each line of lights and railway is caught. */
import { describe, expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import type { DriveInput } from '../../../src/sim/types.ts';
import { createSim, type Sim } from '../../../src/sim/world.ts';
import { pedalsAndGears } from '../../drive/gears.ts';
import { config, input } from '../../drive/scene.ts';
import { gate, lights, railway, signal } from './scene.ts';

type Scene = ReturnType<typeof lights>;
const start = ({ level, roads }: Scene, part: object = {}): Sim =>
  createSim(config({ levelId: level.id, pass: 'A', variant: 'only', ...part }), level, roads);

/** Drives until it ends, a rewind, or `seconds`. */
function drive(run: Sim, driver: (run: Sim) => DriveInput, seconds: number, each?: (run: Sim) => void): Sim {
  for (let i = 0; i < seconds * 60 && run.world.phase === 'driving'; i++) {
    run.step(driver(run));
    each?.(run);
  }
  return run;
}

const at = (run: Sim, kmh: number): DriveInput => pedalsAndGears(run, kmh / 3.6, false);
const front = (run: Sim) => run.progress.u + 2.9;
const rules = (run: Sim) => run.world.mistakes.map((m) => m.rule);
const state = (run: Sim, id: string) => run.world.lamps.find((l) => l.id === id)!.state;

describe('careful driver', () => {
  test.each(['small', 'larger', 'scooter'] as const)('%s passes three lights and two crossings', (vehicle) => {
    for (const scene of [lights(), railway()]) {
      const trains = new Set<string>();
      const run = drive(start(scene, { vehicle }), (r) => careful(r), 200, (r) => {
        for (const actor of r.world.actors) if (actor.type === 'train' && actor.speed > 0) trains.add(actor.id);
      });
      expect(rules(run)).toEqual([]);
      expect(run.world.phase).not.toBe('driving');
      expect(run.world.phase).not.toBe('rewind');
      if (scene.level.passes[0]!.tracks) expect([...trains].sort()).toEqual(['train1', 'train2']);
    }
  }, 30000);
});

describe('caught', () => {
  test('a red light run', () => {
    const run = drive(start(lights([signal('s1', { piece: 'town-l-stem', s: 30 }, 0.1, 40)])), (r) => at(r, 10), 60);
    expect(rules(run)).toEqual(['ranLine']);
  });

  test('a gate run while closing', () => {
    const run = drive(start(railway()), (r) => at(r, 8), 60);
    expect(rules(run)).toEqual(['ranLine']);
    expect(state(run, 'gate')).not.toBe('open');
    expect(front(run)).toBeLessThan(137);
  });

  test('an open crossing driven over without stopping', () => {
    const scene = railway();
    const pass = scene.level.passes[0]!;
    pass.start = { ...pass.start, s: 240 };
    const run = drive(start(scene), (r) => at(r, 15), 60);
    expect(rules(run)).toEqual(['ranLine']);
  });

  test('standing on the rails', () => {
    const scene = railway();
    const pass = scene.level.passes[0]!;
    pass.start = { ...pass.start, s: 134 };
    pass.lamps = [gate({ piece: 'town-r-road', s: 300 })];
    const run = drive(start(scene), (r) => (front(r) < 140 ? at(r, 8) : input({ brake: 1 })), 60);
    expect(rules(run)).toEqual(['stoppedOnCrossing']);
  });
});

/** Test 7: however fast at `change`, the learner can stop or is already allowed to go. */
describe('no trap at amber', () => {
  const speeds = [0, 5, 10, 15, 20, 25, 30, 35, 40];
  test.each([50, 65, 72])('change at %i m', (s) => {
    for (const kmh of speeds) {
      const scene = lights([signal('s1', { piece: 'town-l-stem', s })]);
      const pass = scene.level.passes[0]!;
      pass.start = { ...pass.start, s: 5, kmh };
      const run = drive(start(scene), (r) => {
        if (state(r, 's1') === 'green' || r.town.crossings.open(0)) return at(r, Math.max(kmh, 5));
        return input({ brake: r.town.lines[0]!.u - front(r) > 0 ? 0.7 : 0 });
      }, 8);
      expect([kmh, rules(run)]).toEqual([kmh, []]);
    }
  });
});

/** A driver that goes and stops as `seed` says, with handbrake and looks. */
function fickle(seed: number): (run: Sim) => DriveInput {
  let state = seed + 1;
  const next = () => (state = (state * 48271) % 2147483647) / 2147483647;
  let kmh = 20;
  let until = 0;
  return (run) => {
    if (run.world.time >= until) {
      until = run.world.time + 0.5 + next() * 6;
      kmh = next() < 0.45 ? 0 : 5 + next() * 35;
    }
    const drive = at(run, kmh);
    const look = next() < 0.04 ? (next() < 0.5 ? 'leftShoulder' : 'rightShoulder') : null;
    return { ...drive, look, handbrake: kmh === 0 && run.world.player.speed < 0.05 };
  };
}

/** From the train's sides to the nearer end of the learner. */
function trainGap(run: Sim): number {
  const { player } = run.world;
  const ends = [-0.6, 2.9].map((far) => [player.x + far * Math.sin(player.heading), player.z - far * Math.cos(player.heading)]);
  return Math.min(...run.world.actors.filter((a) => a.type === 'train').flatMap((train) => ends.map(([x, z]) => {
    const sin = Math.sin(train.heading);
    const cos = Math.cos(train.heading);
    const along = (x! - train.x) * sin - (z! - train.z) * cos;
    const across = (x! - train.x) * cos + (z! - train.z) * sin;
    return Math.hypot(Math.max(0, Math.abs(along) - 20), Math.max(0, Math.abs(across) - 1.5));
  })));
}

/** Test 5. */
describe('train', () => {
  test.each([0, 50, 100, 150])('never moves while the learner is between the lines, nor comes within 5 m: 50 seeds from %i', (from) => {
    const scene = railway();
    let moved = 0;
    let near = Infinity;
    for (let seed = from; seed < from + 50; seed++) {
      // Every other seed begins before the open crossing.
      const pass = scene.level.passes[0]!;
      const s = seed % 2 ? 245 : 90;
      pass.start = { ...pass.start, s };
      pass.restart = { ...pass.restart, s };
      const run = start(scene, { seed });
      const driver = seed % 4 < 2 ? fickle(seed) : (r: Sim) => (fickle(seed)(r).brake > 0.9 ? fickle(seed)(r) : careful(r));
      const was = new Map<string, [number, number]>();
      drive(run, driver, 60, (r) => {
        const between = r.town.lines.some((l) => front(r) > l.u + 0.1 && r.progress.u - 0.6 < l.u + 14);
        for (const train of r.world.actors.filter((a) => a.type === 'train')) {
          const before = was.get(train.id);
          const stirred = !!before && Math.hypot(train.x - before[0], train.z - before[1]) > 1e-9;
          was.set(train.id, [train.x, train.z]);
          if (!stirred) continue;
          moved++;
          if (between) throw new Error(`seed ${seed}: a train moved with the learner between the lines`);
        }
        near = Math.min(near, trainGap(r));
      });
    }
    expect(moved).toBeGreaterThan(250);
    expect(near).toBeGreaterThan(5);
  }, 120000);
});

/** Test 6. */
describe('same again', () => {
  const trace = (run: Sim, seconds: number) => {
    const out: string[] = [];
    drive(run, (r) => careful(r), seconds, (r) =>
      out.push(JSON.stringify([r.world.player.x, r.world.player.z, r.world.lamps, r.world.actors.map((a) => [a.x, a.z])])));
    return out;
  };

  test.each([['lights', lights], ['railway', railway]] as const)('%s, also after a restart', (_name, scene) => {
    const first = start(scene(), { seed: 7 });
    const second = start(scene(), { seed: 7 });
    expect(trace(first, 40)).toEqual(trace(second, 40));
  }, 30000);

  test('a restart in the middle of amber replays the same light', () => {
    const run = start(lights(), { seed: 3 });
    drive(run, (r) => careful(r), 60, (r) => {
      if (state(r, 's1') === 'amber') r.world.phase = 'rewind';
    });
    expect(state(run, 's1')).toBe('amber');
    const since = (r: Sim) => r.world.lamps[0]!.since;
    run.restart();
    expect(state(run, 's1')).toBe('green');
    expect(since(run)).toBe(-1);
    const amberFrom = () => {
      drive(run, (r) => careful(r), 60, (r) => { if (state(r, 's1') === 'amber') r.world.phase = 'rewind'; });
      return [run.progress.u, run.world.player.speed];
    };
    const once = amberFrom();
    run.restart();
    expect(amberFrom()).toEqual(once);
  });
});
