/**
 * What can be heard in this simulation step. Pure: reads the world, keeps what
 * it needs between steps, makes no sound and touches no page.
 */
import { wheelsMeet } from '../sim/road/potholes.ts';
import { tyresOf } from '../sim/vehicle/shape.ts';
import { biteFeel } from '../sim/vehicle/clutch.ts';
import { VEHICLES } from '../sim/vehicle/index.ts';
import type { ActorState, ActorType, Door, Road, Vehicle as Spec, World } from '../sim/types.ts';
import type { ChipKey, Direction, FileId, Vehicle } from './sounds.ts';
import type { EffectId } from './synth/effects.ts';
import type { VehicleSoundId } from './synth/vehicle.ts';

/** Beat hint that the loop must not show itself: `onNoAnswer` times it. */
export const NO_ANSWER_TEXT = 'bend.no_answer';
const NO_ANSWER_AFTER = 3;
/** Metres beyond which another road user is not heard. */
const HEARING = 80;
const INDICATOR_EVERY = 0.7;
const WIPE_EVERY = 1.5;
const HEN_FIRST = 9;
const HEN_EVERY = 21;
/** Brake pedal under which the air has been let out. */
const RELEASED = 0.05;
/** m/s under which the vehicle is at rest. */
const STANDING = 0.15;

export interface Source {
  gain: number;
  /** -1 left to 1 right. */
  pan: number;
  muffled: boolean;
}

export type Shot = Partial<Source> & {
  sound: FileId | EffectId | VehicleSoundId | 'hump' | 'thud';
  rate?: number;
  /** Seconds of the file to play. */
  length?: number;
};

export interface Frame {
  /** Own engine, null when stopped. */
  rpm: number | null;
  throttle: number;
  /** The brake as applied, or a two-wheeler's harder lever. */
  brake: number;
  speed: number;
  horn: boolean;
  /** The low air warning sounds. */
  buzzer: boolean;
  gravel: -1 | 0 | 1;
  squeal: boolean;
  rain: boolean;
  /** The silence after the horn: own car quieter, birds up. */
  hush: boolean;
  others: (Source & { id: string; type: Exclude<Vehicle, 'cycle'> })[];
  shots: Shot[];
  chips: ChipKey[];
  noAnswer: boolean;
}

const vehicle = (type: ActorType): Vehicle | null => (type === 'walker' || type === 'animal' || type === 'train' ? null : type);

/** Coarse on purpose: a chip says no more than the ear would. */
/** A part restarted past a gate shuts it again behind the learner, where its bell means nothing. */
function leftBehind({ level, player }: World, lamp: string): boolean {
  const lines = level.passes.flatMap((pass) => pass.lines ?? []).filter((line) => line.lamp === lamp);
  return lines.length > 0 && lines.every(({ at, clear }) => {
    if (!clear || clear.piece !== player.piece) return false;
    return (player.s - clear.s) * Math.sign(clear.s - at.s) > GATE_HEARD;
  });
}

function direction(world: World, actor: ActorState): Direction {
  const { x, z, heading } = world.player;
  const dx = actor.x - x;
  const dz = actor.z - z;
  const ahead = dx * Math.sin(heading) - dz * Math.cos(heading);
  const right = dx * Math.cos(heading) + dz * Math.sin(heading);
  if (Math.abs(right) > Math.abs(ahead)) return right > 0 ? 'right' : 'left';
  return ahead > 0 ? 'ahead' : 'behind';
}

const PAN: Record<Direction, number> = { ahead: 0, behind: 0, left: -0.7, right: 0.7 };

const originalS = (road: Road, s: number, rev?: boolean) => (rev ? (road.stations.original.at(-1) ?? 0) - s : s);

/** -1 left wheels off the paved road, 1 right wheels, else 0. */
function offEdge(world: World): -1 | 0 | 1 {
  const { player, config, roads } = world;
  const road = roads[player.piece];
  if (!road || player.speed === 0) return 0;
  const i = Math.min(Math.max(player.roadIndex, 0), road.left.length - 1);
  const [left, right] = player.rev ? [road.right[i], road.left[i]] : [road.left[i], road.right[i]];
  const half = VEHICLES[config.vehicle].trackRear / 2;
  // A yard is made ground on the left of the road.
  const yard = world.level.passes.find((p) => p.id === config.pass)?.yard;
  const s = player.rev ? road.length - player.s : player.s;
  const inYard = yard?.piece === player.piece && s >= yard.from && s <= yard.to;
  if (player.t - half < -left) return inYard ? 0 : -1;
  return player.t + half > right ? 1 : 0;
}

/** A stab at the pedal is not an emergency stop: the tyres cry only if it is held, s. */
const SQUEAL_AFTER = 0.4;

/** Metres past a gate within which its bell is still heard. */
const GATE_HEARD = 20;

