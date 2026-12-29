/** How a part starts: what is lit under its first words, what waits by itself, and what a gear car is told. */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { GO_AT_ONCE, opening } from '../../src/app/level/guide.ts';
import { hold, load } from '../../src/app/level/scenes.ts';
import { createState } from '../../src/app/level/state.ts';
import { createSession } from '../../src/app/levelSession.ts';
import { createRecorder } from '../../src/sim/recorder.ts';
import type { DriveInput, Gearbox, Level } from '../../src/sim/types.ts';
import { input, loadLevel } from '../drive/scene.ts';

const warmup: Level = JSON.parse(readFileSync(new URL('../../content/levels/warmup.json', import.meta.url), 'utf8'));
const levelOf = (id: string) => (id === 'warmup' ? { level: warmup, roads: loadLevel('1.1').roads } : loadLevel(id));

function options(id: string, passId: string, gearbox: Gearbox, held: () => Partial<DriveInput>) {
  const { level, roads } = levelOf(id);
  const pass = level.passes.find((p) => p.id === passId)!;
  const scene = { level, pass: passId, variants: [pass.variants[0]!.id] };
  return {
    scenes: [scene, scene],
    roads,
    gearbox: () => gearbox,
    recorder: createRecorder(),
    input: { read: () => input(held()), reset: () => {}, release: () => {} },
    stage: { load: () => {}, draw: () => {} },
    screens: {
      hud: { update: () => {}, look: () => {}, reset: () => {} },
      showRewind: () => {}, showReplay: () => {}, showPause: () => {}, showStop: () => {}, showResults: () => {}, close: () => {},
    },
  };
}

function game(id: string, passId: string, gearbox: Gearbox = 'auto') {
  let held: Partial<DriveInput> = {};
  const session = createSession(options(id, passId, gearbox, () => held));
  const step = (part: Partial<DriveInput>, seconds = 1 / 60) => {
    held = part;
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      session.step();
      held = { ...held, look: null, gear: null, indicator: null };
    }
    return { line: session.hud.hint?.key, lit: session.hud.glow };
  };
  return { session, step };
}

test('no first words that ask to wait, look or choose come with Go lit', () => {
  const lit: string[] = [];
  for (const file of readdirSync(new URL('../../content/levels', import.meta.url))) {
    const id = file.replace('.json', '');
    if (/^(drill|clutch|busy)/.test(id)) continue;
    for (const pass of levelOf(id).level.passes) {
      const first = opening(pass.beats[0]);
      if (!first || GO_AT_ONCE.has(first)) continue;
      const s = createState(options(id, pass.id, 'auto', () => ({})) as never);
      // Loaded as a later part, which is the case that lit Go.
      load(s, 1);
      if (s.values.glow === 'accelerator') lit.push(`${id} ${pass.id}`);
    }
  }
  expect(lit).toEqual([]);
});

describe('waiting', () => {
  test('a part that says wait runs with nothing touched', () => {
    const { session, step } = game('1.1', 'go');
    expect(step({}, 4).line).toBe('level.1_1.same_order');
    expect(session.run.world.time).toBeGreaterThan(3);
  });

  test('a part that asks for an act waits for it', () => {
    const { session, step } = game('1.1', 'steps');
    step({}, 2);
    expect(session.run.world.stepCount).toBe(0);
  });

  test('Hold is a first touch, and is lit', () => {
    const { session, step } = game('lorry.3', 'A');
    expect(step({}, 0.1).lit).toBe('holdSpeed');
    step({ holdSpeed: true }, 1);
    expect(session.run.world.stepCount).toBeGreaterThan(0);
  });
});

describe('a gear car', () => {
  test('is held until every look and the signal are done, clutch creep and all', () => {
    const { session, step } = game('1.1', 'steps', 'manual');
    step({ look: 'insideMirror' }, 1);
    step({ clutch: 1, gear: 1 }, 0.5);
    step({ throttle: 1 }, 4);
    expect(session.run.world.player.speed).toBeLessThan(0.1);
    expect(session.run.world.player.stalled).toBe(false);
  });

  test('keeps the stop line while the brake is held, then asks for the clutch', () => {
    const { step } = game('warmup', 'warm', 'manual');
    step({ clutch: 1, gear: 1 }, 0.5);
    step({ clutch: 1, throttle: 1 }, 0.3);
    step({ clutch: 0.5, throttle: 1 }, 0.5);
    step({ throttle: 1 }, 5);
    expect(step({ brake: 1, clutch: 1 }, 3).line).toBe('drive.more_forward');
    expect(step({ brake: 1, clutch: 1 }, 4).line).toMatch(/^gears\.go_/);
  });

  test('keeps the box in the brake line of the first drive', () => {
    const { step } = game('warmup', 'warm', 'manual');
    step({ clutch: 1, gear: 1 }, 0.5);
    step({ clutch: 1, throttle: 1 }, 0.3);
    step({ clutch: 0.5, throttle: 1 }, 0.5);
    const seen = new Set<string>();
    for (let i = 0; i < 1200; i++) seen.add(step({ throttle: 1 }).line ?? '');
    expect(seen).toContain('drive.box_ahead');
    expect(seen).toContain('gears.brake_box');
  });

  test('gets no gear advice on its first lessons', () => {
    const { session, step } = game('1.1', 'weave', 'manual');
    step({ clutch: 1, gear: 1 }, 0.5);
    step({ clutch: 1, throttle: 1 }, 0.3);
    step({ clutch: 0.5, throttle: 1 }, 0.5);
    step({ throttle: 1 }, 6);
    expect(session.run.world.player.speed).toBeGreaterThan(15 / 3.6);
    expect(session.hud.advice).toBeNull();
  });

  test('that rolls back is warned, then taken back', () => {
    const { session, step } = game('auto.6', 'B', 'manual');
    const seen = new Set<string>();
    for (let i = 0; i < 600 && session.phase !== 'card'; i++) seen.add(step({ throttle: i < 2 ? 1 : 0 }).line ?? '');
    expect(seen).toContain('gears.rolling_back');
    expect(session.phase).toBe('card');
  });
});

test('"Mirrors miss things" stays, with Carry on, until it is read', () => {
  const { session, step } = game('1.1', 'blind');
  step({ look: 'rightMirror' }, 0.5);
  expect(step({ look: 'rightShoulder' }, 12).line).toBe('level.1_1.mirrors_miss');
  expect(session.hud.offer).toBe('carryOn');
  session.on({ type: 'offer', offer: 'carryOn' });
  expect(step({}, 0.1).line).toBe('level.1_1.gone');
  expect(session.hud.offer).toBeNull();
});

test('a tapped mirror goes out', () => {
  const { step } = game('lorry.5', 'C');
  step({ brake: 1 }, 0.5);
  step({ look: 'leftMirror' }, 0.1);
  expect(step({ look: 'rightMirror' }, 1).lit).toBeFalsy();
});

test('a car that has moved off drops its signal', () => {
  const { session, step } = game('1.1', 'keep');
  step({ indicator: 'right' }, 0.1);
  expect(session.hud.indicator).toBe('right');
  step({ throttle: 0.6 }, 8);
  expect(session.run.world.player.speed).toBeGreaterThan(1);
  expect(session.hud.indicator).toBe('off');
});

test('a mistake noted on one attempt is forgotten on the next', () => {
  const s = createState(options('1.1', 'alone', 'auto', () => ({})) as never);
  load(s, 0);
  s.noted.push('level.1_1.mirror_signal');
  s.run.restart();
  hold(s);
  expect(s.noted).toEqual([]);
});
