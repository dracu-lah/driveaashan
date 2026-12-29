import type { LookTarget } from '../sim/types.ts';
import type { Actions, InputOptions } from './index.ts';
import { isKey, KEYS } from './keys.ts';

/** Seconds from nothing to full steering or pedal. */
const RAMP = 0.3;
/** Seconds Q or E is held to turn a mirror look into a shoulder look. */
const SHOULDER_HOLD = 0.4;

const SIDE_KEYS: Record<string, [mirror: LookTarget, shoulder: LookTarget]> = {
  ...Object.fromEntries(KEYS.leftMirror.map((code) => [code, ['leftMirror', 'leftShoulder']] as const)),
  ...Object.fromEntries(KEYS.rightMirror.map((code) => [code, ['rightMirror', 'rightShoulder']] as const)),
};

export function approach(value: number, goal: number, change: number): number {
  return value < goal ? Math.min(goal, value + change) : Math.max(goal, value - change);
}

export function createKeyboard(target: Window, actions: Actions, options: InputOptions) {
  const down = new Set<string>();
  /** Q and E keys still waiting to be a mirror or a shoulder look, with seconds held. */
  const sides = new Map<string, number>();
  const any = (codes: readonly string[]): boolean => codes.some((code) => down.has(code));

  /** `n` from 1. In an automatic, 1 is also the way back to D. */
  const gear = (n: number): void => {
    const state = options.state?.();
    actions.gear(n === 1 && !state?.hands && state?.selector !== 'D' ? 'D' : n);
  };
  const reverse = (): void => {
    const state = options.state?.();
    if (state?.selector !== 'R') actions.gear('R');
    else actions.gear(state.hands ? 'N' : 'D');
  };
  /** The lit signal's key turns it off, as its button does. */
  const signal = (side: 'left' | 'right'): void => actions.indicator(options.state?.()?.indicator === side ? 'off' : side);

  const on = (codes: readonly string[], act: () => void) => codes.map((code) => [code, act] as const);
  const presses: Record<string, () => void> = Object.fromEntries([
    // On a two-wheeler it is the held rear brake.
    ...on(KEYS.handbrake, () => void (options.rider?.() || actions.toggleHandbrake())),
    ...on(KEYS.horn, () => actions.horn('key', true)),
    ...on(KEYS.insideMirror, () => actions.look('insideMirror')),
    ...on(KEYS.roadMirror, () => actions.look('roadMirror')),
    ...on(KEYS.signalLeft, () => signal('left')),
    ...on(KEYS.signalRight, () => signal('right')),
    ...KEYS.gears.map((code, index) => [code, () => gear(index + 1)] as const),
    ...on(KEYS.neutral, () => void (options.state?.()?.hands && actions.gear('N'))),
    ...on(KEYS.reverse, reverse),
    ...on(KEYS.view, () => options.onView?.()),
    ...on(KEYS.beam, () => actions.toggleBeam()),
    ...on(KEYS.pause, () => options.onPause?.()),
    ...on(KEYS.confirm, () => options.onConfirm?.()),
  ]);
  const held: string[] = [...KEYS.left, ...KEYS.right, ...KEYS.go, ...KEYS.brake];

  const onKeyDown = (event: KeyboardEvent): void => {
    const { code } = event;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest('input, select, textarea')) return;
    if (!held.includes(code) && !(code in presses) && !(code in SIDE_KEYS)) return;
    // A focused button of a panel takes Enter itself; the driving buttons do not.
    if (isKey('confirm', code) && event.target instanceof Element && event.target.closest('button:not(.control)')) return;
    event.preventDefault();
    if (event.repeat) return;
    down.add(code);
    if (code in SIDE_KEYS) sides.set(code, 0);
    presses[code]?.();
  };

  const onKeyUp = (event: KeyboardEvent): void => {
    const { code } = event;
    down.delete(code);
    if (isKey('horn', code)) actions.horn('key', false);
    if (sides.delete(code)) actions.look(SIDE_KEYS[code]![0]);
  };

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);

  const state = {
    steer: 0,
    throttle: 0,
    brake: 0,
    /** Space on a two-wheeler with split brakes; S is then the front one. */
    rear: 0,
    brakeDown: false,
    step(dt: number): void {
      const change = dt / RAMP;
      const rear = options.rider?.() === 'split' && any(KEYS.handbrake);
      state.rear = approach(state.rear, Number(rear), change);
      state.brakeDown = any(KEYS.brake) || rear;
      state.steer = approach(state.steer, Number(any(KEYS.right)) - Number(any(KEYS.left)), change);
      state.brake = approach(state.brake, Number(any(KEYS.brake)), change);
      state.throttle = state.brakeDown ? 0 : approach(state.throttle, Number(any(KEYS.go)), change);
      for (const [code, seconds] of sides) {
        // The small slack keeps summed step times from adding one step.
        if (seconds + dt < SHOULDER_HOLD - 1e-9) {
          sides.set(code, seconds + dt);
          continue;
        }
        sides.delete(code);
        actions.look(SIDE_KEYS[code]![1]);
      }
    },
    /** The side of a shoulder look whose key is still down. */
    get held(): -1 | 0 | 1 {
      for (const code of down) {
        if (code in SIDE_KEYS && !sides.has(code)) return SIDE_KEYS[code]![1] === 'leftShoulder' ? -1 : 1;
      }
      return 0;
    },
    release(): void {
      down.clear();
      sides.clear();
      state.steer = 0;
      state.throttle = 0;
      state.brake = 0;
      state.rear = 0;
      state.brakeDown = false;
    },
    destroy(): void {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
    },
  };
  return state;
}