export class Cues {
  private last: {
    world: World;
    attempt: number;
    time: number;
    s: number;
    piece: string;
    horn: boolean;
    handbrake: boolean;
    gear: number;
    engineOn: boolean;
    stalled: boolean;
    door: Door;
    brake: number;
    speed: number;
  } | null = null;
  private hardFrom: number | null = null;
  private tickAt = 0;
  private quietUntil = 0;
  private answerDue = -1;
  private answered = false;
  private honking = new Map<string, number>();
  private wipeAt = 0;
  private henAt = HEN_FIRST;
  private belted = false;
  private bellAt = 0;
  private trainAt = 0;

  step(world: World): Frame {
    const { player, time, weather } = world;
    let last = this.last;
    if (last && (last.world !== world || last.attempt !== world.attempt || time < last.time)) {
      this.reset();
      last = null;
    }

    const spec = VEHICLES[world.config.vehicle];
    const { air } = spec;
    const hard = player.brake > 0.8 && Math.abs(player.speed) > 5;
    this.hardFrom = hard ? (this.hardFrom ?? time) : null;
    const frame: Frame = {
      // The engine shakes as the clutch takes.
      rpm: player.engineOn && !player.stalled
        ? player.rpm * (1 + (world.config.gearbox === 'manual' ? 0.07 * biteFeel(player, world.vehicle) * Math.sin(time * 50) : 0))
        : null,
      throttle: player.throttle,
      brake: spec.family === 'twoWheeler' ? player.pedal : player.brake,
      speed: Math.abs(player.speed),
      horn: player.horn,
      buzzer: !!air && player.air < air.warn,
      gravel: offEdge(world),
      squeal: this.hardFrom !== null && time - this.hardFrom >= SQUEAL_AFTER,
      rain: weather === 'rain',
      hush: false,
      others: [],
      shots: [],
      chips: [],
      noAnswer: false,
    };
    const pass = world.level.passes.find((p) => p.id === world.config.pass);
    const atBend = !!pass?.bend && !world.sight.exitVisible;
    const specs = pass?.variants.find((v) => v.id === world.config.variant)?.actors ?? [];

    for (const event of world.events) {
      if (event.type === 'contact') {
        frame.shots.push({ sound: 'thud' });
        frame.chips.push('chip.contact');
      } else if (event.type === 'stall') {
        frame.chips.push('chip.stall');
      } else if (event.type === 'action' && 'quiet' in event.action) {
        this.quietUntil = time + event.action.quiet;
      } else if (event.type === 'hornReply') {
        const actor = world.actors.find((a) => a.id === event.actor);
        const type = actor && vehicle(actor.type);
        // Never a chip: a missing label could read as "nothing is there".
        if (event.audible && actor && type) this.honk(frame, world, actor, type);
        if (event.audible) this.answerDue = -1;
      }
    }

    if (player.horn && !last?.horn && atBend && !this.answered) this.answerDue = time + NO_ANSWER_AFTER;
    if (this.answerDue >= 0 && !atBend) this.answerDue = -1;
    if (this.answerDue >= 0) {
      frame.hush = true;
      if (time >= this.answerDue) {
        frame.noAnswer = true;
        this.answered = true;
        this.answerDue = -1;
      }
    }
    frame.hush ||= time < this.quietUntil;

    for (const actor of world.actors) {
      const type = vehicle(actor.type);
      if (!type) continue;
      const from = direction(world, actor);
      // A replying actor is only ever heard through its `hornReply` event.
      const replies = specs.some((spec) => spec.id === actor.id && spec.replyToHorn !== undefined);
      if (actor.horn && !replies && this.honk(frame, world, actor, type)) {
        frame.chips.push(`chip.horn.${type}.${from}`);
      }

      if (type === 'cycle' || actor.speed === 0) continue;
      const distance = Math.hypot(actor.x - player.x, actor.z - player.z);
      if (distance >= HEARING) continue;
      frame.others.push({
        id: actor.id,
        type,
        gain: 1 - distance / HEARING,
        pan: PAN[from],
        muffled: !actor.visible,
      });
      if (actor.visible || !atBend || from === 'behind') frame.chips.push(`chip.engine.${type}.${from}`);
    }

    if (frame.gravel) frame.chips.push(frame.gravel < 0 ? 'chip.gravel.left' : 'chip.gravel.right');
    if (frame.squeal) frame.chips.push('chip.squeal');
    // Under the lock the parking brake is on as well.
    if (air && player.air < air.lock) frame.chips.push('chip.airLock');
    else if (frame.buzzer) frame.chips.push('chip.airLow');

    if (last) {
      if (player.handbrake !== last.handbrake) frame.shots.push({ sound: 'handbrake' });
      if (player.gear !== last.gear) frame.shots.push({ sound: 'gear' });
      if (player.engineOn && !last.engineOn) frame.shots.push({ sound: 'start' });
      if ((!player.engineOn && last.engineOn) || (player.stalled && !last.stalled)) frame.shots.push({ sound: 'stop' });
      this.heavy(frame, world, spec, last);
      // The body rocks back as a braked vehicle comes to rest.
      if (last.speed >= STANDING && frame.speed < STANDING && last.brake >= RELEASED) frame.shots.push({ sound: 'brakeSettle' });
      if (player.piece === last.piece) this.bumps(frame, world, last.s);
    }
    if (player.indicator === 'off') this.tickAt = time;
    else if (time >= this.tickAt) {
      frame.shots.push({ sound: 'indicator' });
      this.tickAt = time + INDICATOR_EVERY;
    }

    const { family } = spec;
    const cab = family === 'car' || family === 'heavy';
    if (cab && !this.belted && player.throttle > 0) {
      this.belted = true;
      frame.shots.push({ sound: 'belt' });
    }
    if (cab && frame.rain && time >= this.wipeAt) {
      this.wipeAt = time + WIPE_EVERY;
      frame.shots.push({ sound: 'wiper', gain: 0.5 });
    }
    if (time >= this.henAt && !frame.hush) {
      this.henAt = time + HEN_EVERY;
      frame.shots.push({ sound: 'hen', gain: 0.35, pan: -0.6 });
    }

    // The gate's bell and a moving train, each on its own beat. The bar, the lamps and the train are their pictures.
    if (world.lamps.some((lamp) => lamp.kind === 'gate' && lamp.state !== 'open' && !leftBehind(world, lamp.id))) {
      frame.chips.push('chip.bell');
      if (time >= this.bellAt) {
        this.bellAt = time + 0.5;
        frame.shots.push({ sound: 'crossingBell', gain: 0.4 });
      }
    }
    const train = world.actors.find((actor) => actor.type === 'train' && actor.speed > 0);
    if (train && time >= this.trainAt) {
      const away = Math.hypot(train.x - player.x, train.z - player.z);
      this.trainAt = time + 0.55;
      frame.shots.push({ sound: 'train', gain: Math.max(0.1, 1 - away / 150), pan: PAN[direction(world, train)] });
    }

    this.last = {
      world,
      attempt: world.attempt,
      time,
      s: player.s,
      piece: player.piece,
      horn: player.horn,
      handbrake: player.handbrake,
      gear: player.gear,
      engineOn: player.engineOn,
      stalled: player.stalled,
      door: player.door,
      brake: frame.brake,
      speed: frame.speed,
    };
    return frame;
  }

