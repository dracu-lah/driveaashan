/**
 * The friends link: `#f1.<kind><base64url>`. A link is input from a
 * stranger: it holds numbers only, each checked against a limit, and reading
 * one never throws. A run carries where the car went, never how long it took
 * and never a result. `checkPath` in `path.ts` judges the way itself.
 */
import numbers from '../../content/friends/numbers.json' with { type: 'json' };
import { BitReader, BitWriter, crc16, fromBase64url, toBase64url, unzigzag, zigzag } from './bits.ts';
import type { PathPoint, Touch } from './path.ts';

/** Longest part after `#` that is read at all. */
export const MAX_LINK = 1300;
/** Longest one that is sent; a longer run goes as an invitation. */
const MAX_SENT = 1200;
const MIN_POINTS = 2;
export const MAX_POINTS = 800;
export const MAX_TOUCHES = 15;
export const MAX_REVERSALS = 31;
const MAX_BAYS = 3;
const MAX_QUESTIONS = 10;
/** In 2 cm: the first point from the start of the card, and one point from the next. */
const MAX_FIRST = 25;
const MAX_STEP = 15;
/** In 2 cm: no way leads further from the start than 200 m. */
const MAX_AWAY = 10_000;
/** In 1/512 turn from one point to the next: sharper than any vehicle. */
const MAX_TURN = 32;
const FORMAT = 1;

export interface RunLink {
  kind: 'run';
  card: string;
  seed: number;
  vehicle: string;
  gearbox: 'auto' | 'manual';
  fingerprint: number;
  nickname: number;
  touches: Touch[];
  /** One for each beginning of reversing: did the driver look first. */
  looked: boolean[];
  points: PathPoint[];
}

interface InviteLink {
  kind: 'invite';
  nickname: number;
  bays: { card: string; seed: number }[];
}

export interface QuizLink {
  kind: 'quiz';
  nickname: number;
  answers: { question: number; rev: number; choice: number }[];
}

export type Link = RunLink | InviteLink | QuizLink;

/** `incomplete`: damaged or cut. `newer` and `old`: made by another version of the game. */
type ReadResult = { ok: true; link: Link } | { ok: false; reason: 'incomplete' | 'newer' | 'old' };

type List = Record<string, number>;
const numberOf = (list: List, name: string): number => (Object.hasOwn(list, name) ? list[name] : -1);
const nameOf = (list: List, number: number): string | undefined => Object.keys(list).find((name) => list[name] === number);

const whole = (v: number, min: number, max: number): boolean => Number.isInteger(v) && v >= min && v <= max;
const isSeed = (v: number): boolean => whole(v, 0, 0xffffffff);
const isNickname = (v: number): boolean => whole(v, 0, numbers.nicknames - 1);

/** Turn from one heading to the next, the short way, in 1/512 turn. */
export const turnBetween = (from: number, to: number): number => ((((to - from) % 512) + 768) % 512) - 256;

function pointsFit(points: PathPoint[]): boolean {
  if (points.length < MIN_POINTS || points.length > MAX_POINTS) return false;
  if (Math.hypot(points[0].x, points[0].z) > MAX_FIRST) return false;
  return points.every((p, i) => {
    if (!whole(p.x, -MAX_AWAY, MAX_AWAY) || !whole(p.z, -MAX_AWAY, MAX_AWAY) || !whole(p.h, 0, 511)) return false;
    const last = points[i - 1];
    return !last || (Math.hypot(p.x - last.x, p.z - last.z) <= MAX_STEP && Math.abs(turnBetween(last.h, p.h)) <= MAX_TURN);
  });
}

/** Whether every value is inside its limit, for writing and for reading. */
function fits(link: Link): boolean {
  if (!isNickname(link.nickname)) return false;
  if (link.kind === 'invite') {
    const { bays } = link;
    return whole(bays.length, 1, MAX_BAYS) && bays.every((b) => numberOf(numbers.cards, b.card) >= 0 && isSeed(b.seed));
  }
  if (link.kind === 'quiz') {
    const { answers } = link;
    return (
      whole(answers.length, 1, MAX_QUESTIONS) &&
      answers.every((a) => whole(a.question, 1, numbers.questions) && whole(a.rev, 0, 255) && whole(a.choice, 0, 7))
    );
  }
  return (
    numberOf(numbers.cards, link.card) >= 0 &&
    numberOf(numbers.vehicles, link.vehicle) >= 0 &&
    isSeed(link.seed) &&
    isSeed(link.fingerprint) &&
    link.touches.length <= MAX_TOUCHES &&
    link.looked.length <= MAX_REVERSALS &&
    pointsFit(link.points) &&
    link.touches.every((t) => whole(t.point, 0, link.points.length - 1) && numberOf(numbers.objects, t.object) >= 0)
  );
}

