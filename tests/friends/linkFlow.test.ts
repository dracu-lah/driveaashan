/** What a link brings on screen: every kind of link. */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '../../src/app/i18n.ts';
import { BOARD_KEY } from '../../src/friends/board.ts';
import { cardFacts, CARDS, type CardId } from '../../src/friends/cards.ts';
import { writeLink, type RunLink } from '../../src/friends/link.ts';
import { createRecorder } from '../../src/friends/path.ts';
import type { Question } from '../../src/friends/questions.ts';
import type { Flow } from '../../src/ui/friends/flow.ts';
import { linkFlow } from '../../src/ui/friends/linkFlow.ts';
import type { SheetView } from '../../src/ui/friends/Sheet.tsx';

const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const i18n = createI18n('en');
const t = (key: string, params?: Record<string, number>) => i18n.t(`friends.t_${key}`, params);
const pool = readdirSync('content/questions').flatMap((file) => {
  const data = json(`content/questions/${file}`);
  return Array.isArray(data) ? (data as Question[]) : [];
});

function facts(card: CardId) {
  const level = json(`content/levels/${CARDS[card].level}.json`);
  const roads = Object.fromEntries(level.roads.map((id: string) => [id, json(`roads/${id}.json`)]));
  return cardFacts(card, level, roads, 'small', 1);
}

/** A run that goes a metre ahead from the start of the bay. */
function run(change: Partial<RunLink> = {}): RunLink {
  const made = facts('reverseBay');
  const { start } = made.ground;
  const recorder = createRecorder(start);
  recorder.add({ ...start, x: start.x + Math.sin(start.heading), z: start.z - Math.cos(start.heading) });
  const { points } = recorder.way();
  return {
    kind: 'run', card: 'reverseBay', seed: 1, vehicle: 'small', gearbox: 'auto', fingerprint: made.fingerprint,
    nickname: 3, touches: [], looked: [], points, ...change,
  };
}

function open(stored: Record<string, string> = {}) {
  const data = new Map(Object.entries(stored));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  });
  const shown: SheetView[] = [];
  const listeners = new Set<() => void>();
  const offline = {
    updateReady: false,
    check() {},
    update() {},
    onChange: (listener: () => void) => (listeners.add(listener), () => listeners.delete(listener)),
  };
  let screen = 0;
  const flow = {
    game: { i18n, offline, ui: { reduced: false } },
    show: (view: SheetView) => (screen++, shown.push(view)),
    change: (view: SheetView) => shown.push(view),
    panel: () => screen++,
    gearbox: () => 'auto',
    facts: vi.fn(async ({ card }: { card: CardId }) => facts(card)),
    score: () => ({ unfinished: 0, touches: 0, looks: 0, corrections: 0, distance: 0 }),
    drive: async () => ({ way: { points: run().points, touches: [], looked: [] }, finished: true, whole: true }),
    cleanup() {},
    claim: () => {
      const mine = ++screen;
      return () => mine === screen;
    },
    questions: async () => pool,
    quiz: vi.fn(),
  };
  const links = linkFlow(flow as unknown as Flow);
  const now = () => shown.at(-1)!;
  const press = (label: string) => now().actions.find((a) => a.label === label)!.onPress();
  return { links, flow, offline, data, now, press, change: () => listeners.forEach((l) => l()) };
}

const reads = async (fragment: string) => {
  const { links, now } = open();
  await links.receive(fragment);
  return { lines: now().lines, actions: now().actions.map((a) => a.label) };
};

describe('links that are wrong, old or no longer fit', () => {
  it('a damaged or cut one is not complete', async () => {
    expect((await reads(writeLink(run())!.slice(0, -5))).lines).toEqual([t('bad_incomplete')]);
  });

  it('one from a newer game offers the update once it is there, not on the first word', async () => {
    const game = open();
    await game.links.receive('#f9.pAAAA');
    expect(game.now().lines).toEqual([t('bad_newer')]);
    game.change();
    expect(game.now().actions.map((a) => a.label)).not.toContain(t('update'));
    game.offline.updateReady = true;
    game.change();
    expect(game.now().actions.map((a) => a.label)).toContain(t('update'));
  });

  it('a later update leaves another screen alone', async () => {
    const game = open();
    await game.links.receive('#f9.pAAAA');
    game.links.paste();
    game.offline.updateReady = true;
    game.change();
    expect(game.now().title).toBe(t('paste'));
    expect(game.now().input).toBeDefined();
  });

  it('an old format or a card no longer offered is too old', async () => {
    expect((await reads('#f0.pAAAA')).lines).toEqual([t('bad_old')]);
    const withdrawn = writeLink({ kind: 'invite', nickname: 1, bays: [{ card: 'straightBack', seed: 1 }] })!;
    expect((await reads(withdrawn)).lines).toEqual([t('bad_old')]);
    expect((await reads(writeLink(run({ card: 'straightBack' }))!)).lines).toEqual([t('bad_old')]);
  });

  it('a rebuilt bay can be played and is not compared', async () => {
    const seen = await reads(writeLink(run({ fingerprint: 5 }))!);
    expect(seen.lines).toEqual([t('bad_rebuilt')]);
    expect(seen.actions).toEqual([t('play_bay')]);
  });

  it('a way no car can drive cannot be shown', async () => {
    const spun = run().points.map((p, i) => (i ? { ...p, h: (p.h + 30) % 512 } : p));
    const far = writeLink(run({ points: spun }))!;
    expect((await reads(far)).lines).toEqual([t('bad_way')]);
  });

  it('every question of the game can be sent', () => {
    for (const q of pool) expect(writeLink({ kind: 'quiz', nickname: 1, answers: [{ question: q.n, rev: q.rev, choice: 0 }] })).not.toBeNull();
  });

  it('a changed question does not count', async () => {
    const [a, b] = pool;
    const link = writeLink({
      kind: 'quiz', nickname: 1,
      answers: [{ question: a!.n, rev: a!.rev, choice: 0 }, { question: b!.n, rev: b!.rev + 1, choice: 0 }],
    })!;
    const game = open();
    await game.links.receive(link);
    expect(game.now().lines).toEqual([t('quiz_count', { n: 1 }), t('quiz_changed_one')]);
    game.press(t('try'));
    expect(game.flow.quiz).toHaveBeenCalledWith({ friend: { name: 1, questions: [a!.n], picks: [0] } });
  });
});

describe('links one after another, and kept results', () => {
  it('the older of two quick links does not take the screen from the newer', async () => {
    const game = open();
    let release!: () => void;
    game.flow.facts.mockImplementationOnce(() => new Promise((done) => (release = () => done(facts('reverseBay')))));
    const older = game.links.receive(writeLink(run())!);
    await game.links.receive('#f0.pAAAA');
    release();
    await older;
    expect(game.now().lines).toEqual([t('bad_old')]);
  });

  it('a board from a newer game does not claim to have kept anything', async () => {
    const board = '{"version":2,"kept":[]}';
    const game = open({ [BOARD_KEY]: board });
    await game.links.receive(writeLink(run())!);
    game.press(t('try'));
    await vi.waitFor(() => expect(game.now().table).toBeDefined());
    game.press(t('keep'));
    expect(game.now().lines).toContain(t('newer_board'));
    expect(game.now().actions.map((a) => a.label)).not.toContain(t('is_kept'));
    expect(game.data.get(BOARD_KEY)).toBe(board);
  });
});
