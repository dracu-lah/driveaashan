import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import type { DriveInput } from '../../src/sim/types.ts';
import type { Control, Input } from '../../src/input/index.ts';

declare global {
  interface Window {
    GameInput: { createInput: (options?: object) => Input };
    input: Input;
    calls: string[];
  }
}

const STEP = 1 / 60;

/** A stand-in for the HUD, with the control sizes of the real HUD. */
const CONTROLS: [id: string, control: Control, place: string][] = [
  ['steer', 'steer', 'left:0;bottom:0;width:40%;height:45%'],
  ['accelerator', 'accelerator', 'right:12px;bottom:12px;width:72px;height:112px'],
  ['brake', 'brake', 'right:92px;bottom:12px;width:80px;height:112px'],
  ['horn', 'horn', 'right:12px;bottom:148px;width:64px;height:56px'],
  ['inside', { look: 'insideMirror' }, 'left:calc(50% - 60px);top:8px;width:120px;height:48px'],
  ['mirror', { look: 'leftMirror' }, 'left:12px;top:8px;width:72px;height:56px'],
  ['left', { indicator: 'left' }, 'left:12px;top:72px;width:56px;height:48px'],
  ['shoulder', { look: 'leftShoulder' }, 'left:12px;top:128px;width:56px;height:48px'],
  ['handbrake', 'handbrake', 'left:calc(50% - 28px);bottom:12px;width:56px;height:56px'],
  // Deliberately too small: attaching must enlarge it.
  ['tiny', { gear: 'R' }, 'left:calc(50% + 36px);bottom:12px;width:10px;height:10px'],
];

let bundle = '';

test.beforeAll(async () => {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      lib: { entry: fileURLToPath(new URL('../../src/input/index.ts', import.meta.url)), formats: ['iife'], name: 'GameInput' },
    },
  });
  const [output] = Array.isArray(result) ? result : [result];
  if (!output || !('output' in output)) throw new Error('input bundle was not built');
  bundle = output.output[0].code;
});

async function open(page: Page): Promise<void> {
  const buttons = CONTROLS.map(
    ([id, , place]) => `<button id="${id}" style="position:fixed;border:0;padding:0;${place}">${id}</button>`,
  );
  await page.setContent(`<meta name="viewport" content="width=device-width, initial-scale=1">${buttons.join('')}`);
  await page.addScriptTag({ content: bundle });
  await page.evaluate((controls) => {
    window.calls = [];
    window.input = window.GameInput.createInput({
      onView: () => window.calls.push('view'),
      onPause: () => window.calls.push('pause'),
    });
    for (const [id, control] of controls) window.input.attach(document.getElementById(id)!, control);
  }, CONTROLS);
}

/** Runs `steps` simulation steps and returns a copy of each input. */
function read(page: Page, steps = 1): Promise<DriveInput[]> {
  return page.evaluate(
    ([count, dt]) => Array.from({ length: count! }, () => ({ ...window.input.read(dt!) })),
    [steps, STEP],
  );
}

async function last(page: Page, steps = 1): Promise<DriveInput> {
  return (await read(page, steps)).at(-1)!;
}

interface Point {
  x: number;
  y: number;
}

/** Real multi-touch through the browser, so capture and cancel behave as on a phone. */
class Fingers {
  private readonly down = new Map<number, Point>();
  private readonly cdp: CDPSession;
  private readonly page: Page;

  private constructor(cdp: CDPSession, page: Page) {
    this.cdp = cdp;
    this.page = page;
  }

  static async on(page: Page): Promise<Fingers> {
    return new Fingers(await page.context().newCDPSession(page), page);
  }

  async press(id: number, control: string, dx = 0, dy = 0): Promise<void> {
    const box = (await this.page.locator(`#${control}`).boundingBox())!;
    this.down.set(id, { x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 + dy });
    await this.send('touchStart');
  }

  async slide(id: number, dx: number, dy: number): Promise<void> {
    const from = this.down.get(id)!;
    this.down.set(id, { x: from.x + dx, y: from.y + dy });
    await this.send('touchMove');
    // Touch moves reach the page on its next frame.
    await this.page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  }

  async lift(id: number): Promise<void> {
    const point = this.down.get(id)!;
    this.down.delete(id);
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ ...point, id }] });
  }

  async cancel(): Promise<void> {
    this.down.clear();
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  }

  private async send(type: 'touchStart' | 'touchMove'): Promise<void> {
    const touchPoints = [...this.down].map(([id, point]) => ({ ...point, id }));
    await this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  }
}

