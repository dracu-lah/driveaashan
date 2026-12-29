/** The 1200 x 630 pictures shown when a link is shared, one per language. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser } from '@playwright/test';
import { LANGS, shape } from '../../src/app/i18n.ts';
import { siteLines } from './text.ts';

const data = (path: string, type: string) => `data:${type};base64,${readFileSync(path).toString('base64')}`;

/** `hero` is the wide frame as a PNG, so the picture is packed only once. */
export async function shootShares(browser: Browser, hero: string, media: string): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const lines = siteLines();
  const fonts = ['baloo-latin', 'baloo-malayalam']
    .map((name) => `url(${data(`public/fonts/${name}.woff2`, 'font/woff2')})`)
    .map((url, i) => `@font-face{font-family:A;src:${url};font-weight:400 800;unicode-range:${i ? 'U+0D00-0D7F,U+200C-200D' : 'U+0000-00FF,U+2018-201D'}}`)
    .join('');
  for (const lang of LANGS) {
    await page.setContent(`<!doctype html><html lang="${lang}"><style>${fonts}
      body{margin:0;width:1200px;height:630px;overflow:hidden;font-family:A;color:#123836}
      img{display:block;width:1200px;height:630px;object-fit:cover}
      div{position:absolute;left:48px;bottom:48px;max-width:680px;padding:32px 40px;border-radius:24px;background:#fff4dc}
      b{display:block;font-size:28px;color:#0f6a68}
      h1{margin:8px 0 0;font-size:${lang === 'ml' ? 52 : 60}px;line-height:${lang === 'ml' ? 1.4 : 1.12}}</style>
      <img src="${data(hero, 'image/png')}">
      <div><b>${shape(lines[lang]['app.name'].text)}</b><h1>${shape(lines[lang]['home.h1'].text)}</h1></div></html>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(media, `share-${lang}.jpg`), quality: 84, type: 'jpeg' });
  }
  await page.close();
}
