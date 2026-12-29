import { describe, expect, it } from 'vitest';
import {
  BACKUP_KEY,
  defaultData,
  keepBestStars,
  openSave,
  SAVE_KEY,
  saveWhenHidden,
  type Upgrade,
} from '../../src/app/save.ts';

function memory(items: Record<string, string> = {}) {
  const map = new Map(Object.entries(items));
  const storage = {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
  return storage as typeof storage & Storage;
}

const record = (stars: number, v = 1) => JSON.stringify({ v, ...defaultData(), stars: { '1.4': stars } });
const open = (storage: Storage, upgrades?: Upgrade[]) => openSave(() => storage, upgrades);
const deny = () => {
  throw new Error('denied');
};

describe('saving', () => {
  it('starts new and reads back what it saved', () => {
    const storage = memory();
    const first = open(storage);
    expect([first.status, first.canSave]).toEqual(['new', true]);
    first.data.lang = 'ml';
    first.data.settings.leftHanded = true;
    first.data.finishedScenes['1.4'] = ['A'];
    expect(first.save()).toBe(true);
    const second = open(storage);
    expect(second.status).toBe('ok');
    expect(second.data).toEqual(first.data);
  });

  it('keeps the previous copy, also when saved twice unchanged', () => {
    const storage = memory({ [SAVE_KEY]: record(1) });
    const store = open(storage);
    keepBestStars(store.data, '1.4', 3);
    keepBestStars(store.data, '1.4', 2);
    store.save();
    store.save();
    expect(storage.map.get(BACKUP_KEY)).toBe(record(1));
    expect(open(storage).data.stars['1.4']).toBe(3);
  });

  it('saves when the page is hidden, not when it returns', () => {
    const storage = memory();
    const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    saveWhenHidden(open(storage), page as unknown as Document);
    page.dispatchEvent(new Event('visibilitychange'));
    expect(storage.map.size).toBe(0);
    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));
    expect(storage.map.has(SAVE_KEY)).toBe(true);
  });

  it('erases both copies of progress and the settings, and keeps the language', () => {
    const storage = memory({ [SAVE_KEY]: record(2), [BACKUP_KEY]: record(1) });
    const store = open(storage);
    store.data.lang = 'ml';
    expect(store.eraseProgress()).toBe(true);
    expect(storage.map.has(BACKUP_KEY)).toBe(false);
    expect(open(storage).data).toEqual({ ...defaultData(), lang: 'ml', erased: 1 });
  });
});

describe('two tabs', () => {
  it('keeps the progress both tabs made', () => {
    const storage = memory();
    const a = open(storage);
    const b = open(storage);
    Object.assign(b.data, { stars: { '1.4': 3 }, seenVariants: { '1.4': ['x'] }, finishedScenes: { '1.4': ['A'] }, tripLeg: 2 });
    b.save();
    keepBestStars(a.data, '1.1', 1);
    keepBestStars(a.data, '1.4', 2);
    a.data.seenVariants['1.4'] = ['y'];
    a.save();
    const { stars, seenVariants, finishedScenes, tripLeg } = open(storage).data;
    expect(stars).toEqual({ '1.1': 1, '1.4': 3 });
    expect(seenVariants['1.4']!.sort()).toEqual(['x', 'y']);
    expect([finishedScenes['1.4'], tripLeg]).toEqual([['A'], 2]);
  });

  it('does not let a stale tab bring erased progress back', () => {
    const storage = memory({ [SAVE_KEY]: record(2) });
    const stale = open(storage);
    open(storage).eraseProgress();
    stale.save();
    expect(stale.data.stars).toEqual({});
    expect(open(storage).data.stars).toEqual({});
  });
});

describe('broken saves', () => {
  const broken = {
    'half-written': record(2).slice(0, 40),
    empty: '',
    'not an object': '[1]',
    'no version': JSON.stringify(defaultData()),
    'bad stars': record(9),
    'missing progress': '{"v":1}',
  };

  it.each(Object.entries(broken))('%s falls back to the backup and keeps it', (_, raw) => {
    const storage = memory({ [SAVE_KEY]: raw, [BACKUP_KEY]: record(2) });
    const store = open(storage);
    expect([store.status, store.data.stars['1.4']]).toEqual(['backup', 2]);
    expect(store.save()).toBe(true);
    expect(storage.map.get(BACKUP_KEY)).toBe(record(2));
    expect(open(storage).status).toBe('ok');
  });

  it('uses the backup when the newest is gone', () => {
    expect(open(memory({ [BACKUP_KEY]: record(2) })).status).toBe('backup');
  });

  it('starts again when both are broken', () => {
    const store = open(memory({ [SAVE_KEY]: '{', [BACKUP_KEY]: 'null' }));
    expect([store.status, store.data]).toEqual(['reset', defaultData()]);
    expect(store.save()).toBe(true);
  });

  it('repairs one odd setting without dropping progress', () => {
    const data = { ...defaultData(), stars: { '1.1': 3 }, settings: { pathHelp: 'huge', vehicleVolume: 7, sound: false } };
    const store = open(memory({ [SAVE_KEY]: JSON.stringify({ v: 1, ...data }) }));
    expect(store.status).toBe('ok');
    expect(store.data.settings).toEqual({ ...defaultData().settings, sound: false });
    expect(store.data.stars).toEqual({ '1.1': 3 });
  });
});

