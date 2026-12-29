import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFullScreen, LEFT_AFTER } from '../../src/app/fullScreen.ts';
import { defaultData, openSave, SAVE_KEY } from '../../src/app/save.ts';
import { createTurnGate } from '../../src/app/turnGate.ts';

interface Phone {
  touch?: boolean;
  installed?: boolean;
  portrait?: boolean;
  /** An iPhone has neither full screen nor a lock. */
  missing?: boolean;
  refused?: boolean;
  /** What the tab kept before a reload. */
  tab?: Map<string, string>;
}

function fake({ touch = true, installed = false, portrait = false, missing = false, refused = false, tab = new Map<string, string>() }: Phone = {}) {
  const settings = defaultData().settings;
  const keep = vi.fn();
  const listeners = new Map<string, ((event: unknown) => void)[]>();
  const listen = (type: string, listener: (event: unknown) => void) => listeners.set(type, [...(listeners.get(type) ?? []), listener]);
  const fire = (type: string, event: unknown = {}) => listeners.get(type)?.forEach((listener) => listener(event));
  const no = () => Promise.reject(new Error('refused'));
  const request = vi.fn(() => {
    if (refused) return no();
    page.fullscreenElement = root;
    fire('fullscreenchange');
    return Promise.resolve();
  });
  const root = missing ? {} : { requestFullscreen: request };
  const page = {
    documentElement: root,
    fullscreenElement: null as object | null,
    fullscreenEnabled: !missing,
    visibilityState: 'visible',
    addEventListener: listen,
    exitFullscreen: vi.fn(() => {
      page.fullscreenElement = null;
      fire('fullscreenchange');
      return Promise.resolve();
    }),
  };
  const lock = vi.fn(() => (refused ? no() : Promise.resolve()));
  const unlock = vi.fn();
  const view = {
    navigator: {},
    screen: { orientation: missing ? { unlock } : { lock, unlock } },
    sessionStorage: { getItem: (key: string) => tab.get(key) ?? null, setItem: (key: string, value: string) => void tab.set(key, value) },
    matchMedia: (query: string) => ({
      matches: query.includes('pointer') ? touch : query.includes('display-mode') ? installed : portrait,
    }),
    addEventListener: listen,
  };
  const screen = createFullScreen({ settings: () => settings, keep, page: page as unknown as Document, view: view as unknown as Window });
  return {
    screen,
    settings,
    keep,
    page,
    request,
    lock,
    unlock,
    tab,
    tap: (onButton = false) => fire('pointerup', { target: { closest: () => (onButton ? {} : null) } }),
    /** Back gesture, or the browser's own button. */
    leave() {
      page.fullscreenElement = null;
      fire('fullscreenchange');
    },
    hide() {
      page.visibilityState = 'hidden';
      fire('visibilitychange');
    },
  };
}

