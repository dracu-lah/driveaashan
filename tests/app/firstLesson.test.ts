/** The first lessons played by a person who does only what is lit. */
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { createSession, type HudValues, type RewindCard } from '../../src/app/levelSession.ts';
import { freeLevel } from '../../src/app/free.ts';
import { stuck } from '../../src/app/stuck.ts';
import { createRecorder } from '../../src/sim/recorder.ts';
import type { DriveInput, Gearbox, Level, PlayerState } from '../../src/sim/types.ts';
import { input, loadLevel } from '../drive/scene.ts';

const warmup: Level = JSON.parse(readFileSync(new URL('../../content/levels/warmup.json', import.meta.url), 'utf8'));

function game(id: '1.1' | 'warmup', passId: string, gearbox: Gearbox = 'auto') {
  const found = loadLevel('1.1');
  const level = id === 'warmup' ? warmup : found.level;
  const pass = level.passes.find((p) => p.id === passId)!;
  let held: Partial<DriveInput> = {};
  const cards: RewindCard[] = [];
  const session = createSession({
    scenes: [{ level, pass: passId, variants: [pass.variants[0]!.id] }],
    roads: found.roads,
    gearbox: () => gearbox,
    recorder: createRecorder(),
    input: { read: () => input(held), reset: () => {}, release: () => {} },
    stage: { load: () => {}, draw: () => {} },
    screens: {
      hud: { update: () => {}, look: () => {}, reset: () => {} },
      showRewind: (card) => cards.push(card),
      showReplay: () => {},
      showPause: () => {},
      showStop: () => {},
      showResults: () => {},
      close: () => {},
    },
  });
  const step = (part: Partial<DriveInput>, seconds = 1 / 60) => {
    held = part;
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      session.step();
      held = { ...held, look: null, gear: null };
    }
    return { line: session.hud.hint?.key, lit: session.hud.glow };
  };
  return { session, cards, step };
}

/** Holds the pedal last lit and taps a lit look, as a slow reader would: a second late. */
function follow(play: ReturnType<typeof game>, seconds = 90) {
  let pedal: Partial<DriveInput> = {};
  let lit: HudValues['glow'] = null;
  let since = 0;
  const lines: string[] = [];
  // A car at rest is touched once to wake it.
  for (let i = 0; i < seconds * 60 && play.session.phase !== 'done'; i++) {
    const now = play.session.hud.glow;
    since = now === lit ? since + 1 : 0;
    lit = now;
    let tap: Partial<DriveInput> = {};
    if (since === 60 || i === 0) {
      if (now === 'accelerator') pedal = { throttle: 1 };
      if (now === 'brake') pedal = { brake: 1 };
      if (now === 'lookRight') tap = { look: 'rightShoulder' };
      if (now === 'lookLeft') tap = { look: 'leftShoulder' };
    }
    // The first touch of all is a look or Go, whichever the screen shows.
    if (i === 0) play.session.step();
    const { line } = play.step({ ...pedal, ...tap });
    if (line && lines.at(-1) !== line) lines.push(line);
  }
  return lines;
}

describe('the box', () => {
  for (const [id, pass] of [['warmup', 'warm'], ['1.1', 'first'], ['1.1', 'weave']] as const) {
    test(`${id} ${pass} is finished by doing what is lit, with no card`, () => {
      const play = game(id, pass);
      if (id === '1.1' && pass === 'weave') play.step({ throttle: 1 }, 1);
      follow(play);
      expect(play.cards.map((c) => c.next)).toEqual([]);
      expect(play.session.phase).toBe('done');
    });
  }

  test('a stop short of it is told, with Go lit, and earns no praise', () => {
    const play = game('warmup', 'warm');
    play.step({ throttle: 1 }, 6);
    const told = play.step({ brake: 1 }, 4);
    expect(told).toEqual({ line: 'drive.more_forward', lit: 'accelerator' });
    expect(play.session.phase).toBe('driving');
  });
});

describe('the first move off', () => {
  for (const [what, touch] of [['a tap on Go', { throttle: 1 }], ['a slide to steer', { steer: 1 }]] as const) {
    test(`${what} leaves Go asked for`, () => {
      const play = game('warmup', 'warm');
      play.step(touch, 0.2);
      expect(play.step({}, 3)).toEqual({ line: 'drive.press_to_go', lit: 'accelerator' });
    });
  }

  test('a tap on Go in a car with gears goes on to the clutch', () => {
    const play = game('warmup', 'warm', 'manual');
    play.step({ throttle: 1 }, 0.2);
    expect(play.step({}, 3)).toEqual({ line: 'gears.go_clutch', lit: 'clutch' });
  });
});

