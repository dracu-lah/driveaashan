import type { Beam, Door, DriveInput, GearRequest, Indicator, LookTarget, Selector } from '../sim/types.ts';
import { createGamepad } from './gamepad.ts';
import { createHeavyInput, type HeavyControl } from './heavy.ts';
import { createKeyboard } from './keyboard.ts';
import { createManual } from './manual.ts';
import { createPadMenu } from './padMenu.ts';
import { createTouch, type Control as TouchControl } from './touch.ts';

/** What an element can be. `clutch` is the manual's pad. */
export type Control = TouchControl | 'clutch' | HeavyControl;

/** Presses that touch and keyboard share. One-shots wait in a queue, one per step. */
export interface Actions {
  look(target: LookTarget): void;
  gear(request: GearRequest): void;
  indicator(setting: Indicator): void;
  toggleHandbrake(): void;
  /** Between dipped and high beam. */
  toggleBeam(): void;
  /** `held` false releases; a press lasts at least one step. */
  horn(source: string, held: boolean): void;
}

export interface InputOptions {
  /** Source of key, blur and page-hidden events. */
  window?: Window;
  onView?: () => void;
  onPause?: () => void;
  /** A controller or wheel that was in use was unplugged. */
  onDeviceLost?: () => void;
  /** Set on a two-wheeler: one brake control for both wheels, or one each. */
  rider?: () => 'linked' | 'split' | null;
  /** True on a bus or a lorry, which have keys of their own. */
  heavy?: () => boolean;
  /** What the toggling keys and the digits go by. Read at each press. */
  state?: () => KeyState;
  onConfirm?: () => void;
}

export interface KeyState {
  /** The player changes gear with a clutch. */
  hands: boolean;
  selector: Selector;
  indicator: Indicator;
}

export interface Input {
  /** Makes an element act as a control. Returns its detach function. */
  attach(element: HTMLElement, control: Control): () => void;
  /** A gear request from a control that works out its own direction, as the flick knob does. */
  gear(request: GearRequest): void;
  /** Call once per simulation step. The same object is returned and rewritten each time. */
  read(dt: number): DriveInput;
  /** The side a shoulder look is held to, for the picture. */
  held(): -1 | 0 | 1;
  /** Lets go of everything held, as when the page is hidden. */
  release(): void;
  /** The bus or lorry's door now, so that the next press asks the other. */
  seeDoor(door: Door): void;
  /** A thumb is on the steering control. */
  turning(): boolean;
  /** For a new attempt: releases, empties the queues and sets the handbrake. */
  reset(handbrake?: boolean): void;
  destroy(): void;
}

export function createInput(options: InputOptions = {}): Input {
  const target = options.window ?? window;
  const looks: LookTarget[] = [];
  const gears: GearRequest[] = [];
  const indicators: Indicator[] = [];
  const beams: Beam[] = [];
  let beam: Beam = 'dip';
  const hornHeld = new Set<string>();
  let hornPressed = false;
  let handbrake = false;
  let handbrakeElement: HTMLElement | null = null;

  const showHandbrake = (): void => handbrakeElement?.setAttribute('aria-pressed', String(handbrake));

  const actions: Actions = {
    toggleBeam: () => {
      beam = beam === 'dip' ? 'high' : 'dip';
      beams.push(beam);
    },
    look: (value) => void looks.push(value),
    gear: (value) => void gears.push(value),
    indicator: (value) => void indicators.push(value),
    toggleHandbrake: () => {
      handbrake = !handbrake;
      showHandbrake();
    },
    horn: (source, held) => {
      if (!held) {
        hornHeld.delete(source);
        return;
      }
      hornHeld.add(source);
      hornPressed = true;
    },
  };

  const touch = createTouch(actions);
  const keyboard = createKeyboard(target, actions, options);
  const manual = createManual(target, actions);
  const heavy = createHeavyInput(target, () => options.heavy?.() ?? false);
  const pad = createGamepad(target, actions, options);
  const menu = createPadMenu(target, pad.reload);
  const out: DriveInput = {
    steer: 0,
    throttle: 0,
    brake: 0,
    frontBrake: 0,
    clutch: 0,
    handbrake: false,
    gear: null,
    look: null,
    horn: false,
    indicator: null,
    holdSpeed: false,
    door: null,
    beam: null,
  };

  const release = (): void => {
    touch.release();
    keyboard.release();
    manual.release();
    pad.release();
    hornHeld.clear();
  };
  const onVisibility = (): void => {
    if (target.document.visibilityState === 'hidden') release();
  };
  target.addEventListener('blur', release);
  target.document.addEventListener('visibilitychange', onVisibility);

  return {
    gear: actions.gear,
    attach(element, control) {
      if (control === 'clutch') return manual.attach(element);
      if (control === 'holdSpeed' || control === 'door') return heavy.attach(element, control);
      if (control === 'handbrake') {
        handbrakeElement = element;
        showHandbrake();
      }
      return touch.attach(element, control);
    },
    read(dt) {
      keyboard.step(dt);
      pad.step(dt);
      if (keyboard.throttle > 0 || keyboard.brake > 0 || keyboard.rear > 0 || pad.throttle > 0 || pad.brake > 0) touch.endBrakeHold();
      touch.step(dt);
      out.clutch = Math.max(manual.read(dt), pad.clutch);
      out.steer = touch.steering ? touch.steer : pad.steer || keyboard.steer;
      const rider = options.rider?.();
      const split = rider === 'split';
      // One control for both brakes puts the same share on each; a car has only `brake`. A controller's trigger is always both.
      const both = Math.max(touch.brake, pad.brake, split ? 0 : keyboard.brake);
      out.brake = Math.max(both, touch.rearBrake, keyboard.rear);
      out.frontBrake = rider ? Math.max(both, touch.frontBrake, split ? keyboard.brake : 0) : 0;
      // Brake wins, from the step the brake is touched.
      const braking = touch.brakeDown || keyboard.brakeDown || pad.brake > 0;
      out.throttle = braking ? 0 : Math.max(touch.throttle, keyboard.throttle, pad.throttle);
      out.handbrake = !rider && handbrake;
      out.look = looks.shift() ?? null;
      out.gear = gears.shift() ?? null;
      out.indicator = indicators.shift() ?? null;
      out.beam = beams.shift() ?? null;
      out.horn = hornPressed || hornHeld.size > 0;
      hornPressed = false;
      out.holdSpeed = heavy.holdSpeed;
      out.door = heavy.door();
      return out;
    },
    turning: () => touch.steering,
    held: () => touch.held || keyboard.held || pad.held,
    release,
    seeDoor: heavy.seeDoor,
    reset(on = false) {
      release();
      manual.reset();
      pad.reset();
      heavy.reset();
      looks.length = 0;
      gears.length = 0;
      indicators.length = 0;
      beams.length = 0;
      beam = 'dip';
      hornPressed = false;
      handbrake = on;
      showHandbrake();
    },
    destroy() {
      release();
      touch.destroy();
      keyboard.destroy();
      manual.destroy();
      heavy.destroy();
      pad.destroy();
      menu.destroy();
      target.removeEventListener('blur', release);
      target.document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
