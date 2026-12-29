/** Round 6: a learner who does only what the line and the light say. */
import { describe, expect, test } from 'vitest';
import { createSession, type HudValues, type RewindCard } from '../../src/app/levelSession.ts';
import { createRecorder } from '../../src/sim/recorder.ts';
import type { DriveInput, Gearbox, VehicleId } from '../../src/sim/types.ts';
import { backOut } from '../drive/bus/yard.ts';
import { input, loadLevel } from '../drive/scene.ts';

function start(id: string, pass: string, gearbox: Gearbox = 'auto', vehicle: VehicleId = 'small') {
  const { level, roads } = loadLevel(id);
  let held: Partial<DriveInput> = {};
  let shown!: HudValues;
  const cards: RewindCard[] = [];
  const session = createSession({
    scenes: [{ level, pass, variants: [level.passes.find((p) => p.id === pass)!.variants[0]!.id] }],
    roads,
    vehicle,
    gearbox: () => gearbox,
    recorder: createRecorder(),
    input: { read: () => input(held), reset: () => {}, release: () => {} },
    stage: { load: () => {}, draw: () => {} },
    screens: {
      hud: { update: (values) => (shown = values), look: () => {}, reset: () => {} },
      showRewind: (card) => void cards.push(card),
      showReplay: () => {},
      showPause: () => {},
      showStop: () => {},
      showResults: () => {},
      close: () => {},
    },
  });
  const step = (part: Partial<DriveInput>, seconds: number) => {
    held = part;
    for (let i = 0; i < Math.max(1, seconds * 60); i++) {
      session.step();
      // A tap is one step long.
      held = { ...held, look: null, gear: null };
    }
    return { line: shown.hint?.key, lit: shown.glow };
  };
  session.refresh();
  return { step, session, cards };
}

const BAYS = [['lorry.6', 'A', 'lorry', 'lorry.back_in'], ['lorry.6', 'B', 'lorry', 'lorry.back_in'], ['lorry.8', 'D', 'lorry', 'lorry.back_in'], ['bus.7', 'A', 'bus', 'bus.back_in'], ['bus.7', 'B', 'bus', 'bus.back_in']] as const;

describe.each(BAYS)('backing into the bay, %s %s', (id, pass, vehicle, back) => {
  test('asks for R with R lit until it is chosen, then to back in', () => {
    const game = start(id, pass, 'auto', vehicle);
    expect(game.step({}, 1)).toEqual({ line: 'drive.choose_r', lit: 'gear' });
    expect(game.step({ brake: 1 }, 8)).toEqual({ line: 'drive.choose_r', lit: 'gear' });
    expect(game.step({ brake: 1, gear: 'R' }, 2).line).toBe(back);
  });

  test('driving on away from the bay is warned of, then rewinds', () => {
    const game = start(id, pass, 'auto', vehicle);
    const lines: (string | undefined)[] = [];
    for (let i = 0; i < 300 && !game.cards.length; i++) lines.push(game.step({ throttle: 0.5 }, 0.1).line);
    expect(lines).toContain('drive.bay_behind');
    expect(game.cards[0]).toMatchObject({ explain: 'drive.left_bay', next: 'next.left_bay' });
  });
});

test.each(BAYS)('%s %s is driven to its end, backing in and out', (id, pass, vehicle, back) => {
  const game = start(id, pass, 'auto', vehicle);
  const lines: string[] = [];
  backOut(id, pass, vehicle, undefined, (run) => {
    Object.defineProperties(run, {
      world: { get: () => game.session.run.world },
      progress: { get: () => game.session.run.progress },
    });
    run.step = (given) => {
      const { line } = game.step(given, 0);
      if (line && lines.at(-1) !== line) lines.push(line);
    };
  });
  game.step({ brake: 0.6, handbrake: true }, 8);
  expect(game.cards).toEqual([]);
  expect(game.session.run.world.phase).toBe('done');
  expect(lines.slice(0, 2)).toEqual(['drive.choose_r', back]);
  if (pass === 'A') expect(lines).toContain(back.replace('back_in', 'drive_out'));
  expect(lines).not.toContain('drive.bay_behind');
});

test('1.2: the inside mirror is lit first, then the brake', () => {
  const game = start('1.2', 'A');
  let at = game.step({ throttle: 0.3 }, 0.1);
  for (let i = 0; i < 100 && at.line !== 'hump.brake_before'; i++) at = game.step({ throttle: 0.3 }, 0.1);
  expect(at).toEqual({ line: 'hump.brake_before', lit: 'insideMirror' });
  expect(game.step({ look: 'insideMirror' }, 0.1)).toEqual({ line: 'hump.brake_before', lit: 'brake' });
});

test('auto.6 with gears: clutch, first, Go, the bite, then the hand brake', () => {
  const game = start('auto.6', 'B', 'manual', 'auto');
  const on = { handbrake: true };
  expect(game.step(on, 1)).toEqual({ line: 'gears.go_clutch', lit: 'clutch' });
  expect(game.step({ ...on, clutch: 1 }, 1)).toEqual({ line: 'gears.go_gear', lit: 'gearKnob' });
  game.step({ ...on, clutch: 1, gear: 1 }, 0.1);
  expect(game.step({ ...on, clutch: 1 }, 1)).toEqual({ line: 'gears.go_throttle', lit: 'accelerator' });
  expect(game.step({ ...on, clutch: 1, throttle: 1 }, 1)).toEqual({ line: 'gears.go_bite', lit: 'clutch' });
  expect(game.step({ ...on, clutch: 0.4, throttle: 1 }, 1)).toEqual({ line: 'gears.go_handbrake', lit: 'handbrake' });
  game.step({ clutch: 0.3, throttle: 1 }, 3);
  expect(game.session.run.world.player.speed).toBeGreaterThan(0.5);
  expect(game.cards).toEqual([]);
});

test('1.1: "wait for the scooter" turns into Go once it has gone by', () => {
  const { passes } = loadLevel('1.1').level;
  const waits = passes.find((p) => p.beats.some((b) => b.do.some((a) => 'hint' in a && a.hint === 'level.1_1.same_order')))!;
  const waiting = start('1.1', waits.id);
  expect(waiting.step({}, 0.5).line).toBe('level.1_1.same_order');
  expect(waiting.step({ look: 'insideMirror' }, 15)).toEqual({ line: 'drive.press_to_go', lit: 'accelerator' });
});

test('"press Hold" goes once Hold is on', () => {
  const game = start('lorry.3', 'A', 'auto', 'lorry');
  expect(game.step({}, 0.5)).toMatchObject({ line: 'lorry.choose_top', lit: 'holdSpeed' });
  expect(game.step({ holdSpeed: true }, 0.5).line).toBeUndefined();
});
