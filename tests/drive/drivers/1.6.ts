/**
 * A driver for the whole trip of level 1.6. It reads what a player could see,
 * never the variant list. `habits` turns single good habits off, one for each
 * mistake.
 */
import type { ActorState, DriveInput, LookTarget, SimEvent, Vehicle } from '../../../src/sim/types.ts';
import { pieceLength } from '../../../src/sim/road/lane.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import type { Driver } from '../drivers.ts';
import { pedalsAndGears } from '../gears.ts';
import { input } from '../scene.ts';
import { yardDriver } from './1.5.ts';
import { holeAhead } from './busy.ts';

export interface Habits {
  look?: boolean;
  /** Waits for whoever comes from behind before moving off. */
  waitBehind?: boolean;
  waitAtCrossing?: boolean;
  /** Waits for the walker and oncoming traffic before passing the bus. */
  waitAtBus?: boolean;
  busKmh?: number;
  /** Pulls into a wide place for a meeting. */
  giveWay?: boolean;
  slowForBend?: boolean;
  /** Metres right of centre to hold in leg 3. */
  lane?: number;
}

const LEG_SECONDS = 400;
/** How fast full steering moves the path help line, m/s, as in world.ts. */
const HELP_RATE = 1.2;
const MOVE_OFF: LookTarget[] = ['insideMirror', 'rightMirror', 'rightShoulder'];
/** Wide places of P04, in its stations. */
const PLACES = [
  { from: 60, to: 78 },
  { from: 318, to: 336 },
];

/** Metres ahead of the player, negative once behind. */
function ahead({ world }: Sim, actor: ActorState): number {
  const { x, z, heading } = world.player;
  return (actor.x - x) * Math.sin(heading) - (actor.z - z) * Math.cos(heading);
}

export function tripDriver(habits: Habits = {}): Driver {
  const { look = true, waitBehind = true, waitAtCrossing = true, waitAtBus = true, busKmh = 12, giveWay = true, slowForBend = true, lane: own = -0.95 } = habits;
  let looks = 0;
  /** A copy of the line that full path help holds, which steering moves. */
  let line = NaN;
  let attempt = 0;
  return (run) => {
    const { world, progress } = run;
    const { player, config } = world;
    const actor = (id: string) => world.actors.find((a) => a.id === id);
    let kmh = 20;
    let stop = false;
    let lane: number | null = null;
    if (world.attempt !== attempt) {
      attempt = world.attempt;
      line = player.t;
      looks = 0;
    }

    if (config.pass === 'leg1' && player.piece === 'P01' && world.time < 20 && player.s < 21) {
      const behind = actor('behind');
      // Without the habit it pulls out just as the other one reaches it.
      if (waitBehind && (world.time < 4 || (behind && behind.speed > 0 && ahead(run, behind) < 8))) stop = true;
      else if (!waitBehind && behind && ahead(run, behind) < -7) stop = true;
      else if (look && looks < MOVE_OFF.length) {
        return { ...pedalsAndGears(run, 0, false), look: MOVE_OFF[looks++] };
      }
    }

    if (player.piece === 'join-1.6-P03' && player.s > 70 && player.s < 110) {
      kmh = 12;
      const walker = actor('walker');
      if (waitAtCrossing && walker && walker.speed > 0 && player.s > 88 && player.s < 96) stop = true;
    }

    // The zebra of leg 3.
    if (player.piece === 'join-1.6-P11' && player.s > 10 && player.s < 45) {
      kmh = 12;
      const walker = actor('walker3');
      if (waitAtCrossing && walker && walker.speed > 0 && player.s > 28 && player.s < 36) stop = true;
    }

    const bus = actor('bus') ?? actor('leaving');
    if (player.piece === 'join-1.6-P16' && player.s > 305 && player.s < 345) kmh = 12;
    if (bus && player.piece === 'join-1.6-P16' && player.s > 290) {
      const walker = actor('busWalker');
      const coming = actor('coming');
      const gap = ahead(run, bus);
      const blocked = (walker && walker.speed > 0) || (coming && ahead(run, coming) > -5);
      if (bus.speed > 0) stop = gap < 20;
      else if (waitAtBus && blocked) stop = gap > 0 && gap < 24;
      else if (gap > -8 && gap < 22) {
        lane = 1.1;
        kmh = busKmh;
      }
    }

    const meeting = actor('meeting');
    if (meeting && player.piece === 'join-1.6-P04') {
      const length = pieceLength(world.roads['join-1.6-P04']);
      const theirs = meeting.rev === player.rev ? meeting.s : length - meeting.s;
      const coming = ahead(run, meeting) > -5 && meeting.piece === 'join-1.6-P04';
      const place = PLACES.findLast((p) => p.to < theirs - 8);
      if (giveWay && place && coming && player.s > place.from + 2 && player.s < place.to - 4) {
        lane = -1.9;
        kmh = 10;
        stop = meeting.visible && player.s > place.from + 9;
      } else if (giveWay && coming && meeting.visible && ahead(run, meeting) < 15) {
        stop = true;
      }
    }

    if (run.pass.bend) {
      const toBend = progress.lineU - progress.u;
      if (slowForBend) kmh = Math.min(kmh, 0.95 * world.sight.vSafe * 3.6);
      else if (toBend > -60 && toBend < 40) kmh = 30;
      const other = actor('other');
      if (other?.visible && ahead(run, other) > 0 && ahead(run, other) < 25 && player.piece === 'join-1.6-P05') stop = true;
    }

    if (holeAhead(run, 25)) kmh = Math.min(kmh, 10);

    if (player.piece === 'join-1.6-P11' && player.s > 95) kmh = Math.min(kmh, 8);
    if (!giveWay && config.pass === 'leg2') lane = -0.2;

    const horn = !!run.pass.bend && progress.lineU - progress.u < 30 && progress.lineU - progress.u > 28;
    const out = pedalsAndGears(run, stop ? 0 : kmh / 3.6, horn);
    // Back to the left after a wide place or a parked bus.
    const home = config.pass === 'leg3' ? (progress.u > progress.lineU ? own : -0.95) : config.pass === 'leg2' ? -0.9 : -1.4;
    out.steer = Math.max(-1, Math.min(1, ((lane ?? home) - line) / (HELP_RATE * DT)));
    line += out.steer * HELP_RATE * DT;
    return out;
  };
}

