/** Traffic on tracks: who yields, who queues, who the careful driver waits for, and what a restart forgets. */
import { describe, expect, test } from 'vitest';
import { pathU, pointOnPath } from '../../../src/sim/path.ts';
import { doorOf } from '../../../src/sim/stops.ts';
import { mayGo, waitLine } from '../../../src/sim/town/lines.ts';
import type { ActorSpec, Level } from '../../../src/sim/types.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import { checkPass } from '../../../tools/content/positions.ts';
import { input, loadLevel, sim } from '../../drive/scene.ts';

const { level, roads } = loadLevel('town.1');
const east = (s: number) => ({ piece: 'town-t1-east', rev: true, s });
const car = (id: string, s: number, part: Partial<ActorSpec> = {}): ActorSpec => ({
  id: id as ActorSpec['id'], type: 'car', heading: 'same', track: 'main', order: 'first', t: -1.5, parkedAt: east(s),
  speedKmh: 25, after: 'passPlayer', ...part,
});

/** Pass A with these road users, all sent at once, and the learner standing at `from`. */
function scene(actors: ActorSpec[], from = { piece: 'town-t1-stem', s: 20 }): Sim {
  const made: Level = structuredClone(level);
  const pass = made.passes[0]!;
  pass.start = { ...pass.start, ...from, kmh: 0 };
  pass.beats = [{ when: { at: from }, do: actors.map((a) => ({ send: a.id, go: 'passPlayer' as const })) }];
  pass.variants = [{ id: 'cars', weight: 1, actors }];
  return sim({ levelId: 'town.1', pass: 'A', variant: 'cars' }, made);
}
const wait = (run: Sim, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds / DT; i++) {
    run.step(input({ brake: 1 }));
    each?.();
  }
};

test('one who yields holds at its place, then drives on once the learner has stood', () => {
  const run = scene([car('car', 22, { order: 'yields', holdAt: east(30) })], { piece: 'town-t1-left', s: 2 });
  const [other] = run.town.actors;
  const hold = pathU(run.town.tracks.paths.main!, 'town-t1-east', 30);
  wait(run, 2.8);
  expect(other!.state.speed).toBeLessThan(0.3);
  expect(other!.u + other!.shape.front).toBeLessThan(hold + 0.1);
  wait(run, 4);
  expect(other!.u + other!.shape.front).toBeGreaterThan(hold + 3);
});

test('one queues behind a slower one on its track and never touches it', () => {
  const run = scene([car('car', 30, { speedKmh: 8 }), car('car2', 42)]);
  const [a, b] = run.town.actors;
  const [head, behind] = a!.u > b!.u ? [a!, b!] : [b!, a!];
  head.cruise = 2;
  behind.cruise = 7;
  let least = Infinity;
  wait(run, 8, () => (least = Math.min(least, head.u - head.shape.rear - behind.u - behind.shape.front)));
  expect(least).toBeGreaterThan(0.5);
  expect(behind.state.speed).toBeCloseTo(head.state.speed, 0);
});

describe('who the careful driver waits for', () => {
  /** Two on the track, put `ahead` metres past the middle of the junction, at these speeds. */
  function placed(...at: [ahead: number, speed: number][]): boolean {
    const run = scene([car('car', 30), car('car2', 6)]);
    wait(run, 0.1);
    const track = run.town.tracks.paths.main!;
    const middle = pathU(track, 'town-t1-through', 9);
    run.town.actors.forEach((actor, i) => {
      const [ahead, speed] = at[i]!;
      actor.sent = true;
      actor.u = middle + ahead;
      Object.assign(actor.state, pointOnPath(track, actor.u, -1.5, { x: 0, y: 0, z: 0, heading: 0 }), { speed });
    });
    return mayGo(run, waitLine(run.path, run.town.lines)!);
  }

  test('not a queue that is moving off', () => expect(placed([8, 1], [2, 0])).toBe(false));
  test('not one standing for the learner, with a queue behind', () => expect(placed([-12, 0], [-18, 0])).toBe(true));
});

test('with no sign, one from the right may not be told to yield', () => {
  const westward = level.passes[2]!.tracks!.main!;
  const eastward = [{ piece: 'town-t1-west', rev: true }, { piece: 'town-t1-through', rev: true }, { piece: 'town-t1-east' }];
  const reports = (track: typeof westward) => {
    const made: Level = structuredClone(level);
    const pass = made.passes[2]!;
    pass.tracks = { main: track };
    pass.variants = [{ id: 'one', weight: 1, actors: [car('scooter', 30, { order: 'yields', parkedAt: undefined })] }];
    pass.beats = [];
    const found: string[] = [];
    checkPass(made, roads, 2, (at, problem) => found.push(`${at}: ${problem}`));
    return found.filter((line) => line.includes('goes first'));
  };
  expect(reports(westward)).toHaveLength(1);
  expect(reports(eastward)).toEqual([]);
});

test('a restart forgets where the learner was seen from a track', () => {
  const run = scene([car('car', 30)]);
  const spec = run.town.actors[0]!.spec;
  const eye = { x: 0, y: 0, z: 0, heading: 0 };
  const at = (x: number, z: number) => ({
    u: 20, t: -1, front: 2, rear: 2, halfWidth: 0.8, stopped: true, eye, seenTo: 100, time: 1, reverseFor: 0,
    lookedBack: false, stoppedFor: 1, door: 'closed' as const, stop: doorOf(run.world.vehicle), middle: { x, z }, heading: 0,
    looks: run.world.looks,
  });
  const before = run.town.tracks.aheadOf(spec, at(0, 20)).u;
  // The same moment and place along the learner's road, another place in the world: a second attempt.
  run.restart();
  expect(run.town.tracks.aheadOf(spec, at(20, 0)).u).not.toBe(before);
});