/** One column as change of change, with the Rice width that packs it smallest. */
function column(deltas: number[]): { values: number[]; k: number } {
  const values = deltas.map((d, i) => zigzag(d - (deltas[i - 1] ?? 0)));
  const size = (k: number): number => values.reduce((sum, v) => sum + (v >>> k) + 1 + k, 0);
  let k = 0;
  for (let other = 1; other < 8; other++) if (size(other) < size(k)) k = other;
  return { values, k };
}

function writeRun(bits: BitWriter, run: RunLink): void {
  bits.write(numberOf(numbers.cards, run.card), 8);
  bits.write(run.seed, 32);
  bits.write(numberOf(numbers.vehicles, run.vehicle), 5);
  bits.write(run.gearbox === 'manual' ? 1 : 0, 1);
  bits.write(run.fingerprint, 32);
  bits.write(run.nickname, 8);
  bits.write(run.touches.length, 4);
  for (const { point, object } of run.touches) {
    bits.write(point, 10);
    bits.write(numberOf(numbers.objects, object), 5);
  }
  bits.write(run.looked.length, 5);
  for (const looked of run.looked) bits.write(looked ? 1 : 0, 1);
  const [first, ...rest] = run.points;
  bits.write(run.points.length, 10);
  bits.write(zigzag(first.x), 9);
  bits.write(zigzag(first.z), 9);
  bits.write(first.h, 9);
  const columns = [
    column(rest.map((p, i) => p.x - run.points[i].x)),
    column(rest.map((p, i) => p.z - run.points[i].z)),
    column(rest.map((p, i) => turnBetween(run.points[i].h, p.h))),
  ];
  for (const { k } of columns) bits.write(k, 3);
  for (const { values, k } of columns) for (const v of values) bits.rice(v, k);
}

/** A number that is not in its list reads as an empty name, which `readLink` calls newer. */
function readRun(bits: BitReader): RunLink {
  const card = nameOf(numbers.cards, bits.read(8)) ?? '';
  const seed = bits.read(32);
  const vehicle = nameOf(numbers.vehicles, bits.read(5)) ?? '';
  const gearbox = bits.read(1) ? 'manual' : 'auto';
  const fingerprint = bits.read(32);
  const nickname = bits.read(8);
  const touches: Touch[] = [];
  for (let n = bits.read(4); n > 0; n--) {
    touches.push({ point: bits.read(10), object: nameOf(numbers.objects, bits.read(5)) ?? '' });
  }
  const looked: boolean[] = [];
  for (let n = bits.read(5); n > 0; n--) looked.push(bits.read(1) === 1);
  const run: RunLink = { kind: 'run', card, seed, vehicle, gearbox, fingerprint, nickname, touches, looked, points: [] };

  const count = bits.read(10);
  if (count < MIN_POINTS || count > MAX_POINTS) {
    bits.failed = true;
    return run;
  }
  const points = [{ x: unzigzag(bits.read(9)), z: unzigzag(bits.read(9)), h: bits.read(9) }];
  const widths = [bits.read(3), bits.read(3), bits.read(3)];
  const columns = widths.map((k) => {
    const deltas: number[] = [];
    let delta = 0;
    for (let i = 1; i < count && !bits.failed; i++) deltas.push((delta += unzigzag(bits.rice(k))));
    return deltas;
  });
  if (bits.failed) return run;
  for (let i = 0; i < count - 1; i++) {
    const { x, z, h } = points[i];
    // A turn of half a circle or more would wrap round and look small.
    if (Math.abs(columns[2][i]) > MAX_TURN) bits.failed = true;
    points.push({ x: x + columns[0][i], z: z + columns[1][i], h: (((h + columns[2][i]) % 512) + 512) % 512 });
  }
  run.points = points;
  return run;
}

