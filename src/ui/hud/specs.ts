import type { Control } from '../../input/index.ts';
import { mainKey } from '../../input/keys.ts';
import type { TextKey } from '../../sim/types.ts';
import type { IconName } from '../parts/icons.ts';
import type { ControlId } from './controls.ts';

export type Group = 'top' | 'side-left' | 'side-right' | 'steer' | 'pedals' | 'horn' | 'middle' | 'pause' | 'clutch' | 'knob';

export interface Spec {
  icon?: IconName;
  /** Word shown under the icon. */
  word?: TextKey;
  /** Spoken name, when the shown word is not enough. */
  name: TextKey;
  keys?: string;
  input?: Control;
  group: Group;
}

export const SPECS: Record<ControlId, Spec> = {
  leftMirror: { icon: 'sideMirrorLeft', word: 'hud.word_left_mirror', name: 'hud.left_mirror', keys: mainKey('leftMirror'), input: { look: 'leftMirror' }, group: 'side-left' },
  insideMirror: { icon: 'insideMirror', word: 'hud.word_inside_mirror', name: 'hud.inside_mirror', keys: mainKey('insideMirror'), input: { look: 'insideMirror' }, group: 'top' },
  rightMirror: { icon: 'sideMirrorRight', word: 'hud.word_right_mirror', name: 'hud.right_mirror', keys: mainKey('rightMirror'), input: { look: 'rightMirror' }, group: 'side-right' },
  roadMirror: { icon: 'roadMirror', word: 'hud.word_road_mirror', name: 'hud.road_mirror', keys: mainKey('roadMirror'), input: { look: 'roadMirror' }, group: 'top' },
  signalLeft: { icon: 'arrowLeft', name: 'hud.signal_left', keys: mainKey('signalLeft'), group: 'side-left' },
  lookLeft: { icon: 'lookLeft', word: 'hud.word_look_left', name: 'hud.left_shoulder', keys: `${mainKey('leftMirror')}+`, input: { look: 'leftShoulder' }, group: 'side-left' },
  lookRight: { icon: 'lookRight', word: 'hud.word_look_right', name: 'hud.right_shoulder', keys: `${mainKey('rightMirror')}+`, input: { look: 'rightShoulder' }, group: 'side-right' },
  signalRight: { icon: 'arrowRight', name: 'hud.signal_right', keys: mainKey('signalRight'), group: 'side-right' },
  steer: { name: 'hud.steer', keys: `${mainKey('left')} ${mainKey('right')}`, input: 'steer', group: 'steer' },
  brake: { word: 'hud.brake', name: 'hud.brake', keys: mainKey('brake'), input: 'brake', group: 'pedals' },
  accelerator: { word: 'hud.go', name: 'hud.go', keys: mainKey('go'), input: 'accelerator', group: 'pedals' },
  rearBrake: { word: 'hud.rear', name: 'hud.rear_brake', keys: mainKey('handbrake'), input: 'rearBrake', group: 'pedals' },
  rearLever: { icon: 'brake', word: 'hud.rear', name: 'hud.rear_brake', keys: mainKey('handbrake'), input: 'rearBrake', group: 'clutch' },
  frontBrake: { word: 'hud.front', name: 'hud.front_brake', keys: mainKey('brake'), input: 'frontBrake', group: 'pedals' },
  horn: { icon: 'horn', word: 'hud.horn', name: 'hud.horn', keys: mainKey('horn'), input: 'horn', group: 'horn' },
  beam: { icon: 'beam', name: 'hud.beam', keys: mainKey('beam'), input: 'beam', group: 'middle' },
  view: { icon: 'view', word: 'hud.view', name: 'hud.view', keys: mainKey('view'), group: 'middle' },
  handbrake: { icon: 'handbrake', word: 'hud.hand', name: 'hud.handbrake', keys: mainKey('handbrake'), input: 'handbrake', group: 'middle' },
  gear: { name: 'hud.gear', keys: mainKey('reverse'), group: 'middle' },
  holdSpeed: { name: 'hud.hold_speed', keys: mainKey('holdSpeed'), input: 'holdSpeed', group: 'middle' },
  door: { name: 'hud.door', keys: mainKey('door'), input: 'door', group: 'middle' },
  clutch: { word: 'hud.clutch', name: 'hud.clutch', keys: mainKey('clutch'), input: 'clutch', group: 'clutch' },
  gearKnob: { name: 'hud.gear', keys: `${mainKey('gearUp')} ${mainKey('gearDown')}`, group: 'knob' },
  pause: { icon: 'pause', name: 'hud.pause', keys: mainKey('pause'), group: 'pause' },
};