describe('versions', () => {
  // A made-up step: version 1 counted the trip leg from 0, version 2 from 1.
  const step: Upgrade = (old) => ({ ...old, v: 2, tripLeg: (old.tripLeg as number) + 1 });

  it('upgrades an older record and keeps the old one as backup', () => {
    const storage = memory({ [SAVE_KEY]: record(2) });
    const store = open(storage, [step]);
    expect([store.status, store.data.tripLeg, store.data.stars['1.4']]).toEqual(['ok', 1, 2]);
    store.save();
    expect(JSON.parse(storage.map.get(SAVE_KEY)!).v).toBe(2);
    expect(storage.map.get(BACKUP_KEY)).toBe(record(2));
    expect(open(storage, [step]).data.tripLeg).toBe(1);
  });

  it('uses the good copy when a damaged older one parses', () => {
    const good = JSON.stringify({ v: 2, ...defaultData(), stars: { '1.4': 2 } });
    for (const items of [{ [SAVE_KEY]: '{"v":1}', [BACKUP_KEY]: good }, { [SAVE_KEY]: good, [BACKUP_KEY]: '{"v":1}' }]) {
      const store = open(memory(items), [step]);
      expect([store.data.stars['1.4'], store.save()]).toEqual([2, true]);
    }
  });

  it.each([
    ['throws', deny as Upgrade],
    ['returns nonsense', (() => ({})) as Upgrade],
  ])('leaves an older record alone when a step %s', (_, bad) => {
    const storage = memory({ [SAVE_KEY]: record(2) });
    const store = open(storage, [bad]);
    expect([store.status, store.canSave, store.save(), store.eraseProgress()]).toEqual(['stuck', false, false, false]);
    expect([...storage.map]).toEqual([[SAVE_KEY, record(2)]]);
  });

  it.each([SAVE_KEY, BACKUP_KEY])('never touches a newer record in %s', (key) => {
    const items = { [SAVE_KEY]: record(1), [BACKUP_KEY]: record(1), [key]: record(3, 3) };
    const storage = memory(items);
    const store = open(storage);
    expect([store.status, store.canSave, store.save(), store.eraseProgress()]).toEqual(['newer', false, false, false]);
    expect(Object.fromEntries(storage.map)).toEqual(items);
  });

  it('does not overwrite a newer record written by another tab', () => {
    const storage = memory({ [SAVE_KEY]: record(1) });
    const store = open(storage);
    storage.setItem(SAVE_KEY, record(3, 3));
    expect(store.save()).toBe(false);
    expect(storage.map.get(SAVE_KEY)).toBe(record(3, 3));
  });
});

describe('blocked storage', () => {
  it.each([
    ['access throws', deny],
    ['there is none', () => undefined as unknown as Storage],
    ['reading throws', () => ({ ...memory(), getItem: deny }) as Storage],
  ])('plays on when %s', (_, getStorage) => {
    const store = openSave(getStorage);
    expect([store.status, store.canSave, store.data]).toEqual(['blocked', false, defaultData()]);
    keepBestStars(store.data, '1.1', 1);
    expect([store.save(), store.eraseProgress()]).toEqual([false, false]);
  });

  it('never writes over progress it could not read', () => {
    const storage = memory({ [SAVE_KEY]: record(2) });
    const read = storage.getItem;
    storage.getItem = deny;
    const store = open(storage);
    storage.getItem = read;
    expect(store.save()).toBe(false);
    expect(storage.map.get(SAVE_KEY)).toBe(record(2));
  });

  it('reads but says it cannot save when writing throws, keeping the old record', () => {
    const storage = memory({ [SAVE_KEY]: record(2) });
    storage.setItem = deny;
    const store = open(storage);
    expect([store.status, store.canSave, store.data.stars['1.4']]).toEqual(['ok', false, 2]);
    keepBestStars(store.data, '1.4', 3);
    expect(store.save()).toBe(false);
    expect(storage.map.get(SAVE_KEY)).toBe(record(2));
  });
});

