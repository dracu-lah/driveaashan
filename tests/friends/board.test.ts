import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { answer, judge } from '../../src/app/challenge.ts';
import { BOARD_KEY, MAX_BYTES, MAX_KEPT, openBoard, type Kept } from '../../src/friends/board.ts';
import { CARD_IDS, CARDS, cardFacts } from '../../src/friends/cards.ts';
import { readLink } from '../../src/friends/link.ts';
import { createRecorder } from '../../src/friends/path.ts';

const score = { unfinished: 0, touches: 0, looks: 0, corrections: 0, distance: 1 };
const entry = (change: Partial<Kept> = {}): Omit<Kept, 'again'> => ({
  card: 'reverseBay', seed: 1, vehicle: 'small', gearbox: 'auto', fingerprint: 2, nickname: 3, theirs: score, mine: score, ...change,
});

function store(first?: string) {
  const data = new Map<string, string>(first === undefined ? [] : [[BOARD_KEY, first]]);
  data.set('driveaashan.save', 'progress');
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe("friends' results", () => {
  it('keeps one row for the same result and numbers a different one', () => {
    const board = openBoard(store());
    board.keep(entry());
    board.keep(entry());
    board.keep(entry({ theirs: { ...score, touches: 2 } }));
    expect(board.list().map((e) => e.again)).toEqual([2, 1]);
    board.remove(0);
    expect(board.list()).toHaveLength(1);
  });

  it('lets the oldest leave and stays small', () => {
    const storage = store();
    const board = openBoard(storage);
    for (let seed = 0; seed < 60; seed++) board.keep(entry({ seed, theirWay: 'a'.repeat(1200), myWay: 'b'.repeat(1200) }));
    const list = board.list();
    expect(list).toHaveLength(MAX_KEPT);
    expect(list[0]!.seed).toBe(59);
    expect(list.at(-1)!.theirWay).toBeUndefined();
    expect(storage.data.get(BOARD_KEY)!.length).toBeLessThanOrEqual(MAX_BYTES);
  });

  it('empties a broken board and leaves a newer one, progress untouched either way', () => {
    for (const broken of ['{', '{"version":1,"kept":[{}]}', '{"version":1}']) {
      const storage = store(broken);
      expect(openBoard(storage).list()).toEqual([]);
      expect([...storage.data.keys()]).toEqual(['driveaashan.save']);
    }
    const newer = '{"version":2,"kept":[]}';
    const storage = store(newer);
    openBoard(storage).keep(entry());
    expect(storage.data.get(BOARD_KEY)).toBe(newer);
  });
});

describe('a challenge', () => {
  const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
  const facts = (card: (typeof CARD_IDS)[number]) => {
    const level = json(`content/levels/${CARDS[card].level}.json`);
    const roads = Object.fromEntries(level.roads.map((id: string) => [id, json(`roads/${id}.json`)]));
    return cardFacts(card, level, roads, 'small', 9);
  };

  it.each(CARD_IDS)('%s is judged from the link alone', (card) => {
    const made = facts(card);
    const { start } = made.ground;
    const recorder = createRecorder(start);
    recorder.add({ ...start, x: start.x + Math.sin(start.heading), z: start.z - Math.cos(start.heading) });
    const setup = { card, seed: 9, vehicle: 'small' as const, gearbox: 'auto' as const };
    const { fragment } = answer(setup, { way: recorder.way(), finished: true, whole: true }, made, 4);
    const read = readLink(fragment!);
    if (!read.ok || read.link.kind !== 'run') throw new Error('not a run');
    expect(judge(read.link, made)).toMatchObject({ ok: true, score: { touches: 0 } });
    expect(judge({ ...read.link, fingerprint: 1 }, made)).toEqual({ ok: false, why: 'rebuilt' });
    const far = read.link.points.map((p) => ({ ...p, x: p.x + 9000 }));
    expect(judge({ ...read.link, points: far }, made)).toEqual({ ok: false, why: 'way' });
  });

  it('sends a way that does not fit as an invitation', () => {
    const made = facts('reverseBay');
    const { fragment, invitation } = answer(
      { card: 'reverseBay', seed: 9, vehicle: 'small', gearbox: 'auto' },
      { way: { points: [], touches: [], looked: [] }, finished: true, whole: false },
      made,
      4,
    );
    expect(invitation).toBe(true);
    expect(readLink(fragment!)).toMatchObject({ ok: true, link: { kind: 'invite' } });
  });
});
