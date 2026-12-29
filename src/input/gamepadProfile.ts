/**
 * What the player taught us about a wheel, pedals or shifter, saved per device,
 * and the reading of one setup step. A pad with the browser's standard mapping
 * needs none of this.
 */

export const PROFILE_KEY = 'driveaashan.devices';

export type PedalName = 'throttle' | 'brake' | 'clutch';
export type ButtonName =
  | 'up' | 'down' | 'horn' | 'indicatorLeft' | 'indicatorRight' | 'lookLeft' | 'lookRight'
  | 'insideMirror' | 'handbrake' | 'view' | 'pause' | 'beam';

export interface SteerBinding {
  axis: number;
  /** Raw axis values at the two ends of the wheel. */
  left: number;
  right: number;
}

export interface PedalBinding {
  axis: number;
  rest: number;
  full: number;
}

interface DeviceProfile {
  steer?: SteerBinding;
  pedals: Partial<Record<PedalName, PedalBinding>>;
  /** Shifter positions: -1 reverse, 1 up, to button index. */
  gears: Record<string, number>;
  buttons: Partial<Record<ButtonName, number>>;
}

export type Profiles = Record<string, DeviceProfile>;

export const emptyProfile = (): DeviceProfile => ({ pedals: {}, gears: {}, buttons: {} });

export function loadProfiles(storage: Pick<Storage, 'getItem'> | null | undefined): Profiles {
  try {
    const saved: unknown = JSON.parse(storage?.getItem(PROFILE_KEY) ?? '{}');
    if (typeof saved !== 'object' || saved === null) return {};
    const out: Profiles = {};
    for (const [id, value] of Object.entries(saved as Profiles)) out[id] = { ...emptyProfile(), ...value };
    return out;
  } catch {
    return {};
  }
}

/** False when the browser would not keep it. */
export function saveProfiles(storage: Pick<Storage, 'setItem'>, profiles: Profiles): boolean {
  try {
    storage.setItem(PROFILE_KEY, JSON.stringify(profiles));
    return true;
  } catch {
    return false;
  }
}

export type Pads = readonly (Pick<Gamepad, 'id' | 'index' | 'mapping' | 'axes' | 'buttons'> | null)[];

export interface Found<T> {
  id: string;
  value: T;
}

/** An axis must move this far before it counts. */
const MOVED = 0.3;

/**
 * Watches every device during one setup step. Call `watch` each frame, then ask
 * for what moved while the control is at rest again, or held for the wheel.
 */
export function createWatcher() {
  const ranges = new Map<string, { low: number[]; high: number[]; now: number[] }>();
  let pressed: Found<number> | null = null;
  const held = new Set<string>();
  let first = true;

  return {
    watch(pads: Pads): void {
      for (const pad of pads) {
        if (!pad) continue;
        const range = ranges.get(pad.id);
        if (!range) ranges.set(pad.id, { low: [...pad.axes], high: [...pad.axes], now: [...pad.axes] });
        else {
          for (let i = 0; i < pad.axes.length; i++) {
            const value = pad.axes[i]!;
            range.low[i] = Math.min(range.low[i]!, value);
            range.high[i] = Math.max(range.high[i]!, value);
            range.now[i] = value;
          }
        }
        for (let i = 0; i < pad.buttons.length; i++) {
          const key = `${pad.id}:${i}`;
          if (!pad.buttons[i]!.pressed) held.delete(key);
          else if (first) held.add(key);
          else if (!held.has(key)) {
            held.add(key);
            pressed = { id: pad.id, value: i };
          }
        }
      }
      first = false;
    },
    /** The last button newly pressed. One held since the step began does not count. */
    button(): Found<number> | null {
      return pressed;
    },
    /** A pedal pressed and let go: rest is where it is now. */
    pedal(taken: (id: string, axis: number) => boolean): Found<PedalBinding> | null {
      let best: Found<PedalBinding> | null = null;
      let most = MOVED;
      for (const [id, { low, high, now }] of ranges) {
        for (let axis = 0; axis < now.length; axis++) {
          const rest = now[axis]!;
          const full = rest - low[axis]! > high[axis]! - rest ? low[axis]! : high[axis]!;
          if (Math.abs(full - rest) <= most || taken(id, axis)) continue;
          most = Math.abs(full - rest);
          best = { id, value: { axis, rest, full } };
        }
      }
      return best;
    },
    /** Where every axis stands now, for the two ends of the wheel. */
    axes(): Map<string, number[]> {
      return new Map([...ranges].map(([id, { now }]) => [id, [...now]]));
    },
  };
}

/** The axis that differs most between the wheel held left and held right. */
export function findSteer(left: Map<string, number[]>, right: Map<string, number[]>): Found<SteerBinding> | null {
  let best: Found<SteerBinding> | null = null;
  let most = MOVED;
  for (const [id, values] of right) {
    values.forEach((value, axis) => {
      const from = left.get(id)?.[axis];
      if (from === undefined || Math.abs(value - from) <= most) return;
      most = Math.abs(value - from);
      best = { id, value: { axis, left: from, right: value } };
    });
  }
  return best;
}
