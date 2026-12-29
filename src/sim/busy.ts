/**
 * The busy road: which scenes a drive holds, in what
 * order, and what the instructor says after one. Each scene is a pass of
 * content/levels/busy.json; a pass named `a+b` holds both.
 */
import { nextRandom, seedRng } from './rng.ts';
import type { ActorId, Mistake, RuleType, TextKey } from './types.ts';
import type { Sim } from './world.ts';

export type SceneKind =
  | 'walkers' | 'fastBus' | 'lorry' | 'twoMinute' | 'squeeze' | 'wrongSide' | 'autoStop' | 'busPullOut' | 'dog' | 'cow' | 'gate' | 'children' | 'pothole' | 'floodedPothole' | 'zebra' | 'sideRoad' | 'amber';

interface SceneRule {
  hard: boolean;
  /** The road users the lesson is about, each with its model in render/cast, or '' for the plain one of its type. */
  cast: Record<ActorId, string>;
  /** Faster than this beside one of them is the poor moment, km/h. */
  kmh: number;
  /** The rule that speed breaks, and whether it stops the drive. */
  rule?: RuleType;
  rewind?: boolean;
  /** It comes from behind: a right mirror look first, and no drifting while it passes. */
  fromBehind?: boolean;
  /** On a town road of its own, not a place along the busy one. */
  town?: boolean;
}

export const BUSY_SCENES: Record<SceneKind, SceneRule> = {
  walkers: { hard: false, kmh: 22, rule: 'walkerNotGivenWay', cast: { w1: 'phoneWalker', w2: 'headLoad', w3: 'umbrellaElder' } },
  fastBus: { hard: true, kmh: 16, cast: { bus: '' } },
  lorry: { hard: true, kmh: 22, cast: { lorry: 'parkedLorry', car: '' } },
  twoMinute: { hard: true, kmh: 22, cast: { chettanLorry: 'parkedLorry', standoffBus: '' } },
  squeeze: { hard: false, kmh: 25, fromBehind: true, cast: { rider: 'deliveryRider' } },
  wrongSide: { hard: true, kmh: 22, cast: { rider: '' } },
  autoStop: { hard: true, kmh: 22, cast: { auto: '' } },
  busPullOut: { hard: true, kmh: 23, cast: { bus: '' } },
  dog: { hard: false, kmh: 20, cast: { dog: '' } },
  cow: { hard: false, kmh: 18, cast: { cow: 'cow' } },
  gate: { hard: true, kmh: 18, cast: { gateCar: '' } },
  children: { hard: false, kmh: 20, rewind: true, cast: { c1: 'schoolChildren', c2: '', runner: '' } },
  // Judged by the pothole rules of the level, so no speed beside the others counts.
  pothole: { hard: false, kmh: Infinity, cast: { beside: '' } },
  floodedPothole: { hard: true, kmh: Infinity, cast: { across: '' } },
  zebra: { hard: true, town: true, kmh: 22, cast: { walker: '' } },
  sideRoad: { hard: true, town: true, kmh: 22, cast: { scooter: '' } },
  amber: { hard: true, town: true, kmh: Infinity, cast: {} },
};

const JUDGED_BY_RULE: ReadonlySet<RuleType> = new Set(['potholeSpeed', 'swervedRoundPothole', 'walkerNotGivenWay', 'ranLine']);

export const BUSY_PAIRS = ['walkers+fastBus', 'dog+wrongSide', 'cow+squeeze'];
/** Drives before two things may happen at once. */
const SINGLE_DRIVES = 2;

export interface Leg {
  pass: string;
  variant: string;
}

/** The passes start at three places along the road, about this many metres apart. */
const STRETCH = 160;

/**
 * 6 to 10 scenes: hard and calm take turns, the last is calm, none comes twice
 * on its own. They follow the road as far as that allows, and the last is on its
 * final stretch, where the tea stall stands. From the third drive, one or two hard places hold two at once.
 */