for (const viewport of [
  { width: 640, height: 360 },
  { width: 844, height: 390 },
]) {
  test.describe(`touch at ${viewport.width} x ${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test.beforeEach(async ({ page }) => open(page));

    test('no control is under 48 px', async ({ page }) => {
      for (const [id] of CONTROLS) {
        const box = (await page.locator(`#${id}`).boundingBox())!;
        expect(Math.min(box.width, box.height), id).toBeGreaterThanOrEqual(48);
      }
    });

    test('steering, a pedal and a tap work together', async ({ page }) => {
      const fingers = await Fingers.on(page);
      await fingers.press(1, 'steer');
      await fingers.slide(1, 40, 0);
      await fingers.press(2, 'accelerator', 0, 30);
      await fingers.press(3, 'inside');
      const steps = await read(page, 20);
      expect(steps[0]!.look).toBe('insideMirror');
      expect(steps[1]!.look).toBeNull();
      expect(steps[19]!.steer).toBeCloseTo(36 / 68);
      expect(steps[19]!.throttle).toBeCloseTo(0.3);

      await fingers.lift(3);
      await fingers.slide(1, 60, 0);
      await fingers.slide(2, 0, -35);
      let input = await last(page, 20);
      expect(input.steer).toBe(1);
      expect(input.throttle).toBeCloseTo(0.65);

      await fingers.slide(2, 0, -100);
      expect((await last(page, 20)).throttle).toBe(1);

      await fingers.lift(1);
      input = await last(page);
      expect(input.steer).toBe(0);
      expect(input.throttle).toBe(1);
    });

    test('pedals ramp in over 0.15 s', async ({ page }) => {
      const fingers = await Fingers.on(page);
      await fingers.press(1, 'brake');
      const steps = await read(page, 5);
      expect(steps[0]!.brake).toBeCloseTo(STEP / 0.15);
      expect(steps[4]!.brake).toBeCloseTo(0.3);
    });

    test('brake wins over the accelerator', async ({ page }) => {
      const fingers = await Fingers.on(page);
      await fingers.press(1, 'accelerator');
      await read(page, 20);
      await fingers.press(2, 'brake');
      const input = await last(page);
      expect(input.throttle).toBe(0);
      expect(input.brake).toBeGreaterThan(0);
    });

    test('a thumb sliding off a pedal lets it go, and may move to the other', async ({ page }) => {
      const fingers = await Fingers.on(page);
      await fingers.press(1, 'accelerator');
      await read(page, 20);
      await fingers.slide(1, -250, 0);
      expect((await last(page, 20)).throttle).toBe(0);
      await expect(page.locator('#accelerator')).not.toHaveAttribute('data-pressed');

      await fingers.slide(1, 170, 0);
      let input = await last(page, 20);
      expect(input.brake).toBeCloseTo(0.3);
      expect(input.throttle).toBe(0);

      await fingers.slide(1, 0, 80);
      expect((await last(page, 20)).brake).toBe(0);
    });

    test('a cancelled touch releases the accelerator at once', async ({ page }) => {
      const fingers = await Fingers.on(page);
      await fingers.press(1, 'accelerator');
      await read(page, 20);
      await fingers.cancel();
      expect((await last(page)).throttle).toBe(0);
    });

    test('a hidden page releases everything held', async ({ page }) => {
      const fingers = await Fingers.on(page);
      await fingers.press(1, 'steer');
      await fingers.slide(1, 72, 0);
      await fingers.press(2, 'accelerator');
      await fingers.press(3, 'horn');
      await read(page, 20);
      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      expect(await last(page)).toMatchObject({ steer: 0, throttle: 0, horn: false });
    });

    for (const button of ['horn', 'mirror', 'shoulder']) {
      test(`the brake holds while the thumb taps ${button}`, async ({ page }) => {
        const fingers = await Fingers.on(page);
        await fingers.press(1, 'brake');
        await fingers.slide(1, 0, -35);
        await read(page, 20);
        await fingers.lift(1);
        await read(page, 30);
        await fingers.press(2, button);
        await fingers.lift(2);
        expect((await last(page)).brake).toBeCloseTo(0.65);
        await expect(page.locator('#brake')).toHaveAttribute('data-pressed');
        expect((await last(page, 85)).brake).toBeCloseTo(0.65);
        expect((await last(page, 20)).brake).toBe(0);
        await expect(page.locator('#brake')).not.toHaveAttribute('data-pressed');
      });
    }

    test('the brake hold needs a quick tap and ends at a pedal', async ({ page }) => {
      const fingers = await Fingers.on(page);
      await fingers.press(1, 'brake');
      await read(page, 20);
      await fingers.lift(1);
      await read(page, 40);
      await fingers.press(2, 'horn');
      await fingers.lift(2);
      expect((await last(page)).brake).toBe(0);

      await fingers.press(1, 'brake');
      await read(page, 20);
      await fingers.lift(1);
      await fingers.press(2, 'horn');
      await fingers.lift(2);
      await read(page);
      await fingers.press(3, 'accelerator');
      const input = await last(page, 20);
      expect(input.brake).toBe(0);
      expect(input.throttle).toBeCloseTo(0.3);
    });

    test('quick taps are queued, and each horn tap lasts a step', async ({ page }) => {
      const fingers = await Fingers.on(page);
      for (const button of ['mirror', 'shoulder', 'left', 'tiny', 'horn', 'handbrake']) {
        await fingers.press(1, button);
        await fingers.lift(1);
      }
      const steps = await read(page, 3);
      expect(steps.map((input) => input.look)).toEqual(['leftMirror', 'leftShoulder', null]);
      expect(steps.map((input) => input.indicator)).toEqual(['left', null, null]);
      expect(steps.map((input) => input.gear)).toEqual(['R', null, null]);
      expect(steps.map((input) => input.horn)).toEqual([true, false, false]);
      expect(steps[2]!.handbrake).toBe(true);
      await expect(page.locator('#handbrake')).toHaveAttribute('aria-pressed', 'true');
    });
  });
}

