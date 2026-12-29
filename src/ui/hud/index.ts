/**
 * The driving HUD. `Hud` draws it from the model made here.
 * `update` is called once a frame: values that change that often go straight to the
 * element, the rest are signals.
 */
import type { Aside } from '../../app/company.ts';
import { createSignal, flush } from 'solid-js';
import type { I18n, Params } from '../../app/i18n.ts';
import type { Settings } from '../../app/save.ts';
import type { Input, KeyState } from '../../input/index.ts';
import { mainKey } from '../../input/keys.ts';
import { keyboardInUse } from '../parts/keyboardInUse.ts';
import { SELECT_SPEED } from '../../sim/vehicle/automatic.ts';
import { slideOf } from '../../input/manual.ts';
import { BARS_LOCK, WHEEL_LOCK } from '../../input/wheel.ts';
import type { Beam, GearRequest, Indicator, LookTarget, Selector, TextKey } from '../../sim/types.ts';
import type { ChipKey } from '../../audio/sounds.ts';
import { createChipStore } from '../soundPictures/store.ts';
import { CAR_AUTOMATIC, isHeavyRide, type ControlId, type RideId } from './controls.ts';
import { type HeavyState, type HeavyRefs, updateHeavy } from './heavy/update.ts';
import { createMirrors, MIRRORS, type MirrorId } from './mirrors.ts';
import { SPECS } from './specs.ts';

export type { ControlId } from './controls.ts';
export type { MirrorId } from './mirrors.ts';

export interface HudState {
  /** `World.time`, seconds. */
  time: number;
  kmh: number;
  /** The values `Input.read` returned, for the thumb mark and the pedal fill. */
  steer: number;
  /** The road wheels as a steering input: what turns the drawn wheel while no thumb is on it. */
  road?: number;
  throttle: number;
  /** `player.selector` and `player.gear`. */
  selector: Selector;
  gear: number;
  indicator: Indicator;
  /** Stays until the loop takes it away. `short` asks for the 3 word form. */
  hint?: { key: TextKey; params?: Params; short?: boolean } | null;
  aside?: Aside;
  /** The one amber control. */
  glow?: ControlId | null;
  waiting?: boolean;
  onYourOwn?: boolean;
  /** The amber button when the game waits for a tap. */
  offer?: 'carryOn' | 'showMe' | null;
  countdown?: number | null;
  viewLocked?: boolean;
  /** Standing and not yet touched: a word takes the place of the speed. */
  ready?: boolean;
  /** Only these are on screen; every control if absent. */
  controls?: readonly ControlId[];
  /** Shows the roadside mirror button. */
  roadMirror?: boolean;
  /** Manual: `DriveInput.clutch`, for the pad's fill. */
  clutch?: number;
  /** `player.stalled` and `gearAdvice()`: said when there is no other hint. */
  stalled?: boolean;
  advice?: TextKey | null;
  /** Auto-rickshaw: how near tipping, 1 the limit, negative in a left bend. */
  tip?: number;
  lifted?: boolean;
  /** Bus and lorry. */
  heavy?: HeavyState;
  /** A reveal is shown: every control but Pause is put away. */
  away?: boolean;
  /** False where no level or rule needs them: the indicator buttons are hidden, their keys still work. */
  signals?: boolean;
}

interface HudOptions {
  i18n: I18n;
  settings: Settings;
  input: Pick<Input, 'attach' | 'gear'> & Partial<Pick<Input, 'seeDoor' | 'turning'>>;
  onView(): void;
  onPause(): void;
  onOffer(offer: 'carryOn' | 'showMe'): void;
  controls?: readonly ControlId[];
  ride?: RideId;
  /** The headlights of a night pass; null by day, when there is no button. Read each frame. */
  beam?: () => Beam | null;
  /** A pad for each brake of a two-wheeler. Read again with the settings. */
  splitBrakes?: () => boolean;
  /** Where the uses of each control are counted, kept with the save. */
  coached?: () => Record<string, number | undefined>;
}

export interface HintState {
  key?: TextKey | null;
  short?: boolean;
  params?: Params;
  waiting?: boolean;
}

const SIDE: Partial<Record<LookTarget, MirrorId>> = {
  leftMirror: 'leftMirror',
  insideMirror: 'insideMirror',
  rightMirror: 'rightMirror',
  roadMirror: 'roadMirror',
};

