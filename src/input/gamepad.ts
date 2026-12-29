/**
 * Controllers and wheels, as one more source. Standard pads need no setup; a
 * wheel, pedals and shifter are read through the profile the player taught.
 * The browser makes the pad snapshots; `step` itself makes no objects.
 */
import type { LookTarget } from '../sim/types.ts';
import { approach } from './keyboard.ts';
import type { Actions, InputOptions } from './index.ts';
import { type ButtonName, loadProfiles, type PedalBinding, type Pads, type Profiles } from './gamepadProfile.ts';

const STICK_DEAD = 0.12;
const LOOK_AT = 0.6;
const WHEEL_DEAD = 0.01;
const PEDAL_DEAD = 0.04;
const SHOULDER_HOLD = 0.4;
/** Seconds for a clutch let go of by a button, or lost with its cable. */
const CLUTCH_LIFT = 2;
const GEARS = ['-1', '1', '2', '3', '4', '5', '6'] as const;

/** Standard mapping button index for each action. */
export const PAD_BUTTONS = {
  horn: 0,
  handbrake: 1,
  down: 2,
  view: 3,
  clutch: 4,
  holdClutch: 8,
  up: 5,
  brake: 6,
  throttle: 7,
  pause: 9,
  beam: 10,
  roadMirror: 11,
  drive: 12,
  reverse: 13,
  indicatorLeft: 14,
  indicatorRight: 15,
} as const;

const BOUND: readonly ButtonName[] = [
  'up', 'down', 'horn', 'indicatorLeft', 'indicatorRight', 'lookLeft', 'lookRight', 'insideMirror', 'handbrake', 'view', 'pause', 'beam',
];

interface Slot {
  /** 1 while a button was down last step; starts all 1, so a held button does not fire. */
  down: Uint8Array;
  used: boolean;
}

/** Axes an unmoved pedal reports as 0 in Chrome, wherever its rest really is. */
const untouched = (value: number, pedal: PedalBinding): boolean => value === 0 && Math.abs(pedal.rest) > 0.5;

const shape = (x: number, dead: number): number => Math.sign(x) * Math.max(0, Math.min(1, (Math.abs(x) - dead) / (1 - dead)));

interface GamepadOptions extends InputOptions {
  /** A device that was in use has gone: pause. */
  onDeviceLost?: () => void;
}

