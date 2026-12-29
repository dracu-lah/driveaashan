/** The site's words, with the game's own lines beneath them. */
import { LANGS, type Lang, type Lines } from '../../src/app/i18n.ts';
import { privacySuffix } from '../../src/app/privacyText.ts';
import { checkText, readTexts } from '../text/check.ts';

export function siteLines(counting = false, recording = false): Record<Lang, Lines> {
  const game = readTexts();
  const site = readTexts('site/text');
  const problems = [...site.problems, ...checkText(site.texts)];
  if (problems.length) throw new Error(`site text:\n${problems.join('\n')}`);
  const lines = Object.fromEntries(LANGS.map((lang) => [lang, { ...game.texts[lang], ...site.texts[lang] }])) as Record<Lang, Lines>;
  const suffix = privacySuffix(counting, recording);
  if (suffix) {
    // A `key_counted` (or `_recorded`, `_both`) line takes the place of `key`, so the pages say what this build does.
    for (const lang of LANGS) {
      for (const [key, line] of Object.entries(lines[lang])) {
        if (key.endsWith(suffix)) lines[lang][key.slice(0, -suffix.length)] = line;
      }
    }
  }
  return lines;
}
