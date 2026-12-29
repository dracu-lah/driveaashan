/**
 * Which reaction each situation gets, and how often at most. Data only: see
 * `funny.ts` for how a situation is noticed.
 */
import type { FunnyId } from './synth/funny.ts';
import type { StopId } from './synth/stop.ts';

/** There is no "moving" state: while the learner must act, only sounds that help driving play (`cues.ts`). */
export type State = 'stands' | 'freeze' | 'results' | 'menu';

export interface Reaction {
  /** For the sound check page. */
  when: string;
  /** Sounds made in code. Files named after the situation in `sounds-private/` replace them. */
  sounds: readonly FunnyId[];
  /** 0 to 1. */
  chance: number;
  /** Seconds, shortest time between two plays. */
  gap: number;
  /** Most per drive. A drive is one scene, with all its attempts. */
  most: number;
  only: readonly State[];
  /** A small joke: one in a scene at most, a moment after the slip. */
  joke?: boolean;
}

const slip = (when: string, sounds: readonly FunnyId[], chance: number, gap: number): Reaction =>
  ({ when, sounds, chance, gap, most: 1, only: ['stands'], joke: true });

const TABLE = {
  stalled: slip('the engine stalls', ['sputter', 'faah'], 1, 20),
  touched: slip('something is touched, never a person or animal', ['tsk'], 0.7, 30),
  nearMissGood: { when: 'slowed in time for someone who came out', sounds: ['whew'], chance: 0.5, gap: 60, most: 1, only: ['stands'] },
  nearMissOther: slip('another driver passes too close', ['ayyo'], 0.7, 60),
  cutsIn: slip('someone cuts in front', ['tsk', 'hmm'], 0.6, 45),
  cleanPass: { when: 'a clean stop or pass', sounds: ['glass', 'hmm'], chance: 0.8, gap: 20, most: 1, only: ['results'] },
  threeStars: { when: 'three stars', sounds: ['fanfare', 'drums'], chance: 1, gap: 10, most: 1, only: ['results'] },
  missedBox: { ...slip('the stop box is missed', ['scratch', 'trombone'], 1, 20), only: ['stands', 'results'] },
  hornNoNeed: slip('the horn is used without need', ['tsk'], 0.7, 60),
  waiting: { when: 'waiting patiently for traffic', sounds: ['correct'], chance: 0.6, gap: 90, most: 1, only: ['stands'] },
  busRush: slip('a bus or lorry rushes past', ['entammo'], 0.7, 60),
  wrongSide: slip('a rider comes on the wrong side', ['hmm'], 0.7, 60),
  crookedPark: { ...slip('parked outside the bay or crooked', ['faah', 'hmmDown'], 0.8, 20), only: ['stands', 'results'] },
  parkedPerfect: { when: 'parked well in the bay', sounds: ['correct', 'glass'], chance: 1, gap: 20, most: 1, only: ['results'] },
  humpFast: slip('a hump is taken too fast', ['boing'], 0.8, 30),
  comingBack: { when: 'coming back to the game', sounds: ['hello'], chance: 1, gap: 600, most: 1, only: ['menu'] },
} satisfies Record<string, Reaction>;

export type Situation = keyof typeof TABLE;
export const REACTIONS: Record<Situation, Reaction> = TABLE;
export const SITUATIONS = Object.keys(REACTIONS) as Situation[];

/** The Double Stop's sounds. They play at their beat, with no chance or rest. `voice`: it follows the instructor's volume. */
export const STOP_CUES = {
  thunk: { sound: 'stopThunk' },
  shout: { sound: 'stopShout', voice: true },
  squeak: { sound: 'stopSqueak' },
  squeakBig: { sound: 'stopSqueakBig' },
  scold: { sound: 'stopScold', voice: true },
  soft: { sound: 'stopSoft', voice: true },
  sheep: { sound: 'stopSheep' },
  sip: { sound: 'stopSip' },
  card: { sound: 'tap' },
  cardYellow: { sound: 'cardFlick' },
  cardRed: { sound: 'cardSlap' },
} satisfies Record<string, { sound: StopId | 'tap'; voice?: boolean }>;

export type StopCue = keyof typeof STOP_CUES;
