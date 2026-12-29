/**
 * The character who rides along: picks a line of the
 * chosen pack, to be read on screen. There are no recordings yet.
 */
import ammavan from '../../content/voicepacks/ammavan.json';
import commentator from '../../content/voicepacks/commentator.json';
import conductor from '../../content/voicepacks/conductor.json';
import type { Situation } from '../audio/reactions.ts';
import type { TextKey } from '../sim/types.ts';
import { addLines, LANGS, type Lines } from './i18n.ts';
import type { ScoldingStrength } from './stopScene.ts';

const PACKS = { ammavan, conductor, commentator };

export type Company = 'none' | keyof typeof PACKS;
type Occasion = 'slip' | 'stall' | 'wait' | 'slow' | 'park' | 'stars' | 'almost';

export interface Aside {
  who: TextKey;
  text: TextKey;
}

/** Jokes about the learner's own slip: Gentle has none. */
const ABOUT_A_SLIP: readonly Occasion[] = ['slip', 'stall'];

/** The moments the sounds notice that a character has words for. */
const OCCASION: Partial<Record<Situation, Occasion>> = {
  stalled: 'stall',
  waiting: 'wait',
  nearMissGood: 'slow',
  cleanPass: 'slow',
  parkedPerfect: 'park',
};

const key = (file: string): TextKey => `pack.${file.replace('.ogg', '')}`;

/** The packs' words as text lines, so they follow the language like any other. */
function register(): void {
  for (const lang of LANGS) {
    const lines: Lines = {};
    for (const pack of Object.values(PACKS)) {
      for (const line of pack.lines) {
        lines[key(line.file)] = { text: line[lang], approved: line.approved, ...(lang === 'ml' && { mark: 'unconfirmed' }) };
      }
    }
    addLines(lang, lines);
  }
}

interface CompanyOptions {
  chosen(): Company;
  strength(): ScoldingStrength;
  /** Minutes, for a line's rest before it may come again. */
  clock?: () => number;
}

export function createCompany({ chosen, strength, clock = () => performance.now() / 60000 }: CompanyOptions) {
  register();
  /** Kept for this visit only. */
  const saidAt = new Map<string, number>();

  const api = {
    /** After a drive, on its results or summary card. */
    afterDrive(stars: number | undefined, cards: readonly { color: string }[]): Aside | undefined {
      if (stars === 3) return api.say('stars');
      if (stars === 2) return api.say('almost');
      // A would-have-hit is not joked about.
      if (cards.some((card) => card.color === 'red')) return;
      return api.say(cards.some((card) => card.color === 'yellow') ? 'slip' : 'slow');
    },
    /** For what the sounds just reacted to. */
    react(situation: Situation | undefined): Aside | undefined {
      const occasion = situation && OCCASION[situation];
      return occasion && api.say(occasion);
    },
    /** A line for this occasion that has rested, the longest unheard first; else nothing. */
    say(occasion: Occasion): Aside | undefined {
      const pack = chosen();
      if (pack === 'none' || (strength() === 'gentle' && ABOUT_A_SLIP.includes(occasion))) return;
      const now = clock();
      const last = (file: string): number => saidAt.get(file) ?? -Infinity;
      const line = PACKS[pack].lines
        .filter((l) => l.event === occasion && now - last(l.file) >= l.restMinutes)
        .sort((a, b) => (last(a.file) === last(b.file) ? 0 : last(a.file) < last(b.file) ? -1 : 1))[0];
      if (!line) return;
      saidAt.set(line.file, now);
      return { who: `company.${pack}`, text: key(line.file) };
    },
  };
  return api;
}

export type Companion = ReturnType<typeof createCompany>;
