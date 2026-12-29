/** Level 1.1: its shape, the hidden hen, each mistake, the stars, sight and endings. */
import { describe, expect, test } from 'vitest';
import { judgeStars, type PassResult } from '../../src/sim/stars.ts';
import type { DriveInput } from '../../src/sim/types.ts';
import type { Sim } from '../../src/sim/world.ts';
import { play, type Driver } from './drivers.ts';
import { careful11, drive11, hands, LANE, MOVE_OFF, scripted } from './drivers/1.1.ts';
import { input, loadLevel, sim } from './scene.ts';

const { level } = loadLevel('1.1');
const passes = level.passes.map((p) => p.id);

type Script = (h: ReturnType<typeof hands>, run: Sim) => Generator<DriveInput>;

/** Drives `script`, then stands on the brake. */
const by =
  (script: Script, t?: (u: number) => number) =>
  (run: Sim): Driver => {
    const h = hands(run, t ?? LANE[run.world.config.pass]);
    return scripted(script(h, run), () => h.drive(0));
  };

const texts = ({ world }: Sim) => world.mistakes.map((m) => m.text);

test('every pass has its own fairness files', () => {
  expect(passes).toEqual(['first', 'weave', 'steps', 'go', 'keep', 'blind', 'alone']);
});

test('a careful run of every pass earns three stars', () => {
  const results: PassResult[] = level.passes.map((p) => {
    const { run } = drive11(p.id, p.variants[0].id);
    return { pass: p.id, finished: run.world.phase === 'done', rewinds: run.world.rewinds, assisted: false, habits: run.world.habits };
  });
  expect(judgeStars(level, results)).toBe(3);
});

describe('the first minute', () => {
  const start = () => sim({ levelId: '1.1', pass: 'first', variant: 'hen' });
  const hints = (run: Sim) => run.world.events.flatMap((e) => (e.type === 'hint' ? [e.text] : []));

  test('it waits for as long as nothing is touched', () => {
    const run = start();
    const said: string[] = [];
    play(run, () => input(), 120, (now) => said.push(...hints(now)));
    expect(said).toEqual(['level.1_1.look_first']);
    expect(run.world.player.speed).toBe(0);
    expect(run.world.phase).toBe('driving');
  });

  test.each(['small', 'larger'] as const)('the hen is unseen from the stop box and steps clear of the %s car', (vehicle) => {
    const run = sim({ levelId: '1.1', pass: 'first', variant: 'hen', vehicle, pathHelp: 'off' });
    const h = hands(run, LANE.first);
    let revealed = false;
    let seenBefore = false;
    let seenAfter = false;
    play(run, scripted(h.stopAt(75), () => h.drive(0)), 30, ({ world }) => {
      revealed ||= world.events.some((e) => e.type === 'hint' && e.text === 'level.1_1.hen');
      if (revealed) seenAfter ||= world.actors[0].visible;
      else seenBefore ||= world.actors[0].visible;
    });
    expect({ seenBefore, revealed, seenAfter }).toEqual({ seenBefore: false, revealed: true, seenAfter: true });
    const contacts: string[] = [];
    play(run, () => h.drive(30), 30, ({ world }) =>
      contacts.push(...world.events.flatMap((e) => (e.type === 'contact' ? [e.with] : []))),
    );
    expect(contacts).toEqual([]);
    expect(run.world.phase).toBe('done');
  });

  test('a player who never steers gets through both drives', () => {
    for (const [pass, brakeAt] of [['first', 68], ['weave', 123]] as const) {
      const run = sim({ levelId: '1.1', pass, variant: pass === 'first' ? 'hen' : 'cones' });
      let stood = 0;
      const drive = () => {
        const { player } = run.world;
        stood += player.speed < 0.05 && run.progress.u > brakeAt ? 1 : 0;
        // Brakes once at the box, stands, and goes on.
        return run.progress.u < brakeAt || stood > 120 ? input({ throttle: 0.3 }) : input({ brake: 0.4 });
      };
      play(run, drive, 90);
      expect(run.world.mistakes.map((m) => m.text)).toEqual([]);
      expect(run.world.phase).toBe('done');
    }
  });

  test.each(['first', 'weave'])('holding Go past the box of %s starts the part again', (pass) => {
    const run = sim({ levelId: '1.1', pass, variant: pass === 'first' ? 'hen' : 'cones' });
    play(run, () => input({ throttle: 1 }), 60);
    expect(run.world.phase).toBe('rewind');
    expect(texts(run)).toContain('stop.past_box');
  });
});

