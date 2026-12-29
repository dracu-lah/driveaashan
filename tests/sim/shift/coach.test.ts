import { describe, expect, test } from 'vitest';
import type { GearControl, PlayerState, ShiftKind, ShiftScript } from '../../../src/sim/types.ts';
import { CAR_CONTROL } from '../../../src/sim/vehicle/index.ts';
import { coachPose, createCoachPose } from '../../../src/sim/vehicle/coach.ts';
import { createShift, scriptSeconds } from '../../../src/sim/vehicle/shift.ts';

/** A player `seconds` into a change. */
function into(control: GearControl, kind: ShiftKind, from: number, to: number, seconds: number, throttle = 0.6, brake = 0) {
  const t = seconds / scriptSeconds(control.scripts[kind]!);
  return { shift: { ...createShift(), kind, from, to, t }, gear: from, throttle, brake } satisfies Partial<PlayerState>;
}

const change = CAR_CONTROL.scripts.up!;
const scripts: GearControl['scripts'] = { up: change, down: change };

describe('car', () => {
  test.each([
    [0.2, 'leftFoot', 'gears.clutchIn'],
    [0.6, 'leftHand', 'gears.gear'],
    [1.1, 'leftFoot', 'gears.halfClutch'],
    [1.5, 'rightFoot', 'gears.accelerator'],
  ] as const)('%f s in lights the %s', (seconds, lit, text) => {
    const pose = coachPose(into(CAR_CONTROL, 'up', 1, 2, seconds), CAR_CONTROL);
    const limbs = ['leftFoot', 'rightFoot', 'leftHand', 'rightHand'] as const;
    expect(limbs.filter((name) => pose[name].lit)).toEqual([lit]);
    expect(pose.text).toBe(text);
  });

  test('the hand leaves the wheel and the lever goes through neutral', () => {
    const pose = coachPose(into(CAR_CONTROL, 'up', 1, 2, 0.65), CAR_CONTROL);
    expect(pose.leftHand.on).toBe('gear');
    expect(pose.lever).toMatchObject({ column: 0, row: expect.closeTo(1) });
    expect(pose.leftFoot.press).toBe(1);
    expect(pose.rightFoot).toMatchObject({ on: 'accelerator', press: 0 });
    const across = coachPose(into(CAR_CONTROL, 'up', 2, 3, 0.65), CAR_CONTROL).lever;
    expect(across).toMatchObject({ column: expect.closeTo(0.5), row: 1 });
  });

  test('between changes the right foot does what the player does', () => {
    const out = createCoachPose();
    const player = { shift: createShift(), gear: 3, throttle: 0.4, brake: 0 };
    expect(coachPose(player, CAR_CONTROL, out)).toBe(out);
    expect(out).toMatchObject({ part: null, text: null, lever: { column: 1, row: 0 } });
    expect(out.rightFoot).toMatchObject({ on: 'accelerator', press: 0.4 });
    coachPose({ ...player, brake: 0.7 }, CAR_CONTROL, out);
    expect(out.rightFoot).toMatchObject({ on: 'brake', press: 0.7 });
  });
});

describe('other vehicles', () => {
  const motorcycle: GearControl = { layout: 'footOneDown', clutch: 'leftHand', scripts, up: [], down: [] };

  test('motorcycle: hand clutch, left foot presses for first and lifts for second', () => {
    expect(coachPose(into(motorcycle, 'up', 1, 2, 0.2), motorcycle).leftHand).toMatchObject({ on: 'clutch', lit: true });
    expect(coachPose(into(motorcycle, 'up', 0, 1, 0.65), motorcycle).leftFoot.press).toBeCloseTo(-1);
    const second = coachPose(into(motorcycle, 'up', 1, 2, 0.65), motorcycle);
    expect(second.leftFoot).toMatchObject({ on: 'gear', press: expect.closeTo(1), lit: true });
    expect(second.lever).toMatchObject({ column: 0, row: expect.closeTo(1.5) });
    const allDown: GearControl = { ...motorcycle, layout: 'footAllDown' };
    expect(coachPose(into(allDown, 'up', 1, 2, 0.65), allDown).leftFoot.press).toBeCloseTo(-1);
  });

  test('grip: one hand squeezes, then twists while squeezing', () => {
    const grip: GearControl = { layout: 'gripTwist', clutch: 'leftHand', scripts, up: [], down: [] };
    expect(coachPose(into(grip, 'up', 1, 2, 0.2), grip).leftHand).toMatchObject({ on: 'clutch', lit: true });
    expect(coachPose(into(grip, 'up', 1, 2, 0.65), grip).leftHand).toMatchObject({ on: 'gear', press: 1, lit: true });
  });

  test('a six-gear bus has a wider gate and its own steps', () => {
    const air: ShiftScript = { steps: [{ part: 'air', to: 1, seconds: 1, text: 'gears.air' }, ...change.steps] };
    const bus: GearControl = {
      layout: 'hGate', clutch: 'leftFoot', up: [], down: [],
      gate: { 0: [1, 1], 1: [0, 0], 2: [0, 2], 3: [1, 0], 4: [1, 2], 5: [2, 0], 6: [2, 2] },
      scripts: { up: change, moveOff: air },
    };
    expect(coachPose(into(bus, 'up', 5, 6, 1.6), bus).lever).toMatchObject({ column: 2, row: 2 });
    const waiting = coachPose(into(bus, 'moveOff', 0, 2, 0.5), bus);
    expect(waiting).toMatchObject({ part: 'air', text: 'gears.air' });
    expect(waiting.leftFoot.lit).toBe(false);
  });
});
