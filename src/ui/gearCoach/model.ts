/** The rules of the gear coach, free of the DOM. */
import type { Gearbox, GearControl, PlayerState, ShiftKind, ShiftScript, TextKey } from '../../sim/types.ts';
import type { RideState } from '../../render/player/controlsView.ts';
import { coachPose, createCoachPose, type CoachPose } from '../../sim/vehicle/coach.ts';
import { createShift, sampleScript, scriptSeconds, type ShiftChannels } from '../../sim/vehicle/shift.ts';

/** `unset`: nothing chosen yet, so it follows the vehicle. */
export type CoachMode = 'unset' | 'off' | 'learning' | 'always';
export type CoachKind = 'moveOff' | 'up' | 'down' | 'stop';
/** Clean showings of each kind of change. */
export type Coached = Partial<Record<CoachKind, number>>;
export type Stage = 'words' | 'pictures' | 'gearOnly';

export const COACH_KINDS: readonly CoachKind[] = ['moveOff', 'up', 'down', 'stop'];
/** Clean showings with words, and how many more without. */
const WITH_WORDS = 3;
const WITH_PICTURES = 6;

export const kindOf = (kind: ShiftKind): CoachKind => (kind === 'reverse' ? 'moveOff' : kind);

/** With no change under way, the least learnt kind decides what stays on screen. */
export function stageOf(mode: CoachMode, coached: Coached, kind: CoachKind | null): Stage {
  if (mode === 'always') return 'words';
  if (mode === 'off') return 'gearOnly';
  const seen = kind ? (coached[kind] ?? 0) : Math.min(...COACH_KINDS.map((k) => coached[k] ?? 0));
  if (seen < WITH_WORDS) return 'words';
  return seen < WITH_PICTURES ? 'pictures' : 'gearOnly';
}

/** What the drive knows and the panel cannot see for itself. */
export interface CoachFlags {
  /** A moving road user is visible within 60 m. */
  near?: boolean;
  /** An unprompted scene. */
  unprompted?: boolean;
  /** The last 60 m before a bend or stop line. */
  ahead?: boolean;
  zone?: boolean;
  rewind?: boolean;
  /** The first minute or level 1.1. */
  intro?: boolean;
}

/** A two-wheeler's panel is on from the start, whatever the gearbox: the feet are never seen otherwise. */
export const onBars = ({ layout }: GearControl): boolean => layout !== 'hGate';

export function coachMode(mode: CoachMode, byHand: boolean): CoachMode {
  if (mode !== 'unset') return mode;
  return byHand ? 'learning' : 'off';
}

/** The mode the settings screen shows: a manual car and a two-wheeler start with the coach on. */
export const coachSetting = (settings: { gearCoach: CoachMode; gearbox: Gearbox; vehicle: string }): CoachMode =>
  coachMode(settings.gearCoach, settings.gearbox !== 'auto' || settings.vehicle !== 'car');

export interface Screen {
  width: number;
  height: number;
  /** Root font size in px: the phone's text size. */
  textSize: number;
}

export type CoachWhy =
  | 'off'
  | 'manual'
  | 'learned'
  | 'portrait'
  | 'short'
  | 'bigText'
  | 'hint'
  | 'look'
  | 'late'
  | 'menu'
  | keyof CoachFlags;

const FLAGS = ['intro', 'rewind', 'near', 'unprompted', 'ahead', 'zone'] as const;

/** Why the panel stays away, or null. */
export function hiddenWhy(
  now: { mode: CoachMode; gearbox: Gearbox; control: GearControl; stage: Stage; busy: 'hint' | 'look' | null },
  flags: CoachFlags,
  screen: Screen,
): CoachWhy | null {
  if (now.mode === 'off') return 'off';
  const bike = onBars(now.control);
  if (!bike && now.gearbox === 'manual') return 'manual';
  if (screen.height > screen.width) return 'portrait';
  if (screen.height < 360) return 'short';
  if (screen.textSize >= 16 * 1.3 - 0.01) return 'bigText';
  if (now.busy) return now.busy;
  const flag = FLAGS.find((name) => flags[name] && !(bike && name === 'intro'));
  if (flag) return flag;
  return !bike && now.stage === 'gearOnly' ? 'learned' : null;
}

export interface Words {
  key: TextKey;
  gear: number;
}

/** The short line: at most 3 words. */
export function wordsFor(pose: CoachPose, gear: number): Words {
  const to = pose.lever.to;
  const word = (name: string, shown = to): Words => ({ key: `gearCoach.word.${name}`, gear: shown });
  switch (pose.part === null ? null : pose.text) {
    case 'gears.clutchIn':
      return word('clutchIn');
    case 'gears.gear':
      return word(to < 0 ? 'intoReverse' : 'into');
    case 'gears.neutral':
      return word('intoNeutral');
    case 'gears.halfClutch':
      return word('halfClutch');
    case 'gears.accelerator':
      return word('accelerator');
    case 'gears.clutchOut':
      return word('clutchOut');
  }
  if (pose.rightFoot.on === 'brake' && pose.rightFoot.press > 0) return word('brake');
  return word(gear === 0 ? 'neutral' : gear < 0 ? 'reverse' : 'inGear', gear);
}

