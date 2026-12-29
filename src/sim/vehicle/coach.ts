/**
 * What each hand and foot is doing, from the change `shift.ts` is making. The
 * gear coach, the hands and feet view and the replay all draw this, so none of
 * them keeps a clock of its own.
 */
import type { GearControl, PlayerState, ShiftPart, TextKey } from '../types.ts';
import { sampleScript, type ShiftChannels } from './shift.ts';

export type LimbControl = 'wheel' | 'bar' | 'floor' | 'clutch' | 'gear' | 'accelerator' | 'brake';

interface LimbPose {
  /** What the hand or foot is on. */
  on: LimbControl;
  /**
   * 0 to 1: how far a pedal, lever or grip is worked. On a foot gear lever it is
   * -1 pressed down to 1 lifted.
   */
  press: number;
  /** The one limb to outline. */
  lit: boolean;
}

export interface CoachPose {
  leftHand: LimbPose;
  rightHand: LimbPose;
  leftFoot: LimbPose;
  rightFoot: LimbPose;
  /** Part being worked, null between changes. */
  part: ShiftPart | null;
  text: TextKey | null;
  /** 0 to 1, fully down or squeezed. */
  clutch: number;
  lever: {
    from: number;
    to: number;
    /** 0 at `from`, 1 at `to`. */
    progress: number;
    /** Where the lever is in the gate. Without a gate, column 0 and the gear number as the row. */
    column: number;
    row: number;
  };
}

const limb = (): LimbPose => ({ on: 'wheel', press: 0, lit: false });

export function createCoachPose(): CoachPose {
  return {
    leftHand: limb(), rightHand: limb(), leftFoot: limb(), rightFoot: limb(),
    part: null, text: null, clutch: 0, lever: { from: 0, to: 0, progress: 0, column: 0, row: 0 },
  };
}

const channels: ShiftChannels = { clutch: 0, gear: 0, accelerator: 1, brake: 0, air: 0 };

function set(pose: LimbPose, on: LimbControl, press: number): void {
  pose.on = on;
  pose.press = press;
  pose.lit = false;
}

/** The lever on its way: out to the neutral line, across, then into the new gear. */
function placeLever(lever: CoachPose['lever'], gate: GearControl['gate']): void {
  const { from, to, progress } = lever;
  if (!gate) {
    lever.column = 0;
    lever.row = from + (to - from) * progress;
    return;
  }
  const neutral = gate[0];
  const a = gate[from] ?? neutral;
  const b = gate[to] ?? neutral;
  const line = neutral[1];
  const out = Math.abs(a[1] - line);
  const across = Math.abs(b[0] - a[0]);
  let left = progress * (out + across + Math.abs(b[1] - line));
  lever.column = a[0];
  lever.row = a[1];
  if (left <= out) {
    lever.row += Math.sign(line - a[1]) * left;
    return;
  }
  left -= out;
  lever.row = line;
  if (left <= across) {
    lever.column += Math.sign(b[0] - a[0]) * left;
    return;
  }
  lever.column = b[0];
  lever.row += Math.sign(b[1] - line) * (left - across);
}

/** Pass `out` to reuse it. */
export function coachPose(
  player: Pick<PlayerState, 'shift' | 'gear' | 'throttle' | 'brake'> & Partial<Pick<PlayerState, 'clutch'>>,
  control: GearControl,
  out: CoachPose = createCoachPose(),
): CoachPose {
  const { shift, throttle, brake, clutch = 0 } = player;
  const script = shift.kind && control.scripts[shift.kind];
  const step = script ? script.steps[sampleScript(script, shift.t, channels)] : null;
  const { lever, leftHand, rightHand, leftFoot, rightFoot } = out;
  // With a manual the clutch is the player's own pedal and no script runs.
  out.part = step ? step.part : clutch > 0 ? 'clutch' : null;
  out.text = step ? step.text : null;
  out.clutch = step ? channels.clutch : clutch;
  lever.from = step ? shift.from : player.gear;
  lever.to = step ? shift.to : player.gear;
  lever.progress = step ? channels.gear : 0;
  placeLever(lever, control.gate);

  const gas = step ? throttle * channels.accelerator : throttle;
  const braking = brake > 0 || shift.kind === 'stop';
  const moving = out.part === 'gear';

  switch (control.layout) {
    case 'hGate':
      set(leftHand, moving ? 'gear' : 'wheel', 0);
      set(rightHand, 'wheel', 0);
      set(leftFoot, 'clutch', out.clutch);
      set(rightFoot, braking ? 'brake' : 'accelerator', braking ? brake : gas);
      break;
    case 'footAllDown':
    case 'footOneDown': {
      // All down: a higher gear is pressed. One down: only first and neutral from it are.
      const higher = lever.to > lever.from;
      const down = control.layout === 'footAllDown' ? higher : !higher || lever.from === 0;
      set(leftHand, 'clutch', out.clutch);
      set(rightHand, braking ? 'brake' : 'accelerator', braking ? brake : gas);
      set(leftFoot, 'gear', moving ? (down ? -1 : 1) * Math.sin(Math.PI * lever.progress) : 0);
      set(rightFoot, 'brake', brake);
      break;
    }
    case 'gripTwist':
      // One hand squeezes, then twists the same grip.
      set(leftHand, moving ? 'gear' : 'clutch', out.clutch);
      set(rightHand, 'accelerator', gas);
      set(leftFoot, 'floor', 0);
      set(rightFoot, 'brake', brake);
      break;
    case 'none':
      set(leftHand, 'brake', brake);
      set(rightHand, braking ? 'brake' : 'accelerator', braking ? brake : gas);
      set(leftFoot, 'floor', 0);
      set(rightFoot, 'floor', 0);
      break;
  }

  const foot = control.layout === 'footAllDown' || control.layout === 'footOneDown';
  if (out.part === 'clutch') (control.clutch === 'leftHand' ? leftHand : leftFoot).lit = true;
  else if (out.part === 'gear') (foot ? leftFoot : leftHand).lit = true;
  else if (out.part === 'accelerator') (control.layout === 'hGate' ? rightFoot : rightHand).lit = true;
  else if (out.part === 'brake') rightFoot.lit = true;
  return out;
}
