import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 640, height: 360 }, hasTouch: true });

for (const [button, lang] of [['English', 'en'], ['മലയാളം', 'ml']] as const) {
  test(`the Double Stop plays out in ${lang} and hands the car back`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await page.goto('/?busy&seed=1&scene=fastBus&test');
    await page.getByRole('button', { name: button }).click();
    await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
    const read = (get: string): Promise<unknown> => page.evaluate(`window.session.${get}`);

    await page.keyboard.down('KeyW');
    await page.waitForFunction('window.session.phase === "stop"', null, { timeout: 90_000 });
    await page.keyboard.up('KeyW');
    const sheet = page.locator('.screen-stop');
    const shot = async (name: string) => {
      await page.screenshot({ path: `test-results/stop-${lang}-${name}.png` });
      // Nothing is cut off.
      expect(await sheet.locator('.screen-body').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
    };
    // The words wait for the reader: a tap, once the braking foot is off, brings the next.
    await page.waitForTimeout(1500);
    await sheet.locator('button').last().click();
    await expect(sheet).toContainText(lang === 'en' ? 'Chetta!' : 'ചേട്ടാ', { timeout: 20_000 });
    await shot('them');
    const action = sheet.locator('button').last();
    const skip = sheet.getByRole('button', { name: lang === 'en' ? 'Skip' : 'ഒഴിവാക്കൂ' });
    if (await skip.isVisible()) await skip.click();
    await expect(action).toHaveText(lang === 'en' ? 'Look' : 'നോക്കാം');
    await shot('ask');
    await action.click();
    await expect(action).toHaveText(lang === 'en' ? 'Drive on' : 'തുടരാം');
    await page.waitForTimeout(500);
    await shot('how');
    await action.click();
    await expect(sheet).toBeHidden();
    expect(['ready', 'driving']).toContain(await read('phase'));
    expect(errors).toEqual([]);
  });
}

for (const lang of ['en', 'ml'] as const) {
  test(`a mistake brings its red card in ${lang}, and the glovebox keeps it`, async ({ page }) => {
    test.setTimeout(120_000);
    // Before the game starts: a running game writes its own save when the page goes away.
    await page.addInitScript(
      (lang) => localStorage.setItem('driveaashan.save', JSON.stringify({ v: 1, lang, settings: {}, stars: {}, seenVariants: {}, finishedScenes: {}, tripLeg: 0, opened: true })),
      lang,
    );
    await page.goto('/?test');
    // The title's second board is the route map; the second stone is the hump.
    await page.locator('.title-screen .btn').nth(1).click();
    await page.locator('.stop').nth(1).click();
    await page.locator('.screen-level .btn.primary').click();
    await expect.poll(() => page.evaluate('window.session.run.world.level.id'), { timeout: 30_000 }).toBe('1.2');
    await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
    await page.keyboard.down('KeyW');
    await page.waitForFunction('window.session.phase === "card"', null, { timeout: 60_000 });
    await page.keyboard.up('KeyW');
      const card = page.locator('.screen-rewind .card-line');
    await expect(card).toBeVisible();
    await page.screenshot({ path: `test-results/card-${lang}.png` });
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('driveaashan.save')!).glovebox)).not.toEqual({});
  });
}

test('a save from a newer build is left alone, and the start screen says so', async ({ page }) => {
  await page.goto('/?test');
  await page.evaluate(() => localStorage.setItem('driveaashan.save', '{"v":99}'));
  await page.reload();
  await expect(page.getByRole('status')).toContainText('newer version', { timeout: 20_000 });
  await page.screenshot({ path: 'test-results/save-newer.png' });
  await page.getByRole('button', { name: 'English' }).click();
  await page.locator('.screen-ask .row').first().click();
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
  expect(await page.evaluate(() => localStorage.getItem('driveaashan.save'))).toBe('{"v":99}');
});

test('the busy road ends on its cards', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?busy&seed=1&scene=walkers&test');
  await page.getByRole('button', { name: 'മലയാളം' }).click();
  await expect(page.locator('canvas#view[data-ready]')).toBeAttached({ timeout: 30_000 });
  await page.keyboard.down('KeyW');
  await page.waitForFunction('window.session.phase === "done"', null, { timeout: 90_000 });
  await page.keyboard.up('KeyW');
  await page.evaluate('window.session.on({ type: "offer", offer: "carryOn" })');
  await expect(page.locator('.screen-results')).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/busy-summary.png' });
});