export function createGamepad(target: Window, actions: Actions, options: GamepadOptions) {
  const slots = new Map<number, Slot>();
  let profiles: Profiles = {};
  let indicator: 'off' | 'left' | 'right' = 'off';
  let gate = 0;
  let side: LookTarget | null = null;
  let sideHeld = 0;
  let vertical = 0;
  let horn = false;
  let hornNow = false;
  let gateNow = 0;
  let shifter = false;
  let clutchPedal = -1;
  let clutchButton = false;
  let clutchHeld = false;
  let sideNow: LookTarget | null = null;

  const reload = (): void => {
    try {
      profiles = loadProfiles(target.localStorage);
    } catch {
      profiles = {};
    }
  };
  reload();

  const read = (): Pads => target.navigator?.getGamepads?.() ?? [];

  const press = (action: ButtonName | 'roadMirror' | 'drive' | 'reverse'): void => {
    switch (action) {
      case 'up':
      case 'down':
        return actions.gear(action);
      case 'drive':
        return actions.gear('D');
      case 'reverse':
        return actions.gear('R');
      case 'indicatorLeft':
      case 'indicatorRight': {
        const pressed = action === 'indicatorLeft' ? 'left' : 'right';
        indicator = indicator === pressed ? 'off' : pressed;
        return actions.indicator(indicator);
      }
      case 'handbrake':
        return actions.toggleHandbrake();
      case 'beam':
        return actions.toggleBeam();
      case 'insideMirror':
      case 'roadMirror':
        return actions.look(action);
      case 'view':
        return options.onView?.();
      case 'pause':
        return options.onPause?.();
    }
  };

  const edge = (slot: Slot, pad: Pads[number] & {}, index: number): boolean => {
    const down = pad.buttons[index]?.pressed ? 1 : 0;
    const was = slot.down[index];
    slot.down[index] = down;
    if (down) slot.used = true;
    return down === 1 && was === 0;
  };

  const standard = (slot: Slot, pad: Pads[number] & {}): void => {
    const x = pad.axes[0] ?? 0;
    const steer = shape(x, STICK_DEAD);
    if (steer !== 0) {
      slot.used = true;
      state.steer = steer;
    }
    state.throttle = Math.max(state.throttle, shape(pad.buttons[PAD_BUTTONS.throttle]?.value ?? 0, PEDAL_DEAD));
    state.brake = Math.max(state.brake, shape(pad.buttons[PAD_BUTTONS.brake]?.value ?? 0, PEDAL_DEAD));
    if (pad.buttons[PAD_BUTTONS.clutch]?.pressed) clutchButton = true;
    if (pad.buttons[PAD_BUTTONS.holdClutch]?.pressed) clutchHeld = true;
    // Held from before (a menu's confirm press) does not sound it.
    if (edge(slot, pad, PAD_BUTTONS.horn) || (horn && pad.buttons[PAD_BUTTONS.horn]?.pressed)) hornNow = true;
    if (edge(slot, pad, PAD_BUTTONS.handbrake)) press('handbrake');
    if (edge(slot, pad, PAD_BUTTONS.down)) press('down');
    if (edge(slot, pad, PAD_BUTTONS.up)) press('up');
    if (edge(slot, pad, PAD_BUTTONS.view)) press('view');
    if (edge(slot, pad, PAD_BUTTONS.beam)) press('beam');
    if (edge(slot, pad, PAD_BUTTONS.pause)) press('pause');
    if (edge(slot, pad, PAD_BUTTONS.roadMirror)) press('roadMirror');
    if (edge(slot, pad, PAD_BUTTONS.drive)) press('drive');
    if (edge(slot, pad, PAD_BUTTONS.reverse)) press('reverse');
    if (edge(slot, pad, PAD_BUTTONS.indicatorLeft)) press('indicatorLeft');
    if (edge(slot, pad, PAD_BUTTONS.indicatorRight)) press('indicatorRight');
    const lx = pad.axes[2] ?? 0;
    const ly = pad.axes[3] ?? 0;
    if (Math.abs(lx) > LOOK_AT) sideNow = lx < 0 ? 'leftMirror' : 'rightMirror';
    const up = ly < -LOOK_AT ? -1 : ly > LOOK_AT ? 1 : 0;
    if (up !== 0 && vertical === 0) actions.look(up < 0 ? 'insideMirror' : 'rear');
    vertical = up;
  };

  const taught = (slot: Slot, pad: Pads[number] & {}): void => {
    const { steer, pedals, gears, buttons } = profiles[pad.id]!;
    if (steer) {
      const value = pad.axes[steer.axis] ?? 0;
      const half = (steer.right - steer.left) / 2;
      const turned = shape((value - steer.left - half) / half, WHEEL_DEAD);
      // The simulation curves steering by ^1.5; a wheel is wanted straight to the road wheels.
      if (turned !== 0) {
        slot.used = true;
        state.steer = Math.sign(turned) * Math.abs(turned) ** (2 / 3);
      }
    }
    if (pedals.throttle) state.throttle = Math.max(state.throttle, travel(slot, pad, pedals.throttle));
    if (pedals.brake) state.brake = Math.max(state.brake, travel(slot, pad, pedals.brake));
    if (pedals.clutch) clutchPedal = Math.max(clutchPedal, travel(slot, pad, pedals.clutch));
    for (let i = 0; i < GEARS.length; i++) {
      const index = gears[GEARS[i]!];
      if (index === undefined) continue;
      shifter = true;
      if (pad.buttons[index]?.pressed) {
        gateNow = Number(GEARS[i]);
        slot.used = true;
      }
    }
    for (let i = 0; i < BOUND.length; i++) {
      const name = BOUND[i]!;
      const index = buttons[name];
      if (index === undefined) continue;
      const fired = edge(slot, pad, index);
      if (name === 'horn') {
        if (fired || (horn && pad.buttons[index]?.pressed)) hornNow = true;
      } else if (name === 'lookLeft' || name === 'lookRight') {
        if (pad.buttons[index]?.pressed) sideNow = name === 'lookLeft' ? 'leftMirror' : 'rightMirror';
      } else if (fired) press(name);
    }
  };

  const travel = (slot: Slot, pad: Pads[number] & {}, pedal: PedalBinding): number => {
    const value = pad.axes[pedal.axis] ?? 0;
    if (untouched(value, pedal)) return 0;
    const level = shape(Math.max(0, (value - pedal.rest) / (pedal.full - pedal.rest)), PEDAL_DEAD);
    if (level > 0) slot.used = true;
    return level;
  };

  /** A short push is the mirror, a held one the shoulder, as with Q and E. */
  const sides = (dt: number): void => {
    if (sideNow !== side) {
      if (side && sideHeld >= 0) actions.look(side);
      side = sideNow;
      sideHeld = 0;
    } else if (side && sideHeld >= 0) {
      sideHeld += dt;
      if (sideHeld >= SHOULDER_HOLD - 1e-9) {
        actions.look(side === 'leftMirror' ? 'leftShoulder' : 'rightShoulder');
        sideHeld = -1;
      }
    }
  };

  const shift = (): void => {
    if (!shifter || gateNow === gate) return;
    gate = gateNow;
    if (gate === 0) actions.gear('N');
    else if (gate < 0) actions.gear('R');
    else {
      // An automatic reads only the D; a manual or chosen gear then takes the number.
      actions.gear('D');
      actions.gear(gate);
    }
  };

  const onConnect = (): void => reload();
  const onDisconnect = (event: GamepadEvent): void => {
    const slot = slots.get(event.gamepad.index);
    slots.delete(event.gamepad.index);
    if (slot?.used) options.onDeviceLost?.();
  };
  target.addEventListener('gamepadconnected', onConnect);
  target.addEventListener('gamepaddisconnected', onDisconnect);

  const state = {
    steer: 0,
    throttle: 0,
    brake: 0,
    clutch: 0,
    step(dt: number): void {
      const pads = read();
      state.steer = state.throttle = state.brake = 0;
      clutchPedal = -1;
      clutchButton = clutchHeld = hornNow = shifter = false;
      gateNow = 0;
      sideNow = null;
      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i];
        if (!pad) continue;
        let slot = slots.get(pad.index);
        if (!slot) {
          slot = { down: new Uint8Array(64).fill(1), used: false };
          slots.set(pad.index, slot);
        }
        if (profiles[pad.id]) taught(slot, pad);
        else if (pad.mapping === 'standard') standard(slot, pad);
      }
      if (clutchPedal >= 0) state.clutch = clutchPedal;
      else if (clutchButton) state.clutch = 1;
      else if (!clutchHeld) state.clutch = approach(state.clutch, 0, dt / CLUTCH_LIFT);
      if (hornNow !== horn) {
        horn = hornNow;
        actions.horn('pad', horn);
      }
      sides(dt);
      shift();
    },
    /** After the setup screen saved something. */
    reload,
    /** The side of a shoulder look whose button is still down. */
    get held(): -1 | 0 | 1 {
      return !side || sideHeld >= 0 ? 0 : side === 'leftMirror' ? -1 : 1;
    },
    release(): void {
      for (const slot of slots.values()) slot.down.fill(1);
      state.steer = state.throttle = state.brake = 0;
      side = null;
      horn = false;
    },
    reset(): void {
      state.release();
      state.clutch = 0;
      indicator = 'off';
      gate = 0;
    },
    destroy(): void {
      target.removeEventListener('gamepadconnected', onConnect);
      target.removeEventListener('gamepaddisconnected', onDisconnect);
    },
  };
  return state;
}
