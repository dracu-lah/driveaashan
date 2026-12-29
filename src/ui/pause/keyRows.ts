import { allKeys, type KeyAction, mainKey } from '../../input/keys.ts';
import type { TextKey } from '../../sim/types.ts';
import type { ControlId, RideId } from '../hud/controls.ts';

export interface KeyVehicle {
  controls: readonly ControlId[];
  ride?: RideId;
  /** A two-wheeler with a key for each brake. */
  split: boolean;
}

export interface KeyRow {
  name: TextKey;
  keys: string;
  /** The key is held down; the list says so. */
  hold?: boolean;
}

/** The keys that do something in this vehicle. */
export function keyRows({ controls, ride, split }: KeyVehicle): KeyRow[] {
  const has = (id: ControlId) => controls.includes(id);
  const hands = has('clutch');
  const knob = has('gearKnob');
  const reverse = has('gear') || (hands && !ride);
  const two = ride === 'scooter' || ride === 'motorcycle';
  const list = (...actions: KeyAction[]) => actions.flatMap(allKeys).join(', ');
  const row = (show: boolean, name: TextKey, keys: string, hold?: boolean): KeyRow[] => (show ? [{ name, keys, hold }] : []);
  return [
    ...row(true, 'hud.steer', [0, 1].flatMap((i) => [allKeys('left')[i], allKeys('right')[i]]).join(', ')),
    ...row(true, 'hud.go', list('go')),
    ...row(true, two && split ? 'hud.front_brake' : 'hud.brake', list('brake')),
    ...row(two && split, 'hud.rear_brake', list('handbrake')),
    ...row(has('handbrake'), 'hud.handbrake', list('handbrake')),
    ...row(hands, 'keys.clutch', list('clutch'), true),
    ...row(hands, 'keys.hold_clutch', list('holdClutch'), true),
    ...row(knob, 'hud.gear_up', list('gearUp')),
    ...row(knob, 'hud.gear_down', list('gearDown')),
    ...row(knob, 'keys.gears', `${mainKey('gears')}–${allKeys('gears').at(-1)}`),
    ...row(hands, 'keys.neutral', list('neutral')),
    ...row(reverse, hands ? 'keys.reverse_manual' : 'keys.reverse', list('reverse')),
    ...row(reverse && !hands && !knob, 'keys.drive', mainKey('gears')),
    ...row(has('holdSpeed'), 'hud.hold_speed', list('holdSpeed')),
    ...row(has('door'), 'hud.door', list('door')),
    ...row(has('signalLeft'), 'hud.signal_left', list('signalLeft')),
    ...row(has('signalRight'), 'hud.signal_right', list('signalRight')),
    ...row(has('leftMirror'), 'hud.left_mirror', list('leftMirror')),
    ...row(has('rightMirror'), 'hud.right_mirror', list('rightMirror')),
    ...row(has('insideMirror'), 'hud.inside_mirror', list('insideMirror')),
    ...row(has('roadMirror'), 'hud.road_mirror', list('roadMirror')),
    ...row(has('lookLeft'), 'hud.left_shoulder', list('leftMirror'), true),
    ...row(has('lookRight'), 'hud.right_shoulder', list('rightMirror'), true),
    ...row(true, 'hud.horn', list('horn')),
    ...row(has('beam'), 'hud.beam', list('beam')),
    ...row(true, 'hud.view', list('view')),
    ...row(true, 'hud.pause', list('pause')),
    ...row(true, 'keys.menus', `${['←', '↑', '→', '↓'].join(' ')}, ${list('confirm')}`),
  ];
}
