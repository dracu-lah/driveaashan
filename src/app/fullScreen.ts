/**
 * Full screen and a sideways screen for a phone or tablet in a browser tab. A browser may refuse
 * either, or not have it; the game then goes on as it is. Every request has to come from a tap.
 */
import type { Settings } from './save.ts';

/** Kept for the tab, so full screen comes back after the page is loaded again. */
const PLAYING = 'driveaashan.playing';
/** Long enough to tell leaving full screen from the page being hidden or left. */
export const LEFT_AFTER = 500;
/** The drive does not wait longer than this for the browser's answer. */
const ANSWER_WITHIN = 1000;

interface FullScreenOptions {
  settings(): Pick<Settings, 'fullScreen' | 'screen'>;
  /** Saves what the player chose. */
  keep(): void;
  page?: Document;
  view?: Window;
}

export function createFullScreen({ settings, keep, page = document, view = window }: FullScreenOptions) {
  const media = (query: string): boolean => view.matchMedia(query).matches;
  const touch = media('(pointer: coarse)');
  const root = page.documentElement;
  // Read once, before anything here asks: a tab in full screen matches `display-mode: fullscreen` too.
  const installed =
    (view.navigator as { standalone?: boolean }).standalone === true ||
    (!page.fullscreenElement && media('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)'));
  /** An iPhone has no full screen, and the installed app has it already. */
  const available = !installed && !!page.fullscreenEnabled && typeof root.requestFullscreen === 'function';
  const listeners = new Set<() => void>();
  const full = (): boolean => !!page.fullscreenElement;

  let playing = false;
  try {
    playing = view.sessionStorage.getItem(PLAYING) !== null;
  } catch {
    // Without storage, only a later tap that starts playing asks again.
  }
  let settling: ReturnType<typeof setTimeout> | undefined;
  /** Set between an exit and the moment it is known to be the player's own. */
  let leaving: ReturnType<typeof setTimeout> | undefined;
  /** The exit under way was asked for here. */
  let ours = false;

  const stay = (): void => {
    clearTimeout(leaving);
    leaving = undefined;
  };
  const settled = (): void => {
    clearTimeout(settling);
    settling = undefined;
  };

  /** Holds the screen as the setting says. Only a full screen or an installed app may. */
  async function turn(): Promise<void> {
    if (!touch) return;
    const orientation = view.screen.orientation as ScreenOrientation & { lock?(to: string): Promise<void> };
    try {
      if (settings().screen === 'sideways') await orientation.lock!('landscape');
      // The installed app is sideways by its manifest, so upright has to be asked for.
      else if (installed) await orientation.lock!('any');
      else orientation.unlock();
    } catch {
      // Not there, or refused.
    }
  }

  async function enter(): Promise<void> {
    if (!available || full() || settling !== undefined) return;
    settling = setTimeout(settled, ANSWER_WITHIN);
    try {
      // Nothing may be awaited before this, or the tap no longer counts.
      await root.requestFullscreen({ navigationUI: 'hide' });
      await turn();
    } catch {
      // Refused.
    }
    settled();
  }

  page.addEventListener('fullscreenchange', () => {
    stay();
    if (!full() && !ours) {
      leaving = setTimeout(() => {
        leaving = undefined;
        if (page.visibilityState !== 'visible') return;
        settings().fullScreen = false;
        keep();
      }, LEFT_AFTER);
    }
    ours = false;
    listeners.forEach((listener) => listener());
  });
  // Another app over the game, or the page left for another, is not a choice against full screen.
  page.addEventListener('visibilitychange', () => {
    if (page.visibilityState === 'hidden') stay();
  });
  view.addEventListener('pagehide', stay);

  // Back into it on the next tap, after a reload or a switch to another app.
  page.addEventListener(
    'pointerup',
    (event) => {
      if (!touch || !playing || leaving !== undefined || !settings().fullScreen) return;
      // The button does its own asking.
      if ((event.target as Element | null)?.closest?.('.fullscreen-button')) return;
      void enter();
    },
    true,
  );

  return {
    available,
    get full(): boolean {
      return full();
    },
    /** Call from the tap that starts playing, before anything is awaited. */
    playing(): void {
      playing = true;
      try {
        view.sessionStorage.setItem(PLAYING, '1');
      } catch {
        // See above.
      }
      if (installed) void turn();
      else if (touch && settings().fullScreen) void enter();
    },
    /** The button: in or out, and remembered. */
    toggle(): void {
      stay();
      settings().fullScreen = !full();
      keep();
      if (!full()) return void enter();
      ours = true;
      page.exitFullscreen().catch(() => (ours = false));
    },
    /** The "Screen" setting was changed. */
    apply(): void {
      if (full() || installed) void turn();
    },
    /** A phone or tablet held upright by somebody who wants it sideways. */
    get wrongWay(): boolean {
      return touch && settings().screen === 'sideways' && media('(orientation: portrait)');
    },
    /** The browser has not answered yet, and may still turn the screen. */
    get settling(): boolean {
      return settling !== undefined;
    },
    onChange(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type FullScreen = ReturnType<typeof createFullScreen>;
