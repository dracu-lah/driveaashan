/**
 * Notices the situations of `reactions.ts` and says when one may be heard:
 * never while the learner must act, never where someone could feel laughed at,
 * never after anything serious. Makes no sound itself.
 */
import type { Road, World } from '../sim/types.ts';
import { REACTIONS, type Reaction, type Situation, type State } from './reactions.ts';
import type { FunnyId } from './synth/funny.ts';
import { Traffic } from './traffic.ts';

/** Metres round a quiet zone and round the masjid. */
const QUIET_MARGIN = 40;
const MASJID_MARGIN = 80;
/** Metres within which a person or animal on foot counts as close. */
const NEAR = 25;
/** Seconds after a hint. */
const AFTER_HINT = 5;
/** Seconds between two reactions. */
const APART = 3;
/** Seconds after a slip before its joke. */
export const AFTER_SLIP = 0.8;
/** Seconds a situation waits for the car to stand, then it is forgotten. */
const HOLD = 8;

export interface Heard {
  situation: Situation;
  sound: FunnyId;
}

/** In, or near, a quiet zone or the masjid. */
function hushed(world: World): boolean {
  const { player, roads, level } = world;
  const road: Road | undefined = roads[player.piece];
  if (!road) return false;
  const length = road.stations?.original.at(-1) ?? 0;
  const at = player.rev ? length - player.s : player.s;
  const near = (from: number, to: number, margin: number) => at > from - margin && at < to + margin;
  if (road.quiet && near(road.quiet.from, road.quiet.to, QUIET_MARGIN)) return true;
  for (const q of level.quiet ?? []) {
    if (q.piece !== player.piece) continue;
    if (near(q.rev ? length - q.to : q.from, q.rev ? length - q.from : q.to, QUIET_MARGIN)) return true;
  }
  return !!road.landmarks?.some((mark) => mark.kind === 'masjid' && near(mark.s, mark.to ?? mark.s, MASJID_MARGIN));
}

/** What the player is doing, or null while there is something to do. */
export function stateOf(world: World): State | null {
  if (world.phase === 'rewind') return 'freeze';
  return Math.abs(world.player.speed) < 0.2 ? 'stands' : null;
}

export class Funny {
  private random: () => number;
  private clock: () => number;
  private traffic = new Traffic();
  /** Something serious happened in this attempt: nothing is funny until the next. */
  private serious = false;
  private quietUntil = 0;
  private world: World | null = null;
  private attempt = 0;
  private waiting = new Map<Situation, number>();
  /** Plays in this drive, by situation. */
  private count = new Map<Situation, number>();
  private joked = false;
  private playedAt = new Map<Situation, number>();
  private freeAt = 0;
  private last: FunnyId | null = null;
  private turn = 0;

  /** `clock` in seconds, for the time between two plays. */
  constructor(random: () => number = Math.random, clock: () => number = () => performance.now() / 1000) {
    this.random = random;
    this.clock = clock;
  }

  /** Watches one step and remembers what happened in it. */
  watch(world: World): void {
    if (world !== this.world) {
      this.count.clear();
      this.joked = false;
    }
    if (world !== this.world || world.attempt !== this.attempt) {
      this.world = world;
      this.attempt = world.attempt;
      this.serious = false;
      this.quietUntil = 0;
      this.waiting.clear();
      this.traffic.reset();
    }
    const found = this.traffic.watch(world);
    for (const event of world.events) {
      if (event.type === 'contact') {
        this.serious = true;
        const type = world.actors.find((a) => a.id === event.with)?.type;
        if (type !== 'walker' && type !== 'animal') found.push('touched');
      } else if (event.type === 'hint') this.quietUntil = world.time + AFTER_HINT;
      else if (event.type === 'stall') found.push('stalled');
      else if (event.type === 'mistake') {
        const { rule, result } = event.mistake;
        if (rule === 'missedStopBox') found.push('missedBox');
        else if (rule === 'humpSpeed') found.push('humpFast');
        else if (rule === 'notInBay') found.push('crookedPark');
        else if (rule === 'hornOveruse') found.push('hornNoNeed');
        else if (result === 'rewind') this.serious = true;
      }
    }
    for (const situation of found) this.raise(situation, world);
    const { x, z } = world.player;
    if (world.actors.some((a) => (a.type === 'walker' || a.type === 'animal') && Math.hypot(a.x - x, a.z - z) < NEAR)) {
      this.quietUntil = Math.max(this.quietUntil, world.time + AFTER_HINT);
    }
  }

  raise(situation: Situation, world: World): void {
    if (!this.waiting.has(situation)) this.waiting.set(situation, world.time);
  }

  /** The reaction to play now, or null. `state` null while the learner must act. */
  next(world: World, state: State | null): Heard | null {
    for (const [situation, at] of this.waiting) {
      if (world.time - at > HOLD) this.waiting.delete(situation);
      if (!this.waiting.has(situation) || !state) continue;
      // At the end of a drive there are no more steps to wait for.
      if (REACTIONS[situation].joke && state === 'stands' && world.time < at + AFTER_SLIP) continue;
      if (!REACTIONS[situation].only.includes(state)) continue;
      this.waiting.delete(situation);
      const sound = this.pick(situation, world, state);
      if (sound) return { situation, sound };
    }
    return null;
  }

  /** The sound for this situation, or null when nothing should be heard. */
  pick(situation: Situation, world: World, state: State): FunnyId | null {
    const { sounds, chance, gap, most, only, joke }: Reaction = REACTIONS[situation];
    const now = this.clock();
    if (!only.includes(state) || (joke && this.joked)) return null;
    if ((this.count.get(situation) ?? 0) >= most) return null;
    if (now < this.freeAt || now - (this.playedAt.get(situation) ?? -Infinity) < gap) return null;
    // The menu has no road to be quiet on.
    if (state !== 'menu') {
      if ((this.serious && situation !== 'touched') || world.time < this.quietUntil || hushed(world)) return null;
    }
    if (this.random() >= chance) return null;
    const fresh = sounds.filter((id) => id !== this.last);
    const choices = fresh.length ? fresh : sounds;
    this.last = choices[this.turn++ % choices.length];
    this.count.set(situation, (this.count.get(situation) ?? 0) + 1);
    this.playedAt.set(situation, now);
    this.freeAt = now + APART;
    this.joked ||= !!joke;
    return this.last;
  }
}
