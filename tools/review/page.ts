/** What the picture maker does inside the game's page: stepping the drive by hand, and measuring the screen. */
import type { Page } from '@playwright/test';
import type { DriveInput } from '../../src/sim/types.ts';

export interface Moment {
  phase: string;
  hint: string | null;
  glow: string | null;
  pass: string;
  /** Which scene of the drive, so that a pass rolling on by itself is noticed. */
  scene: number;
  /** Someone is close ahead. */
  near: boolean;
  /** Words on the instructor's stop. */
  stop: string | null;
  kmh: number;
}

/** Puts `window.review` in the page. The game runs with `?test`, so `session` and `input` are on `window`. */
export async function install(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const game = window as any;
    // A steady clock, so that a busy computer does not make the game lower its picture quality.
    let clock = 0;
    let drawn = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) =>
      raf((now) => {
        if (now !== drawn) {
          drawn = now;
          clock += 1000 / 60;
        }
        callback(clock);
      });
    const STILL = {
      steer: 0, throttle: 0, brake: 0, frontBrake: 0, clutch: 0, handbrake: false, gear: null, look: null, horn: false, indicator: null, holdSpeed: false, door: null,
    };
    /** The careful driver's list, or a foot flat on the accelerator, or the first drive by its lit pedals. */
    let feed: any = 'still';
    let hands: unknown;
    let pedal = 'accelerator';
    let tapped: unknown = null;
    const LOOKS: Record<string, string> = {
      lookLeft: 'leftShoulder', lookRight: 'rightShoulder', insideMirror: 'insideMirror', leftMirror: 'leftMirror', rightMirror: 'rightMirror',
    };
    const read = (): unknown => {
      if (Array.isArray(feed)) return { ...(feed.shift() ?? STILL) };
      if (feed === 'flat') {
        // A part's first steps hold Go until each is done, so what is lit is tapped, once.
        const { glow } = game.session.hud;
        const tap = game.session.run.world.player.speed > 0.5 || glow === tapped ? null : glow;
        tapped = glow;
        return {
          ...STILL, throttle: 1,
          look: LOOKS[tap as string] ?? null,
          indicator: tap === 'signalLeft' ? 'left' : tap === 'signalRight' ? 'right' : null,
        };
      }
      if (feed === 'box') {
        // Whichever of Go and brake was lit last.
        const { glow } = game.session.hud;
        if (glow === 'accelerator' || glow === 'brake') pedal = glow;
        return pedal === 'brake' ? { ...STILL, brake: 0.8 } : { ...STILL, throttle: 1 };
      }
      return { ...STILL };
    };
    const seen = new Set<string>();
    let passed: unknown = null;
    const near = (): boolean => {
      const { player, actors } = game.session.run.world;
      return actors.some((a: any) => {
        const x = a.x - player.x;
        const z = a.z - player.z;
        const ahead = x * Math.sin(player.heading) - z * Math.cos(player.heading);
        return a.visible && ahead > 3 && Math.hypot(x, z) < 15;
      });
    };
    const moment = () => {
      const { session } = game;
      const { run } = session;
      if (passed !== run) {
        passed = run;
        seen.clear();
      }
      if (near()) seen.add('near');
      return {
        phase: session.phase ?? (session.drill.done ? 'done' : 'driving'),
        hint: session.hud?.hint?.key ?? session.drill?.line ?? null,
        glow: session.hud?.glow ?? null,
        pass: run.pass.id,
        scene: session.sceneIndex,
        near: seen.has('near'),
        stop: document.querySelector('.screen-stop .screen-body')?.textContent ?? null,
        kmh: Math.round(run.world.player.speed * 3.6),
      };
    };
    /** Takes the steps away from the game's own loop, which goes on drawing. */
    const hold = (): void => {
      const { session, input } = game;
      if (input.read !== read) {
        hands = input.read;
        input.read = read;
      }
      if (session.held) return;
      session.held = session.step;
      session.step = () => {};
    };
    game.review = {
      /** Until the game's own clock has gone this far, and real time too. */
      async wait(ms: number): Promise<void> {
        const until = clock + ms;
        await new Promise((done) => setTimeout(done, ms));
        while (clock < until) await new Promise((done) => window.requestAnimationFrame(done));
      },
      hold,
      moment,
      release(): void {
        const { session, input } = game;
        if (hands) input.read = hands;
        if (session.held) session.step = session.held;
        session.held = undefined;
      },
      setFeed(next: unknown): void {
        feed = next;
        pedal = 'accelerator';
        tapped = null;
        // The drive waits for the first touch.
        if (Array.isArray(feed) && feed[0] && !feed[0].brake) feed[0] = { ...feed[0], brake: 0.001 };
      },
      /** Steps until something new is on screen, or `max` steps. */
      advance(max: number) {
        hold();
        const key = () => {
          const m = moment();
          return [m.phase, m.hint, m.glow, m.near, m.pass, m.scene, m.stop].join('|');
        };
        const from = key();
        for (let i = 0; i < max; i++) {
          game.session.held();
          if (key() !== from) return { ...moment(), changed: true, steps: i + 1 };
        }
        return { ...moment(), changed: false, steps: max };
      },
    };
  });
}

