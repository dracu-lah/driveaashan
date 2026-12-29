import { describe, expect, it } from 'vitest';
import { BEACON, loadBeacon } from '../../src/app/visitorCount.ts';
import { headersFile, POLICY } from '../../tools/site/headers.ts';
import { siteLines } from '../../tools/site/text.ts';
import { clarityId, countToken } from '../../tools/site/visitors.ts';

const TOKEN = '0123456789abcdef0123456789abcdef';

/** The scripts a page would get, in a browser with these settings. */
function added(navigator: object = {}, { hash = '', readyState = 'complete' } = {}) {
  const scripts: { src?: string; defer?: boolean; dataset: Record<string, string> }[] = [];
  const waiting: (() => void)[] = [];
  loadBeacon(TOKEN, {
    navigator,
    location: { hash },
    document: { readyState, createElement: () => ({ dataset: {} }), body: { append: (s: (typeof scripts)[0]) => scripts.push(s) } },
    addEventListener: (_: string, done: () => void) => waiting.push(done),
  } as unknown as Window);
  return { scripts, waiting };
}

describe('the visitor count', () => {
  it('takes a well formed token or none', () => {
    expect(countToken('')).toBe('');
    expect(countToken(` ${TOKEN}\n`)).toBe(TOKEN);
    expect(() => countToken('"><script>')).toThrow();
    expect(() => countToken(TOKEN.slice(1))).toThrow();
  });

  it('loads Cloudflare’s script once the page has loaded', () => {
    const early = added({}, { readyState: 'loading' });
    expect(early.scripts).toEqual([]);
    early.waiting.forEach((done) => done());
    expect(early.scripts).toMatchObject([{ src: BEACON, type: 'module', defer: true }]);
    expect(JSON.parse(early.scripts[0].dataset.cfBeacon)).toEqual({ token: TOKEN, spa: false });
  });

  it('stays away when the browser asks, is offline, or holds a friends link', () => {
    for (const navigator of [{ doNotTrack: '1' }, { globalPrivacyControl: true }, { onLine: false }]) {
      expect(added(navigator).scripts).toEqual([]);
    }
    expect(added({}, { hash: '#f1.abc' }).scripts).toEqual([]);
    expect(added({}, { hash: '#main' }).scripts).toHaveLength(1);
  });

  it('opens the security policy to the two addresses of Cloudflare, only when counting', () => {
    expect(headersFile(false, false)).toBe(headersFile(false));
    expect(headersFile(false)).toContain(POLICY);
    expect(headersFile(false)).not.toContain('cloudflare');
    const counting = headersFile(false, true);
    expect(counting).toContain(`script-src 'self' ${BEACON};`);
    expect(counting).toContain("connect-src 'self' https://cloudflareinsights.com;");
  });

  it('says what the build does on the privacy page', () => {
    const [off, on] = [siteLines(), siteLines(true)];
    const [recorded, both] = [siteLines(false, true), siteLines(true, true)];
    for (const lang of ['en', 'ml'] as const) {
      for (const lines of [recorded, both]) {
        for (const key of ['privacy.short', 'privacy.lead', 'privacy.sent_p']) expect(lines[lang][key].text).toContain('Clarity');
        expect(lines[lang]['privacy.desc'].text.length).toBeLessThan(155);
      }
      expect(recorded[lang]['privacy.sent_p'].text).not.toContain('Cloudflare');
      expect(both[lang]['privacy.sent_p'].text).toContain('Cloudflare');
      for (const lines of [off, on]) expect(lines[lang]['privacy.sent_p'].text).not.toContain('Clarity');
    }
    expect(off.en['privacy.lead'].text).toContain('no analytics');
    for (const key of ['privacy.desc', 'privacy.lead', 'privacy.sent_p']) {
      expect(on.en[key].text).toContain('Cloudflare');
      expect(on.ml[key].text).toContain('Cloudflare');
      expect(off.en[key].text).not.toContain('Cloudflare');
    }
    expect(on.en['privacy.desc'].text.length).toBeLessThan(155);
    expect(on.ml['privacy.desc'].text.length).toBeLessThan(155);
  });
});

describe('the recording', () => {
  it('takes a well formed project ID or none', () => {
    expect(clarityId('')).toBe('');
    expect(clarityId(' abc123xyz0\n')).toBe('abc123xyz0');
    expect(() => clarityId('abc"/>')).toThrow();
  });

  it('opens the security policy to Clarity only in a build that has it', () => {
    expect(headersFile(false, true)).not.toContain('clarity');
    for (const counting of [false, true]) {
      const file = headersFile(false, counting, true);
      expect(file).toContain("img-src 'self' data: https://*.clarity.ms https://c.bing.com;");
      expect(file).toContain('https://*.clarity.ms https://c.bing.com; style-src');
      expect(file.includes('cloudflare')).toBe(counting);
    }
  });
});
