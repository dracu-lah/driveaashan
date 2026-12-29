import { describe, expect, test } from 'vitest';
import { judgeStars, type PassResult } from '../../src/sim/stars.ts';
import type { Gearbox, SceneConfig, SimEvent, VehicleId } from '../../src/sim/types.ts';
import type { Sim } from '../../src/sim/world.ts';
import {
  approach, back, careful13, forward, look, script, until, waitingAt, WIDE_LEFT, type Move,
} from './drivers/1.3.ts';
import { input, loadLevel, sim } from './scene.ts';
import { fast, play, type Driver } from './drivers.ts';

const { level } = loadLevel('1.3');
const scenes = level.passes.flatMap((p) => p.variants.map((v) => ({ pass: p.id, variant: v.id })));

function run13(pass: string, variant: string, driver: Driver, part: Partial<SceneConfig> = {}, levelId = '1.3', seconds = 300) {
  const run = sim({ levelId, pass, variant, pathHelp: 'off', ...part });
  const events: SimEvent[] = [];
  /** Lowest speed of each road user, so that one that backed away shows. */
  const backed = new Map<string, number>();
  play(run, driver, seconds, ({ world }) => {
    events.push(...world.events);
    for (const actor of world.actors) backed.set(actor.id, Math.min(backed.get(actor.id) ?? 0, actor.speed));
  });
  return { run, events, backed };
}

const drive = (pass: string, variant: string, vehicle: VehicleId = 'small', gearbox: Gearbox = 'auto') =>
  run13(pass, variant, careful13(pass, variant), { vehicle, gearbox });

const summary = ({ run, events }: { run: Sim; events: SimEvent[] }) => ({
  phase: run.world.phase,
  u: Math.round(run.progress.u),
  mistakes: run.world.mistakes.map((m) => `${m.rule}:${m.result}:${m.text}`),
  contacts: events.filter((e) => e.type === 'contact').length,
});

describe.each(['small', 'larger'] as const)('%s car', (vehicle) => {
  describe.each(['auto', 'manual'] as const)('%s', (gearbox) => {
    test.each(scenes)('a careful driver finishes $pass $variant', ({ pass, variant }) => {
      expect(summary(drive(pass, variant, vehicle, gearbox))).toMatchObject({ phase: 'done', mistakes: [], contacts: 0 });
    });
  });
});

describe('beat 4', () => {
  test('the scooter backs away for a reversing driver', () => {
    expect(drive('E', 'car-scooter').backed.get('scooter')).toBeLessThan(0);
  });

  test('a scooter that stops halfway stops again, then backs on', () => {
    const run = sim({ levelId: '1.3', pass: 'E', variant: 'scooter-stops', pathHelp: 'off' });
    const driver = careful13('E', 'scooter-stops');
    let speeds = '';
    play(run, driver, 300, ({ world }) => (speeds += world.actors[1].speed < 0 ? 'b' : '.'));
    expect(speeds).toMatch(/b\.{100,}b/);
  });

  test('a rider who sounds the horn once changes nothing', () => {
    const { run, events } = drive('E', 'scooter-horn');
    expect(events.filter((e) => e.type === 'hornReply')).toHaveLength(1);
    expect(run.world.phase).toBe('done');
  });

  test('holding Go towards the lorry does not finish C', () => {
    const { run } = run13('C', 'tractor', (r) => ({ ...fast(r), horn: false }), {}, '1.3', 40);
    expect(run.world.phase).not.toBe('done');
  });

  test('waiting early in C is correct and costs no star', () => {
    const early = [forward(318), forward(326, 8, WIDE_LEFT), ...wait(30), forward(430)];
    const { run } = run13('D', 'car', script(early));
    expect(run.world.phase).toBe('done');
    expect(run.world.mistakes).toEqual([]);
    const results: PassResult[] = [run, drive('E', 'car-scooter').run, ...['A', 'B', 'C'].map((p) => drive(p, level.passes.find((x) => x.id === p)!.variants[0].id).run)]
      .map(({ world }) => ({
        pass: world.config.pass, finished: world.phase === 'done', rewinds: world.rewinds, assisted: false, habits: world.habits,
      }));
    expect(judgeStars(level, results)).toBe(3);
    // Five drives, on a computer that may be busy.
  }, 180_000);
});

/** Stands for `seconds`. */
function wait(seconds: number): Move[] {
  let from = -1;
  return [until(({ world }) => (from < 0 ? ((from = world.time), false) : world.time - from >= seconds))];
}

describe('waiting 60 s', () => {
  test.each([
    ['A', 'auto', 40],
    ['A', 'auto', 67],
    ['B', 'empty', 88],
    ['C', 'tractor', 100],
    ['C', 'tractor', 67],
    ['D', 'car', 300],
    ['D', 'car', 342],
    ['D', 'van', 344],
    ['E', 'car-scooter', 339],
    ['E', 'scooter-stops', 342],
    ['E', 'scooter-horn', 327],
  ])('in pass %s %s at %i m blocks nothing', (pass, variant, u) => {
    const { run } = run13(pass, variant, waitingAt(u, 60, careful13(pass, variant)), {}, '1.3', 400);
    expect(summary({ run, events: [] })).toMatchObject({ phase: 'done', mistakes: [] });
  }, 90_000);
});

const rewound = (run: Sim) => run.world.mistakes.filter((m) => m.result === 'rewind').map((m) => m.text);