const answered = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('full screen on a phone', () => {
  it('asks inside the tap, then turns the screen sideways', async () => {
    const phone = fake();
    phone.screen.playing();
    expect(phone.request).toHaveBeenCalledWith({ navigationUI: 'hide' });
    await answered();
    expect(phone.lock).toHaveBeenCalledWith('landscape');
  });

  it('goes on quietly when refused', async () => {
    const phone = fake({ refused: true, portrait: true });
    phone.screen.playing();
    await answered();
    expect(phone.screen.full).toBe(false);
    expect(phone.screen.settling).toBe(false);
    expect(phone.screen.wrongWay).toBe(true);
    expect(phone.settings.fullScreen).toBe(true);
  });

  it('asks nothing where the browser has none, and hides the button', () => {
    const phone = fake({ missing: true });
    phone.screen.playing();
    phone.tap();
    expect(phone.screen.available).toBe(false);
    expect(phone.request).not.toHaveBeenCalled();
  });

  it('leaves the installed app to its manifest, and frees it for somebody who plays upright', async () => {
    const phone = fake({ installed: true });
    expect(phone.screen.available).toBe(false);
    phone.screen.playing();
    expect(phone.request).not.toHaveBeenCalled();
    expect(phone.lock).toHaveBeenCalledWith('landscape');
    phone.settings.screen = 'held';
    phone.screen.apply();
    await answered();
    expect(phone.lock).toHaveBeenLastCalledWith('any');
  });

  it('does nothing by itself on a computer, where the button still works', async () => {
    const computer = fake({ touch: false, portrait: true });
    computer.screen.playing();
    computer.tap();
    expect(computer.request).not.toHaveBeenCalled();
    expect(computer.screen.wrongWay).toBe(false);
    computer.screen.toggle();
    await answered();
    expect(computer.screen.full).toBe(true);
    expect(computer.lock).not.toHaveBeenCalled();
  });

  it('comes back on the next tap after the page is loaded again', () => {
    const before = fake();
    before.screen.playing();
    const after = fake({ tab: before.tab });
    after.tap();
    expect(after.request).toHaveBeenCalledOnce();
  });

  it('asks nothing on a tap before anything was played', () => {
    const phone = fake();
    phone.tap();
    expect(phone.request).not.toHaveBeenCalled();
  });

  it('is not forced again once the player has left it', async () => {
    const phone = fake();
    phone.screen.playing();
    await answered();
    phone.leave();
    phone.tap();
    await vi.advanceTimersByTimeAsync(LEFT_AFTER);
    expect(phone.settings.fullScreen).toBe(false);
    expect(phone.keep).toHaveBeenCalledOnce();
    phone.tap();
    phone.screen.playing();
    expect(phone.request).toHaveBeenCalledOnce();
  });

  it('does not take another app over the game for leaving', async () => {
    const phone = fake();
    phone.screen.playing();
    await answered();
    phone.leave();
    phone.hide();
    await vi.advanceTimersByTimeAsync(LEFT_AFTER);
    expect(phone.settings.fullScreen).toBe(true);
    phone.tap();
    expect(phone.request).toHaveBeenCalledTimes(2);
  });

  it('switches both ways with the button, and remembers', async () => {
    const phone = fake();
    phone.screen.playing();
    await answered();
    phone.screen.toggle();
    await vi.advanceTimersByTimeAsync(LEFT_AFTER);
    expect(phone.screen.full).toBe(false);
    expect(phone.settings.fullScreen).toBe(false);
    phone.tap(true);
    phone.screen.toggle();
    await answered();
    expect(phone.screen.full).toBe(true);
    expect(phone.settings.fullScreen).toBe(true);
    expect(phone.request).toHaveBeenCalledTimes(2);
  });

  it('leaves the turning to somebody who chose to', async () => {
    const phone = fake({ portrait: true });
    phone.settings.screen = 'held';
    phone.screen.playing();
    await answered();
    expect(phone.lock).not.toHaveBeenCalled();
    expect(phone.screen.wrongWay).toBe(false);
  });
});

describe('the drive waits for the phone to be turned', () => {
  const gate = (screen = { wrongWay: true, settling: false }) => {
    let gone = () => {};
    const show = vi.fn((done: () => void) => void (gone = done));
    return { ...createTurnGate(screen, show), show, screen, gone: () => gone() };
  };
  const drive = {};

  it('holds a new drive while the card is up, and asks once per drive', () => {
    const it_ = gate();
    expect(it_.holds(drive)).toBe(true);
    expect(it_.holds(drive)).toBe(true);
    expect(it_.show).toHaveBeenCalledOnce();
    it_.gone();
    expect(it_.holds(drive)).toBe(false);
    it_.menu();
    expect(it_.holds(drive)).toBe(true);
    expect(it_.show).toHaveBeenCalledTimes(2);
  });

  it('waits for the browser to answer before it shows anything', () => {
    const it_ = gate({ wrongWay: true, settling: true });
    expect(it_.holds(drive)).toBe(true);
    expect(it_.show).not.toHaveBeenCalled();
    Object.assign(it_.screen, { wrongWay: false, settling: false });
    expect(it_.holds(drive)).toBe(false);
  });
});

it('reads a save from before the two screen settings', () => {
  const settings: Partial<ReturnType<typeof defaultData>['settings']> = defaultData().settings;
  delete settings.fullScreen;
  delete settings.screen;
  const old = JSON.stringify({ v: 2, ...defaultData(), lang: 'ml', settings });
  const store = openSave(() => ({ getItem: (key: string) => (key === SAVE_KEY ? old : null), setItem: () => {}, removeItem: () => {} }) as unknown as Storage);
  expect(store.status).toBe('ok');
  expect(store.data.settings).toMatchObject({ fullScreen: true, screen: 'sideways' });
});
