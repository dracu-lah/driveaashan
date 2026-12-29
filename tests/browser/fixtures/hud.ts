/** What the specs of the driving screen share: thumbs, the player's state and the overlap check. */
import type { CDPSession, Page } from '@playwright/test';

/** Real touch points, so that several thumbs can be down at once. */
export function fingers(page: Page, cdp: CDPSession) {
  const down = new Map<string, { id: number; x: number; y: number }>();
  let next = 0;
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points = [...down.values()]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const api = {
    async press(control: string): Promise<void> {
      const box = (await page.locator(`.hud .control-${control}`).boundingBox())!;
      down.set(control, { id: next++, x: box.x + box.width / 2, y: box.y + box.height / 2 });
      await send('touchStart');
    },
    async slide(control: string, dx: number, dy: number): Promise<void> {
      const point = down.get(control)!;
      point.x += dx;
      point.y += dy;
      await send('touchMove');
    },
    async lift(control: string): Promise<void> {
      const point = down.get(control)!;
      down.delete(control);
      await send('touchEnd', [point]);
    },
    async tap(control: string): Promise<void> {
      await api.press(control);
      await page.waitForTimeout(80);
      await api.lift(control);
    },
  };
  return api;
}

/** The player of the drive on screen, as the page holds it. */
export const state = <Player>(page: Page) =>
  page.evaluate(() => (window as unknown as { session: { run: { world: { player: unknown } } } }).session.run.world.player) as Promise<Player>;

/** Controls and panels, `more` of them, that cover each other or leave the screen. */
export const clashes = (page: Page, more: string) =>
  page.evaluate((extra) => {
    const parts = [...document.querySelectorAll<HTMLElement>(`.hud .control:not(.control-steer), .hud .pad, .hud-speed, .hud-hint, ${extra}`)]
      .filter((element) => element.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
    return parts.flatMap((a, index) => {
      const one = a.getBoundingClientRect();
      const out = one.left < -0.5 || one.top < -0.5 || one.right > innerWidth + 0.5 || one.bottom > innerHeight + 0.5;
      const over = parts.slice(index + 1).filter((b) => {
        const two = b.getBoundingClientRect();
        return Math.min(one.right, two.right) - Math.max(one.left, two.left) > 0.5 &&
          Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top) > 0.5;
      });
      return [...(out ? [`${a.className} leaves the screen`] : []), ...over.map((b) => `${a.className} / ${b.className}`)];
    });
  }, more);