export interface Driven {
  run: Sim;
  /** Each event with the piece and station it happened at. */
  events: (SimEvent & { piece: string; s: number })[];
}

/** Drives a leg to its end, a rewind or the time limit. Leg 3 ends by parking in the yard. */
export function driveLeg(run: Sim, driver: Driver, car: Vehicle): Driven {
  const events: Driven['events'] = [];
  const record = () => {
    for (const e of run.world.events) events.push({ ...e, piece: run.world.player.piece, s: run.world.player.s });
  };
  const inYard = () => run.pass.id === 'leg3' && run.world.player.piece === 'join-1.6-P11' && run.world.player.s >= 85;
  for (let i = 0; i < LEG_SECONDS / DT && run.world.phase === 'driving' && !inYard(); i++) {
    run.step(driver(run));
    record();
  }
  if (inYard() && run.world.phase === 'driving') park(run, car, record);
  return { run, events };
}

/** The 1.5 yard driver, on the copy of P11 that leg 3 uses. */
function park(run: Sim, car: Vehicle, record: () => void): void {
  const world = Object.create(run.world, {
    roads: { value: { P11: run.world.roads['join-1.6-P11'] } },
    config: { value: { ...run.world.config, pass: 'B' } },
  }) as Sim['world'];
  const proxy = {
    world,
    step(part: DriveInput) {
      run.step(run.world.config.gearbox === 'manual' ? withClutch(run, part) : part);
      record();
    },
  } as Sim;
  const yard = yardDriver(proxy, car);
  yard.until(() => {
    // Down to a stop, so that the line into the bay starts clean.
    yard.wait(() => Math.abs(run.world.player.speed) < 0.05, input({ brake: 0.6 }));
    yard.park();
    // Standing long enough to count as stopped.
    yard.wait(() => false, { handbrake: true });
  });
}

/** The yard script works two pedals, so a manual gets its clutch and gear here. */
function withClutch({ world }: Sim, part: DriveInput): DriveInput {
  const { player } = world;
  const gear = part.gear === 'D' ? 1 : part.gear;
  const change = gear !== null && gear !== player.gear && gear !== player.selector;
  const stopping = part.brake > 0 && Math.abs(player.speed) < 2;
  if (stopping || change || player.stalled) return { ...part, gear: change ? gear : null, clutch: 1, throttle: 0 };
  const clutch = Math.max(0, Math.min(0.8, player.clutch) - 0.5 * DT);
  return { ...part, gear: null, clutch, throttle: clutch > 0 ? Math.max(0.35, part.throttle) : part.throttle };
}
