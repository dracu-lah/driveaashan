/**
 * Drivers of the busy road. They know only the road users in view. The careful
 * one slows near anything, keeps out of its way and checks the right mirror; the
 * careless one holds its speed in the middle of the lane and looks at nothing.
 * A seed makes each a different person: how fast, and how late with the feet and
 * hands.
 */
import { mayGo } from '../../../src/sim/town/lines.ts';
import { frontReach } from '../../../src/sim/vehicle/shape.ts';
import { nextRandom, seedRng } from '../../../src/sim/rng.ts';
import { holesOn } from '../../../src/sim/road/potholes.ts';
import type { ActorState, DriveInput } from '../../../src/sim/types.ts';
import { ACTOR_SHAPES } from '../../../src/sim/traffic.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import type { Driver } from '../drivers.ts';
import { pedals } from '../gears.ts';
import { input } from '../scene.ts';

const LANE = -0.75;
/** Over to the left edge, for what comes over the line. */
const WIDE_LEFT = -2.5;
/** Still keeping left, clear of what is on the left edge. */
const INNER = -0.6;
/** Round a standing vehicle. */
const AROUND = 1;

/** How fast full steering moves the path help line, m/s (`HELP_RATE` of the sim). */
const HELP_RATE = 1.2;

/** Steers the path help line to a lane position, remembering where it has put it. */
function steering(): (t: number) => number {
  let line = LANE;
  return (t) => {
    const steer = Math.max(-1, Math.min(1, (t - line) / (HELP_RATE * DT)));
    line += steer * HELP_RATE * DT;
    return steer;
  };
}

interface Seen {
  ahead: number;
  /** Across the road, in the learner's direction. */
  t: number;
  oncoming: boolean;
  across: boolean;
  speed: number;
  width: number;
  state: ActorState;
}

function look(run: Sim): Seen[] {
  const { player, actors } = run.world;
  return actors.filter((a) => a.visible).map((state) => {
    const turn = Math.cos(state.heading - player.heading);
    return {
      ahead: (state.x - player.x) * Math.sin(player.heading) - (state.z - player.z) * Math.cos(player.heading),
      t: state.rev ? -state.t : state.t,
      oncoming: turn < -0.5,
      across: Math.abs(turn) <= 0.5,
      speed: Math.abs(state.speed),
      width: ACTOR_SHAPES[state.type].width,
      state,
    };
  });
}

/** The longest a driver takes to act, steps: 0.5 s. */
const REACTION = 30;

function person(seed: number): () => number {
  const rng = { rng: 0 };
  seedRng(rng, seed);
  return () => nextRandom(rng);
}

/** The same driver, `steps` late. */
function late(driver: Driver, steps: number): Driver {
  const waiting: DriveInput[] = [];
  return (run) => {
    waiting.push(driver(run));
    return waiting.length > steps ? waiting.shift()! : input();
  };
}

/** True within `metres` short of a pothole, and on it. */
export function holeAhead({ world, progress }: Sim, metres: number): boolean {
  return holesOn([{ road: world.roads[world.player.piece]!, start: 0 }]).some((h) => h.to > progress.u && h.from - progress.u < metres);
}

/** Cruises at 15 to 22 km/h. */
export function careful(seed: number): Driver {
  const next = person(seed);
  const cruise = (15 + next() * 7) / 3.6;
  const steer = steering();
  return late((run) => carefulStep(run, cruise, steer), Math.floor(next() * REACTION));
}

function carefulStep(run: Sim, cruise: number, steer: (t: number) => number): DriveInput {
  const { world, progress } = run;
  const half = world.vehicle.width / 2;
  const seen = look(run);
  let speed = Math.min(cruise, 0.9 * world.sight.vSafe);
  let lane = LANE;
  const ease = (kmh: number): void => {
    speed = Math.min(speed, kmh / 3.6);
  };
  for (const other of seen) {
    const { ahead, t, state } = other;
    const onFoot = state.type === 'walker' || state.type === 'animal';
    const overlap = (at: number): boolean => Math.abs(t - at) < half + other.width / 2 + 0.3;
    if (ahead < -12 || ahead > 90) continue;
    if (ahead < 30 && Math.abs(t) < 6) ease(14);
    if (other.oncoming && !onFoot) {
      if (ahead < -8) continue;
      if (t > -1.2 && t < 0.6) {
        lane = WIDE_LEFT;
        // It cannot move aside standing still, so it stops only once it is over.
        if (ahead < 45) ease(world.player.t < -2.4 ? 0 : 8);
      } else if (t <= -1.2) {
        lane = INNER;
        if (ahead < 30) ease(12);
      }
    } else if (onFoot) {
      const moving = other.speed > 0.5 && other.across;
      if (ahead > 0 && ahead < (moving ? 16 : 10) && (moving ? Math.abs(t) < 4 : overlap(run.world.player.t) && state.type === 'animal')) ease(0);
      // Slow until it is well behind: a two-wheeler picks up speed at once.
      if (ahead > -7 && ahead < 25) ease(state.type === 'walker' ? 14 : 10);
    } else if (other.across) {
      if (ahead > 0 && ahead < 22 && t > -5) ease(0);
    } else if (state.speed === 0 && state.type === 'lorry') {
      const coming = seen.some((s) => s.oncoming && s.ahead > -6 && s.ahead < 120);
      // Back in early: path help moves across slowly, and past the lorry the lane rule speaks again.
      if (ahead > -6 && ahead < 25) {
        if (!coming || run.world.player.t > 0.5) {
          lane = AROUND;
          ease(12);
        } else if (ahead < 18) ease(0);
      }
    } else if (ahead > 0 && overlap(run.world.player.t)) {
      // Behind something in the lane: close no nearer than a few seconds.
      const room = ahead - ACTOR_SHAPES[state.type].rear - 10;
      speed = Math.min(speed, Math.max(0, other.speed + room * 0.3));
    }
  }
  if (holeAhead(run, 30)) ease(9);
  // A light that is not open: a gentle stop short of its line.
  const front = progress.u + frontReach(world.vehicle);
  const line = run.town.lines.find(({ u }) => u > front);
  if (line && !mayGo(run, line)) ease(3.6 * Math.sqrt(1.2 * Math.max(0, line.u - front - 1.5)));
  const second = Math.floor(progress.u) % 3 === 0;
  return input({ ...pedals(world.player.speed, speed), steer: steer(lane), look: second ? 'rightMirror' : null });
}

/** Holds 28 to 35 km/h. `drifts`: it also wanders right while a rider is coming past. */
export function careless(seed: number, drifts = false): Driver {
  const speed = (28 + person(seed)() * 7) / 3.6;
  const steer = steering();
  return (run) => {
    const near = drifts && look(run).some((s) => Math.abs(s.ahead) < 10 && !s.oncoming && s.state.type === 'scooter');
    return input({ ...pedals(run.world.player.speed, speed), steer: steer(near ? 0.2 : LANE) });
  };
}
