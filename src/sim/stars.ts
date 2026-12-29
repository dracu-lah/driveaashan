/**
 * The careful-driving habits of a level and the stars of a run.
 * A habit reads the same numbers as the rules. Speed never earns anything.
 */
import { crossed, inZone, isMirror, MOVED, overused, sideMissed, type RuleContext, type Span } from './rules/index.ts';
import { WHEELS_TURNED } from './parked.ts';
import { passing } from './rules/town/overtake.ts';
import { crossedMouth } from './town/lines.ts';
import type { ActorId, Indicator, Level, LookTarget, Parked, StarHabit, TextKey } from './types.ts';

/** Pedal above this counts as braking. */
const BRAKING = 0.05;

export interface HabitState {
  failed: boolean;
  shown: boolean;
  total: number;
  good: number;
  timer: number;
  braking: boolean;
}

export interface HabitContext {
  rules: RuleContext;
  indicator: Indicator;
  /** The stop box of the level, and how far outside it still counts. */
  box?: Span & { margin: number };
  /** The pass's bay, measured; absent without one. */
  parked?: () => Parked;
}

export function createHabitState(): HabitState {
  return { failed: false, shown: false, total: 0, good: 0, timer: 0, braking: false };
}

/** A habit that hangs on a rule with no source does not count until the rule is approved. */
export function ignored(habit: StarHabit, level: Level): boolean {
  return !!habit.needs && !level.rules.some((r) => r.type === habit.needs && r.approvedBy);
}

/** The looks a habit asks for. A shoulder look before moving off costs no star until approved. */
export function habitLooks(habit: StarHabit & { type: 'lookedBefore' }, level: Level): LookTarget[] {
  if (level.rules.some((r) => r.type === 'noShoulderLook' && r.approvedBy)) return habit.looks;
  return habit.before === 'reversing' || habit.looks.includes('rear') ? habit.looks : habit.looks.filter((l) => l !== 'rightShoulder');
}

/**
 * One step of one habit; true while it is kept (and, where it must be shown,
 * has been). `looks` is `habitLooks`, `at` the habit's stretch in `u`.
 */
