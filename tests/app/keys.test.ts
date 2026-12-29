/** The keyboard for each vehicle, driving the real vehicle model, and the key list. */
import { describe, expect, test, vi } from 'vitest';
import { createInput, type KeyState } from '../../src/input/index.ts';
import { KEYS, mainKey } from '../../src/input/keys.ts';
import type { DriveInput, Gearbox, PlayerState } from '../../src/sim/types.ts';
import { CARS } from '../../src/sim/vehicle/index.ts';
import { resetShift } from '../../src/sim/vehicle/shift.ts';
import { stepVehicle } from '../../src/sim/vehicle/step.ts';
import { CAR_AUTOMATIC, CAR_CHOOSE, CAR_MANUAL, type ControlId, rideControls } from '../../src/ui/hud/controls.ts';
import { SPECS } from '../../src/ui/hud/specs.ts';
import { keyRows, type KeyVehicle } from '../../src/ui/pause/keyRows.ts';
import { DT, makePlayer } from '../sim/vehicle/drive.ts';

vi.stubGlobal('Element', class {});

interface Setup {
  gearbox?: Gearbox;
  rider?: 'linked' | 'split';
  indicator?: KeyState['indicator'];
}

/** A keyboard, and a small car that it drives. */
function rig({ gearbox = 'auto', rider, indicator = 'off' }: Setup = {}) {
  const target = Object.assign(new EventTarget(), { document: Object.assign(new EventTarget(), { visibilityState: 'visible' }) });
  const player: PlayerState = makePlayer();
  resetShift(player, CARS.small);
  if (gearbox === 'manual') player.gear = 0;
  const calls: string[] = [];
  const input = createInput({
    window: target as unknown as Window,
    rider: () => rider ?? null,
    state: () => ({ hands: gearbox === 'manual', selector: player.selector, indicator }),
    onPause: () => calls.push('pause'),
    onView: () => calls.push('view'),
    onConfirm: () => calls.push('confirm'),
  });
  const fire = (type: string, code: string): void => void target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code }));
  const conditions = { slope: 0, limit: Infinity, brakeScale: 1, ayMax: 3, aim: null, gearbox };
  const step = (seconds = DT): DriveInput => {
    let out!: DriveInput;
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      out = input.read(DT);
      stepVehicle(player, out, CARS.small, conditions, DT);
    }
    return { ...out };
  };
  const press = (code: string): DriveInput => {
    fire('keydown', code);
    const out = step();
    fire('keyup', code);
    return out;
  };
  return { target, player, calls, input, fire, step, press };
}

describe('R toggles reverse', () => {
  test('in an automatic, between D and R, and not while rolling forwards', () => {
    const { player, fire, step, press } = rig();
    fire('keydown', 'KeyW');
    step(3);
    fire('keyup', 'KeyW');
    expect(press('KeyR').gear).toBe('R');
    expect(player.selector).toBe('D');
    fire('keydown', 'KeyS');
    step(5);
    fire('keyup', 'KeyS');
    press('KeyR');
    expect(player.selector).toBe('R');
    expect(press('KeyR').gear).toBe('D');
    expect(player.selector).toBe('D');
    press('KeyR');
    expect(press('Digit1').gear).toBe('D');
  });

  test('by hand, between reverse and neutral, with the clutch and its hint', () => {
    const { player, fire, step, press } = rig({ gearbox: 'manual' });
    press('KeyR');
    expect(player.gear).toBe(0);
    expect(player.shift.refused).toBeGreaterThan(0);
    fire('keydown', 'KeyC');
    step();
    press('KeyR');
    expect([player.gear, player.selector]).toEqual([-1, 'R']);
    expect(press('KeyR').gear).toBe('N');
    expect([player.gear, player.selector]).toEqual([0, 'N']);
  });
});

describe('gears', () => {
  test('digits are the gears by hand, and 0 and N are neutral', () => {
    const { player, fire, step, press } = rig({ gearbox: 'manual' });
    fire('keydown', 'KeyC');
    step();
    for (const n of [1, 2, 3, 4, 5]) {
      press(`Digit${n}`);
      expect(player.gear).toBe(n);
    }
    for (const code of ['Digit0', 'KeyN']) {
      press('Digit1');
      press(code);
      expect(player.gear).toBe(0);
    }
    press('KeyF');
    press('KeyF');
    press('KeyG');
    expect(player.gear).toBe(1);
  });

  test('an automatic has no neutral key', () => {
    const { press } = rig();
    expect(press('KeyN').gear).toBeNull();
    expect(press('Digit0').gear).toBeNull();
    expect(press('Digit3').gear).toBe(3);
  });
});