  private reset(): void {
    this.hardFrom = null;
    this.tickAt = 0;
    this.quietUntil = 0;
    this.answerDue = -1;
    this.answered = false;
    this.honking.clear();
    this.wipeAt = 0;
    this.henAt = HEN_FIRST;
    this.bellAt = 0;
    this.trainAt = 0;
    this.belted = false;
  }

  private honk(frame: Frame, world: World, actor: ActorState, type: Vehicle): boolean {
    // One blast at a time; the chip outlives it by 3 s.
    if (world.time >= (this.honking.get(actor.id) ?? 0)) {
      this.honking.set(actor.id, world.time + 1.5);
      const from = direction(world, actor);
      const distance = Math.hypot(actor.x - world.player.x, actor.z - world.player.z);
      const sound = ({ car: 'hornCar', auto: 'hornAuto', scooter: 'hornScooter', lorry: 'hornLorry', bus: 'hornBus', cycle: 'hornCycle' } as const)[type];
      const rate = type === 'car' ? 0.92 : 1;
      frame.shots.push({
        sound,
        rate,
        length: 1.5,
        gain: Math.max(0.25, 1 - distance / 120),
        pan: PAN[from],
        muffled: !actor.visible,
      });
    }
    return true;
  }

  /** Door, conductor's bell and the air let out as the brake comes off. */
  private heavy(frame: Frame, world: World, vehicle: Spec, last: { door: Door; brake: number }): void {
    const { player } = world;
    if (vehicle.family !== 'heavy') return;
    if (player.door !== last.door) {
      frame.shots.push({ sound: vehicle.air ? 'airDoor' : 'doorClunk' });
      // Two strokes: the conductor says go.
      if (player.door === 'closed' && /bus/i.test(vehicle.id)) {
        frame.shots.push({ sound: 'busBell' });
        frame.chips.push('chip.bell');
      }
    }
    if (vehicle.air && last.brake >= RELEASED && player.brake < RELEASED) frame.shots.push({ sound: 'airHiss' });
  }

  private bumps(frame: Frame, world: World, before: number): void {
    const { player, config, roads } = world;
    const road = roads[player.piece];
    const vehicle = VEHICLES[config.vehicle];
    const tyres = tyresOf(vehicle);
    const holes = (road?.potholes ?? []).filter((h) =>
      wheelsMeet({ from: 0, to: 0, t: player.rev ? -h.t : h.t, half: h.width / 2 }, player.t, tyres),
    );
    for (const bump of [...(road?.humps ?? []), ...holes]) {
      const at = originalS(road, player.rev ? bump.s + bump.length : bump.s, player.rev);
      // Front wheels first, then rear.
      for (const ahead of [vehicle.wheelbase, 0]) {
        if (before + ahead < at !== player.s + ahead < at) {
          frame.shots.push({ sound: 'hump', gain: Math.min(1, 0.3 + Math.abs(player.speed) / 8) });
        }
      }
    }
  }
}
