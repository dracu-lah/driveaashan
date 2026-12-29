/**
 * Friends' results kept on this phone.
 * A key of its own: nothing here reads or writes saved progress.
 */
import type { Score } from './score.ts';

export const BOARD_KEY = 'driveaashan.friends';
const VERSION = 1;
export const MAX_KEPT = 50;
/** Ways are kept, as links, for this many of the newest. */
const MAX_WAYS = 10;
export const MAX_BYTES = 30_000;

export interface Kept {
  card: string;
  seed: number;
  vehicle: string;
  gearbox: 'auto' | 'manual';
  fingerprint: number;
  nickname: number;
  /** 2 and up for another result under the same nickname. */
  again: number;
  theirs: Score;
  mine: Score;
  theirWay?: string;
  myWay?: string;
}

export interface Board {
  list(): Kept[];
  /** False when nothing was stored. */
  keep(entry: Omit<Kept, 'again'>): boolean;
  remove(at: number): void;
  clear(): void;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const isScore = (s: unknown): boolean =>
  !!s && ['unfinished', 'touches', 'looks', 'corrections', 'distance'].every((k) => Number.isInteger((s as Record<string, unknown>)[k]));

const isKept = (e: Kept): boolean =>
  typeof e?.card === 'string' && Number.isInteger(e.seed) && typeof e.vehicle === 'string' && Number.isInteger(e.fingerprint)
  && Number.isInteger(e.nickname) && Number.isInteger(e.again) && isScore(e.theirs) && isScore(e.mine);

export function openBoard(storage: Store): Board {
  /** A board from a newer game is left alone. */
  let newer = false;
  const read = (): Kept[] => {
    try {
      const data = JSON.parse(storage.getItem(BOARD_KEY) ?? 'null') as { version: number; kept: Kept[] } | null;
      if (!data) return [];
      newer = data.version > VERSION;
      if (newer) return [];
      if (data.version === VERSION && data.kept.every(isKept)) return data.kept;
    } catch {
      // A broken board is emptied below.
    }
    try {
      storage.removeItem(BOARD_KEY);
    } catch {
      // Storage that cannot be reached holds nothing.
    }
    return [];
  };
  const write = (kept: Kept[]): boolean => {
    if (newer) return false;
    const list = kept.slice(0, MAX_KEPT).map((e, i) => (i < MAX_WAYS ? e : { ...e, theirWay: undefined, myWay: undefined }));
    let text = JSON.stringify({ version: VERSION, kept: list });
    for (let i = list.length - 1; text.length > MAX_BYTES && i >= 0; i--) {
      list[i] = { ...list[i]!, theirWay: undefined, myWay: undefined };
      text = JSON.stringify({ version: VERSION, kept: list });
    }
    try {
      storage.setItem(BOARD_KEY, text);
      return true;
    } catch {
      // A full or closed store keeps nothing; the game goes on.
      return false;
    }
  };

  return {
    list: read,
    keep(entry) {
      const all = read();
      const sameBay = (e: Kept): boolean =>
        e.nickname === entry.nickname && e.card === entry.card && e.seed === entry.seed;
      const twin = all.find((e) => sameBay(e) && JSON.stringify(e.theirs) === JSON.stringify(entry.theirs));
      const again = twin?.again ?? 1 + Math.max(0, ...all.filter(sameBay).map((e) => e.again));
      // The newest stands first and the oldest leaves.
      return write([{ ...entry, again }, ...all.filter((e) => e !== twin)]);
    },
    remove: (at) => void write(read().filter((_, i) => i !== at)),
    clear: () => void write([]),
  };
}
