import { describe, expect, it } from 'vitest';
import { createI18n, LANGS, shape, type Line, type Lines } from '../../src/app/i18n.ts';
import { checkText, readTexts } from '../../tools/text/check.ts';
import config from '../../vite.config.ts';

const line: Line = { text: 'Stop.', approved: true };
const both = (en: Partial<Line>, ml: Partial<Line> = en) => ({
  en: { k: { ...line, ...en } },
  ml: { k: { ...line, ...ml } },
});
const release = (en: Partial<Line>, ml?: Partial<Line>) => checkText(both(en, ml), { release: true });

describe('shipped text', () => {
  const { texts, problems } = readTexts();

  it('passes the normal build', () => {
    expect([...problems, ...checkText(texts)]).toEqual([]);
  });

  it('is refused by a release build, as nothing is approved yet', () => {
    const found = checkText(texts, { release: true });
    for (const lang of LANGS) {
      for (const key of Object.keys(texts[lang])) expect(found).toContain(`${lang} ${key}: not approved`);
    }
  });

  it('marks every Malayalam draft as unconfirmed', () => {
    expect(Object.values(texts.ml).filter((l) => l.mark !== 'unconfirmed' || l.approved)).toEqual([]);
  });
});

describe('checkText', () => {
  it('finds a key missing from either language, or used and missing from both', () => {
    const texts: { en: Lines; ml: Lines } = { en: { a: line }, ml: { b: line } };
    expect(checkText(texts, { used: ['c'] })).toEqual(['ml a: missing', 'en b: missing', 'en c: missing', 'ml c: missing']);
  });

  it('wants a short form of 3 words or fewer for every hint', () => {
    expect(checkText(both({ kind: 'hint' }))).toContain('en k: hint without a short form');
    expect(checkText(both({}), { hints: ['k'] })).toContain('ml k: hint without a short form');
    expect(checkText(both({ kind: 'hint', short: 'one two three four' }))).toContain('en k: short form is over 3 words');
    expect(checkText(both({ kind: 'hint', short: 'Stop now.' }))).toEqual([]);
  });

  it('rejects an unknown kind', () => {
    expect(checkText(both({ kind: 'Hint' as 'hint' }))).toContain('en k: unknown kind Hint');
  });

  it('refuses unapproved and unconfirmed lines in a release only', () => {
    expect(checkText(both({ approved: false, mark: 'unconfirmed' }))).toEqual([]);
    expect(release({ approved: false })).toEqual(['en k: not approved', 'ml k: not approved']);
    expect(release({ mark: 'unconfirmed' })).toEqual(['en k: unconfirmed', 'ml k: unconfirmed']);
    expect(release({})).toEqual([]);
  });

  it('wants gazette, page and clause on a law line', () => {
    const law = { mark: 'law', source: 'g', page: 1, clause: 'c' } as const;
    expect(release(law)).toEqual([]);
    for (const gap of [{ source: '' }, { page: undefined }, { page: 0 }, { clause: undefined }]) {
      expect(release({ ...law, ...gap })).toHaveLength(2);
    }
    expect(release(law, {})).toEqual(['k: mark differs between en and ml']);
  });

  it('applies release rules to used keys only when given', () => {
    const texts = { en: { a: line, b: { ...line, approved: false } }, ml: { a: line, b: line } };
    expect(checkText(texts, { release: true, used: ['a'] })).toEqual([]);
  });

  it('finds differing placeholders, unknown fields and empty text', () => {
    expect(checkText(both({ text: '{n}' }, { text: 'x' }))).toEqual(['k: placeholders differ between en and ml']);
    expect(checkText(both({ text: ' ', aproved: true } as Partial<Line>))).toContain('en k: unknown field aproved');
    expect(checkText(both({ text: ' ' }))).toContain('en k: no text');
  });
});

describe('build', () => {
  it('fails a release build on unapproved text', () => {
    const { plugins } = config({ mode: 'release', command: 'build' });
    const plugin = plugins!.flat().find((p) => p && 'name' in p && p.name === 'text-check') as unknown as { buildStart(): void };
    const context = {
      error(message: string) {
        throw new Error(message);
      },
    };
    expect(() => plugin.buildStart.call(context)).toThrow('not approved');
  });
});

describe('i18n', () => {
  it('reads both bundled languages and switches at once', () => {
    const i18n = createI18n('en');
    expect(i18n.t('bend.keep_left')).toBe('Keep left. Steer it yourself.');
    expect(i18n.t('rewind.your_speed', { speed: 24 })).toBe('You were at 24 km/h');
    expect(i18n.short('bend.no_answer')).toBe('Tells you nothing.');
    i18n.lang = 'ml';
    expect(i18n.t('pause.resume')).toBe('തുടരൂ');
    expect(i18n.line('bend.noise')?.mark).toBe('unconfirmed');
    expect(i18n.t('no.such')).toBe('');
    expect(i18n.short('no.such')).toBe('');
  });

  it('keeps yya-kka in its usual shape in every Malayalam line, short forms and filled holes too', () => {
    expect(shape('കുറയ്ക്കൂ')).toBe('കുറയ്\u200cക്കൂ');
    const { texts } = readTexts();
    const i18n = createI18n('ml', texts);
    const shown = Object.keys(texts.ml).flatMap((key) => [i18n.t(key), i18n.short(key)]);
    expect(shown.filter((text) => text.includes('യ്ക്ക'))).toEqual([]);
    expect(shown.some((text) => text.includes('യ്\u200cക്ക'))).toBe(true);
    expect(createI18n('en').t('results.ask', { question: 'കുറയ്ക്കണോ' })).toContain('കുറയ്\u200cക്ക');
  });
});
