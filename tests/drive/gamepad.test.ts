import { describe, expect, test } from 'vitest';
import { createInput } from '../../src/input/index.ts';
import { PAD_BUTTONS } from '../../src/input/gamepad.ts';
import { createWatcher, PROFILE_KEY, type Profiles } from '../../src/input/gamepadProfile.ts';
import { DT, type Sim } from '../../src/sim/world.ts';
import { createAnswers, STEPS } from '../../src/ui/controllers/steps.ts';
import { careful } from './drivers.ts';
import { loadLevel, sim } from './scene.ts';

const button = () => ({ pressed: false, touched: false, value: 0 });
const device = (id: string, index: number, mapping: GamepadMappingType = 'standard') => ({
  id, index, mapping, axes: [0, 0, 0, 0], buttons: Array.from({ length: 20 }, button),
});
type Fake = ReturnType<typeof device>;

function set(pad: Fake, at: number, value: number): void {
  pad.buttons[at] = { pressed: value > 0.5, touched: value > 0, value };
}

function rig(profiles?: Profiles) {
  const pads: (Fake | null)[] = [];
  const events = new EventTarget();
  const lost: true[] = [];
  const window = Object.assign(events, {
    navigator: { getGamepads: () => pads },
    localStorage: { getItem: (key: string) => (key === PROFILE_KEY && profiles ? JSON.stringify(profiles) : null) },
    document: Object.assign(new EventTarget(), { visibilityState: 'visible' }),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
  }) as unknown as Window;
  const input = createInput({ window, onDeviceLost: () => lost.push(true) });
  const unplug = (at: number): void => {
    const gamepad = pads[at];
    pads[at] = null;
    events.dispatchEvent(Object.assign(new Event('gamepaddisconnected'), { gamepad }));
  };
  return { pads, input, lost, unplug };
}

/** The stick position that asks the simulation for `steer`. */
const stick = (steer: number): number => (steer === 0 ? 0 : Math.sign(steer) * (0.12 + Math.abs(steer) * 0.88));
const trigger = (level: number): number => (level === 0 ? 0 : 0.04 + level * 0.96);

describe('a standard pad', () => {
  const { level } = loadLevel('1.4');
  const variants = level.passes.find((p) => p.id === 'C')!.variants.map((v) => v.id);

  test.each(variants)('a careful driver finishes pass C %s through it', (variant) => {
    const { pads, input } = rig();
    const pad = device('fake', 0);
    pads.push(pad);
    input.read(DT);
    const run: Sim = sim({ pass: 'C', variant });
    const { world } = run;
    for (let i = 0; i < 120 / DT && world.phase === 'driving'; i++) {
      const wanted = careful(run);
      pad.axes[0] = stick(wanted.steer);
      set(pad, PAD_BUTTONS.throttle, trigger(wanted.throttle));
      set(pad, PAD_BUTTONS.brake, trigger(wanted.brake));
      set(pad, PAD_BUTTONS.horn, wanted.horn ? 1 : 0);
      run.step(input.read(DT));
    }
    expect(world.mistakes.filter((m) => m.result === 'rewind')).toEqual([]);
    expect(world.phase).toBe('done');
  }, 30_000);

  test('never asks for more than full, and brake wins', () => {
    const { pads, input } = rig();
    const pad = device('fake', 0);
    pads.push(pad);
    input.read(DT);
    pad.axes[0] = 1;
    set(pad, PAD_BUTTONS.throttle, 1);
    set(pad, PAD_BUTTONS.brake, 1);
    expect(input.read(DT)).toMatchObject({ steer: 1, brake: 1, throttle: 0 });
    pad.axes[0] = 0.1;
    expect(input.read(DT).steer).toBe(0);
  });

  test('one press is one request, and unplugging in use says so', () => {
    const { pads, input, lost, unplug } = rig();
    const pad = device('fake', 0);
    pads.push(pad);
    input.read(DT);
    set(pad, PAD_BUTTONS.up, 1);
    expect(input.read(DT).gear).toBe('up');
    expect(input.read(DT).gear).toBe(null);
    unplug(0);
    expect(lost).toHaveLength(1);
    expect(input.read(DT).brake).toBe(0);
  });
});

describe('a wheel with separate pedals', () => {
  const profiles: Profiles = {
    wheel: { steer: { axis: 0, left: -1, right: 1 }, pedals: {}, gears: { 3: 4 }, buttons: {} },
    pedals: {
      pedals: {
        throttle: { axis: 0, rest: 1, full: -1 },
        brake: { axis: 1, rest: 1, full: -1 },
        clutch: { axis: 2, rest: 1, full: -1 },
      },
      gears: {},
      buttons: {},
    },
  };

  test('steers straight, ignores unmoved pedals and shifts by the gate', () => {
    const { pads, input } = rig(profiles);
    const wheel = device('wheel', 0, '');
    const feet = device('pedals', 1, '');
    pads.push(wheel, feet);
    expect(input.read(DT)).toMatchObject({ throttle: 0, brake: 0, clutch: 0 });
    wheel.axes[0] = 0.5;
    expect(input.read(DT).steer ** 1.5).toBeCloseTo(0.495, 2);
    feet.axes = [1, 1, -1, 0];
    set(wheel, 4, 1);
    expect(input.read(DT)).toMatchObject({ clutch: 1, gear: 'D' });
    expect(input.read(DT).gear).toBe(3);
    set(wheel, 4, 0);
    expect(input.read(DT).gear).toBe('N');
  });

  test('setup finds each control, on whichever device it is', () => {
    const wheel = device('wheel', 0, '');
    const feet = device('pedals', 1, '');
    const answers = createAnswers();
    const answer = (name: string, ...moves: (() => void)[]) => {
      const watcher = createWatcher();
      for (const move of [() => {}, ...moves]) {
        move();
        watcher.watch([wheel, feet]);
      }
      const step = STEPS.find((s) => s.kind === name || ('name' in s && s.name === name))!;
      return answers.take(step, watcher);
    };
    expect(answer('left', () => (wheel.axes[0] = -1))).toBe(true);
    expect(answer('right', () => (wheel.axes[0] = 1))).toBe(true);
    wheel.axes[0] = 0;
    expect(answer('brake', () => (feet.axes[1] = -1), () => (feet.axes[1] = 1))).toBe(true);
    expect(answer('horn', () => set(wheel, 2, 1))).toBe(true);
    expect(answer('clutch')).toBe(false);
    expect(answers.made.wheel).toMatchObject({ steer: { axis: 0, left: -1, right: 1 }, buttons: { horn: 2 } });
    expect(answers.made.pedals!.pedals.brake).toEqual({ axis: 1, rest: 1, full: -1 });
  });
});
