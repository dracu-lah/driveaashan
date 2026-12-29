/**
 * Menus from a pad or wheel, and button names that follow the last device used.
 * It runs on screen frames, because the game stops reading input while paused.
 */
import { PAD_BUTTONS } from './gamepad.ts';
import { loadProfiles, type Pads } from './gamepadProfile.ts';

/** Sent after the setup screen saves, so the running source reads it again. */
export const PROFILES_CHANGED = 'vd-devices';

type Device = 'touch' | 'keys' | 'pad' | 'wheel';
type Move = 'back' | 'next' | 'confirm' | 'leave' | 'less' | 'more';

const PAD_NAMES: Record<string, string> = {
  horn: 'A', handbrake: 'B', view: 'Y', pause: 'Menu', brake: 'LT', accelerator: 'RT', clutch: 'LB', gearKnob: 'RB X',
  signalLeft: 'D←', signalRight: 'D→', gear: 'D↑↓', steer: 'L', leftMirror: 'R←', rightMirror: 'R→', insideMirror: 'R↑',
  lookLeft: 'R←+', lookRight: 'R→+', roadMirror: 'R3',
};

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select, a[href]';

export function createPadMenu(target: Window, reload: () => void) {
  const was = new Set<Move>();
  let frame: number | null = null;
  let device: Device = 'touch';
  let scoped: Element | null = null;
  const keys = new WeakMap<Element, string>();
  const page = target.document;

  const scope = (): Element | null => {
    const dialogs = page.querySelectorAll('dialog[open]');
    return dialogs[dialogs.length - 1] ?? page.querySelector('.start');
  };

  const label = (): void => {
    const hud = page.querySelector('.hud');
    if (!hud) return;
    if (device !== 'wheel') hud.toggleAttribute('data-keys', device !== 'touch');
    else hud.removeAttribute('data-keys');
    for (const button of hud.querySelectorAll<HTMLElement>('.control')) {
      if (!keys.has(button)) keys.set(button, button.dataset.key ?? '');
      const id = /control-(\w+)/.exec(button.className)?.[1] ?? '';
      const key = device === 'pad' ? (PAD_NAMES[id] ?? '') : keys.get(button)!;
      if (key) button.dataset.key = key;
      else delete button.dataset.key;
    }
  };

  const use = (next: Device): void => {
    if (next === device) return;
    device = next;
    page.documentElement.dataset.input = next;
    label();
  };

  const act = (move: Move, within: Element): void => {
    const focused = page.activeElement as HTMLElement | null;
    if (move === 'leave') {
      (focused ?? within).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      return;
    }
    const items = [...within.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((item) => item.getClientRects().length > 0);
    const at = focused ? items.indexOf(focused) : -1;
    if (move === 'confirm') return (items[at] ?? items[0])?.click();
    if ((move === 'less' || move === 'more') && focused instanceof HTMLInputElement && focused.type === 'range') {
      if (move === 'less') focused.stepDown();
      else focused.stepUp();
      focused.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const step = move === 'back' || move === 'less' ? -1 : 1;
    items[at < 0 ? 0 : (at + step + items.length) % items.length]?.focus();
  };

  const poll = (): void => {
    const pads: Pads = target.navigator.getGamepads?.() ?? [];
    const profiles = loadProfilesOnce();
    const now = new Set<Move>();
    let any = false;
    for (const pad of pads) {
      if (!pad) continue;
      any = true;
      const profile = profiles[pad.id];
      const down = (index: number | undefined): boolean => index !== undefined && Boolean(pad.buttons[index]?.pressed);
      if (profile) {
        const { buttons, steer } = profile;
        if (down(buttons.down)) now.add('back');
        if (down(buttons.up)) now.add('next');
        if (down(buttons.horn)) now.add('confirm');
        if (down(buttons.pause)) now.add('leave');
        const turned = steer ? (pad.axes[steer.axis] ?? 0) : 0;
        if (pad.buttons.some((b) => b.pressed) || Math.abs(turned) > 0.3) use('wheel');
      } else if (pad.mapping === 'standard') {
        const x = pad.axes[0] ?? 0;
        const y = pad.axes[1] ?? 0;
        if (down(PAD_BUTTONS.drive) || y < -0.6) now.add('back');
        if (down(PAD_BUTTONS.reverse) || y > 0.6) now.add('next');
        if (down(PAD_BUTTONS.indicatorLeft) || x < -0.6) now.add('less');
        if (down(PAD_BUTTONS.indicatorRight) || x > 0.6) now.add('more');
        if (down(PAD_BUTTONS.horn)) now.add('confirm');
        if (down(PAD_BUTTONS.handbrake) || down(PAD_BUTTONS.pause)) now.add('leave');
        if (pad.buttons.some((b) => b.pressed) || pad.axes.some((a) => Math.abs(a) > 0.5)) use('pad');
      }
    }
    const within = scope();
    // A menu opened by this same press must not be closed by it.
    const settled = within !== null && within === scoped;
    scoped = within;
    // The setup screen reads the raw controls itself.
    if (within && settled && !within.matches('[data-pad-raw]')) {
      for (const move of now) if (!was.has(move)) act(move, within);
    } else if (!within && now.has('confirm') && !was.has('confirm')) {
      page.querySelector<HTMLElement>('.hud-offer:not([hidden])')?.click();
    }
    was.clear();
    for (const move of now) was.add(move);
    frame = any ? target.requestAnimationFrame(poll) : null;
  };

  let cached: ReturnType<typeof loadProfiles> | null = null;
  const loadProfilesOnce = () => (cached ??= loadProfiles(target.localStorage));

  const start = (): void => {
    frame ??= target.requestAnimationFrame(poll);
  };
  const changed = (): void => {
    cached = null;
    reload();
  };
  const pointer = (): void => use('touch');
  const key = (event: Event): void => {
    if (event.isTrusted) use('keys');
  };
  target.addEventListener('gamepadconnected', start);
  target.addEventListener(PROFILES_CHANGED, changed);
  target.addEventListener('pointerdown', pointer, true);
  target.addEventListener('keydown', key, true);

  return {
    destroy(): void {
      if (frame !== null) target.cancelAnimationFrame(frame);
      frame = null;
      target.removeEventListener('gamepadconnected', start);
      target.removeEventListener(PROFILES_CHANGED, changed);
      target.removeEventListener('pointerdown', pointer, true);
      target.removeEventListener('keydown', key, true);
    },
  };
}
