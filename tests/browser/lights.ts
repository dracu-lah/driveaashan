import type { Page } from '@playwright/test';

type Key = 'KeyW' | 'KeyS' | null;

/**
 * The first drive by keyboard, as a person who does what is lit: Go or brake,
 * whichever was lit last, until level 1.1 is on the road. No distances here.
 */
export async function driveByTheLights(page: Page): Promise<void> {
  let held: Key = null;
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    const [level, lit] = (await page.evaluate('[window.session.run.world.level.id, window.session.hud.glow]')) as [string, string | null];
    if (level !== 'warmup') break;
    const key: Key = lit === 'accelerator' ? 'KeyW' : lit === 'brake' ? 'KeyS' : held;
    if (key !== held) {
      if (held) await page.keyboard.up(held);
      if (key) await page.keyboard.down(key);
      held = key;
    }
    await page.waitForTimeout(100);
  }
  if (held) await page.keyboard.up(held);
}