test('the first move-off asks for one control at a time and waits at each', () => {
  const run = sim({ levelId: '1.1', pass: 'steps', variant: 'empty' });
  const steps: Partial<DriveInput>[] = [
    {},
    { look: 'insideMirror' },
    { look: 'rightMirror' },
    { indicator: 'right' },
    { look: 'rightShoulder' },
  ];
  const said = steps.map((step) => {
    const heard: string[] = [];
    let sent = false;
    play(
      run,
      () => {
        const out = input({ handbrake: true, ...(sent ? {} : step) });
        sent = true;
        return out;
      },
      40,
      ({ world }) => heard.push(...world.events.flatMap((e) => (e.type === 'hint' ? [e.text] : []))),
    );
    return heard;
  });
  expect(said).toEqual(
    ['inside_mirror', 'right_mirror', 'signal', 'shoulder', 'release_go'].map((key) => [`level.1_1.${key}`]),
  );
  expect(run.world.phase).toBe('driving');
  expect(run.world.player.speed).toBe(0);
});

describe('mistakes', () => {
  test('moving off as the scooter arrives is rewound to the start', () => {
    const { run } = drive11('go', 'scooter', by(function* (h, run) {
      yield* h.look(MOVE_OFF);
      while (run.world.actors[0].s < run.world.player.s - 6) yield h.drive(0);
      yield* h.onTo(1000);
    }));
    expect(run.world.phase).toBe('rewind');
    expect(texts(run)).toContain('level.1_1.was_here');
    run.restart();
    expect(run.progress.u).toBeCloseTo(30, 0);
    expect(run.world.player.speed).toBe(0);
  });

  test('moving off in the same-order part with no look is rewound', () => {
    const { run } = drive11('go', 'scooter', by(function* (h) {
      yield* h.wait(8);
      yield* h.onTo(1000);
    }));
    expect(run.world.phase).toBe('rewind');
    expect(texts(run)).toContain('level.1_1.no_look');
  });

  test('moving into the scooter beside the car brings a card', () => {
    const { run } = drive11('blind', 'scooter', by(function* (h) {
      yield* h.look(['rightMirror', 'rightShoulder'], { handbrake: true });
      yield* h.onTo(1000);
    }, () => 0.2));
    expect(run.world.phase).toBe('rewind');
    expect(texts(run)).toContain('level.1_1.was_here');
  });

  test('pulling out in front of someone, unprompted, is rewound', () => {
    const { run } = drive11('alone', 'scooter', by(function* (h, run) {
      yield* h.look(['insideMirror', 'rightShoulder']);
      while (run.world.actors[0].s < run.world.player.s - 4) yield h.drive(0);
      yield* h.onTo(1000);
    }));
    expect(run.world.phase).toBe('rewind');
    expect(texts(run)).toContain('level.1_1.was_coming');
  });

  test('moving with no look is rewound, also when nobody comes', () => {
    const { run } = drive11('alone', 'nobody', by(function* (h) {
      yield* h.onTo(1000);
    }));
    expect(run.world.phase).toBe('rewind');
    expect(texts(run)).toContain('level.1_1.no_look');
  });

  test('a missed shoulder look is noted and costs no star', () => {
    const { run } = drive11('alone', 'nobody', by(function* (h) {
      yield* h.look(['insideMirror', 'rightMirror']);
      yield h.drive(0, { indicator: 'right' });
      yield* h.stopAt(160);
      yield* h.wait(1);
      yield* h.onTo(1000, 8);
    }));
    expect(texts(run)).toEqual(['level.1_1.shoulder_too']);
    expect(run.world.mistakes[0].result).toBe('note');
    expect(run.world.habits).toEqual([true, true, true, true]);
    expect(run.world.phase).toBe('done');
  });

  test('a signal before any mirror is noted and loses that habit', () => {
    const { run } = drive11('alone', 'nobody', by(function* (h) {
      yield h.drive(0, { indicator: 'right' });
      yield* h.wait(1);
      yield* h.look(MOVE_OFF);
      yield* h.onTo(30);
    }));
    expect(texts(run)).toContain('level.1_1.mirror_signal');
    expect(run.world.habits[0]).toBe(false);
  });

  test('driving into the van is rewound, and restarts parked', () => {
    const { run, contacts } = drive11('alone', 'nobody', by(function* (h) {
      yield* h.look(MOVE_OFF);
      yield* h.onTo(1000, 10);
    }, () => -1.6));
    expect(contacts[0]).toMatchObject({ with: expect.stringMatching(/^van/) });
    expect(texts(run)).toContain('level.1_1.left_side');
    run.restart();
    expect(run.progress.u).toBeCloseTo(5, 0);
  });

  test('stopping short of the last box is noted', () => {
    const { run } = drive11('alone', 'nobody', by(function* (h) {
      yield* h.look(MOVE_OFF);
      yield h.drive(0, { indicator: 'right' });
      yield* h.stopAt(152, 16);
      yield* h.wait(1);
    }));
    expect(texts(run)).toEqual(['level.1_1.brake_sooner']);
  });

  test('wandering right while the auto comes is only noted', () => {
    const { run } = drive11('keep', 'auto', by(function* (h) {
      yield* h.onTo(125);
    }, () => 0.2));
    expect(texts(run)).toEqual(['road.keep_left']);
    expect(run.world.rewinds).toBe(0);
  });
});

