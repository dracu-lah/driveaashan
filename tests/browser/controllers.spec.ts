import { expect, test, type Page } from '@playwright/test';

/** A pad the page believes in; `press` holds a button for a few frames. */
async function fakePad(page: Page, mapping: string): Promise<void> {
  await page.addInitScript((kind) => {
    const pad = {
      id: 'fake', index: 0, mapping: kind, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 20 }, () => ({ pressed: false, value: 0 })),
    };
    let plugged = false;
    Object.assign(window, {
      pad,
      plug() {
        plugged = true;
        window.dispatchEvent(new Event('gamepadconnected'));
      },
    });
    navigator.getGamepads = () => (plugged ? [pad as unknown as Gamepad] : []);
  }, mapping);
}

async function press(page: Page, index: number): Promise<void> {
  for (const down of [true, false]) {
    await page.evaluate(
      async ([at, on]) => {
        const { pad } = window as unknown as { pad: { buttons: { pressed: boolean; value: number }[] } };
        pad.buttons[at as number] = { pressed: on as boolean, value: on ? 1 : 0 };
        for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
      },
      [index, down],
    );
  }
}

async function start(page: Page): Promise<void> {
  await page.goto('/?test');
  await page.getByRole('button', { name: 'English' }).click();
  await page.locator('.screen-ask .row').first().click();
  await page.evaluate(() => (window as unknown as { plug(): void }).plug());
}

test('a pad pauses, moves through the menu, goes back and names the buttons', async ({ page }) => {
  await fakePad(page, 'standard');
  await start(page);
  const pause = page.locator('dialog.screen-pause');
  // The game reads no input until the scene has warmed up.
  await expect(async () => {
    await press(page, 9);
    await expect(pause).toBeVisible({ timeout: 500 });
  }).toPass();
  await expect(page.locator('.control-horn')).toHaveAttribute('data-key', 'A');
  const focused = () => page.evaluate(() => document.activeElement?.textContent);
  const first = await focused();
  await press(page, 13);
  expect(await focused()).not.toBe(first);
  await press(page, 1);
  await expect(pause).toBeHidden();
});

test('the wheel setup asks for each control and is saved', async ({ page }) => {
  // Many taps, each waiting for frames drawn in software.
  test.setTimeout(120_000);
  await fakePad(page, '');
  await start(page);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Set up your wheel' }).click();
  const setup = page.locator('dialog.screen-controllers');
  await expect(setup).toContainText('fully left');
  const turn = (value: number) =>
    page.evaluate(async (x) => {
      (window as unknown as { pad: { axes: number[] } }).pad.axes[0] = x;
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
    }, value);
  await turn(-1);
  await setup.getByRole('button', { name: 'Next' }).click();
  await turn(1);
  await setup.getByRole('button', { name: 'Next' }).click();
  for (let i = 0; i < 9; i++) await setup.getByRole('button', { name: 'Skip' }).click();
  await expect(setup).toContainText('gear up');
  await press(page, 4);
  await expect(setup).toContainText('gear down');
  for (let i = 0; i < 10; i++) await setup.getByRole('button', { name: 'Skip' }).click();
  await expect(setup).toContainText('Saved');
  const saved = await page.evaluate(() => localStorage.getItem('driveaashan.devices'));
  expect(JSON.parse(saved!).fake).toMatchObject({ steer: { axis: 0, left: -1, right: 1 }, buttons: { up: 4 } });
  await setup.getByRole('button', { name: 'Back' }).click();
  await expect(setup).toBeHidden();
  await expect(page.locator('dialog.screen-settings')).toBeVisible();
});
