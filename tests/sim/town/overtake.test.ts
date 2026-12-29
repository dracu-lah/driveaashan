/** Overtaking and lanes: a slow cart on the straight of `town-v-straight`. */
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { createRuleState, stepRule } from '../../../src/sim/rules/index.ts';
import type { ActorSpec, Level, ParamRule, Road, VehicleId } from '../../../src/sim/types.ts';
import { ACTOR_SHAPES } from '../../../src/sim/traffic.ts';
import { frontReach } from '../../../src/sim/vehicle/shape.ts';
import { createSim, DT, type Sim } from '../../../src/sim/world.ts';
import { LevelSchema } from '../../../tools/content/schema.ts';
import * as v from 'valibot';
import { config, input, loadLevel } from '../../drive/scene.ts';
import { context } from '../rules/context.ts';

const piece = 'town-v-straight';
const road = JSON.parse(readFileSync(new URL(`../../../roads/${piece}.json`, import.meta.url), 'utf8')) as Road;
// A little left of the usual line, so that the widest car here has its wheels wholly left of centre.
const LANE = -1;
const CART_T = -1.5;
const PASS_T = 1.2;
const START = 130;
const PULL_OUT = 160;
const END = 250;

interface Scene {
  vehicle?: VehicleId;
  /** Where the oncoming car stands until it starts, as the learner reaches `sent`. */
  oncoming?: { s: number; sent: number };
  follower?: boolean;
  mayOvertake?: boolean;
  rules?: ParamRule[];
}

const cart: ActorSpec = { id: 'cart', type: 'cycle', look: 'pushcart', heading: 'same', t: CART_T, speedKmh: 5, parkedAt: { piece, s: 143 }, after: 'walkOn' };

function scene({ vehicle = 'small', oncoming, follower, mayOvertake = true, rules = [] }: Scene = {}): Sim {
  const level = structuredClone(loadLevel('town.1').level) as Level;
  const pose = { piece, s: START, t: LANE, kmh: 5 };
  const actors: ActorSpec[] = follower
    ? [{ id: 'behind', type: 'car', heading: 'same', t: LANE, speedKmh: 30, parkedAt: { piece, s: START - 20 }, after: 'walkOn' }]
    : [cart];
  const beats = [{ when: { at: { piece, s: START } }, do: [{ send: actors[0]!.id, go: 'walkOn' as const }] }];
  if (oncoming) {
    actors.push({ id: 'car', type: 'car', heading: 'oncoming', t: -1.5, speedKmh: 30, parkedAt: { piece, s: oncoming.s }, after: 'walkOn' });
    beats.push({ when: { at: { piece, s: oncoming.sent } }, do: [{ send: 'car', go: 'walkOn' }] });
  }
  Object.assign(level, {
    roads: [piece],
    boxes: [],
    blockers: [],
    vehicles: [vehicle],
    rules: [
      { type: 'contact', then: 'rewind', text: 'contact.generic' },
      { type: 'offRoad', by: 0.2, then: 'rewind', text: 'town.kerb' },
      { type: 'passedIntoOncoming', then: 'rewind', text: 'oncoming' },
      { type: 'rightHalf', then: 'rewind', text: 'keepLeft' },
      ...rules,
    ],
    stars: { safe: { passes: ['A'], rewinds: 0 }, careful: [{ type: 'keptLeft', share: 0.95 }] },
  });
  level.passes = [
    {
      ...level.passes[0]!,
      path: [{ piece }],
      start: pose,
      restart: pose,
      beats,
      variants: [{ id: 'nothing', weight: 1, actors }],
      end: { piece, s: END },
      // town.1's own junction is not on this road.
      tracks: undefined,
      lines: undefined,
      ...(mayOvertake ? { mayOvertake: { piece, from: 125, to: 320 } } : {}),
    },
  ];
  expect(() => v.parse(LevelSchema, level)).not.toThrow();
  return createSim(config({ levelId: 'town.1', pass: 'A', vehicle }), level, { [piece]: road });
}

/** Metres ahead of the learner, the way it is heading. */
const metresAhead = ({ world }: Sim, at: { x: number; z: number }): number =>
  (at.x - world.player.x) * Math.sin(world.player.heading) - (at.z - world.player.z) * Math.cos(world.player.heading);

