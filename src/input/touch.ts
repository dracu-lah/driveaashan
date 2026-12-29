import type { GearRequest, Indicator, LookTarget } from '../sim/types.ts';
import type { Actions } from './index.ts';
import { approach } from './keyboard.ts';
import { createTurn, type Turn } from './wheel.ts';

/** `rearBrake` and `frontBrake` are the split brakes of a two-wheeler. */
export type Pedal = 'brake' | 'rearBrake' | 'frontBrake' | 'accelerator';

export type Control =
  | 'steer'
  | Pedal
  | 'horn'
  | 'handbrake'
  | 'beam'
  | { look: LookTarget }
  | { indicator: Indicator }
  | { gear: GearRequest };

/** CSS px. */
const MIN_TARGET = 48;
/** Thumb travel to full lock, each side of where it landed. */
const STEER_TRAVEL = 72;
const STEER_DEAD = 4;
/** Screen edge strip left to the system back gesture. */
const EDGE = 24;
const PEDAL_TOUCH = 0.3;
/** Upward slide from `PEDAL_TOUCH` to full. */
const PEDAL_SLIDE = 70;
const PEDAL_SLACK = 4;
/** Seconds. */
const PEDAL_RAMP = 0.15;
const HOLD_WINDOW = 0.6;
const HOLD_LENGTH = 1.5;

interface Touch {
  element: HTMLElement;
  control: Control;
  startX: number;
  startY: number;
  /** The pedal under a pedal thumb, null once it has slid off both. */
  pedal: Pedal | null;
  level: number;
  /** A thumb on the wheel; absent for a slide. */
  turn?: Turn;
}

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
const PEDALS: readonly Control[] = ['brake', 'rearBrake', 'frontBrake', 'accelerator'];
const isPedal = (control: Control): control is Pedal => PEDALS.includes(control);

