/**
 * The gear coach: hands and feet in a small panel while driving, and large when
 * the game is stopped. It draws no 3D itself. After the main picture:
 *
 *   const coach = ui.coach.view();
 *   if (coach.visible) {
 *     controls.update(coach.pose);                                     // createControlsView
 *     renderer.inset(controls.scene, controls.camera, coach.rect!);
 *   }
 */
import { createComponent, render, type JSX } from '@solidjs/web';
import type { I18n } from '../../app/i18n.ts';
import type { RideState } from '../../render/player/controlsView.ts';
import type { Settings } from '../../app/save.ts';
import type { Gearbox, GearControl } from '../../sim/types.ts';
import { coachPose, createCoachPose, type CoachPose } from '../../sim/vehicle/coach.ts';
import { createShift, sampleScript, scriptSeconds, type ShiftChannels } from '../../sim/vehicle/shift.ts';
import { CoachLarge, type Moment, type Track } from './CoachLarge.tsx';
import { CoachPanel, type PanelRefs } from './CoachPanel.tsx';
import type { Picture } from './CoachPicture.tsx';
import * as model from './model.ts';
import { GearOffer, type GearChoice } from './GearOffer.tsx';

export type { CoachFlags, CoachKind, CoachWhy, Coached } from './model.ts';
export type { GearChoice } from './GearOffer.tsx';

export interface CoachFrame extends model.CoachFlags {
  player: model.CoachPlayer;
  control: GearControl;
  gearbox: Gearbox;
  /** A two-wheeler's brakes, throttle and foot. */
  ride?: RideState;
}

export interface CoachView {
  visible: boolean;
  why: model.CoachWhy | null;
  /** Where to draw, in CSS px of the page; null while hidden. */
  rect: DOMRect | null;
  pose: CoachPose;
}

export interface CoachOptions {
  i18n: I18n;
  settings: Settings;
  /** The saved counts, changed in place. Save them at scene end. */
  coached: () => model.Coached;
  /** A hint or a look is open. */
  busy: () => 'hint' | 'look' | null;
  reduced: () => boolean;
  /** Opens a menu, as the other screens do. */
  show(draw: () => JSX.Element): void;
  menuOpen: () => boolean;
}

/** Changes kept for the replay. */
const KEPT = 3;
/** Engine speed at the end of the arc. */
const RPM_FULL = 5000;