/** `pass` pulls out at `PULL_OUT`; `follow` stays behind the cart; `race` speeds up when passed. */
function drive(run: Sim, way: 'pass' | 'follow' | 'race' | 'hold'): { gap: number } {
  let line = LANE;
  let gap = Infinity;
  const { world } = run;
  for (let i = 0; i < 90 / DT && world.phase === 'driving'; i++) {
    const { player, actors } = world;
    const u = run.progress.u;
    const front = frontReach(world.vehicle);
    const rear = world.vehicle.rearOverhang;
    const along = (at: { x: number; z: number }) => metresAhead(run, at);
    const other = actors.find((a) => a.id === 'cart');
    const car = actors.find((a) => a.id === 'car');
    let want = 15 / 3.6;
    let to = LANE;
    if (other) {
      const ahead = along(other);
      const room = ahead - front - ACTOR_SHAPES.cycle.rear;
      const past = -ahead > rear + ACTOR_SHAPES.cycle.front + 6;
      want = Math.max(0, other.speed + (room - 7) * 0.5);
      if (way === 'pass' && u >= PULL_OUT) {
        want = 35 / 3.6;
        if (!past) to = PASS_T;
      }
    } else if (way === 'race' && along(actors[0]!) > -8) want = 30 / 3.6;
    if (car?.speed && line > 0) gap = Math.min(gap, along(car) - front - ACTOR_SHAPES.car.front);
    const steer = Math.max(-1, Math.min(1, (to - line) / (1.2 * DT)));
    line += steer * 1.2 * DT;
    const fast = player.speed > want;
    run.step(input({ steer, throttle: fast ? 0 : Math.min(1, (want - player.speed) * 0.8), brake: fast ? Math.min(1, (player.speed - want) * 0.3) : 0 }));
  }
  return { gap };
}

const broken = (run: Sim): string[] => run.world.mistakes.map((m) => `${m.rule}:${m.result}`);

describe('the safe pass', () => {
  // The car starts 100 m ahead just as the learner pulls out: the worst the eye can be asked to allow for.
  test.each(['small', 'larger', 'scooter', 'motorcycle', 'auto'])('has room for the %s', (vehicle) => {
    const run = scene({ vehicle, oncoming: { s: PULL_OUT + 103, sent: PULL_OUT } });
    const { gap } = drive(run, 'pass');
    expect(broken(run)).toEqual([]);
    expect(run.world.phase).toBe('done');
    expect(gap).toBeGreaterThan(5);
    expect(run.world.habits).toEqual([true]);
  });

  test('pulling out in front of a car in view is caught', () => {
    const run = scene({ oncoming: { s: PULL_OUT + 45, sent: PULL_OUT - 4 } });
    drive(run, 'pass');
    expect(run.world.mistakes[0]).toMatchObject({ rule: 'passedIntoOncoming', result: 'rewind' });
  });

  test('without `mayOvertake` it is "keep left"', () => {
    const run = scene({ mayOvertake: false });
    drive(run, 'pass');
    expect(broken(run)).toContain('rightHalf:note');
  });
});

test('staying behind to the end is a clean drive', () => {
  const zone: ParamRule = { type: 'overtookWrong', piece, from: START, to: END, then: 'rewind', text: 'solid' };
  const run = scene({ rules: [zone] });
  drive(run, 'follow');
  expect(run.world.phase).toBe('done');
  expect(broken(run)).toEqual([]);
  expect(run.world.rewinds).toBe(0);
  expect(run.world.habits).toEqual([true]);
});

test('passing over a solid line is caught', () => {
  const zone: ParamRule = { type: 'overtookWrong', piece, from: START, to: END, then: 'rewind', text: 'solid' };
  const run = scene({ rules: [zone] });
  drive(run, 'pass');
  expect(broken(run)).toEqual(['overtookWrong:rewind']);
});

test.each([
  ['race', ['spedUpWhilePassed:note']],
  ['hold', []],
] as const)('being overtaken, %s', (way, expected) => {
  const run = scene({ follower: true, rules: [{ type: 'spedUpWhilePassed', then: 'note', text: 'faster' }] });
  drive(run, way);
  expect(broken(run)).toEqual(expected);
});

describe('lanes', () => {
  const band: ParamRule = { type: 'outOfLane', band: [-1, 0], then: 'note', text: 'lane' };
  test.each([
    [-0.5, false],
    [0.4, true],
    [-1.4, true],
  ])('at %s m from the centre', (t, out) => {
    expect(!!stepRule(band, createRuleState(), context({ t }))).toBe(out);
  });

  const signal: ParamRule = { type: 'turnSignal', turn: 'right', piece, then: 'note', text: 'signal' };
  test.each([
    ['right', false],
    ['left', true],
    ['off', true],
  ] as const)('into the box with the indicator %s', (indicator, missed) => {
    const at = context({ prevU: 9.9, u: 10.1, front: 0, player: { indicator } as ReturnType<typeof context>['player'] });
    expect(!!stepRule(signal, createRuleState(), at, { from: 10, to: 10 })).toBe(missed);
  });
});
