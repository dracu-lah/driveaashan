/**
 * The Double Stop scene: who says what,
 * and when, after the instructor's brake. The session counts the time; the
 * screen draws one `StopCard` at a time.
 */
import type { StopCue } from '../audio/reactions.ts';
import type { ActorType, DoubleStop, TextKey } from '../sim/types.ts';
import type { CardView } from './cardDeck.ts';
import type { Aside } from './company.ts';

export type ScoldingStrength = 'gentle' | 'normal' | 'full';

/** 'next': a tap brings the next words. 'ask': it waits for the answer. 'drive' and 'retry' end it. */
type StopStep = 'next' | 'ask' | 'drive' | 'retry';

export interface StopCard {
  speaker: TextKey | null;
  lines: TextKey[];
  step: StopStep;
  /** Ours, on the last sheet. */
  badge?: CardView;
  aside?: Aside;
}

/** One sheet of words. It stays until the learner taps. */
interface Page {
  speaker?: TextKey;
  lines: TextKey[];
  cue?: StopCue;
  /** A sound that comes by itself while these words are up, `after` seconds. */
  later?: { after: number; cue: StopCue };
}

/** A tap sooner than this is taken for the learner still braking. */
const SKIP_FROM = 1;
/** And one this soon after new words is the same tap twice. */
const NEXT_FROM = 0.4;

const AASAN: TextKey = 'stop.name.aasan';
const RIDERS: ActorType[] = ['scooter', 'cycle'];
/** Behind the wheel of the car, and on the scooter, is a woman. */
const CHECHI: Partial<Record<ActorType, TextKey>> = { car: 'stop.who.chechi', scooter: 'stop.who.chechiRider' };

function script(stop: DoubleStop, other: ActorType, strength: ScoldingStrength): Page[] {
  const chechi = CHECHI[other];
  const who: TextKey = chechi ?? `stop.who.${RIDERS.includes(other) ? 'rider' : other}`;
  const to = chechi ? '.chechi' : '';
  const [theirs] = stop.other;
  const [mine] = stop.learner;
  // The brake was the instructor's: nobody is praised for it.
  const toUs: TextKey[] = mine ? [`stop.us.${mine}`] : ['stop.us.clear'];
  // Gentle: the window stays shut and nobody is told off.
  if (strength === 'gentle') {
    return [
      { cue: 'thunk', speaker: AASAN, lines: ['stop.gentle.stop'] },
      { cue: 'card', speaker: AASAN, lines: [theirs ? 'stop.gentle.other' : 'stop.gentle.ours', mine ? `stop.gentle.${mine}` : 'stop.us.clear'] },
      { lines: ['stop.ask'] },
    ];
  }
  const full = strength === 'full';
  return [
    { cue: 'shout', speaker: AASAN, lines: ['stop.shout'], later: { after: 2, cue: full ? 'squeakBig' : 'squeak' } },
    // Where the other driver was right, he says sorry to them instead.
    { cue: 'scold', speaker: AASAN, lines: [theirs ? `stop.them.${theirs}${to}` : `stop.sorry${to}`] },
    {
      cue: 'sheep',
      speaker: who,
      lines: [theirs ? (full ? 'stop.answer.long' : 'stop.answer') : 'stop.answer.fine'],
      ...(full ? { later: { after: 1, cue: 'sip' as const } } : {}),
    },
    { cue: 'soft', speaker: AASAN, lines: toUs },
    { speaker: AASAN, lines: ['stop.ask'] },
  ];
}

export function createStopScene(stop: DoubleStop, other: ActorType, strength: ScoldingStrength, cards?: CardView[]) {
  const pages = script(stop, other, strength);
  const [mine] = stop.learner;
  const explain: StopCard = {
    speaker: AASAN,
    lines: [mine ? `stop.how.${mine}` : 'stop.how.ready'],
    step: stop.fault === 'other' ? 'drive' : 'retry',
    badge: cards?.[0],
  };
  let time = 0;
  let at = 0;
  /** Seconds these words have been up. */
  let shown = 0;
  let sounded = false;
  let explained = false;
  const asked = (): boolean => at === pages.length - 1;

  const card = (): StopCard => {
    if (explained) return explain;
    const { speaker = null, lines } = pages[at]!;
    return { speaker, lines, step: asked() ? 'ask' : 'next' };
  };
  const turn = (to: number): { card: StopCard; cue?: StopCue } => {
    at = to;
    shown = 0;
    sounded = false;
    return { card: card(), cue: pages[at]!.cue };
  };
  const tooSoon = (): boolean => asked() || time < SKIP_FROM || shown < NEXT_FROM;

  return {
    /** The first card, at the brake. */
    start: () => turn(0),
    /** The sound that is due under the same words, else null. */
    tick(dt: number) {
      time += dt;
      shown += dt;
      const { later } = pages[at]!;
      if (sounded || !later || shown < later.after - 1e-9) return null;
      sounded = true;
      return { card: card(), cue: later.cue };
    },
    /** A tap: the next words. */
    next: () => (tooSoon() ? null : turn(at + 1)),
    /** Straight to the question. */
    skip: () => (asked() || time < SKIP_FROM ? null : turn(pages.length - 1)),
    /** The answer to the question. */
    look(): StopCard | null {
      if (explained || !asked()) return null;
      explained = true;
      return card();
    },
    get step(): StopStep {
      return card().step;
    },
  };
}

export type StopScene = ReturnType<typeof createStopScene>;
