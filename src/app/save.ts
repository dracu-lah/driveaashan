/**
 * Progress on this phone: one versioned record and the copy before it.
 *
 * Call `save()` at scene end and when the page is hidden, never while driving.
 * Two rules keep progress from being lost: a record that cannot be read never
 * replaces the backup, and a record this build does not understand is never
 * written over.
 */
import type { Tally } from '../sim/spot.ts';
import type { Company } from './company.ts';
import { ACTS, CARDS, type Act, type CardColor, type Glovebox } from '../sim/cards.ts';
import type { PassResult } from '../sim/stars.ts';
import type { Gearbox, PathHelp } from '../sim/types.ts';
import { COACH_KINDS, type Coached, type CoachMode } from '../ui/gearCoach/model.ts';
import { LANGS, type Lang } from './i18n.ts';
import type { ScoldingStrength } from './stopScene.ts';

export const SAVE_KEY = 'driveaashan.save';
export const BACKUP_KEY = 'driveaashan.save.bak';
const PROBE_KEY = 'driveaashan.probe';

export interface Settings {
  gearbox: Gearbox;
  pathHelp: PathHelp;
  leftHanded: boolean;
  /** Touch: a wheel to turn, or a thumb that slides sideways. */
  steering: 'wheel' | 'slide';
  /** Two-wheeler: a pad for each brake. */
  splitBrakes: boolean;
  biggerAndSlower: boolean;
  largerControls: boolean;
  mirrorStaysOpen: boolean;
  voice: boolean;
  sound: boolean;
  funnySounds: boolean;
  vehicleVolume: number;
  voiceVolume: number;
  funnyVolume: number;
  reducedMotion: 'auto' | 'on' | 'off';
  /** A lighter night picture, for a phone in sunlight. The rules stay the same. */
  brightNight: boolean;
  strongContrast: boolean;
  textSize: 'normal' | 'large';
  soundPictures: boolean;
  vibration: boolean;
  lighterGraphics: boolean;
  /** Lessons in the larger car, offered after level 1.3. */
  largerCar: boolean;
  /** What the map and "Continue" drive. */
  vehicle: 'car' | 'scooter' | 'motorcycle' | 'auto' | 'bus' | 'lorry';
  /** Off until the player takes the offer after level 1.1. */
  gearCoach: CoachMode;
  /** How the instructor speaks at a Double Stop. */
  scolding: ScoldingStrength;
  /** The character who rides along and talks. */
  company: Company;
  /** False once the player has left full screen. */
  fullScreen: boolean;
  /** Whether a phone is turned sideways for the player, or left as it is held. */
  screen: 'sideways' | 'held';
}

export interface SaveData {
  /** Null until the player taps a language. */
  lang: Lang | null;
  settings: Settings;
  /** The best round of "Spot the danger", as counts. Absent until one is played to its end. */
  spot?: Tally;
  /** Best stars by level id, 0 to 3. */
  stars: Record<string, number>;
  /** Variant ids by level id. */
  seenVariants: Record<string, string[]>;
  /** Scene (pass) ids by level id. */
  finishedScenes: Record<string, string[]>;
  /** Ids of the clutch drills finished at least once. */
  drillsDone: string[];
  tripLeg: number;
  /** The finished legs of the whole trip, so it goes on where it was left. */
  trip: PassResult[];
  /** Level ids left with "Come back later". */
  comeBack: string[];
  /** A learner opened every stop of the route. */
  opened: boolean;
  /** The quality the last visit settled at, so the next one starts there. */
  picture?: { quality: 'low' | 'medium' | 'high'; ratio: number };
  /** Clean gear coach showings, by kind of change. */
  coached: Coached;
  /** The latest card for each act. */
  glovebox: Glovebox;
  /** Card colours already explained once. */
  seenCards: CardColor[];
  /** Times progress was erased, so a tab left open cannot bring it back. */
  erased: number;
}

/**
 * `UPGRADES[0]` turns version 1 into version 2, and so on. A change to
 * `SaveData` that old records do not fit adds a step here, with a test.
 */
export type Upgrade = (old: Record<string, unknown>) => Record<string, unknown>;
const UPGRADES: readonly Upgrade[] = [
  // 2: the cards. A build from before them would drop both, so it has to read the record as newer.
  (old) => ({ glovebox: {}, seenCards: [], ...old, v: 2 }),
];

type SaveStatus =
  | 'new' //     nothing saved yet
  | 'ok'
  | 'backup' //  the newest copy was broken or gone; the one before is in use
  | 'reset' //   both copies were broken
  | 'newer' //   saved by a newer build; left alone
  | 'stuck' //   an upgrade step failed; left alone
  | 'blocked'; // storage cannot be read

