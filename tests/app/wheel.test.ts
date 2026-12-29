import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createManual } from '../../src/input/manual.ts';
import { createTouch, type Control } from '../../src/input/touch.ts';
import { BARS_LOCK, createTurn, WHEEL_LOCK } from '../../src/input/wheel.ts';

/** A point `degrees` clockwise from the top of a wheel of radius 64 with its hub at (100, 200). */
const at = (degrees: number, radius = 50): [number, number] => {
  const a = (degrees * Math.PI) / 180;
  return [100 + radius * Math.sin(a), 200 - radius * Math.cos(a)];
};
const turn = (from: [number, number]) => createTurn(100, 200, 64, WHEEL_LOCK, ...from);

describe('the angle of a thumb round the wheel', () => {
  it('does not steer where the thumb lands, wherever that is', () => {
    for (const from of [0, 90, 180, 270]) expect(turn(at(from)).steer).toBe(0);
  });

  it('follows the change of the angle, clockwise to the right', () => {
    for (const from of [0, 135, 250]) {
      const wheel = turn(at(from));
      wheel.move(...at(from + 61));
      expect(wheel.steer).toBeCloseTo(0.5, 1);
      wheel.move(...at(from - 61));
      expect(wheel.steer).toBeCloseTo(-0.5, 1);
    }
  });

  it('keeps counting through the top and past half a turn, up to full lock', () => {
    const wheel = turn(at(250));
    for (let a = 250; a <= 370; a += 10) wheel.move(...at(a));
    expect(wheel.steer).toBe(1);
    // Back from a hard stop at once, with nothing to unwind.
    wheel.move(...at(311));
    expect(wheel.steer).toBeCloseTo(0.5, 1);
  });

  it('ignores the hub, and a flick straight across it', () => {
    const wheel = turn(at(90, 40));
    wheel.move(...at(90, 6));
    wheel.move(...at(200, 6));
    expect(wheel.steer).toBe(0);
    wheel.move(...at(270, 40));
    expect(wheel.steer).toBe(0);
    wheel.move(...at(90, 40));
    expect(wheel.steer).toBe(0);
  });

  it('slides from the middle, to the side the thumb goes', () => {
    const wheel = turn([100, 205]);
    wheel.move(133, 205);
    expect(wheel.steer).toBeCloseTo(0.5, 1);
    wheel.move(20, 205);
    expect(wheel.steer).toBe(-1);
  });

  it('slides under a handlebar, which has no rim there to turn', () => {
    const bars = createTurn(100, 200, 64, BARS_LOCK, ...at(180, 40));
    bars.move(at(180, 40)[0] + 33, 240);
    expect(bars.steer).toBeGreaterThan(0.4);
    // A wheel is turned there as anywhere: along the bottom to the right is anticlockwise.
    const wheel = turn(at(180, 40));
    wheel.move(at(180, 40)[0] + 33, 240);
    expect(wheel.steer).toBeLessThan(0);
  });

  it('keeps steering when the thumb leaves the circle', () => {
    const wheel = turn(at(0));
    wheel.move(...at(61, 200));
    expect(wheel.steer).toBeCloseTo(0.5, 1);
  });
});

describe('the wheel among the other fingers', () => {
  beforeEach(() => vi.stubGlobal('window', { innerWidth: 640 }));
  afterEach(() => vi.unstubAllGlobals());

  function element(left: number, top: number, size: number, turnTo?: number) {
    const listeners = new Map<string, (event: object) => void>();
    return {
      listeners,
      style: {},
      dataset: turnTo ? { turn: String(turnTo) } : {},
      addEventListener: (type: string, listener: (event: object) => void) => void listeners.set(type, listener),
      getBoundingClientRect: () => ({ left, top, width: size, height: size, right: left + size, bottom: top + size }),
      setPointerCapture: () => {},
      hasAttribute: () => false,
      setAttribute: () => {},
      removeAttribute: () => {},
      toggleAttribute: () => {},
    };
  }

  function setup(left = 24) {
    const touch = createTouch({} as never);
    const make = (control: Control, box: [number, number, number, number?]) => {
      const fake = element(...box);
      touch.attach(fake as unknown as HTMLElement, control);
      return (type: string, pointerId: number, x: number, y: number) =>
        fake.listeners.get(type)!({ pointerId, button: 0, clientX: x, clientY: y, preventDefault: () => {} });
    };
    const centre = [left + 64, 284] as const;
    return { touch, centre, wheel: make('steer', [left, 220, 128, WHEEL_LOCK]), pedal: make('accelerator', [560, 236, 80]) };
  }

  it('steers on while another finger works a pedal', () => {
    const { touch, wheel, pedal, centre: [x, y] } = setup();
    wheel('pointerdown', 1, x, y - 50);
    wheel('pointermove', 1, x + 50, y);
    pedal('pointerdown', 2, 600, 280);
    touch.step(1);
    expect(touch.steer).toBeCloseTo((90 - 2) / (WHEEL_LOCK - 2), 2);
    expect(touch.throttle).toBeGreaterThan(0);
    pedal('pointerup', 2, 600, 280);
    expect(touch.steering).toBe(true);
    expect(touch.steer).toBeGreaterThan(0.7);
  });

  it('takes no touch from the strip of the back gesture', () => {
    const { touch, wheel } = setup(0);
    wheel('pointerdown', 1, 12, 284);
    wheel('pointermove', 1, 64, 232);
    expect(touch.steering).toBe(false);
    expect(touch.steer).toBe(0);
  });

  it('is straight again once the thumb is lifted, and the next touch starts there', () => {
    const { touch, wheel, centre: [x, y] } = setup();
    wheel('pointerdown', 1, x, y - 50);
    wheel('pointermove', 1, x + 50, y);
    wheel('pointerup', 1, x + 50, y);
    expect(touch.steer).toBe(0);
    wheel('pointerdown', 2, x - 50, y);
    wheel('pointermove', 2, x - 50, y);
    expect(touch.steer).toBe(0);
  });
});

describe('a clutch under the thumb that also has the wheel', () => {
  function clutch(stays: boolean) {
    const listeners = new Map<string, (event: object) => void>();
    const manual = createManual({ addEventListener: () => {} } as unknown as Window, {} as never);
    manual.attach({
      style: {},
      dataset: stays ? { stays: '' } : {},
      addEventListener: (type: string, listener: (event: object) => void) => void listeners.set(type, listener),
      setPointerCapture: () => {},
      setAttribute: () => {},
      removeAttribute: () => {},
    } as unknown as HTMLElement);
    const send = (type: string, y: number) => listeners.get(type)!({ pointerId: 1, button: 0, clientY: y, preventDefault: () => {} });
    return { manual, send };
  }

  it('stays where it was slid to, and a new press puts it down again', () => {
    const { manual, send } = clutch(true);
    send('pointerdown', 200);
    send('pointermove', 100);
    send('pointerup', 100);
    const held = manual.read(1);
    expect(held).toBeGreaterThan(0.3);
    expect(held).toBeLessThan(0.8);
    send('pointerdown', 200);
    expect(manual.read(0)).toBe(1);
  });

  it('comes up after a press that never slid, and always when slid beside the slide area', () => {
    for (const [stays, to] of [[true, 196], [false, 100]] as const) {
      const { manual, send } = clutch(stays);
      send('pointerdown', 200);
      send('pointermove', to);
      send('pointerup', to);
      expect(manual.read(1)).toBe(0);
    }
  });
});