export function createGearCoach(root: HTMLElement, options: CoachOptions) {
  const { i18n, settings } = options;
  const host = document.createElement('div');
  root.append(host);
  const refs = {} as PanelRefs;
  const dispose = render(() => createComponent(CoachPanel, { i18n, refs }), host);

  const pose = createCoachPose();
  const channels: ShiftChannels = { clutch: 0, gear: 0, accelerator: 1, brake: 0, air: 0 };
  const shown: model.CoachPlayer = { shift: createShift(), gear: 0, throttle: 0, brake: 0, rpm: 0 };
  const view: CoachView = { visible: false, why: 'off', rect: null, pose };

  let changes: model.Change[] = [];
  /** The change under way: `late` when it began out of sight, so it is never shown. */
  let current: { kind: model.CoachKind; clean: boolean; late: boolean } | null = null;
  let count = 0;
  let control: GearControl | null = null;
  let word = '';
  let rpm = -1;
  let stillStep = '';
  let large: { picture: Picture; pose: CoachPose } | null = null;

  function setShown(why: model.CoachWhy | null): void {
    view.why = why;
    view.visible = why === null;
    refs.root.toggleAttribute('data-shown', view.visible);
  }

  /** With reduced motion every part stands still until the step ends. */
  function still(frame: CoachFrame): model.CoachPlayer {
    const { player } = frame;
    const script = player.shift.kind && frame.control.scripts[player.shift.kind];
    Object.assign(shown.shift, player.shift);
    if (script) shown.shift.t = model.stillT(script, player.shift.t);
    shown.gear = player.gear;
    shown.throttle = model.still(player.throttle);
    shown.brake = model.still(player.brake);
    shown.rpm = player.rpm;
    return shown;
  }

  function track(frame: CoachFrame): void {
    const { shift, throttle } = frame.player;
    if (shift.count < count) changes = [];
    // The large view and its sentences are the car's, so a two-wheeler keeps no change.
    if (shift.count > count && shift.kind && !model.onBars(frame.control) && modeFor(frame.gearbox, frame.control) !== 'off') {
      changes = [{ kind: shift.kind, from: shift.from, to: shift.to, throttle: Math.max(0.6, throttle) }, ...changes].slice(0, KEPT);
      current = { kind: model.kindOf(shift.kind), clean: true, late: false };
      const why = whyHidden(frame);
      current.late = why !== null && why !== 'learned';
    }
    count = shift.count;
  }

  const modeFor = (gearbox: CoachFrame['gearbox'], gears: GearControl) =>
    model.coachMode(settings.gearCoach, gearbox !== 'auto' || model.onBars(gears));

  function whyHidden(frame: CoachFrame): model.CoachWhy | null {
    const mode = modeFor(frame.gearbox, frame.control);
    return model.hiddenWhy(
      {
        mode,
        gearbox: frame.gearbox,
        control: frame.control,
        stage: model.stageOf(mode, options.coached(), current?.kind ?? null),
        busy: options.busy(),
      },
      frame,
      { width: innerWidth, height: innerHeight, textSize: parseFloat(getComputedStyle(document.documentElement).fontSize) },
    );
  }

  /** Once per drive step or frame. */
  function update(frame: CoachFrame): CoachView {
    control = frame.control;
    track(frame);
    const { player } = frame;
    const why = whyHidden(frame) ?? (current?.late && player.shift.kind ? 'late' : null);
    if (current && why) current.clean = false;
    if (current && !player.shift.kind) {
      const coached = options.coached();
      if (current.clean) coached[current.kind] = (coached[current.kind] ?? 0) + 1;
      current = null;
    }
    setShown(why);
    if (!view.visible) return view;

    const reduced = options.reduced();
    const seen = reduced ? still(frame) : player;
    coachPose(seen, frame.control, pose);
    const bike = Boolean(frame.ride) && model.onBars(frame.control);
    const words = bike
      ? model.bikeWords(pose, frame.ride!, seen.gear, frame.control.layout === 'none')
      : model.wordsFor(pose, seen.gear);
    const text = i18n.t(words.key, { gear: words.gear });
    if (text !== word) refs.word.textContent = word = text;
    refs.root.toggleAttribute('data-bike', bike);
    const mode = modeFor(frame.gearbox, frame.control);
    // A two-wheeler's idle words come and go with every lever: after the first lesson only a change is named.
    const told = bike
      ? mode === 'always' || Boolean(frame.intro) || Boolean(pose.text)
      : model.stageOf(mode, options.coached(), current?.kind ?? null) === 'words';
    refs.root.toggleAttribute('data-words', told);
    refs.root.dataset.hand = settings.leftHanded ? 'left' : 'right';
    refs.picture.paint(pose);
    // Still pictures: the arc moves only when the picture does.
    const step = `${player.shift.kind}${seen.shift.t}${seen.gear}`;
    const level = Math.round(Math.min(1, player.rpm / RPM_FULL) * 100) / 100;
    if (level !== rpm && (!reduced || step !== stillStep)) refs.rpm.style.strokeDashoffset = String(1 - (rpm = level));
    stillStep = step;
    return view;
  }

  function changeTrack(change: model.Change, gears: GearControl): Track {
    const script = gears.scripts[change.kind]!;
    const ends = model.stepEnds(script);
    const moment = (step: number, t: number): Moment => {
      const at = model.changePose(change, gears, t);
      return { step, pose: at, word: model.wordsFor(at, change.to), caption: model.captionFor(at, change.kind) };
    };
    const seconds = scriptSeconds(script);
    const still = (step: number) => moment(step, ends[step]);
    return {
      steps: ends.length,
      step: still,
      seconds,
      at(time) {
        const t = Math.min(time / seconds, ends[ends.length - 1]);
        const step = ends.findIndex((end) => t <= end);
        sampleScript(script, t, channels);
        return options.reduced() ? still(step) : moment(step, t);
      },
    };
  }

  function open(title: string, notes: string[], shownTrack: Track, back: () => void, more: { onEarlier?: () => void; done?: string }): void {
    options.show(() =>
      createComponent(CoachLarge, {
        i18n,
        title,
        notes,
        track: shownTrack,
        onShow: (picture, next) => (large = { picture, pose: next }),
        onBack() {
          large = null;
          back();
        },
        ...more,
      }),
    );
  }

  function showReplay(back: () => void, index = 0): void {
    const change = changes[index];
    if (!change || !control) return back();
    open(
      i18n.t(`gearCoach.title.${change.kind}`, { gear: change.to }),
      [i18n.t('gearCoach.slower'), i18n.t('drill.real_hand')],
      changeTrack(change, control),
      back,
      { onEarlier: changes.length > 1 ? () => showReplay(back, (index + 1) % changes.length) : undefined },
    );
  }

  return {
    update,
    /** What to draw now, in the drive or in the large view. */
    view(): CoachView {
      if (large) {
        view.visible = true;
        view.why = null;
        view.rect = large.picture.element.getBoundingClientRect();
        view.pose = large.pose;
        return view;
      }
      view.pose = pose;
      if (options.menuOpen()) setShown('menu');
      view.rect = view.visible ? refs.picture.element.getBoundingClientRect() : null;
      return view;
    },
    /** True once a change can be shown again. */
    get hasChange(): boolean {
      return changes.length > 0;
    },
    showReplay,
    /** "Look at the controls", with the car standing still. */
    showLesson(done: () => void): void {
      const steps = model.lessonSteps();
      const moment = (index: number): Moment => {
        const { key, word: name, pose: at } = steps[index];
        return { step: index, pose: at, word: name, caption: { key, gear: 0 } };
      };
      open(i18n.t('gearCoach.lesson.title'), [], { steps: steps.length, step: moment }, done, { done: i18n.t('gearCoach.lesson.done') });
    },
    showOffer(pick: (choice: GearChoice) => void): void {
      options.show(() => createComponent(GearOffer, { i18n, onPick: pick }));
    },
    /** A menu closed some other way. */
    closeLarge(): void {
      large = null;
    },
    /** For a new attempt. */
    reset(): void {
      changes = [];
      current = null;
      count = 0;
      setShown('off');
    },
    destroy(): void {
      large = null;
      dispose();
      host.remove();
    },
  };
}
