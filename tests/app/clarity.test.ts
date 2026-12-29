import { describe, expect, it } from 'vitest';
import { ANSWER_KEY, choose, CLARITY_TAG, loadClarity, mayAsk, type Win } from '../../src/app/clarity.ts';

const ID = 'abc123xyz0';

/** A page in a browser with these settings; `scripts` is what was added to it. */
function browser(kept: string | null = null, navigator: object = {}, hash = '') {
  const store = new Map(kept ? [[ANSWER_KEY, kept]] : []);
  const scripts: string[] = [];
  const cookies: string[] = [];
  const win = {
    navigator,
    location: { hash, hostname: 'play.example.dev' },
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
    document: {
      readyState: 'complete',
      documentElement: { setAttribute: () => {} },
      createElement: () => ({}),
      body: { append: (s: { src: string }) => scripts.push(s.src) },
      set cookie(value: string) {
        cookies.push(value);
      },
    },
    addEventListener: () => {},
  } as unknown as Win & { clarity?: { q: unknown[][] } };
  return { win, scripts, cookies };
}

describe('Clarity', () => {
  it('loads nothing before a yes', () => {
    for (const kept of [null, 'no']) {
      const { win, scripts } = browser(kept);
      loadClarity(ID, win);
      expect(scripts).toEqual([]);
    }
    expect(mayAsk(browser().win)).toBe(true);
    expect(mayAsk(browser('no').win)).toBe(false);
  });

  it('loads after yes, telling it that advertising is refused', () => {
    const { win, scripts } = browser();
    choose(ID, true, win);
    expect(scripts).toEqual([CLARITY_TAG + ID]);
    expect([...win.clarity!.q[0]!]).toEqual(['consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' }]);
  });

  it('after a no, takes back the yes and the cookies on every parent domain', () => {
    const { win, cookies } = browser('yes');
    loadClarity(ID, win);
    choose(ID, false, win);
    expect(win.clarity!.q.slice(1)).toEqual([['consent', false], ['stop']]);
    expect(cookies).toContain('_clsk=; Max-Age=0; path=/; domain=.example.dev');
  });

  it('stays away when the browser asks, or with a friends link', () => {
    for (const { win, scripts } of [browser('yes', { doNotTrack: '1' }), browser('yes', { globalPrivacyControl: true }), browser('yes', {}, '#f1.abc')]) {
      loadClarity(ID, win);
      expect(scripts).toEqual([]);
    }
  });
});