function readInvite(bits: BitReader): InviteLink {
  const nickname = bits.read(8);
  const bays: InviteLink['bays'] = [];
  for (let n = bits.read(2); n > 0; n--) {
    bays.push({ card: nameOf(numbers.cards, bits.read(8)) ?? '', seed: bits.read(32) });
  }
  return { kind: 'invite', nickname, bays };
}

function readQuiz(bits: BitReader): QuizLink {
  const nickname = bits.read(8);
  const answers: QuizLink['answers'] = [];
  for (let n = bits.read(4); n > 0; n--) {
    answers.push({ question: bits.read(8), rev: bits.read(8), choice: bits.read(3) });
  }
  return { kind: 'quiz', nickname, answers };
}

const READERS: Record<string, (bits: BitReader) => Link> = { p: readRun, i: readInvite, q: readQuiz };

/** The check sum covers the kind letter too. */
const checkSum = (kind: string, body: Uint8Array): number => crc16([kind.charCodeAt(0), ...body]);

/** Puts a body into a link of this format. */
export function seal(kind: string, body: Uint8Array): string {
  const sum = checkSum(kind, body);
  return `#f${FORMAT}.${kind}${toBase64url(Uint8Array.of(...body, sum >> 8, sum & 255))}`;
}

/** Null when a value is outside its limit. */
export function writeLink(link: Link): string | null {
  if (!fits(link)) return null;
  const bits = new BitWriter();
  if (link.kind === 'run') {
    writeRun(bits, link);
  } else if (link.kind === 'invite') {
    bits.write(link.nickname, 8);
    bits.write(link.bays.length, 2);
    for (const { card, seed } of link.bays) {
      bits.write(numberOf(numbers.cards, card), 8);
      bits.write(seed, 32);
    }
  } else {
    bits.write(link.nickname, 8);
    bits.write(link.answers.length, 4);
    for (const { question, rev, choice } of link.answers) {
      bits.write(question, 8);
      bits.write(rev, 8);
      bits.write(choice, 3);
    }
  }
  return seal({ run: 'p', invite: 'i', quiz: 'q' }[link.kind], bits.done());
}

/** The link to send for a run: the bay alone when the way is too long to send. */
export function runLink(run: RunLink): { fragment: string | null; invitation: boolean } {
  const full = writeLink(run);
  if (full && full.length - 1 <= MAX_SENT) return { fragment: full, invitation: false };
  const { card, seed, nickname } = run;
  return { fragment: writeLink({ kind: 'invite', nickname, bays: [{ card, seed }] }), invitation: true };
}

/** The part of a pasted text that can be a link; the rest is ignored. */
export function cutLink(text: string): string | null {
  return /#f\d{1,2}\.[a-z][A-Za-z0-9_-]+/.exec(text.slice(0, 10_000))?.[0] ?? null;
}

export function readLink(fragment: string): ReadResult {
  const incomplete = { ok: false, reason: 'incomplete' } as const;
  const newer = { ok: false, reason: 'newer' } as const;
  if (fragment.length > MAX_LINK + 1) return incomplete;
  const match = /^#f(\d{1,2})\.([a-z])([A-Za-z0-9_-]+)$/.exec(fragment);
  if (!match) return incomplete;
  const [, format, kind, data] = match;
  if (Number(format) !== FORMAT) return Number(format) > FORMAT ? newer : { ok: false, reason: 'old' };
  const bytes = fromBase64url(data);
  if (!bytes || bytes.length < 3) return incomplete;
  const body = bytes.subarray(0, -2);
  if (checkSum(kind, body) !== ((bytes[bytes.length - 2] << 8) | bytes[bytes.length - 1])) return incomplete;
  if (!Object.hasOwn(READERS, kind)) return newer;

  const bits = new BitReader(body);
  const link = READERS[kind](bits);
  if (bits.failed || bits.left >= 8 || bits.read(bits.left) !== 0) return incomplete;
  if (unknownNumber(link)) return newer;
  return fits(link) ? { ok: true, link } : incomplete;
}

function unknownNumber(link: Link): boolean {
  if (link.kind === 'invite') return link.bays.some((b) => !b.card);
  if (link.kind === 'quiz') return link.answers.some((a) => a.question > numbers.questions);
  return !link.card || !link.vehicle || link.touches.some((t) => !t.object);
}