export interface SaveStore {
  /** Change it, then call `save()`. */
  data: SaveData;
  readonly status: SaveStatus;
  /** False: tell the player once that progress will not be kept. */
  readonly canSave: boolean;
  /** Says this tab has dealt a card for the act, so another tab's does not replace it. */
  cardChanged(act: Act): void;
  /** False when nothing was kept. Never throws. */
  save(): boolean;
  /** Stars, cards and settings go; the language stays. */
  eraseProgress(): boolean;
}

export function defaultData(): SaveData {
  return {
    lang: null,
    settings: {
      gearbox: 'auto',
      pathHelp: 'full',
      leftHanded: false,
      steering: 'wheel',
      splitBrakes: false,
      biggerAndSlower: false,
      largerControls: false,
      mirrorStaysOpen: false,
      voice: true,
      sound: true,
      funnySounds: true,
      vehicleVolume: 1,
      voiceVolume: 1,
      funnyVolume: 1,
      reducedMotion: 'auto',
      brightNight: false,
      strongContrast: false,
      textSize: 'normal',
      soundPictures: true,
      vibration: true,
      lighterGraphics: false,
      largerCar: false,
      vehicle: 'car',
      gearCoach: 'unset',
      scolding: 'normal',
      company: 'none',
      fullScreen: true,
      screen: 'sideways',
    },
    stars: {},
    seenVariants: {},
    finishedScenes: {},
    drillsDone: [],
    tripLeg: 0,
    trip: [],
    comeBack: [],
    opened: false,
    coached: {},
    glovebox: {},
    seenCards: [],
    erased: 0,
  };
}

/** A worse run removes nothing. */
export function keepBestStars(data: SaveData, level: string, stars: number): void {
  data.stars[level] = Math.max(data.stars[level] ?? 0, stars);
}

/** A round with less to show for it removes nothing. */
export function keepBestSpot(data: SaveData, round: Tally): void {
  if (!data.spot || round.points > data.spot.points) data.spot = { ...round };
}

const isTally = (value: unknown): value is Tally =>
  isObject(value) && ['early', 'inTime', 'late', 'missed', 'stray', 'points'].every((key) => Number.isInteger(value[key]) && (value[key] as number) >= 0);

