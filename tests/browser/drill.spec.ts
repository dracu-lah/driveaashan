import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 640, height: 360 }, hasTouch: true });

async function open(page: Page, drill: string): Promise<void> {
  await page.goto('/?drill&test=1');
  await page.getByRole('button', { name: drill }).click();
  await expect(page.locator('#view')).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
}

const state = (page: Page) =>
  page.evaluate(() => {
    const { session } = window as unknown as {
      session: { run: { world: { player: { clutch: number; gear: number; stalled: boolean } } }; drill: { done: boolean } };
    };
    return { ...session.run.world.player, done: session.drill.done };
  });

test('the start screen leads to the drills from the second visit', async ({ page }) => {
  await page.goto('/');
  const drills = page.getByRole('button', { name: 'Clutch and hill practice' });
  await expect(page.getByRole('button', { name: 'English' })).toBeVisible();
  await expect(drills).toHaveCount(0);
  await page.getByRole('button', { name: 'English' }).click();
  await page.reload();
  await drills.click();
  await expect(page.getByRole('button', { name: 'Find the bite' })).toBeVisible();
});

test('a slow thumb holds the bite and the drill is done', async ({ page }) => {
  await open(page, 'Find the bite');
  const pad = (await page.locator('.control-clutch').boundingBox())!;
  const x = pad.x + pad.width / 2;
  const y = pad.y + pad.height - 6;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect.poll(async () => (await state(page)).clutch).toBe(1);
  await page.keyboard.press('KeyF');
  await expect.poll(async () => (await state(page)).gear).toBe(1);
  // 70 px up is well inside the hatched band.
  for (let dy = 2; dy <= 70; dy += 2) await page.mouse.move(x, y - dy);
  await expect.poll(async () => (await state(page)).done, { timeout: 20_000 }).toBe(true);
  expect((await state(page)).stalled).toBe(false);
  await page.screenshot({ path: 'test-results/drill-bite.png' });
  await page.mouse.up();
});

test('the hill drill shows the roll back and the car behind', async ({ page }) => {
  await open(page, 'Stop and start on a hill');
  await page.keyboard.down('KeyC');
  await page.keyboard.press('Space');
  await page.waitForTimeout(900);
  await expect(page.locator('.drill-panel')).toContainText('Rolled back');
  await page.screenshot({ path: 'test-results/drill-hill.png' });
});

test('a pause leads back to the list', async ({ page }) => {
  await open(page, 'Move off');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Map' }).click();
  await expect(page.getByRole('button', { name: 'Find the bite' })).toBeVisible();
});

const box = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!;
const apart = (a: { x: number; y: number; width: number; height: number }, b: typeof a): boolean =>
  a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;

test('the drill panel leaves the hint clear at 844', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await open(page, 'Stop and start on a hill');
  expect(apart(await box(page, '.hud-hint'), await box(page, '.drill-panel'))).toBe(true);
});

for (const lang of ['en', 'ml'] as const) {
  test(`${lang}: the panel stays clear of the hint and the buttons, and the knob says N`, async ({ page }) => {
    // Five drills to load: slow on a busy computer.
    test.setTimeout(150_000);
    await page.addInitScript((lang) => localStorage.setItem('driveaashan.save', JSON.stringify({ v: 2, lang, settings: {}, stars: {}, seenVariants: {}, finishedScenes: {}, tripLeg: 0 })), lang);
    await page.goto('/?drill&test=1');
    const rows = page.locator('.screen-drills .row');
    await expect(rows).toHaveCount(5);
    await expect(page.locator('.drill-key')).toBeHidden();
    expect(await rows.evaluateAll((all) => all.filter((row) => row.scrollHeight > row.clientHeight + 1).length)).toBe(0);
    for (let at = 0; at < 5; at++) {
      await rows.nth(at).click();
      await expect(page.locator('#view')).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
      await expect(page.locator('.control-gearKnob .gear-letter')).toHaveText('N');
      await expect(page.locator('.hud-hint')).toBeVisible();
      await page.waitForTimeout(300);
      const panel = await box(page, '.drill-panel');
      for (const other of ['.hud-hint', '.control-pause', '.control-horn', '.control-rightMirror']) {
        expect(apart(panel, await box(page, other)), `drill ${at + 1}: ${other}`).toBe(true);
      }
      await page.screenshot({ path: test.info().outputPath(`drill-${at + 1}.png`) });
      await page.keyboard.press('Escape');
      await page.locator('.screen-pause').getByRole('button').last().click();
    }
  });
}

test('a finished drill offers the next like a level does, and keeps a tick', async ({ page }) => {
  test.setTimeout(90_000);
  await open(page, 'Find the bite');
  const pad = await box(page, '.control-clutch');
  await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height - 6);
  await page.mouse.down();
  await expect.poll(async () => (await state(page)).clutch).toBe(1);
  await page.keyboard.press('KeyF');
  await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height - 76, { steps: 35 });
  await expect.poll(async () => (await state(page)).done, { timeout: 20_000 }).toBe(true);
  await page.mouse.up();
  await expect(page.locator('.drill-panel')).toBeHidden();
  for (const gone of ['.control-brake', '.control-handbrake', '.control-view', '.hud-knob']) await expect(page.locator(gone)).toBeHidden();
  const offer = await box(page, '.hud-offer');
  for (const button of await page.locator('.drill-actions .btn').all()) {
    const at = (await button.boundingBox())!;
    expect(at.height).toBeGreaterThanOrEqual(48);
    expect(at.x + at.width).toBeLessThanOrEqual(640);
    expect(apart(at, offer)).toBe(true);
    expect(apart(at, await box(page, '.control-pause'))).toBe(true);
    expect(apart(at, await box(page, '.hud-hint'))).toBe(true);
  }
  await page.locator('.hud-offer').click();
  await expect(page.locator('.drill-panel')).toHaveAttribute('aria-label', 'Move off');
  await page.keyboard.press('Escape');
  await page.locator('.screen-pause').getByRole('button', { name: 'Map' }).click();
  await expect(page.locator('.screen-drills .row.chosen')).toHaveText(/Find the bite/);
  await page.reload();
  await expect(page.locator('.screen-drills .row.chosen')).toHaveText(/Find the bite/);
});

test('the hill start lights the hand brake only once the clutch holds the car', async ({ page }) => {
  await open(page, 'Stop and start on a hill');
  const handbrake = page.locator('.control-handbrake');
  const lit = () => handbrake.evaluate((button) => button.getAttribute('data-glow') !== 'false' && button.hasAttribute('data-glow'));
  const pad = (await page.locator('.control-clutch').boundingBox())!;
  const x = pad.x + pad.width / 2;
  const y = pad.y + pad.height - 6;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await expect.poll(async () => (await state(page)).clutch).toBe(1);
  await page.keyboard.press('KeyF');
  await page.keyboard.down('KeyW');
  for (let dy = 4; dy <= 140 && !(await lit()); dy += 4) {
    await page.mouse.move(x, y - dy);
    await page.waitForTimeout(120);
  }
  await page.keyboard.press('Space');
  for (let dy = 108; dy <= 140; dy += 4) await page.mouse.move(x, y - dy);
  await expect.poll(async () => (await state(page)).done, { timeout: 20_000 }).toBe(true);
  await expect(page.locator('.hud-hint')).toContainText('Done.');
});