export function planDrive(
  seed: number,
  passes: { id: string; start: { s: number }; variants: { id: string }[] }[],
  drive = 1,
): Leg[] {
  const rng = { rng: 0 };
  seedRng(rng, seed);
  const draw = (n: number): number => Math.floor(nextRandom(rng) * n);
  const shuffled = <T>(list: T[]): T[] => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = draw(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  const kinds = Object.keys(BUSY_SCENES) as SceneKind[];
  const count = 6 + draw(5);
  const hard: string[] = shuffled(kinds.filter((k) => BUSY_SCENES[k].hard)).slice(0, Math.floor(count / 2));
  const calm = shuffled(kinds.filter((k) => !BUSY_SCENES[k].hard)).slice(0, count - hard.length);
  const pairs = shuffled([...BUSY_PAIRS]).slice(0, Math.max(0, Math.min(2, drive - SINGLE_DRIVES)));
  pairs.forEach((pair, i) => (hard[i] = pair));

  const passOf = (id: string) => passes.find((p) => p.id === id)!;
  // A town scene is a stretch of its own: it fits anywhere but at the end.
  const town = (id: string): boolean => !!BUSY_SCENES[id as SceneKind]?.town;
  const stretch = (id: string): number => (town(id) ? -1 : Math.round(passOf(id).start.s / STRETCH));
  const order: string[] = [];
  // Filled from the end: the last calm place takes its pick first.
  for (let back = 0; back < count; back++) {
    const pool = back % 2 ? hard : calm;
    let found = pool.findIndex((id) => stretch(id) === 2 - (back % 3));
    // The last scene stays on the busy road, by the tea stall.
    if (found < 0) found = back ? 0 : Math.max(0, pool.findIndex((id) => !town(id)));
    order.unshift(...pool.splice(found, 1));
  }
  return order.map((id) => {
    const { variants } = passOf(id);
    return { pass: id, variant: variants[draw(variants.length)].id };
  });
}

/** Metres behind and ahead of the learner that count as beside a road user. */
const BEHIND = 6;
const AHEAD = 14;
/** A rider this close behind has to have been seen. */
const COMING = 10;
const LOOK_FRESH = 5;
const DRIFT = 0.35;

export interface Judge {
  /** Call after every step of the sim. The mistake of a scene that has just gone poor, once. */
  step(): Mistake | null;
  /** The one line said once the pass is over. */
  lesson(): TextKey;
}

/** The cast models of one pass, by road user. */
export function busyCast(pass: string): Record<ActorId, string> {
  return Object.assign({}, ...pass.split('+').map((kind) => BUSY_SCENES[kind as SceneKind].cast));
}

/** Watches one pass of the busy road for the moment the instructor speaks about. */
export function createJudge(sim: Sim): Judge {
  const kinds = sim.pass.id.split('+') as SceneKind[];
  const poor = new Set<SceneKind>();
  const lanes = new Map<SceneKind, number>();
  let stopped: TextKey | null = null;

  /** The first poor moment of a kind is its mistake; contact has a rule of its own. */
  function fault(kind: SceneKind, rule: RuleType, rewind = false): Mistake | null {
    if (poor.has(kind)) return null;
    poor.add(kind);
    return { rule, result: rewind ? 'rewind' : 'note', text: `busy.${kind}.poor`, beganAt: sim.world.time };
  }

  return {
    step() {
      const { world } = sim;
      const { player, looks } = world;
      let mistake: Mistake | null = null;
      // What a rule of the level judged, the lesson speaks of too.
      if (world.mistakes.some((m) => JUDGED_BY_RULE.has(m.rule))) poor.add(kinds[0]!);
      for (const event of world.events) {
        if (event.type === 'contact') poor.add(kinds[0]);
        if (event.type === 'doubleStop' && event.stage === 'brake') {
          stopped = world.doubleStop.fault === 'other' ? 'busy.stop.other' : 'busy.stop.learner';
        }
      }
      const sin = Math.sin(player.heading);
      const cos = Math.cos(player.heading);
      for (const kind of kinds) {
        const { cast, kmh, fromBehind, rule = 'zoneSpeed', rewind } = BUSY_SCENES[kind];
        for (const actor of world.actors) {
          if (!(actor.id in cast)) continue;
          const ahead = (actor.x - player.x) * sin - (actor.z - player.z) * cos;
          if (ahead > AHEAD || ahead < -(fromBehind ? COMING : BEHIND)) continue;
          if (Math.abs(player.speed) * 3.6 > kmh) mistake ??= fault(kind, rule, rewind);
          if (!fromBehind) continue;
          const lane = lanes.get(kind);
          if (lane === undefined) {
            lanes.set(kind, player.t);
            const seen = Math.max(looks.last.rightMirror ?? -Infinity, looks.last.rightShoulder ?? -Infinity);
            if (world.time - seen > LOOK_FRESH) mistake ??= fault(kind, 'noLook');
          } else if (Math.abs(player.t - lane) > DRIFT) {
            mistake ??= fault(kind, 'movedIntoRoadUser');
          }
        }
      }
      return mistake;
    },
    lesson() {
      if (stopped) return stopped;
      const missed = kinds.find((k) => poor.has(k));
      if (missed) return `busy.${missed}.poor`;
      return `busy.${kinds.find((k) => BUSY_SCENES[k].hard) ?? kinds[0]}.good`;
    },
  };
}
