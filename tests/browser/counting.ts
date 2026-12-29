/** For the specs that run with and without `VISITOR_COUNT_TOKEN` and `CLARITY_ID`: what the build on disk is. */
import { readFileSync } from 'node:fs';
import type { BrowserContext, Page } from '@playwright/test';
import { BEACON_URL } from '../../tools/site/headers.ts';

/** Read when a test runs, because the web server command builds after the specs are listed. */
export const counting = (): boolean => readFileSync('dist-site/_headers', 'utf8').includes(BEACON_URL);

export const recording = (): boolean => readFileSync('dist-site/_headers', 'utf8').includes('clarity.ms');

export const CLARITY = /^https:\/\/([a-z]+\.)?(clarity\.ms|c\.bing\.com)\//;

export const REPORT = 'https://cloudflareinsights.com/cdn-cgi/rum';
const allow = { 'access-control-allow-origin': '*' };

/** Stands in for both services, so no test sends them anything. The stubs report what they were given. */
export async function fakeServices(on: Page | BrowserContext): Promise<void> {
  await on.route(BEACON_URL, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      headers: allow,
      body: `fetch('${REPORT}', { method: 'POST', body: document.querySelector('script[data-cf-beacon]').dataset.cfBeacon });`,
    }),
  );
  await on.route(REPORT, (route) => route.fulfill({ status: 204, headers: allow }));
  await on.route(CLARITY, (route) =>
    route.request().url().includes('/tag/')
      ? route.fulfill({
          contentType: 'text/javascript',
          headers: allow,
          body: `window.clarityCalls = window.clarity.q; document.cookie = '_clck=1; path=/'; fetch('https://a.clarity.ms/collect', { method: 'POST', body: 'x' });`,
        })
      : route.fulfill({ status: 204, headers: allow }),
  );
}
