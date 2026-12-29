import type { TextKey } from '../sim/types.ts';

export const LANGS = ['en', 'ml'] as const;
export type Lang = (typeof LANGS)[number];

/** Each language in its own script, for the language buttons. */
export const LANGUAGE_NAMES: Record<Lang, string> = { en: 'English', ml: 'മലയാളം' };

export interface Line {
  text: string;
  kind?: 'hint';
  /** A hint's form of 3 words or fewer. */
  short?: string;
  voice?: string;
  mark?: 'law' | 'advice' | 'unconfirmed';
  /** Gazette, page and clause. All three are needed to release a law line. */
  source?: string;
  page?: number;
  clause?: string;
  approved: boolean;
}

export type Lines = Record<TextKey, Line>;
export type Params = Record<string, string | number>;

export interface I18n {
  lang: Lang;
  /** An unknown key gives no words: a key is never shown to a player. */
  t(key: TextKey, params?: Params): string;
  short(key: TextKey, params?: Params): string;
  /** For the mark, source and voice of a line. */
  line(key: TextKey): Line | undefined;
}

/** The game font stacks the first two letters of yya-kka; a joiner stop keeps the usual shape. */
export const shape = (text: string): string => text.replaceAll('യ്ക്ക', 'യ്\u200cക്ക');

const fill = (text: string, params: Params): string =>
  shape(text.replace(/\{(\w+)\}/g, (hole, name: string) => String(params[name] ?? hole)));

function bundled(): Record<Lang, Lines> {
  // The questions are long, so they come with the quiz (`quizData.ts`).
  const files = import.meta.glob<Lines>(['../../content/text/*/*.json', '!../../content/text/*/quiz.json'], { eager: true, import: 'default' });
  const all: Record<Lang, Lines> = { en: {}, ml: {} };
  for (const [path, lines] of Object.entries(files)) Object.assign(all[path.split('/').at(-2) as Lang], lines);
  return all;
}

let own: Record<Lang, Lines> | undefined;
/** Read at first use: the build's config loads this file too, where there is no glob. */
const builtTexts = (): Record<Lang, Lines> => (own ??= bundled());

/** Lines that were not part of the start, for every `createI18n` of the build's own texts. */
export function addLines(lang: Lang, lines: Lines): void {
  Object.assign(builtTexts()[lang], lines);
}

/** Set `lang` to switch language; it takes effect on the next call. */
export function createI18n(lang: Lang, texts: Record<Lang, Lines> = builtTexts()): I18n {
  return {
    lang,
    line(key) {
      return texts[this.lang][key];
    },
    t(key, params = {}) {
      return fill(this.line(key)?.text ?? '', params);
    },
    short(key, params = {}) {
      const line = this.line(key);
      return fill(line?.short ?? line?.text ?? '', params);
    },
  };
}