export function stepHabit(
  habit: StarHabit,
  state: HabitState,
  context: HabitContext,
  looks: LookTarget[],
  at: Span | undefined,
): boolean {
  const { rules, box } = context;
  const inside = !at || (rules.u >= at.from && rules.u <= at.to);
  const zoned = inside && inZone('zone' in habit ? habit.zone : undefined, rules);
  switch (habit.type) {
    case 'brakingDoneBefore': {
      // Braking for a road user in view and not yet passed is right, wherever it happens.
      let someone = false;
      for (const actor of rules.actors.values()) someone ||= actor.present && actor.visible && actor.ahead > -rules.rear;
      state.failed ||= !someone && rules.inBend && rules.toBend <= habit.toBend && rules.brake > BRAKING;
      break;
    }
    case 'keptLeft':
      // A pass counts neither way: it may not cost the habit, nor earn it.
      if (zoned && !passing(rules)) {
        state.total++;
        if (rules.rightOfCentre <= 0) state.good++;
      }
      return state.total === 0 || state.good / state.total >= habit.share;
    case 'noHornOveruse':
      state.failed ||= overused(rules);
      break;
    case 'lookedBefore': {
      const before = habit.before ?? (habit.looks.includes('rear') ? 'reversing' : 'moving');
      const braking = rules.brake > BRAKING;
      const front = rules.u + rules.front;
      const now =
        before === 'junction'
          ? crossedMouth(rules.town.path, rules.prevU + rules.front, front)
          : before === 'moving'
          ? crossed(rules.prevMoved, rules.moved, MOVED)
          : before === 'reversing'
            ? crossed(rules.prevBacked, rules.backed, MOVED)
            : braking && !state.braking;
      state.braking = braking;
      if (now && inside) {
        state.shown = true;
        state.failed ||= sideMissed(looks, (before === 'braking' || before === 'junction' ? rules.time : rules.movedFrom) - habit.within, rules);
      }
      return !state.failed && state.shown;
    }
    case 'signalAfterMirror':
      if (rules.signalled) {
        state.shown = true;
        state.failed ||= !rules.vehicleLooks.some((l) => isMirror(l) && rules.looks.last[l] !== undefined);
      }
      return !state.failed && state.shown;
    case 'signalled':
      if (at && crossed(rules.prevU, rules.u, at.from)) {
        state.shown = true;
        state.failed ||= context.indicator === 'off';
      }
      return !state.failed && state.shown;
    case 'stoppedInBox': {
      const front = rules.u + rules.front;
      state.shown ||= !!box && rules.stopped && front >= box.from - box.margin && front <= box.to + box.margin;
      return state.shown;
    }
    case 'noRollBack':
      state.failed ||= inside && rules.rolled > habit.metres;
      break;
    case 'parkedWheels':
      if (inside && rules.player.handbrake && rules.stopped) {
        state.shown = rules.player.steer * (habit.turn === 'left' ? -1 : 1) >= WHEELS_TURNED;
      }
      return state.shown;
    case 'parkedTrue': {
      if (!rules.player.handbrake || !rules.stopped || !context.parked) return state.shown;
      const { degrees, left, right } = context.parked();
      state.shown = degrees < habit.degrees && Math.min(left, right) >= habit.metres;
      return state.shown;
    }
    case 'noHarshBraking': {
      let inView = false;
      for (const actor of rules.actors.values()) inView ||= actor.visible;
      state.timer = rules.slowing > 5 && !inView ? state.timer + rules.dt : 0;
      state.failed ||= state.timer > 0.3;
      break;
    }
    case 'speedAtMost':
      state.failed ||= zoned && (habit.reversing ? rules.backSpeed : rules.speed) > habit.kmh / 3.6 + 1e-9;
      break;
    case 'atMostVSafe':
      state.failed ||= zoned && rules.speed > rules.vSafe + 1e-9;
      break;
    case 'noBrakeOnHump': {
      const axle = rules.u + rules.wheelbase;
      state.failed ||= inside && rules.brake > BRAKING && rules.humps.some((h) => axle >= h.from && axle <= h.to);
      break;
    }
    case 'feetUp':
      state.failed ||= inside && rules.events.some((e) => e.type === 'footDown');
      break;
    case 'stoppedForActor': {
      const actor = rules.actors.get(habit.actor as ActorId);
      state.shown ||= !actor || (rules.stopped && actor.visible);
      return state.shown;
    }
  }
  return !state.failed;
}

export interface PassResult {
  pass: string;
  finished: boolean;
  rewinds: number;
  /** The card of the last rewind, to say what cost the star. */
  why?: TextKey;
  /** "Drive it with help" was used: star 1 only. */
  assisted: boolean;
  /** `World.habits` at the end. */
  habits: boolean[];
  /** `World.parked` at the end, in a pass with a bay. */
  parked?: Parked | null;
}

/** A speed habit of the level was broken: that is not a safe drive. */
export function overLimit(level: Level, judged: PassResult[]): StarHabit | undefined {
  return level.stars.careful.find(
    (h, i) => (h.type === 'speedAtMost' || h.type === 'atMostVSafe') && judged.some((r) => !r.habits[i]),
  );
}

/** Every pass driven; where boards choose, one way from the first pass to an end. */
function complete(level: Level, runs: PassResult[]): boolean {
  const done = (id: string): boolean => runs.some((r) => r.pass === id && r.finished);
  if (!level.passes.some((p) => p.next)) return level.passes.every((p) => done(p.id));
  const [first] = level.passes;
  let at = first && done(first.id) ? first : undefined;
  while (at?.next) {
    const ways = Object.values(at.next);
    at = level.passes.find((p) => ways.includes(p.id) && done(p.id));
  }
  return !!at;
}

/** 0 to 3 stars for one run of a level. */
export function judgeStars(level: Level, runs: PassResult[]): 0 | 1 | 2 | 3 {
  if (!complete(level, runs)) return 0;
  const { safe, careful, carefulAtLeast = careful.length } = level.stars;
  const judged = runs.filter((r) => safe.passes.includes(r.pass));
  const rewinds = judged.reduce((sum, r) => sum + r.rewinds, 0);
  if (rewinds > safe.rewinds || runs.some((r) => r.assisted) || overLimit(level, judged)) return 1;
  const kept = careful.filter((_, i) => judged.every((r) => r.habits[i])).length;
  // With a rewind allowed, the third star still asks for none.
  return kept >= carefulAtLeast && rewinds === 0 ? 3 : 2;
}