describe('beyond the mistake rows', () => {
  test('the scooter beside the rear is unseen until the shoulder look', () => {
    const run = sim({ levelId: '1.1', pass: 'blind', variant: 'scooter' });
    run.step(input({ brake: 0.6 }));
    expect(run.world.actors[0].visible).toBe(false);
    run.step(input({ brake: 0.6, look: 'rightMirror' }));
    expect(run.world.actors[0].visible).toBe(false);
    run.step(input({ brake: 0.6, look: 'rightShoulder' }));
    expect(run.world.actors[0].visible).toBe(true);
  });

  test('the first drive levels off at 20 km/h', () => {
    const run = sim({ levelId: '1.1', pass: 'first', variant: 'hen' });
    let fastest = 0;
    play(run, () => input({ throttle: 1 }), 30, ({ world }) => (fastest = Math.max(fastest, world.player.speed)));
    expect(fastest * 3.6).toBeLessThanOrEqual(20.5);
  });

  test('a stop past the first box is not called a nice stop', () => {
    const { hints } = drive11('first', 'hen', by(function* (h) {
      yield* h.stopAt(83);
      yield* h.wait(3);
    }));
    expect(hints).not.toContain('drive.nice_stop');
  });

  test('coasting toward the second box brings the brake hint back', () => {
    const { hints } = drive11('weave', 'cones', by(function* (h) {
      yield* h.onTo(1000);
    }));
    expect(hints).toContain('drive.now_brake');
  });

  test('stopping in the last box ends the pass', () => {
    const { run } = drive11('alone', 'nobody', by(function* (h) {
      yield* h.look(MOVE_OFF);
      yield* h.stopAt(160);
    }));
    expect(run.world.phase).toBe('done');
  });

  test('driving past the last box without stopping is noted', () => {
    const { run } = drive11('alone', 'nobody', by(function* (h) {
      yield* h.look(MOVE_OFF);
      yield* h.onTo(1000);
    }));
    expect(texts(run)).toContain('level.1_1.brake_sooner');
  });

  test('a rider the player catches up with keeps to its side', () => {
    const slow = structuredClone(level);
    slow.passes[6].variants[1].actors[0].speedKmh = 12;
    const run = sim({ levelId: '1.1', pass: 'alone', variant: 'cycle', pathHelp: 'off' }, slow);
    const h = hands(run, LANE.alone);
    // Behind a rider this slow, the box is some 45 s away.
    play(run, careful11(run), 60);
    expect(run.world.rewinds).toBe(0);
    expect(h.front()).toBeGreaterThan(150);
  });
});