const call = <T>(page: Page, name: string, ...args: unknown[]): Promise<T> =>
  page.evaluate(([method, list]) => (window as any).review[method as string](...(list as unknown[])), [name, args] as const) as Promise<T>;

export const advance = (page: Page, max: number) => call<Moment & { changed: boolean; steps: number }>(page, 'advance', max);
export const moment = (page: Page) => call<Moment>(page, 'moment');
export const setFeed = (page: Page, feed: DriveInput[] | 'flat' | 'box' | 'still') => call<void>(page, 'setFeed', feed);
export const wait = (page: Page, ms: number) => call<void>(page, 'wait', ms);
export const hold = (page: Page) => call<void>(page, 'hold');
export const release = (page: Page) => call<void>(page, 'release');

/**
 * What can be measured on a screen: text under 16 px, buttons under 48 px or
 * over each other, words cut or outside the screen, contrast under 4.5 against
 * the nearest solid colour behind.
 */
export const measure = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const found = new Set<string>();
    const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
    const scope: ParentNode = dialog ?? document.body;
    const shown = (e: Element) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getClientRects().length > 0;
    const name = (e: Element) => {
      const own = e.classList[0] ? `.${[...e.classList].slice(0, 2).join('.')}` : `${e.parentElement?.classList[0] ? `.${e.parentElement.classList[0]} ` : ''}${e.tagName.toLowerCase()}`;
      return `${own} "${e.textContent!.trim().replace(/\s+/g, ' ').slice(0, 28)}"`;
    };
    const rgb = (colour: string): number[] => (colour.startsWith('color(') ? colour.match(/[\d.]+/g)!.map((n, i) => (i < 3 ? Number(n) * 255 : Number(n))) : colour.match(/[\d.]+/g)!.map(Number));
    const light = (c: number[]) => {
      const [r, g, b] = c.slice(0, 3).map((n) => ((n /= 255) <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const behind = (e: Element | null): number[] | null => {
      for (; e; e = e.parentElement) {
        const style = getComputedStyle(e);
        if (style.backgroundImage !== 'none') return null;
        const c = rgb(style.backgroundColor);
        if ((c[3] ?? 1) > 0.85) return c;
      }
      return null;
    };
    const texts = [...scope.querySelectorAll('*')].filter((e) => !e.closest('svg') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && shown(e));
    for (const e of texts) {
      const style = getComputedStyle(e);
      const box = e.getBoundingClientRect();
      if (box.width < 3 || box.height < 3) continue;
      const size = parseFloat(style.fontSize);
      if (size < 16) found.add(`text ${size}px (want 16): ${name(e)}`);
      if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && style.overflowX !== 'visible') found.add(`cut ${e.scrollWidth} in ${e.clientWidth}: ${name(e)}`);
      if (box.left < -1 || box.right > innerWidth + 1) found.add(`outside the screen at the side: ${name(e)}`);
      // Buttons and boards paint their colour in a pseudo-element, which cannot be read here.
      const back = e.closest('.btn, .board') ? null : behind(e);
      if (back) {
        const [a, b] = [light(rgb(style.color)), light(back)].sort((x, y) => y - x);
        const ratio = (a! + 0.05) / (b! + 0.05);
        if (ratio < 4.5) found.add(`contrast ${ratio.toFixed(1)} (want 4.5): ${name(e)}`);
      }
    }
    // Scrolled away in a list is not a fault.
    const inList = (e: Element) => {
      const list = e.closest('.screen-body')?.getBoundingClientRect();
      const box = e.getBoundingClientRect();
      return !list || (box.top >= list.top - 1 && box.bottom <= list.bottom + 1);
    };
    const buttons = [...scope.querySelectorAll('button, .control')].filter((e) => shown(e) && inList(e));
    buttons.forEach((e, i) => {
      const box = (e.closest('label') ?? e).getBoundingClientRect();
      if (Math.min(box.width, box.height) < 47.5) found.add(`target ${Math.round(box.width)} x ${Math.round(box.height)} (want 48): ${name(e)}`);
      if (box.top < -1 || box.bottom > innerHeight + 1) found.add(`leaves the screen, ${Math.round(box.top)} to ${Math.round(box.bottom)} of ${innerHeight}: ${name(e)}`);
      for (const other of buttons.slice(i + 1)) {
        if (e.contains(other) || other.contains(e)) continue;
        const two = other.getBoundingClientRect();
        const x = Math.min(box.right, two.right) - Math.max(box.left, two.left);
        const y = Math.min(box.bottom, two.bottom) - Math.max(box.top, two.top);
        if (x > 1 && y > 1) found.add(`${Math.round(x)} x ${Math.round(y)} px shared by ${name(e)} and ${name(other)}`);
      }
    });
    for (const e of scope.querySelectorAll('.screen-body, .hud-hint, .drill-panel')) {
      if (shown(e) && e.scrollHeight > e.clientHeight + 2) found.add(`scrolls ${e.scrollHeight} in ${e.clientHeight}: ${e.className}`);
    }
    return [...found];
  });