export function createTouch(actions: Actions) {
  const touches = new Map<number, Touch>();
  const pedals = new Map<Pedal, HTMLElement>();
  const detachers = new Set<() => void>();
  /** Seconds of simulation, so the brake hold stops while the game is paused. */
  let clock = 0;
  let lastBrake = 0;
  let leftBrakeAt = -Infinity;
  let holdUntil = -Infinity;

  const pedalLevel = (pedal: Pedal): number => {
    let level = 0;
    for (const touch of touches.values()) if (touch.pedal === pedal) level = Math.max(level, touch.level);
    return level;
  };

  const mark = (element: HTMLElement | undefined, on: boolean): void => {
    if (element && element.hasAttribute('data-pressed') !== on) element.toggleAttribute('data-pressed', on);
  };

  const showPedals = (): void => {
    mark(pedals.get('brake'), pedalLevel('brake') > 0 || clock < holdUntil);
    for (const pedal of ['rearBrake', 'frontBrake', 'accelerator'] as const) mark(pedals.get(pedal), pedalLevel(pedal) > 0);
  };

  const endBrakeHold = (): void => {
    holdUntil = -Infinity;
    leftBrakeAt = -Infinity;
  };

  /** The thumb went to the horn or a look while the foot would still be braking. */
  const holdBrake = (): void => {
    if (clock < holdUntil || pedalLevel('brake') > 0 || clock - leftBrakeAt > HOLD_WINDOW) return;
    holdUntil = clock + HOLD_LENGTH;
    state.brake = lastBrake;
    showPedals();
  };

  const setPedal = (touch: Touch, pedal: Pedal | null, y: number): void => {
    if (touch.pedal === pedal) {
      touch.level = pedal ? PEDAL_TOUCH + (1 - PEDAL_TOUCH) * clamp01((touch.startY - y) / PEDAL_SLIDE) : 0;
    } else {
      const braking = touch.pedal === 'brake' ? touch.level : 0;
      touch.pedal = pedal;
      touch.level = pedal ? PEDAL_TOUCH : 0;
      touch.startY = y;
      if (braking && pedalLevel('brake') === 0) {
        lastBrake = braking;
        leftBrakeAt = clock;
      }
      if (pedal) endBrakeHold();
    }
    showPedals();
  };

  /** Upward there is no limit: that is the way to press harder. */
  const pedalAt = (x: number, y: number, current: Pedal | null): Pedal | null => {
    for (const [pedal, element] of pedals) {
      const box = element.getBoundingClientRect();
      const inColumn = x >= box.left - PEDAL_SLACK && x <= box.right + PEDAL_SLACK;
      const above = pedal === current ? -Infinity : box.top - PEDAL_SLACK;
      if (inColumn && y <= box.bottom + PEDAL_SLACK && y >= above) return pedal;
    }
    return null;
  };

  const press = (id: number, touch: Touch, x: number, y: number): boolean => {
    const { control } = touch;
    if (control === 'steer') {
      const inEdge = x < EDGE || x > window.innerWidth - EDGE;
      if (inEdge || [...touches.values()].some((other) => other.control === 'steer')) return false;
      // The control carries its turn to full lock when it is drawn as a wheel.
      const lock = Number(touch.element.dataset.turn);
      if (lock) {
        const box = touch.element.getBoundingClientRect();
        touch.turn = createTurn(box.left + box.width / 2, box.top + box.height / 2, box.width / 2, lock, x, y);
      }
      touches.set(id, touch);
    } else if (isPedal(control)) {
      touches.set(id, touch);
      setPedal(touch, control, y);
    } else {
      touches.set(id, touch);
      touch.element.setAttribute('data-pressed', '');
      if (control === 'horn') {
        holdBrake();
        actions.horn(`touch${id}`, true);
      } else if (control === 'handbrake') {
        actions.toggleHandbrake();
      } else if (control === 'beam') {
        actions.toggleBeam();
      } else if ('look' in control) {
        holdBrake();
        actions.look(control.look);
      } else if ('indicator' in control) {
        actions.indicator(control.indicator);
      } else {
        actions.gear(control.gear);
      }
    }
    return true;
  };

  const lift = (id: number, lost: boolean): void => {
    const touch = touches.get(id);
    if (!touch) return;
    const { control } = touch;
    if (isPedal(control)) {
      const pedal = touch.pedal;
      setPedal(touch, null, touch.startY);
      touches.delete(id);
      // A touch the system took away is not the driver lifting: no ramp, no hold.
      if (lost && pedal && pedalLevel(pedal) === 0) {
        if (pedal === 'accelerator') {
          state.throttle = 0;
        } else if (pedal === 'brake') {
          state.brake = 0;
          endBrakeHold();
        } else {
          state[pedal] = 0;
        }
      }
      showPedals();
      return;
    }
    touches.delete(id);
    if (control === 'steer') state.steer = 0;
    else touch.element.removeAttribute('data-pressed');
    if (control === 'horn') actions.horn(`touch${id}`, false);
  };

  const attach = (element: HTMLElement, control: Control): (() => void) => {
    const listeners = new AbortController();
    const { signal } = listeners;
    element.style.touchAction = 'none';
    element.style.userSelect = 'none';
    element.style.minWidth = `${MIN_TARGET}px`;
    element.style.minHeight = `${MIN_TARGET}px`;
    if (isPedal(control)) pedals.set(control, element);

    element.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        const touch = { element, control, startX: event.clientX, startY: event.clientY, pedal: null, level: 0 };
        if (press(event.pointerId, touch, event.clientX, event.clientY)) element.setPointerCapture(event.pointerId);
      },
      { signal },
    );
    element.addEventListener(
      'pointermove',
      (event) => {
        const touch = touches.get(event.pointerId);
        if (!touch) return;
        if (touch.turn) {
          touch.turn.move(event.clientX, event.clientY);
          state.steer = touch.turn.steer;
        } else if (touch.control === 'steer') {
          const dx = event.clientX - touch.startX;
          state.steer = Math.sign(dx) * clamp01((Math.abs(dx) - STEER_DEAD) / (STEER_TRAVEL - STEER_DEAD));
        } else if (isPedal(touch.control)) {
          setPedal(touch, pedalAt(event.clientX, event.clientY, touch.pedal), event.clientY);
        }
      },
      { signal },
    );
    element.addEventListener('pointerup', (event) => lift(event.pointerId, false), { signal });
    element.addEventListener('pointercancel', (event) => lift(event.pointerId, true), { signal });
    element.addEventListener('lostpointercapture', (event) => lift(event.pointerId, true), { signal });
    element.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });

    const detach = (): void => {
      for (const [id, touch] of touches) if (touch.element === element) lift(id, true);
      if (isPedal(control) && pedals.get(control) === element) pedals.delete(control);
      listeners.abort();
      detachers.delete(detach);
    };
    detachers.add(detach);
    return detach;
  };

  const state = {
    steer: 0,
    throttle: 0,
    brake: 0,
    rearBrake: 0,
    frontBrake: 0,
    get steering(): boolean {
      return [...touches.values()].some((touch) => touch.control === 'steer');
    },
    get brakeDown(): boolean {
      return pedalLevel('brake') > 0 || pedalLevel('rearBrake') > 0 || pedalLevel('frontBrake') > 0 || clock < holdUntil;
    },
    /** The side of a shoulder look whose button is under a finger. */
    get held(): -1 | 0 | 1 {
      for (const { control } of touches.values()) {
        if (typeof control !== 'object' || !('look' in control)) continue;
        if (control.look === 'leftShoulder') return -1;
        if (control.look === 'rightShoulder') return 1;
      }
      return 0;
    },
    attach,
    endBrakeHold,
    step(dt: number): void {
      clock += dt;
      const change = dt / PEDAL_RAMP;
      const brake = Math.max(pedalLevel('brake'), clock < holdUntil ? lastBrake : 0);
      state.brake = approach(state.brake, brake, change);
      state.rearBrake = approach(state.rearBrake, pedalLevel('rearBrake'), change);
      state.frontBrake = approach(state.frontBrake, pedalLevel('frontBrake'), change);
      state.throttle = state.brakeDown ? 0 : approach(state.throttle, pedalLevel('accelerator'), change);
      showPedals();
    },
    release(): void {
      for (const id of touches.keys()) lift(id, true);
      endBrakeHold();
      state.steer = 0;
      state.throttle = 0;
      state.brake = 0;
      state.rearBrake = 0;
      state.frontBrake = 0;
      showPedals();
    },
    destroy(): void {
      for (const detach of detachers) detach();
    },
  };
  return state;
}