/** A two-wheeler's line: the change under way, else what the brakes, foot and throttle are doing. */
export function bikeWords(pose: CoachPose, ride: RideState, gear: number, stepless: boolean): Words {
  const bike = (name: string): Words => ({ key: `gearCoach.bike.${name}`, gear });
  if (pose.text === 'gears.clutchIn') return bike('clutchIn');
  if (pose.text === 'gears.accelerator') return bike('throttle');
  if (pose.text) return wordsFor(pose, gear);
  if (ride.footDown) return bike('footDown');
  const front = ride.front > 0.04;
  const rear = ride.rear > 0.04;
  // An auto has one brake, under the right foot: it is neither front nor rear.
  if (rear && pose.leftFoot.on === 'floor' && pose.rightFoot.on === 'brake') return { key: 'gearCoach.word.brake', gear };
  if (front || rear) return bike(front && rear ? 'both' : front ? 'front' : 'rear');
  if (pose.clutch > 0.5) return bike('clutchIn');
  if (ride.throttle > 0.04) return bike('throttle');
  return stepless ? bike('off') : wordsFor({ ...pose, part: null, rightFoot: { on: 'brake', press: 0, lit: false } }, gear);
}

/** The sentence under the large picture, for someone who has never driven. */
export function captionFor(pose: CoachPose, kind: ShiftKind): Words {
  const short = wordsFor(pose, pose.lever.to);
  let name = short.key.slice('gearCoach.word.'.length);
  if (kind === 'stop' && name === 'clutchIn') name = 'stopClutch';
  return { key: `gearCoach.say.${name}`, gear: short.gear };
}

/** A change kept for "Show that gear change again". */
export interface Change {
  kind: ShiftKind;
  from: number;
  to: number;
  throttle: number;
}

const channels: ShiftChannels = { clutch: 0, gear: 0, accelerator: 1, brake: 0, air: 0 };

/** Where each step that takes time ends, as `shift.t`. */
export function stepEnds(script: ShiftScript): number[] {
  const total = scriptSeconds(script);
  let done = 0;
  const ends: number[] = [];
  for (const { seconds } of script.steps) {
    if (!seconds) continue;
    done += seconds;
    // Just inside the step, so sampling still reads it and not the next one.
    ends.push(done / total - 1e-6);
  }
  return ends;
}

/** The end of the step that `t` is in: the still picture of it. */
export function stillT(script: ShiftScript, t: number): number {
  const ends = stepEnds(script);
  return ends.find((end) => t <= end) ?? ends[ends.length - 1];
}

/** Pedal presses that only say on or off, for still pictures. */
export const still = (press: number): number => (press > 0.05 ? 1 : 0);

export function changePose(change: Change, control: GearControl, t: number, out = createCoachPose()): CoachPose {
  const shift = { ...createShift(), kind: change.kind, from: change.from, to: change.to, t };
  const script = control.scripts[change.kind]!;
  sampleScript(script, t, channels);
  return coachPose(
    { shift, gear: channels.gear >= 1 ? change.to : change.from, throttle: change.throttle, brake: change.kind === 'stop' ? 1 : 0 },
    control,
    out,
  );
}

interface LessonStep {
  key: TextKey;
  word: Words;
  pose: CoachPose;
}

/** "Look at the controls", with the car standing: one control at a time. */
export function lessonSteps(): LessonStep[] {
  const step = (name: string, set: (pose: CoachPose) => void): LessonStep => {
    const pose = createCoachPose();
    pose.leftHand.on = 'wheel';
    pose.leftFoot.on = 'clutch';
    pose.rightFoot.on = 'accelerator';
    pose.lever = { from: 0, to: 0, progress: 0, column: 1, row: 1 };
    set(pose);
    return { key: `gearCoach.lesson.${name}`, word: { key: `gearCoach.part.${name}`, gear: 0 }, pose };
  };
  return [
    step('all', () => {}),
    step('clutch', (p) => {
      p.part = 'clutch';
      p.clutch = p.leftFoot.press = 1;
      p.leftFoot.lit = true;
    }),
    step('brake', (p) => {
      p.part = 'brake';
      p.rightFoot = { on: 'brake', press: 1, lit: true };
    }),
    step('accelerator', (p) => {
      p.part = 'accelerator';
      p.rightFoot = { on: 'accelerator', press: 1, lit: true };
    }),
    step('stick', (p) => {
      p.part = 'gear';
      p.clutch = p.leftFoot.press = 1;
      p.leftHand = { on: 'gear', press: 0, lit: true };
      p.lever = { from: 0, to: 1, progress: 1, column: 0, row: 0 };
    }),
    step('game', () => {}),
  ];
}

export type CoachPlayer = Pick<PlayerState, 'shift' | 'gear' | 'throttle' | 'brake' | 'rpm'>;