test.describe('keyboard', () => {
  test.beforeEach(async ({ page }) => open(page));

  test('steering and pedals ramp over 0.3 s, and brake wins', async ({ page }) => {
    for (const [right, up, down] of [
      ['d', 'w', 's'],
      ['ArrowRight', 'ArrowUp', 'ArrowDown'],
    ] as const) {
      await page.keyboard.down(right);
      await page.keyboard.down(up);
      expect((await last(page, 9)).steer).toBeCloseTo(0.5);
      expect(await last(page, 10)).toMatchObject({ steer: 1, throttle: 1 });
      await page.keyboard.down(down);
      const input = await last(page);
      expect(input.throttle).toBe(0);
      expect(input.brake).toBeGreaterThan(0);
      for (const key of [right, up, down]) await page.keyboard.up(key);
      expect(await last(page, 20)).toMatchObject({ steer: 0, throttle: 0, brake: 0 });
    }
    await page.keyboard.down('a');
    expect((await last(page, 20)).steer).toBe(-1);
  });

  test('one-shot keys', async ({ page }) => {
    for (const key of ['t', 'q', 'e', 'z', 'x', '1', 'r', 'v', 'Escape']) await page.keyboard.press(key);
    const steps = await read(page, 4);
    expect(steps.map((input) => input.look)).toEqual(['insideMirror', 'leftMirror', 'rightMirror', null]);
    expect(steps.map((input) => input.indicator)).toEqual(['left', 'right', null, null]);
    expect(steps.map((input) => input.gear)).toEqual(['D', 'R', null, null]);
    expect(await page.evaluate(() => window.calls)).toEqual(['view', 'pause']);
  });

  test('holding Q or E for 0.4 s looks over the shoulder', async ({ page }) => {
    for (const [key, target] of [
      ['q', 'leftShoulder'],
      ['e', 'rightShoulder'],
    ] as const) {
      await page.keyboard.down(key);
      expect((await read(page, 23)).every((input) => input.look === null)).toBe(true);
      expect((await last(page)).look).toBe(target);
      await page.keyboard.up(key);
      expect((await last(page)).look).toBeNull();
    }
  });

  test('Space toggles the handbrake and H sounds the horn while held', async ({ page }) => {
    await page.keyboard.press('Space');
    expect((await last(page)).handbrake).toBe(true);
    await page.keyboard.press('Space');
    expect((await last(page)).handbrake).toBe(false);

    await page.keyboard.down('h');
    expect((await read(page, 30)).every((input) => input.horn)).toBe(true);
    await page.keyboard.up('h');
    expect((await last(page)).horn).toBe(false);
  });
});
