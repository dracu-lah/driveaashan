import { expect, test } from '@playwright/test';
import type { ViteDevServer } from 'vite';
import { open, report, serve, show } from './heavy.ts';

let server: ViteDevServer;
let url: string;
test.beforeAll(async () => ({ server, url } = await serve()));
test.afterAll(() => server.close());

for (const vehicle of ['lorry', 'goodsCarrier']) {
  const full = vehicle === 'lorry' ? 1 : 0;

  test(`${vehicle}: cab and outside`, async ({ page }) => {
    const shot = (name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });
    await open(page, `${url}?vehicle=${vehicle}&view=cab`);
    await shot('cab');
    expect((await report(page)).main.calls).toBeLessThan(60);
    await show(page, { steer: -0.3, brake: 1 });
    await shot('cab-turning');
    for (const view of ['front', 'rear']) {
      await open(page, `${url}?vehicle=${vehicle}&view=${view}`);
      await shot(`${view}-empty`);
      if (full) {
        await show(page, { load: 0 });
        await shot(`${view}-half`);
      }
      await show(page, { load: full });
      await shot(`${view}-full`);
    }
    await open(page, `${url}?vehicle=${vehicle}&view=top&blind`);
    await shot('blind');
  });
}