test('one-shot keys, and the lit signal goes off with its key', () => {
  const looks = ['KeyT', 'KeyY', 'KeyQ', 'KeyE'].map((code) => {
    const { fire, step } = rig();
    fire('keydown', code);
    fire('keyup', code);
    return step().look;
  });
  expect(looks).toEqual(['insideMirror', 'roadMirror', 'leftMirror', 'rightMirror']);
  expect(rig().press('KeyZ').indicator).toBe('left');
  expect(rig({ indicator: 'left' }).press('KeyZ').indicator).toBe('off');
  expect(rig({ indicator: 'left' }).press('KeyX').indicator).toBe('right');
  expect(rig().press('KeyH').horn).toBe(true);
  const { calls, press } = rig();
  for (const code of ['Escape', 'KeyP', 'KeyV', 'Enter', 'NumpadEnter']) press(code);
  expect(calls).toEqual(['pause', 'pause', 'view', 'confirm', 'confirm']);
});

test('Space is the handbrake, the rear brake on a two-wheeler with two pads, and nothing with one', () => {
  expect(rig().press('Space').handbrake).toBe(true);
  expect(rig({ rider: 'split' }).press('Space')).toMatchObject({ handbrake: false });
  const split = rig({ rider: 'split' });
  split.fire('keydown', 'Space');
  expect(split.step(1)).toMatchObject({ brake: 1, frontBrake: 0 });
  expect(rig({ rider: 'linked' }).press('Space')).toMatchObject({ handbrake: false, brake: 0 });
});

test('losing focus lets every key go, and the clutch stays down', () => {
  const { target, fire, step } = rig({ gearbox: 'manual' });
  for (const code of ['KeyW', 'KeyA', 'KeyH', 'KeyC', 'KeyB', 'KeyQ']) fire('keydown', code);
  expect(step(1)).toMatchObject({ throttle: 1, steer: -1, horn: true, clutch: 1 });
  target.dispatchEvent(new Event('blur'));
  expect(step(1)).toMatchObject({ throttle: 0, steer: 0, horn: false, clutch: 1, look: null });
});

describe('the key list', () => {
  const vehicle = (controls: readonly ControlId[], ride?: KeyVehicle['ride'], split = false) => {
    const rows = keyRows({ controls, ride, split });
    return new Map(rows.map((row) => [row.name, row.keys]));
  };

  test('has what each vehicle has', () => {
    const gearRows = ['keys.clutch', 'hud.gear_up', 'keys.neutral', 'keys.reverse', 'keys.reverse_manual', 'hud.handbrake', 'hud.rear_brake'] as const;
    const has = (map: ReturnType<typeof vehicle>) => gearRows.filter((name) => map.has(name));
    expect(has(vehicle(CAR_AUTOMATIC))).toEqual(['keys.reverse', 'hud.handbrake']);
    expect(has(vehicle(CAR_CHOOSE))).toEqual(['hud.gear_up', 'keys.reverse', 'hud.handbrake']);
    expect(has(vehicle(CAR_MANUAL))).toEqual(['keys.clutch', 'hud.gear_up', 'keys.neutral', 'keys.reverse_manual', 'hud.handbrake']);
    expect(has(vehicle(rideControls('scooter', false), 'scooter'))).toEqual([]);
    expect(has(vehicle(rideControls('scooter', false), 'scooter', true))).toEqual(['hud.rear_brake']);
    expect(has(vehicle(rideControls('motorcycle', true), 'motorcycle'))).toEqual(['keys.clutch', 'hud.gear_up', 'keys.neutral']);
    expect(has(vehicle(rideControls('auto', false), 'auto'))).toEqual(['keys.reverse', 'hud.handbrake']);
    expect(has(vehicle(rideControls('auto', true), 'auto'))).toEqual(['keys.clutch', 'hud.gear_up', 'keys.neutral', 'keys.reverse_manual', 'hud.handbrake']);
  });

  test('names the headlight key only where there is a headlight button', () => {
    expect(vehicle(CAR_AUTOMATIC).has('hud.beam')).toBe(false);
    expect(vehicle([...CAR_AUTOMATIC, 'beam']).get('hud.beam')).toBe(mainKey('beam'));
  });

  test('and the letters on the buttons come from the same table', () => {
    expect(SPECS.gear.keys).toBe(mainKey('reverse'));
    expect(SPECS.clutch.keys).toBe('C');
    expect(SPECS.roadMirror.keys).toBe(mainKey('roadMirror'));
    expect(vehicle(CAR_MANUAL).get('keys.clutch')).toBe('C, Shift');
  });

  test('no key does two things at once, and none is a browser modifier', () => {
    const codes = Object.values(KEYS).flat() as string[];
    expect(codes.filter((code, i) => codes.indexOf(code) !== i)).toEqual([]);
    expect(codes.filter((code) => /^(Control|Alt|Meta)/.test(code))).toEqual([]);
  });
});