describe('mistake rows', () => {
  test('driving past the last wide place with someone in view is noted', () => {
    const { run } = run13('A', 'auto', script([forward(95)]));
    expect(run.world.mistakes).toContainEqual(expect.objectContaining({ rule: 'droveIntoNarrow', result: 'note' }));
  });

  test.each([
    ['the wall', 1.9],
    ['the drain', -2.8],
  ])('%s rewinds', (_, t) => {
    const { run } = run13('D', 'nothing', script([{ ...forward(330), t }]));
    expect(rewound(run)).toEqual(['road.no_room']);
  });

  test('a touch in the first reverse only stops the car', () => {
    const { run, events } = run13('B', 'empty', script([forward(105, 8, 1.9)]), {}, '1.3', 60);
    expect(events.some((e) => e.type === 'contact')).toBe(true);
    expect(rewound(run)).toEqual([]);
    expect(run.world.phase).toBe('driving');
  });

  test('reversing without a look rewinds with someone behind', () => {
    const { run } = run13('E', 'car-scooter', script([...approach(8), back(324)]));
    expect(rewound(run)).toEqual(['road.someone_behind']);
  });

  test('reversing without a look, on an empty road, is noted', () => {
    const { run } = run13('B', 'empty', script([forward(88.5, 10), until(() => true), back(75), forward(105)]));
    expect(run.world.mistakes.map((m) => [m.rule, m.result])).toContainEqual(['reversedWithoutLook', 'note']);
  });

  test('a fast reverse is noted', () => {
    const { run } = run13('B', 'empty', script([forward(88.5, 10), until(() => true), look(), back(75, 10), forward(105)]));
    expect(run.world.mistakes.map((m) => m.rule)).toContain('reverseSpeed');
  });

  test('a long horn at the tractor is noted', () => {
    const horn: Move = { drive: () => ({ brake: 0.7, horn: true }), done: () => false };
    const { run } = run13('C', 'tractor', script([...wait(3), horn]), {}, '1.3', 8);
    expect(run.world.mistakes.map((m) => m.rule)).toContain('hornToPush');
  });

  const fastScenes = scenes.filter((s) => s.pass === 'D' || s.pass === 'E');
  test.each(fastScenes)('a fast driver is rewound in $pass $variant', ({ pass, variant }) => {
    const { run } = run13(pass, variant, fast, { pathHelp: 'full' });
    expect(run.world.mistakes.at(-1)).toMatchObject({ rule: 'tooFast', result: 'rewind' });
  });
});

describe('practice: their side', () => {
  test('stopping short of B and passing is clean', () => {
    const { run } = run13(
      'P',
      'car',
      script([forward(182), forward(245)]),
      {},
      '1.3-practice',
    );
    expect(summary({ run, events: [] })).toMatchObject({ phase: 'done', mistakes: [] });
  });

  test('standing in their place is noted', () => {
    const { run } = run13('P', 'car', script([forward(200), ...wait(10)]), {}, '1.3-practice', 80);
    expect(run.world.mistakes.map((m) => m.rule)).toContain('blockedPlace');
  });
});

/** What this level must do beyond the rules above. */
describe('sight, followers, endings and reversing', () => {
  test('path help full holds the line while reversing', () => {
    const reverse = [forward(88.5, 10), until(() => true), look(), back(75, 4, -1.3), forward(105)];
    const { run } = run13('B', 'empty', script(reverse), { pathHelp: 'full' });
    expect(run.world.mistakes).toEqual([]);
  });

  test('a car stops for a driver in the narrow part: two cars do not fit', () => {
    const { run } = run13('D', 'car', script([...approach(), ...wait(30)]), {}, '1.3', 60);
    const { x, z, heading } = run.world.player;
    const car = run.world.actors[0];
    const ahead = (car.x - x) * Math.sin(heading) - (car.z - z) * Math.cos(heading);
    expect(ahead).toBeGreaterThan(0);
  });

  test('the scooter follows the player 6 m behind', () => {
    const { run } = run13('E', 'car-scooter', script([forward(370)]), {}, '1.3', 12);
    const scooter = run.world.actors[1];
    expect(Math.hypot(scooter.x - run.world.player.x, scooter.z - run.world.player.z)).toBeLessThan(12);
  });

  test('a driver who waits early in C sees the car come through', () => {
    const { events } = run13('D', 'car', script([forward(318), forward(326, 8, WIDE_LEFT), ...wait(60)]), {}, '1.3', 90);
    expect(events.some((e) => e.type === 'seen')).toBe(true);
  });

  test('the first reverse cannot be skipped', () => {
    const { run } = run13('B', 'empty', script([forward(105)]));
    expect(run.world.phase).not.toBe('done');
  });
});

describe('going back too far', () => {
  test.each([
    ['B', 'empty'],
    ['D', 'nothing'],
  ])('pass %s is stopped past the wide place, at walking pace', (pass, variant) => {
    let fastest = 0;
    const backwards: Driver = ({ world }) => {
      fastest = Math.max(fastest, -world.player.speed);
      if (world.player.speed > 0.1) return input({ brake: 1 });
      return input({ throttle: 1, gear: world.player.selector === 'R' ? null : 'R' });
    };
    const { run } = run13(pass, variant, backwards, { pathHelp: 'full' }, '1.3', 120);
    expect(run.world.phase).toBe('rewind');
    expect(run.world.mistakes.map((m) => m.text)).toContain('road.too_far');
    expect(fastest).toBeLessThanOrEqual(8 / 3.6 + 0.1);
  });
});