/** Adds what another tab saved. An erase on either side wins over older progress. */
function merge(data: SaveData, stored: SaveData, changed: (act: Act) => boolean, tripChanged: boolean): void {
  if (stored.erased < data.erased) return;
  const { stars, seenVariants, finishedScenes, drillsDone, tripLeg, trip, comeBack, opened, coached, glovebox, seenCards, erased } = stored;
  if (erased > data.erased) {
    Object.assign(data, { stars, seenVariants, finishedScenes, drillsDone, tripLeg, trip, comeBack, opened, coached, glovebox, seenCards, erased });
    data.spot = stored.spot;
    return;
  }
  for (const [level, best] of Object.entries(stars)) keepBestStars(data, level, best);
  if (stored.spot) keepBestSpot(data, stored.spot);
  for (const [mine, theirs] of [
    [data.seenVariants, seenVariants],
    [data.finishedScenes, finishedScenes],
  ]) {
    for (const [level, ids] of Object.entries(theirs)) mine[level] = [...new Set([...(mine[level] ?? []), ...ids])];
  }
  data.drillsDone = [...new Set([...data.drillsDone, ...drillsDone])];
  data.tripLeg = Math.max(data.tripLeg, tripLeg);
  data.opened ||= stored.opened;
  data.comeBack = [...new Set([...data.comeBack, ...comeBack])];
  // A finished or restarted trip has fewer legs, so the longer record is not simply kept.
  if (!tripChanged) data.trip = trip;
  // A card this tab has not dealt since it last read or wrote is another tab's to change.
  for (const act of ACTS) {
    const [mine, theirs] = [data.glovebox[act], glovebox[act]];
    const card = changed(act) ? mine : (theirs ?? mine);
    if (card) data.glovebox[act] = card;
  }
  data.seenCards = [...new Set([...data.seenCards, ...seenCards])];
  for (const kind of COACH_KINDS) {
    const seen = Math.max(data.coached[kind] ?? 0, stored.coached[kind] ?? 0);
    if (seen) data.coached[kind] = seen;
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isStars = (value: unknown): boolean => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 3;
const isIds = (value: unknown): boolean => Array.isArray(value) && value.every((id) => typeof id === 'string');
const isLeg = (value: unknown): boolean =>
  isObject(value) && typeof value.pass === 'string' && typeof value.finished === 'boolean' && typeof value.assisted === 'boolean' &&
  Number.isInteger(value.rewinds) && Array.isArray(value.habits) && value.habits.every((kept) => typeof kept === 'boolean');
const isMapOf = (value: unknown, ok: (v: unknown) => boolean): boolean =>
  isObject(value) && Object.values(value).every(ok);

const CHOICES: Partial<Record<keyof Settings, readonly string[]>> = {
  gearbox: ['auto', 'manual'],
  steering: ['wheel', 'slide'],
  vehicle: ['car', 'scooter', 'motorcycle', 'auto', 'bus', 'lorry'],
  pathHelp: ['full', 'light', 'off'],
  reducedMotion: ['auto', 'on', 'off'],
  textSize: ['normal', 'large'],
  gearCoach: ['unset', 'off', 'learning', 'always'],
  scolding: ['gentle', 'normal', 'full'],
  company: ['none', 'ammavan', 'conductor', 'commentator'],
  screen: ['sideways', 'held'],
};

/** A card this build does not know is dropped; it never costs the progress beside it. */
function readCards(glovebox: unknown, seenCards: unknown): Pick<SaveData, 'glovebox' | 'seenCards'> {
  const box: Glovebox = {};
  for (const act of ACTS) {
    const card = CARDS.find((c) => isObject(glovebox) && c === glovebox[act]);
    if (card) box[act] = card;
  }
  return { glovebox: box, seenCards: CARDS.filter((c) => Array.isArray(seenCards) && seenCards.includes(c)) };
}

/** A missing or odd setting falls back to its default; damaged progress rejects the record. */
function check(record: Record<string, unknown>): SaveData | null {
  const { lang, settings, stars, seenVariants, finishedScenes, tripLeg, coached = {}, erased = 0, drillsDone = [] } = record;
  if (!isObject(settings) || !isMapOf(stars, isStars)) return null;
  if (!isMapOf(seenVariants, isIds) || !isMapOf(finishedScenes, isIds) || !isIds(drillsDone)) return null;
  if (!isMapOf(coached, (n) => Number.isInteger(n) && (n as number) >= 0)) return null;
  if (![tripLeg, erased].every((n) => Number.isInteger(n) && (n as number) >= 0)) return null;
  const data = defaultData();
  const kept = data.settings as unknown as Record<string, unknown>;
  for (const name of Object.keys(data.settings) as (keyof Settings)[]) {
    const value = settings[name];
    const choices = CHOICES[name];
    if (choices ? choices.includes(value as string) : typeof value === typeof kept[name]) kept[name] = value;
  }
  for (const name of ['vehicleVolume', 'voiceVolume', 'funnyVolume'] as const) {
    data.settings[name] = Math.min(1, Math.max(0, data.settings[name]));
  }
  data.lang = LANGS.find((l) => l === lang) ?? null;
  data.opened = record.opened === true;
  if (Array.isArray(record.trip) && record.trip.every(isLeg)) data.trip = record.trip as PassResult[];
  if (isIds(record.comeBack)) data.comeBack = record.comeBack as string[];
  if (isTally(record.spot)) data.spot = record.spot;
  const { picture } = record;
  // A ceiling of no limit is stored as null.
  if (isObject(picture) && ['low', 'medium', 'high'].includes(picture.quality as string)) {
    data.picture = { quality: picture.quality as 'low' | 'medium' | 'high', ratio: Number(picture.ratio) || Infinity };
  }
  return Object.assign(data, { stars, seenVariants, finishedScenes, drillsDone, tripLeg, coached, erased }, readCards(record.glovebox, record.seenCards));
}

type Read =
  | { kind: 'ok'; data: SaveData }
  /** `old`: it parsed as an earlier version, so its progress may still be in there. */
  | { kind: 'broken'; old?: boolean }
  | { kind: 'none' | 'newer' | 'stuck' };

function parse(raw: string | null, upgrades: readonly Upgrade[]): Read {
  if (raw === null) return { kind: 'none' };
  const current = upgrades.length + 1;
  let record: unknown;
  try {
    record = JSON.parse(raw);
  } catch {
    return { kind: 'broken' };
  }
  if (!isObject(record) || !Number.isInteger(record.v) || (record.v as number) < 1) return { kind: 'broken' };
  const version = record.v as number;
  if (version > current) return { kind: 'newer' };
  try {
    let upgraded = record;
    for (const step of upgrades.slice(version - 1)) upgraded = step(upgraded);
    const data = check(upgraded);
    if (data) return { kind: 'ok', data };
  } catch {
    return { kind: 'stuck' };
  }
  return { kind: 'broken', old: version < current };
}

/** Set when the two copies hold something this build must not write over. */
function keepOut(main: Read, backup: Read): 'newer' | 'stuck' | undefined {
  const copies = [main, backup];
  if (copies.some((c) => c.kind === 'newer')) return 'newer';
  if (copies.some((c) => c.kind === 'stuck')) return 'stuck';
  if (copies.some((c) => c.kind === 'ok')) return undefined;
  return copies.some((c) => c.kind === 'broken' && c.old) ? 'stuck' : undefined;
}

export function openSave(
  getStorage: () => Storage = () => localStorage,
  upgrades: readonly Upgrade[] = UPGRADES,
): SaveStore {
  let storage: Storage | null = null;
  let main: Read = { kind: 'none' };
  let backup: Read = { kind: 'none' };
  let status: SaveStatus = 'blocked';
  let canSave = false;
  let data = defaultData();

  try {
    storage = getStorage();
    main = parse(storage.getItem(SAVE_KEY), upgrades);
    backup = parse(storage.getItem(BACKUP_KEY), upgrades);
    if (main.kind === 'ok') data = main.data;
    else if (backup.kind === 'ok') data = backup.data;

    const locked = keepOut(main, backup);
    if (locked) status = locked;
    else if (main.kind === 'ok') status = 'ok';
    else if (backup.kind === 'ok') status = 'backup';
    else status = main.kind === 'none' && backup.kind === 'none' ? 'new' : 'reset';
  } catch {
    // Unread progress may be there, so this session never writes over it.
    storage = null;
  }

  if (storage && status !== 'newer' && status !== 'stuck') {
    try {
      storage.setItem(PROBE_KEY, '1');
      storage.removeItem(PROBE_KEY);
      canSave = true;
    } catch {
      // Full or read-only. `save()` still tries.
    }
  }

  /** The cards as last read or written, and the acts dealt since. */
  let base: Glovebox = { ...data.glovebox };
  let baseTrip = JSON.stringify(data.trip);
  const dealt = new Set<Act>();
  const changed = (act: Act): boolean => dealt.has(act) || store.data.glovebox[act] !== base[act];
  function settled(ok: boolean): boolean {
    if (ok) {
      base = { ...store.data.glovebox };
      baseTrip = JSON.stringify(store.data.trip);
      dealt.clear();
    }
    return ok;
  }

  const serialise = () => JSON.stringify({ v: upgrades.length + 1, ...store.data });

  /** Null when storage must not be written: unreadable, or another tab left a record to keep. */
  function writable(): { storage: Storage; raw: string | null; read: Read } | null {
    if (!storage || status === 'newer' || status === 'stuck') return null;
    try {
      const raw = storage.getItem(SAVE_KEY);
      const read = parse(raw, upgrades);
      if (keepOut(read, parse(storage.getItem(BACKUP_KEY), upgrades))) return null;
      return { storage, raw, read };
    } catch {
      return null;
    }
  }

  function write(target: Storage, key: string, value: string): boolean {
    try {
      target.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  const store: SaveStore = {
    data,
    get status() {
      return status;
    },
    get canSave() {
      return canSave;
    },
    cardChanged(act) {
      dealt.add(act);
    },
    save() {
      const old = writable();
      if (!old) return (canSave = false);
      if (old.read.kind === 'ok') merge(store.data, old.read.data, changed, JSON.stringify(store.data.trip) !== baseTrip);
      const next = serialise();
      // An unchanged record must not push the older copy out of the backup.
      if (next === old.raw) return settled((canSave = true));
      if (old.read.kind === 'ok') write(old.storage, BACKUP_KEY, old.raw!);
      return settled((canSave = write(old.storage, SAVE_KEY, next)));
    },
    eraseProgress() {
      const old = writable();
      const { lang, erased } = store.data;
      const stored = old?.read.kind === 'ok' ? old.read.data.erased : 0;
      store.data = { ...defaultData(), lang, erased: Math.max(erased, stored) + 1 };
      settled(true);
      if (!old) return false;
      // The backup goes first, or it would bring the erased progress back.
      try {
        old.storage.removeItem(BACKUP_KEY);
      } catch {
        return false;
      }
      return write(old.storage, SAVE_KEY, serialise());
    },
  };
  return store;
}

/** Saves when the player leaves the tab or the app. */
export function saveWhenHidden(store: SaveStore, page: Document = document): void {
  page.addEventListener('visibilitychange', () => {
    if (page.visibilityState === 'hidden') store.save();
  });
}

/** Call after level 1.1. The browser may refuse. */
export async function askToKeep(): Promise<boolean> {
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
