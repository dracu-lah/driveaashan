/**
 * The clutch: the third source of input. On a touch screen the thumb presses the
 * pad to put the pedal fully down and slides up to let it out. Where the control says it stays
 * (`data-stays`), a pedal that was slid keeps its place when the thumb leaves; a press that
 * never slid comes up. On a keyboard the clutch
 * key holds it down and it comes up slowly when let go, so that it passes the bite; another
 * key keeps it where it is.
 */
import { approach } from './keyboard.ts';
import type { Actions } from './index.ts';
import { isKey } from './keys.ts';

/**
 * The slide: thumb travel up in CSS px against the pedal, 1 fully down. The part
 * where cars bite gets most of it, so that a slow thumb can hold the bite.
 */
const SLIDE: readonly (readonly [travel: number, pedal: number])[] = [[0, 1], [20, 0.8], [140, 0.35], [180, 0]];
const FULL = SLIDE[SLIDE.length - 1]![0];

function pedalAt(travel: number): number {
  for (let i = 1; i < SLIDE.length; i++) {
    const [to, pedal] = SLIDE[i]!;
    const [from, was] = SLIDE[i - 1]!;
    if (travel <= to) return was + ((pedal - was) * Math.max(0, travel - from)) / (to - from);
  }
  return 0;
}

/** How far up the slide this pedal position is, 0 to 1. */
export function slideOf(pedal: number): number {
  for (let i = 1; i < SLIDE.length; i++) {
    const [to, low] = SLIDE[i]!;
    const [from, high] = SLIDE[i - 1]!;
    if (pedal >= low) return (from + ((to - from) * (high - Math.min(high, pedal))) / (high - low)) / FULL;
  }
  return 1;
}
/** Thumb travel that makes a press a slide, px. */
const SLID = 8;
/** Seconds for the pedal to come up after the thumb leaves, and after the key. */
const LIFT = 0.15;
const KEY_LIFT = 2;

export function createManual(target: Window, actions: Actions) {
  const detachers = new Set<() => void>();
  let pointer: number | null = null;
  let startY = 0;
  let level = 0;
  let slid = false;
  let key = false;
  let keyed = false;
  /** The hold key keeps the pedal where it is. */
  let holding = false;
  /** Set when the player was lost with the pedal down. */
  let stuck = false;

  const onKey = (event: KeyboardEvent): void => {
    const { code, type } = event;
    // A release still counts with Ctrl down, or the pedal would stick.
    if (type === 'keydown' && (event.ctrlKey || event.metaKey || event.altKey)) return;
    if (isKey('clutch', code)) {
      key = type === 'keydown';
      if (key) {
        keyed = true;
        stuck = false;
      }
    } else if (isKey('holdClutch', code)) holding = type === 'keydown';
    else if (type === 'keydown' && !event.repeat && isKey('gearUp', code)) actions.gear('up');
    else if (type === 'keydown' && !event.repeat && isKey('gearDown', code)) actions.gear('down');
  };
  target.addEventListener('keydown', onKey);
  target.addEventListener('keyup', onKey);

  const attach = (element: HTMLElement): (() => void) => {
    const listeners = new AbortController();
    const { signal } = listeners;
    element.style.touchAction = 'none';
    element.style.userSelect = 'none';
    element.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== 0 || pointer !== null) return;
        event.preventDefault();
        element.setPointerCapture(event.pointerId);
        element.setAttribute('data-pressed', '');
        pointer = event.pointerId;
        startY = event.clientY;
        level = 1;
        keyed = stuck = slid = false;
      },
      { signal },
    );
    element.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerId !== pointer) return;
        level = pedalAt(startY - event.clientY);
        slid ||= startY - event.clientY > SLID;
      },
      { signal },
    );
    const end = (event: PointerEvent, lost: boolean): void => {
      if (event.pointerId !== pointer) return;
      pointer = null;
      element.removeAttribute('data-pressed');
      // With the wheel on the same thumb, a pedal slid to a place stays there.
      if (!lost) stuck = slid && element.dataset.stays !== undefined;
      // A touch the system took away is not the foot lifting: the pedal stays down.
      if (lost) {
        level = 1;
        stuck = true;
      }
    };
    element.addEventListener('pointerup', (event) => end(event, false), { signal });
    element.addEventListener('pointercancel', (event) => end(event, true), { signal });
    element.addEventListener('lostpointercapture', (event) => end(event, true), { signal });
    element.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
    const detach = (): void => {
      listeners.abort();
      pointer = null;
      level = 0;
      detachers.delete(detach);
    };
    detachers.add(detach);
    return detach;
  };

  return {
    attach,
    /** The pedal after one step, 1 fully down. */
    read(dt: number): number {
      if (key) level = 1;
      else if (pointer === null && !stuck && !holding) level = approach(level, 0, dt / (keyed ? KEY_LIFT : LIFT));
      return level;
    },
    /** The page lost the player: a pressed pedal stays down, so nothing lurches. */
    release(): void {
      if (key || pointer !== null) {
        level = 1;
        stuck = true;
      }
      key = holding = false;
      pointer = null;
    },
    reset(): void {
      key = keyed = stuck = holding = false;
      pointer = null;
      level = 0;
    },
    destroy(): void {
      for (const detach of detachers) detach();
      target.removeEventListener('keydown', onKey);
      target.removeEventListener('keyup', onKey);
    },
  };
}
