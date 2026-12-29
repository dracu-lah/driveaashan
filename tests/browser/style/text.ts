/** The game's own lines, plus a few sample lines that no person has approved. */
import { createI18n, shape, type Lang } from '../../../src/app/i18n.ts';

const SAMPLE = {
  start: ['Tea cart', 'ചായവണ്ടി'],
  narrow: ['Narrow road', 'ഇടുങ്ങിയ വഴി'],
  home: ['The way home', 'മടക്കയാത്ര'],
  notMap: ['Inspired by real roads. Not a map.', 'ശരിക്കുള്ള വഴികൾ പോലെ. ഭൂപടമല്ല.'],
  first: ['Finish {n} first', 'ആദ്യം {n} തീർക്കൂ'],
  vehicles: ['Vehicles', 'വണ്ടികൾ'],
  small: ['Small car', 'ചെറിയ കാർ'],
  smallNote: ['Short, and turns in little room.', 'നീളം കുറവ്. കുറച്ച് ഇടത്തിൽ തിരിയും.'],
  large: ['Larger car', 'വലിയ കാർ'],
  scooter: ['Scooter', 'സ്കൂട്ടർ'],
  auto: ['Auto-rickshaw', 'ഓട്ടോറിക്ഷ'],
  chosen: ['Chosen', 'തിരഞ്ഞെടുത്തത്'],
} as const;

type SampleKey = keyof typeof SAMPLE;

export interface Text {
  lang: Lang;
  t(key: string, params?: Record<string, string | number>): string;
  own(key: SampleKey, n?: number): string;
}

export function createText(lang: Lang): Text {
  const i18n = createI18n(lang);
  return {
    lang,
    t: (key, params) => i18n.t(key, params),
    own: (key, n = 0) => shape(SAMPLE[key][lang === 'en' ? 0 : 1].replace('{n}', String(n))),
  };
}