/** How long a look over the shoulder counts as open. */
const SHOULDER_SECONDS = 2;
/** Steering input per second: the drawn wheel let go of goes back no faster than the road wheels. */
const WHEEL_RETURN = 2.5;
/** The wheel names itself until it has been turned once in this visit. */
let steered = false;
/** How long "Stop first" stays after reverse was asked for on the move, s. */
const STOP_FIRST_SECONDS = 2.5;
const TIP_NEAR = 0.7;
const TIP_DEGREES = 12;
/** Below this width there is room for one open mirror. */
const ONE_MIRROR_WIDTH = 800;
/** A control's word is shown until it has been used this often. */
const WORD_USES = 3;
const PAIRS: readonly (readonly ControlId[])[] = [['leftMirror', 'rightMirror'], ['lookLeft', 'lookRight']];
const START_KEYS: Params = {
  go: mainKey('go'), brake: mainKey('brake'), left: mainKey('left'), right: mainKey('right'),
  clutch: mainKey('clutch'), up: mainKey('gearUp'), down: mainKey('gearDown'),
};

export function createHud(options: HudOptions) {
  const { i18n, input } = options;
  const controls: readonly ControlId[] = [...(options.controls ?? CAR_AUTOMATIC), 'beam'];
  const [beam, setBeam] = createSignal<Beam | null>(null);

  /** Bumped on a language change, so every shown word is read again. */
  const [language, setLanguage] = createSignal(0);
  const [hand, setHand] = createSignal('right');
  const [larger, setLarger] = createSignal(false);
  const [bigMirrors, setBigMirrors] = createSignal(false);
  const [split, setSplit] = createSignal(false);
  const [wheel, setWheel] = createSignal(true);
  const bars = options.ride !== undefined && !isHeavyRide(options.ride);
  const opened = new Map(MIRRORS.map((id) => [id, createSignal(false)]));
  const [indicator, setIndicator] = createSignal<Indicator>('off');
  const [glow, setGlow] = createSignal<ControlId | null>(null);
  const [roadMirror, setRoadMirror] = createSignal(false);
  const [viewLocked, setViewLocked] = createSignal(false);
  const [gear, setGear] = createSignal('');
  /** A `HintState` as JSON, so an unchanged hint is not drawn again. */
  const [hint, setHint] = createSignal('{}');
  /** An `Aside` as JSON, or empty. */
  const [aside, setAside] = createSignal('');
  const [only, setOnly] = createSignal('');
  const [away, setAway] = createSignal(false);
  const [signals, setSignals] = createSignal(true);
  const [onYourOwn, setOnYourOwn] = createSignal(false);
  const [offer, setOffer] = createSignal<HudState['offer']>(null);
  const [countdown, setCountdown] = createSignal('');
  const chips = createChipStore((key) => i18n.t(key));
  const single = (): boolean => window.innerWidth < ONE_MIRROR_WIDTH;
  const mirrors = createMirrors(single);
  const counts: Record<string, number> = {};
  const uses = () => options.coached?.() ?? counts;

  /** Filled by the components as they render. */
  const refs = {} as { root: HTMLElement; speed: HTMLElement; nub?: HTMLElement; wheel?: HTMLElement; hint?: HTMLElement; fill?: HTMLElement; clutchFill?: HTMLElement; tip?: HTMLElement } & HeavyRefs;
  const buttons = new Map<ControlId, HTMLButtonElement>();
  const frames = new Map<MirrorId, HTMLElement>();

  let state: HudState | null = null;
  let seatUntil = -Infinity;
  let stopFirstUntil = -Infinity;
  let shoulderUntil = -Infinity;
  let shownSelector: Selector | null = null;
  let shownKmh: string | null = null;
  let shownSteer: number | null = null;
  let turned = 0;
  let turnedAt = 0;
  let shownThrottle: number | null = null;
  let shownClutch: number | null = null;
  let shownTip: number | null = null;
  const detach: (() => void)[] = [];
  let gearDetach: (() => void) | null = null;
  let signalDetach: (() => void)[] = [];

  /** A press on the lit signal turns it off. */
  const attachSignals = (on: Indicator): void => {
    for (const stop of signalDetach) stop();
    signalDetach = (['left', 'right'] as const).flatMap((side) => {
      const button = buttons.get(side === 'left' ? 'signalLeft' : 'signalRight');
      return button ? [input.attach(button, { indicator: on === side ? 'off' : side })] : [];
    });
  };

  const applySettings = (next: Settings): void => {
    mirrors.staysOpen = next.mirrorStaysOpen || next.biggerAndSlower;
    chips.setEnabled(next.soundPictures);
    setHand(next.leftHanded ? 'left' : 'right');
    setLarger(next.largerControls || next.biggerAndSlower);
    setBigMirrors(next.biggerAndSlower);
    setSplit(options.splitBrakes?.() ?? false);
    setWheel(next.steering === 'wheel');
    shownSteer = null;
    flush();
  };

  let fitted = '';
  let keptShort: TextKey | null = null;
  /** A line that would take a third row is said in its short form. */
  const fitHint = (): void => {
    const line = refs.hint;
    if (!line?.isConnected) return;
    const say = line.parentElement!;
    const sized = `${line.textContent}|${say.clientWidth}`;
    if (sized === fitted) return;
    fitted = sized;
    line.removeAttribute('data-tight');
    const style = getComputedStyle(line);
    const frame = parseFloat(style.paddingBlockStart) + parseFloat(style.paddingBlockEnd) + 2 * parseFloat(style.borderTopWidth);
    // A bus or a lorry needs the road above its bend: there a second line is already too much.
    const rows = isHeavyRide(options.ride) && window.innerWidth > window.innerHeight ? 1.5 : 2.5;
    line.toggleAttribute('data-tight', line.offsetHeight - frame > rows * parseFloat(style.lineHeight));
    // "Carry on" moves down only for a line so long that it would reach the button's place.
    refs.root.style.setProperty('--line-end', `${say.offsetTop + line.offsetTop + line.offsetHeight}px`);
  };

  /** Under the thumb the wheel shows the thumb's wish; else it follows whoever steers the road wheels. */
  const turnWheel = (next: HudState): void => {
    const passed = next.time - turnedAt;
    turnedAt = next.time;
    const wanted = next.road ?? next.steer;
    steered ||= Boolean(input.turning?.()) && Math.abs(next.steer) > 0.05;
    refs.root.toggleAttribute('data-steered', steered);
    if (input.turning?.()) turned = next.steer;
    // A clock that went back is a new scene.
    else if (passed < 0) turned = wanted;
    else turned += Math.max(-passed * WHEEL_RETURN, Math.min(passed * WHEEL_RETURN, wanted - turned));
    const angle = Math.round(turned * (bars ? BARS_LOCK : WHEEL_LOCK));
    if (angle !== shownSteer && refs.wheel) refs.wheel.style.transform = `rotate(${(shownSteer = angle)}deg)`;
  };

  function update(next: HudState): void {
    state = next;
    // Key names from the first frame on a computer, and gone once a pad is used.
    refs.root.toggleAttribute('data-keys', keyboardInUse());
    // An offer waits with the world's clock, so an open mirror would never close.
    if (next.offer && !offer()) {
      mirrors.clear();
      chips.clear();
    }
    mirrors.step(next.time, (id) => buttons.get(id)?.hasAttribute('data-pressed') ?? false);

    // A finished pass gives the room back to "Carry on".
    const reversing = next.selector === 'R' && !next.offer;
    for (const [id, [, setOpen]] of opened) {
      // In reverse the side mirrors stay open without a press.
      const back = reversing && (id === 'leftMirror' || id === 'rightMirror');
      setOpen(mirrors.isOpen(id) || back);
    }

    const kmh = next.ready ? i18n.t('hud.ready') : String(Math.round(Math.abs(next.kmh)));
    if (kmh !== shownKmh) {
      refs.speed.textContent = shownKmh = kmh;
      refs.speed.parentElement!.toggleAttribute('data-ready', Boolean(next.ready));
    }
    if (wheel()) turnWheel(next);
    else {
      const steer = Math.round(next.steer * 72);
      if (steer !== shownSteer && refs.nub) refs.nub.style.transform = `translateX(${(shownSteer = steer)}px)`;
    }
    const throttle = Math.round(next.throttle * 100);
    if (throttle !== shownThrottle && refs.fill) refs.fill.style.transform = `scaleY(${(shownThrottle = throttle) / 100})`;

    // Empty with the pedal up; its edge is where the thumb stands.
    const clutch = Math.round((1 - slideOf(next.clutch ?? 0)) * 100);
    if (clutch !== shownClutch && refs.clutchFill) refs.clutchFill.style.transform = `scaleY(${(shownClutch = clutch) / 100})`;

    if (refs.tip) {
      const share = Math.round(Math.max(-1.25, Math.min(1.25, next.tip ?? 0)) * 20) / 20;
      const state = next.lifted ? 'lifted' : Math.abs(share) >= TIP_NEAR ? 'near' : 'calm';
      if (refs.tip.dataset.state !== state) refs.tip.dataset.state = state;
      if (share !== shownTip) {
        shownTip = share;
        refs.tip.style.setProperty('--share', String(Math.abs(share) / 1.25));
        // The icon leans to the outside, about the wheel that stays down.
        refs.tip.style.setProperty('--lean', `${-share * TIP_DEGREES}deg`);
        refs.tip.style.setProperty('--pivot', share > 0 ? '23%' : '77%');
      }
    }

    if (isHeavyRide(options.ride) && next.heavy) {
      input.seeDoor?.(next.heavy.door);
      updateHeavy(refs, buttons, next.heavy, next.kmh);
    }

    // A two-wheeler or a gripped gearbox in no gear is in neutral, whatever an untouched selector says.
    const neutral = options.ride === 'scooter' || options.ride === 'motorcycle' || controls.includes('clutch') || controls.includes('gearKnob');
    setGear(next.gear > 0 ? String(next.gear) : next.gear < 0 ? 'R' : neutral ? 'N' : next.selector);
    // The reverse lever is lit only while the vehicle is in reverse.
    if (controls.includes('gearKnob')) buttons.get('gear')?.setAttribute('aria-pressed', String(next.selector === 'R'));
    if (next.selector !== shownSelector) {
      shownSelector = next.selector;
      const button = buttons.get('gear');
      gearDetach?.();
      gearDetach = button ? input.attach(button, { gear: next.selector === 'D' ? 'R' : 'D' }) : null;
    }
    // `indicator()` still reads the old value here, because only `flush` commits it.
    if (next.indicator !== indicator()) attachSignals(next.indicator);
    setIndicator(next.indicator);

    setGlow(next.glow ?? null);
    setOnly(next.controls?.join(' ') ?? '');
    setAway(Boolean(next.away));
    setSignals(next.signals !== false);
    setBeam(options.beam?.() ?? null);
    setRoadMirror(Boolean(next.roadMirror));
    setViewLocked(Boolean(next.viewLocked));

    const seat = next.time < seatUntil;
    const gearbox = next.stalled ? (options.ride ? 'gears.stalled_bars' : 'gears.stalled') : next.advice;
    const stopFirst = next.time < stopFirstUntil;
    let key = seat ? 'hud.seat_here' : stopFirst ? 'gears.stopFirst' : (next.hint?.key ?? (next.waiting ? 'hud.wait' : (gearbox ?? null)));
    let params = next.hint?.params;
    const air = next.heavy?.air;
    if (!key && air !== undefined && air < next.heavy!.airWarn) key = 'hud.air_low';
    else if (!key && next.heavy?.hot) key = 'hud.brakes_hot';
    // "Press" and "touch" say nothing to a player at a keyboard.
    if ((key === 'drive.press_to_go' || key === 'drive.touch_to_start') && keyboardInUse()) {
      key = controls.includes('clutch') ? 'drive.keys_manual' : 'drive.keys';
      params = START_KEYS;
    }
    if (key?.startsWith('gears.go_') && keyboardInUse()) {
      key = `${key}_key` as TextKey;
      params = START_KEYS;
    }
    if (key === 'drive.slide_to_steer' && keyboardInUse()) {
      key = 'drive.keys_steer';
      params = START_KEYS;
    }
    if (key === 'drive.slide_to_steer' && wheel()) key = 'drive.turn_to_steer';
    // Once a mirror has shortened a line it stays short: it does not flip back and forth.
    const short = !seat && (Boolean(next.hint?.short) || key === keptShort);
    setHint(JSON.stringify({ key, short, params, waiting: Boolean(next.waiting) } satisfies HintState));

    setAside(next.aside ? JSON.stringify(next.aside) : '');
    setOnYourOwn(Boolean(next.onYourOwn));
    setOffer(next.offer ?? null);
    setCountdown(next.countdown ? String(next.countdown) : '');
    flush();
    fitHint();
    const long = key && key !== keptShort && [...opened.values()].some(([isOpen]) => isOpen()) ? refs.hint?.querySelector('.long') : null;
    if (long && getComputedStyle(long).display === 'none') keptShort = key;
    else if (key !== keptShort) keptShort = null;
  }

  const model = {
    controls,
    refs,
    buttons,
    frames,
    chips: chips.list,
    hand,
    larger,
    bigMirrors,
    split,
    wheel,
    bars,
    ride: options.ride,
    beam,
    glow,
    roadMirror,
    viewLocked,
    gear,
    hint,
    aside,
    onYourOwn,
    offer,
    countdown,
    open: (id: MirrorId): boolean => opened.get(id)![0](),
    off: (id: ControlId): boolean =>
      (away() && id !== 'pause') ||
      // The night button is there whatever a level hides.
      (id === 'beam' ? !beam() : (!signals() && (id === 'signalLeft' || id === 'signalRight')) || (only() !== '' && !only().split(' ').includes(id))),
    blinks: (id: ControlId): boolean => (id === 'signalLeft' && indicator() === 'left') || (id === 'signalRight' && indicator() === 'right'),
    t: (key: string, params?: Params): string => {
      language();
      return i18n.t(key, params);
    },
    flick(request: GearRequest): void {
      options.input.gear(request);
    },
    short: (key: string, params?: Params): string => {
      language();
      return i18n.short(key, params);
    },
    mark: (key: string) => {
      language();
      return i18n.line(key)?.mark;
    },
    /** The automatic refuses reverse on the move; the button says why. */
    askGear(): void {
      if (controls.includes('gearKnob') || state?.selector !== 'D' || Math.abs(state.kmh) < SELECT_SPEED * 3.6) return;
      stopFirstUntil = state.time + STOP_FIRST_SECONDS;
    },
    press(id: ControlId): void {
      if (id === 'pause') options.onPause();
      if (id !== 'view') return;
      if (state?.viewLocked) seatUntil = state.time + 2.5;
      else options.onView();
    },
    takeOffer(): void {
      if (state?.offer) options.onOffer(state.offer);
    },
  };

  return {
    model,
    /** Call once `Hud` is on the page. */
    mounted(): void {
      for (const [id, button] of buttons) {
        const control = SPECS[id].input;
        if (control) detach.push(input.attach(button, control));
        if (!SPECS[id].word && id !== 'steer' && id !== 'gear') continue;
        // A left and right pair keeps its words until both have been used, so one side never goes bare first.
        const used = (): void => {
          const pair = PAIRS.find((ids) => ids.includes(id))?.filter((other) => buttons.has(other)) ?? [id];
          const done = pair.every((other) => (uses()[`word.${other}`] ?? 0) >= WORD_USES);
          for (const other of pair) buttons.get(other)!.toggleAttribute('data-used', done);
        };
        const count = (): void => {
          const counted = uses();
          counted[`word.${id}`] = (counted[`word.${id}`] ?? 0) + 1;
        };
        // The word goes when the thumb lifts, so nothing moves under it.
        button.addEventListener('pointerdown', count);
        button.addEventListener('pointerup', used);
        used();
      }
      attachSignals('off');
    },
    get element(): HTMLElement {
      return refs.root;
    },
    chips: {
      /** The air gauge already shows low air. */
      show: (keys: ChipKey[], time: number): void => chips.show(keys.filter((key) => !isHeavyRide(options.ride) || key !== 'chip.airLow'), time),
      setEnabled: chips.setEnabled,
      clear: chips.clear,
      destroy: (): void => refs.root.querySelector('.sound-pictures')?.remove(),
    },
    update,
    keyState: (): KeyState => ({ hands: controls.includes('clutch'), selector: shownSelector ?? 'D', indicator: indicator() }),
    /** What the gear coach gives way to. */
    busy(): 'hint' | 'look' | null {
      const shoulder = (['lookLeft', 'lookRight'] as const).some((id) => buttons.get(id)?.hasAttribute('data-pressed'));
      const keyed = state !== null && state.time < shoulderUntil;
      if (shoulder || keyed || [...opened.values()].some(([isOpen]) => isOpen())) return 'look';
      return (JSON.parse(hint()) as HintState).key ? 'hint' : null;
    },
    refresh(): void {
      setLanguage((n) => n + 1);
      chips.clear();
      flush();
      if (state) update(state);
    },
    applySettings,
    /** Call with `DriveInput.look` of each step, so touch and keys open the same mirrors. */
    look(target: LookTarget | null): void {
      const id = target && SIDE[target];
      if (id) mirrors.look(id);
      else if (target && state) shoulderUntil = state.time + SHOULDER_SECONDS;
    },
    /** Where the renderer draws an open mirror, or null when it is closed. */
    mirrorRect(id: MirrorId): DOMRect | null {
      const frame = frames.get(id)!;
      return frame.hasAttribute('data-open') ? frame.getBoundingClientRect() : null;
    },
    setVisible(visible: boolean): void {
      refs.root.hidden = !visible;
    },
    /** For a new attempt. */
    reset(): void {
      mirrors.clear();
      chips.clear();
      seatUntil = shoulderUntil = -Infinity;
      state = null;
    },
    destroy(): void {
      for (const stop of [...detach, ...signalDetach, gearDetach]) stop?.();
    },
  };
}

export type Hud = ReturnType<typeof createHud>;
export type HudModel = Hud['model'];