describe('saves from before the cards', () => {
  /** A record as a build without cards wrote it. */
  const old = () => {
    const { glovebox: _, seenCards: __, settings: { scolding: ___, ...settings }, ...data } = defaultData();
    return JSON.stringify({ v: 1, ...data, settings, lang: 'ml', stars: { '1.4': 2 }, finishedScenes: { '1.4': ['A', 'B'] }, tripLeg: 3 });
  };

  it('load unchanged, with an empty glovebox', () => {
    const store = open(memory({ [SAVE_KEY]: old() }));
    expect(store.status).toBe('ok');
    expect(store.data).toEqual({ ...JSON.parse(old()), v: undefined, settings: defaultData().settings, glovebox: {}, seenCards: [], coached: {}, erased: 0 });
  });

  it('are written back with everything they had', () => {
    const storage = memory({ [SAVE_KEY]: old() });
    const store = open(storage);
    store.data.glovebox.look = 'yellow';
    store.data.seenCards.push('yellow');
    store.save();
    expect(storage.map.get(BACKUP_KEY)).toBe(old());
    const again = open(storage).data;
    expect(again.stars).toEqual({ '1.4': 2 });
    expect(again.finishedScenes).toEqual({ '1.4': ['A', 'B'] });
    expect(again.glovebox).toEqual({ look: 'yellow' });
    expect(again.seenCards).toEqual(['yellow']);
  });

  it('keep their progress when the glovebox is damaged', () => {
    const damaged = JSON.stringify({ ...JSON.parse(old()), glovebox: { look: 'purple', nonsense: 'red', speed: 'green' }, seenCards: 'x' });
    const store = open(memory({ [SAVE_KEY]: damaged }));
    expect(store.status).toBe('ok');
    expect(store.data.stars).toEqual({ '1.4': 2 });
    expect(store.data.glovebox).toEqual({ speed: 'green' });
    expect(store.data.seenCards).toEqual([]);
  });

  it('adds up two tabs, keeping this one where they differ, and an erase empties it', () => {
    const storage = memory({ [SAVE_KEY]: old() });
    const first = open(storage);
    const second = open(storage);
    second.data.glovebox = { look: 'red', hump: 'yellow' };
    second.save();
    first.data.glovebox = { look: 'green' };
    first.save();
    expect(open(storage).data.glovebox).toEqual({ look: 'green', hump: 'yellow' });
    first.eraseProgress();
    expect(open(storage).data.glovebox).toEqual({});
  });
});

describe('cards and other tabs or builds', () => {
  it('a tab left open does not bring back a card another tab has mended', () => {
    const storage = memory();
    const seed = open(storage);
    seed.data.glovebox = { look: 'red', speed: 'yellow' };
    seed.save();
    const stale = open(storage);
    const other = open(storage);
    other.data.glovebox.look = 'green';
    other.save();
    stale.data.glovebox.speed = 'red';
    stale.save();
    expect(open(storage).data.glovebox).toEqual({ look: 'green', speed: 'red' });
  });

  it('a card dealt again in the same colour still counts as this tab\'s latest', () => {
    const storage = memory();
    const seed = open(storage);
    seed.data.glovebox = { look: 'red' };
    seed.save();
    const mine = open(storage);
    const other = open(storage);
    other.data.glovebox.look = 'green';
    other.save();
    mine.cardChanged('look');
    mine.save();
    expect(open(storage).data.glovebox).toEqual({ look: 'red' });
  });

  it('a build from before the cards reads them as newer, plays on the copy and writes nothing', () => {
    const before = record(2);
    const storage = memory({ [SAVE_KEY]: before });
    const store = open(storage);
    store.data.glovebox.look = 'red';
    store.save();
    const written = storage.map.get(SAVE_KEY);
    const older = open(storage, []);
    expect([older.status, older.data.stars, older.save()]).toEqual(['newer', { '1.4': 2 }, false]);
    expect(storage.map.get(SAVE_KEY)).toBe(written);
  });
});

describe('a saved trip and "Come back later"', () => {
  const leg = { pass: 'leg1', finished: true, rewinds: 0, assisted: false, habits: [true] };

  it('opens a record from before them and keeps its stars', () => {
    const { trip: _, comeBack: __, ...old } = defaultData();
    const store = open(memory({ [SAVE_KEY]: JSON.stringify({ ...old, v: 2, stars: { '1.4': 2 } }) }));
    expect([store.status, store.data.stars, store.data.trip, store.data.comeBack]).toEqual(['ok', { '1.4': 2 }, [], []]);
  });

  it('keeps a finished trip finished, though the stored record still has its legs', () => {
    const storage = memory();
    const store = open(storage);
    store.data.trip = [leg];
    store.data.comeBack = ['1.3'];
    store.save();
    expect(open(storage).data.trip).toEqual([leg]);
    store.data.trip = [];
    store.save();
    expect(open(storage).data.trip).toEqual([]);
    expect(open(storage).data.comeBack).toEqual(['1.3']);
  });

  it('does not let a tab that drove no leg erase another tab\'s', () => {
    const storage = memory();
    const a = open(storage);
    const b = open(storage);
    b.data.trip = [leg];
    b.save();
    a.save();
    expect(open(storage).data.trip).toEqual([leg]);
  });
});

describe('finished drills', () => {
  it('opens a save from before them, and keeps them from both tabs', () => {
    const { drillsDone: _, ...old } = defaultData();
    const storage = memory({ [SAVE_KEY]: JSON.stringify({ v: 2, ...old, stars: { '1.1': 2 } }) });
    const one = open(storage);
    expect([one.status, one.data.stars['1.1'], one.data.drillsDone]).toEqual(['ok', 2, []]);
    const two = open(storage);
    one.data.drillsDone.push('clutch-1');
    one.save();
    two.data.drillsDone.push('clutch-2');
    two.save();
    expect(open(storage).data.drillsDone.sort()).toEqual(['clutch-1', 'clutch-2']);
    two.eraseProgress();
    expect(open(storage).data.drillsDone).toEqual([]);
  });
});