describe('1.1', () => {
  test('the look is lit before anything is touched, and Go waits for it', () => {
    const play = game('1.1', 'first');
    expect(play.step({}, 0.1)).toEqual({ line: 'level.1_1.look_first', lit: 'lookRight' });
    expect(play.step({ throttle: 1 }, 3)).toEqual({ line: 'level.1_1.look_first', lit: 'lookRight' });
    expect(play.session.run.world.player.speed).toBeLessThan(0.1);
    play.step({ look: 'rightShoulder' });
    play.step({ throttle: 1 }, 2);
    expect(play.session.run.world.player.speed).toBeGreaterThan(1);
  });

  test('a car left in second is put into first before moving off', () => {
    const play = game('1.1', 'first', 'manual');
    play.step({ look: 'rightShoulder' }, 1);
    play.step({ clutch: 1, gear: 1 }, 0.2);
    play.step({ clutch: 1, gear: 2 }, 0.2);
    expect(play.step({ clutch: 1 }, 1)).toEqual({ line: 'gears.go_first', lit: 'gearKnob' });
  });

  test('a stalled engine is said first, with the clutch lit', () => {
    const play = game('1.1', 'first', 'manual');
    play.step({ look: 'rightShoulder' }, 1);
    play.step({ clutch: 1, gear: 1 }, 0.2);
    expect(play.step({}, 3)).toEqual({ line: 'gears.stalled', lit: 'clutch' });
  });
});

test('a look with no side named lights left and right in turn, until both are made', () => {
  const found = loadLevel('town.5');
  const pass = found.level.passes.find((p) => p.id === 'A')!;
  let held: Partial<DriveInput> = {};
  const session = createSession({
    scenes: [{ level: found.level, pass: 'A', variants: [pass.variants[0]!.id] }],
    roads: found.roads,
    recorder: createRecorder(),
    input: { read: () => input(held), reset: () => {}, release: () => {} },
    stage: { load: () => {}, draw: () => {} },
    screens: {
      hud: { update: () => {}, look: () => {}, reset: () => {} },
      showRewind: () => {}, showReplay: () => {}, showPause: () => {}, showStop: () => {}, showResults: () => {}, close: () => {},
    },
  });
  const state = session as unknown as { step(): void; hud: HudValues };
  session.step();
  // What the beat asks for, without driving to it.
  session.run.world.events.length = 0;
  const lit = new Set<string | null>();
  session.run.world.events.push({ type: 'action', action: { glow: 'look' } } as never);
  const step = session.run.step;
  session.run.step = (drive) => {
    step.call(session.run, drive);
    if (!lit.size) session.run.world.events.push({ type: 'action', action: { glow: 'look' } } as never);
  };
  held = { brake: 1 };
  for (let i = 0; i < 90; i++) {
    state.step();
    lit.add(state.hud.glow);
  }
  expect([...lit].sort()).toEqual(['lookLeft', 'lookRight']);
  held = { brake: 1, look: 'rightShoulder' };
  state.step();
  held = { brake: 1 };
  state.step();
  expect(state.hud.glow).toBe('lookLeft');
});

test('the air filling is said, not the hand brake, and a dead engine before both', () => {
  const car = { speed: 0, stalled: false, handbrake: true, gear: 0, selector: 'D' } as PlayerState;
  expect(stuck(car, 'auto', 1, { airLow: true })?.line).toBe('gears.air_wait');
  expect(stuck({ ...car, stalled: true }, 'manual', 0, { airLow: true })).toEqual({ line: 'gears.stalled', glow: 'clutch' });
});

test('a free drive has no box to drive past', () => {
  const { level } = loadLevel('1.1');
  const free = freeLevel(level, { road: 'village', night: false, rain: false });
  expect(free.passes.filter((p) => p.stopIn || p.mustStop)).toEqual([]);
});

test('the weave says how to steer until the car rolls, then what to do with the cones', () => {
  const play = game('1.1', 'weave');
  expect(play.step({}, 0.1).line).toBe('drive.slide_to_steer');
  expect(play.step({ throttle: 1 }, 3).line).toBe('level.1_1.round_cones');
});
