/**
 * The last 30 s, one row per step, for the rewind picture and
 * for replaying inputs. Held in one array of doubles so playback is exact.
 */
import type { Beam, Door, DriveInput, GearRequest, Indicator, LampState, LookTarget, ShiftKind, ShiftState, World } from './types.ts';
import { createShift } from './vehicle/shift.ts';

export const RECORD_STEPS = 30 * 60;
export const RECORD_ACTORS = 8;
const RECORD_LAMPS = 8;

const PLAYER = ['x', 'y', 'z', 'heading', 'speed', 'steer', 'throttle', 'brake', 't', 'pitch', 'roll', 'heave', 'rpm', 'gear', 'clutch', 'lean', 'air', 'heat', 'load', 'lift', 'sway', 'overFor', 'slowFor', 'pedal'] as const;
const FLAGS = ['footDown', 'holdSpeed'] as const;
const DOORS: (Door | null)[] = [null, 'open', 'closed'];
const ACTOR = ['x', 'y', 'z', 'heading', 'speed'] as const;
const INPUT = ['steer', 'throttle', 'brake', 'frontBrake', 'clutch'] as const;
const SHIFT = ['t', 'from', 'to', 'clutch', 'lift', 'count', 'since'] as const;
const SHIFT_KINDS: (ShiftKind | null)[] = [null, 'moveOff', 'up', 'down', 'stop', 'reverse'];
/** A gear asked for by number is stored as that number, the rest below zero. */
const GEARS: (GearRequest | null)[] = [null, 'D', 'N', 'R', 'P', 'up', 'down'];
const LOOKS: (LookTarget | null)[] = [
  null,
  'insideMirror',
  'leftMirror',
  'rightMirror',
  'leftShoulder',
  'rightShoulder',
  'rear',
  'roadMirror',
];
const INDICATORS: (Indicator | null)[] = [null, 'off', 'left', 'right'];
const BEAMS: (Beam | null)[] = [null, 'dip', 'high'];
const LAMP_STATES: LampState[] = ['red', 'amber', 'green', 'open', 'warning', 'closing', 'shut'];

const COLUMN_NAMES = [
  'time',
  'sight',
  'vSafe',
  ...PLAYER,
  ...FLAGS,
  'door',
  'shift.kind',
  ...SHIFT.map((key) => `shift.${key}`),
  ...Array.from({ length: RECORD_ACTORS }, (_, i) => [...ACTOR, 'visible'].map((key) => `actor${i}.${key}`)).flat(),
  ...INPUT.map((key) => `input.${key}`),
  'input.handbrake',
  'input.gear',
  'input.look',
  'input.horn',
  'input.indicator',
  'input.holdSpeed',
  'input.door',
  'input.beam',
  'beam',
  ...Array.from({ length: RECORD_LAMPS }, (_, i) => [`lamp${i}.state`, `lamp${i}.since`]).flat(),
];
const COLUMN = new Map(COLUMN_NAMES.map((name, i) => [name, i]));
const column = (name: string): number => COLUMN.get(name)!;
const PLAYER_AT = PLAYER.map(column);
const FLAGS_AT = FLAGS.map(column);
const DOOR = column('door');
const HOLD_SPEED = column('input.holdSpeed');
const INPUT_DOOR = column('input.door');
const INPUT_BEAM = column('input.beam');
const BEAM = column('beam');
const LAMP_STATE_AT = Array.from({ length: RECORD_LAMPS }, (_, i) => column(`lamp${i}.state`));
const LAMP_SINCE_AT = Array.from({ length: RECORD_LAMPS }, (_, i) => column(`lamp${i}.since`));
const SHIFT_KIND = column('shift.kind');
const SHIFT_AT = SHIFT.map((key) => column(`shift.${key}`));
const ACTOR_AT = Array.from({ length: RECORD_ACTORS }, (_, i) => ACTOR.map((key) => column(`actor${i}.${key}`)));
const VISIBLE_AT = Array.from({ length: RECORD_ACTORS }, (_, i) => column(`actor${i}.visible`));
const INPUT_AT = INPUT.map((key) => column(`input.${key}`));
const TIME = column('time');
const SIGHT = column('sight');
const V_SAFE = column('vSafe');
const HANDBRAKE = column('input.handbrake');
const GEAR = column('input.gear');
const LOOK = column('input.look');
const HORN = column('input.horn');
const INDICATOR = column('input.indicator');
const WIDTH = COLUMN_NAMES.length;

type RecordedActor = { [K in (typeof ACTOR)[number]]: number } & { visible: boolean };

export interface Frame {
  time: number;
  sight: number;
  vSafe: number;
  player: { [K in (typeof PLAYER)[number]]: number } & { [K in (typeof FLAGS)[number]]: boolean } & { door: Door; beam: Beam };
  shift: ShiftState;
  /** In `World.actors` order; only the first `actorCount` are filled. */
  actors: RecordedActor[];
  actorCount: number;
  /** In `World.lamps` order; only the first `lampCount` are filled. */
  lamps: { state: LampState; since: number }[];
  lampCount: number;
  input: DriveInput;
}

export interface Recorder {
  /** Frames held, at most `RECORD_STEPS`. */
  readonly length: number;
  /** Call after each step, with the input that step was given. */
  push(world: World, input: DriveInput): void;
  /** 0 is the oldest frame held. Fills and returns `out`. */
  read(index: number, out: Frame): Frame;
  clear(): void;
}

export function createFrame(): Frame {
  return {
    time: 0,
    sight: 0,
    vSafe: 0,
    player: {
      ...(Object.fromEntries(PLAYER.map((key) => [key, 0])) as Record<(typeof PLAYER)[number], number>),
      footDown: false, holdSpeed: false, door: 'closed', beam: 'dip',
    },
    shift: createShift(),
    actors: Array.from({ length: RECORD_ACTORS }, () => ({ x: 0, y: 0, z: 0, heading: 0, speed: 0, visible: false })),
    actorCount: 0,
    lamps: Array.from({ length: RECORD_LAMPS }, () => ({ state: 'red' as LampState, since: -1 })),
    lampCount: 0,
    input: {
      steer: 0, throttle: 0, brake: 0, frontBrake: 0, clutch: 0, handbrake: false, gear: null, look: null,
      horn: false, indicator: null, holdSpeed: false, door: null, beam: undefined,
    },
  };
}

export function createRecorder(): Recorder {
  const data = new Float64Array(RECORD_STEPS * WIDTH);
  let count = 0;
  let next = 0;
  let actorCount = 0;
  let lampCount = 0;

  return {
    get length() {
      return count;
    },
    push(world, input) {
      const row = next * WIDTH;
      actorCount = Math.min(RECORD_ACTORS, world.actors.length);
      data[row + TIME] = world.time;
      data[row + SIGHT] = world.sight.distance;
      data[row + V_SAFE] = world.sight.vSafe;
      for (let i = 0; i < PLAYER.length; i++) data[row + PLAYER_AT[i]] = world.player[PLAYER[i]];
      for (let i = 0; i < FLAGS.length; i++) data[row + FLAGS_AT[i]] = world.player[FLAGS[i]] ? 1 : 0;
      data[row + DOOR] = DOORS.indexOf(world.player.door);
      const { shift } = world.player;
      data[row + SHIFT_KIND] = SHIFT_KINDS.indexOf(shift.kind);
      for (let i = 0; i < SHIFT.length; i++) data[row + SHIFT_AT[i]] = shift[SHIFT[i]];
      for (let a = 0; a < RECORD_ACTORS; a++) {
        const actor = a < actorCount ? world.actors[a] : null;
        for (let i = 0; i < ACTOR.length; i++) data[row + ACTOR_AT[a][i]] = actor ? actor[ACTOR[i]] : 0;
        data[row + VISIBLE_AT[a]] = actor?.visible ? 1 : 0;
      }
      for (let i = 0; i < INPUT.length; i++) data[row + INPUT_AT[i]] = input[INPUT[i]];
      data[row + HANDBRAKE] = input.handbrake ? 1 : 0;
      data[row + GEAR] = typeof input.gear === 'number' ? input.gear : -1 - GEARS.indexOf(input.gear);
      data[row + LOOK] = LOOKS.indexOf(input.look);
      data[row + HORN] = input.horn ? 1 : 0;
      data[row + INDICATOR] = INDICATORS.indexOf(input.indicator);
      data[row + HOLD_SPEED] = input.holdSpeed ? 1 : 0;
      data[row + INPUT_DOOR] = DOORS.indexOf(input.door);
      data[row + INPUT_BEAM] = BEAMS.indexOf(input.beam ?? null);
      data[row + BEAM] = BEAMS.indexOf(world.player.beam);
      lampCount = Math.min(RECORD_LAMPS, world.lamps?.length ?? 0);
      for (let i = 0; i < lampCount; i++) {
        data[row + LAMP_STATE_AT[i]] = LAMP_STATES.indexOf(world.lamps[i].state);
        data[row + LAMP_SINCE_AT[i]] = world.lamps[i].since;
      }
      next = (next + 1) % RECORD_STEPS;
      count = Math.min(RECORD_STEPS, count + 1);
    },
    read(index, out) {
      const row = ((next - count + index + RECORD_STEPS) % RECORD_STEPS) * WIDTH;
      out.time = data[row + TIME];
      out.sight = data[row + SIGHT];
      out.vSafe = data[row + V_SAFE];
      for (let i = 0; i < PLAYER.length; i++) out.player[PLAYER[i]] = data[row + PLAYER_AT[i]];
      for (let i = 0; i < FLAGS.length; i++) out.player[FLAGS[i]] = data[row + FLAGS_AT[i]] === 1;
      out.player.door = DOORS[data[row + DOOR]]!;
      out.shift.kind = SHIFT_KINDS[data[row + SHIFT_KIND]];
      for (let i = 0; i < SHIFT.length; i++) out.shift[SHIFT[i]] = data[row + SHIFT_AT[i]];
      out.actorCount = actorCount;
      for (let a = 0; a < RECORD_ACTORS; a++) {
        for (let i = 0; i < ACTOR.length; i++) out.actors[a][ACTOR[i]] = data[row + ACTOR_AT[a][i]];
        out.actors[a].visible = data[row + VISIBLE_AT[a]] === 1;
      }
      for (let i = 0; i < INPUT.length; i++) out.input[INPUT[i]] = data[row + INPUT_AT[i]];
      out.input.handbrake = data[row + HANDBRAKE] === 1;
      out.input.gear = data[row + GEAR] >= 0 ? data[row + GEAR] : GEARS[-1 - data[row + GEAR]];
      out.input.look = LOOKS[data[row + LOOK]];
      out.input.horn = data[row + HORN] === 1;
      out.input.indicator = INDICATORS[data[row + INDICATOR]];
      out.input.holdSpeed = data[row + HOLD_SPEED] === 1;
      out.input.door = DOORS[data[row + INPUT_DOOR]];
      out.input.beam = BEAMS[data[row + INPUT_BEAM]] ?? undefined;
      out.player.beam = BEAMS[data[row + BEAM]]!;
      out.lampCount = lampCount;
      for (let i = 0; i < lampCount; i++) {
        out.lamps[i].state = LAMP_STATES[data[row + LAMP_STATE_AT[i]]];
        out.lamps[i].since = data[row + LAMP_SINCE_AT[i]];
      }
      return out;
    },
    clear() {
      count = 0;
      next = 0;
    },
  };
}
