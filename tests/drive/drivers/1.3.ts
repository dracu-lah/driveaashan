/**
 * Scripted drivers of level 1.3: a list of moves, each held until its end is
 * reached. They steer by themselves, with path help off: path help aims ahead,
 * which does not hold a line backward.
 */
import type { DriveInput, LookTarget } from '../../../src/sim/types.ts';
import { pointOnPath } from '../../../src/sim/path.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import { pedals, pedalsAndGears } from '../gears.ts';
import { input } from '../scene.ts';
import type { Driver } from '../drivers.ts';

export const LANE = -0.75;
export const WIDE_LEFT = -1.9;

export interface Move {
  drive(run: Sim): Partial<DriveInput>;
  done(run: Sim): boolean;
  t?: number;
}

const stopped = ({ world }: Sim): boolean => Math.abs(world.player.speed) < 0.1;

function forwardPedals(run: Sim, speed: number): DriveInput {
  return pedalsAndGears(run, speed, false);
}

/** Forward to `u`, no faster than `kmh` or than what can be seen allows. */
export function forward(u: number, kmh = 12, t = LANE): Move {
  return {
    t,
    drive: (run) => forwardPedals(run, Math.min(kmh / 3.6, Math.max(0.6, 0.9 * run.world.sight.vSafe))),
    done: (run) => run.progress.u >= u,
  };
}

export function until(ready: (run: Sim) => boolean): Move {
  return { drive: () => ({ brake: 0.7, clutch: 1 }), done: (run) => stopped(run) && ready(run) };
}

export function look(target: LookTarget = 'leftShoulder'): Move {
  let sent = false;
  return {
    drive: () => ({ brake: 0.7, clutch: 1, look: sent ? null : ((sent = true), target) }),
    done: () => sent,
  };
}

/** Backward to `u` at `kmh`. Holds while `hold` says so. */
export function back(u: number, kmh = 4, t = LANE, hold?: (run: Sim) => boolean): Move {
  let clutch = 1;
  return {
    t,
    drive(run) {
      const { player, config } = run.world;
      const manual = config.gearbox === 'manual';
      if (player.selector !== 'R') return { brake: 0.7, clutch: manual ? 1 : 0, gear: 'R' };
      if (run.progress.u <= u || hold?.(run)) {
        clutch = 1;
        // Keeps looking behind, so that moving on is never blind.
        return { brake: 0.7, clutch: manual ? 1 : 0, look: run.world.stepCount % 60 ? null : 'leftShoulder' };
      }
      clutch = Math.max(0, Math.min(0.8, clutch) - 0.5 * DT);
      const feet = pedals(-player.speed, kmh / 3.6);
      if (!manual) return feet;
      return { ...feet, clutch, throttle: feet.brake ? 0 : Math.max(0.35, feet.throttle ?? 0) };
    },
    done: (run) => run.progress.u <= u && stopped(run),
  };
}

const at = { x: 0, y: 0, z: 0, heading: 0 };

/** Steering that brings the vehicle to lane position `target`, forward or backward. */
function steerTo(run: Sim, target: number): number {
  const { player } = run.world;
  const road = pointOnPath(run.path, run.progress.u, 0, at).heading;
  const off = Math.atan2(Math.sin(player.heading - road), Math.cos(player.heading - road));
  const way = player.selector === 'R' ? -1 : 1;
  const want = way * Math.max(-0.3, Math.min(0.3, 0.35 * (target - player.t)));
  return Math.max(-1, Math.min(1, way * 2.5 * (want - off)));
}

export function script(moves: Move[]): Driver {
  let index = 0;
  let target = LANE;
  return (run) => {
    while (index < moves.length - 1 && moves[index].done(run)) index++;
    const move = moves[index];
    target = move.t ?? target;
    return input({ ...move.drive(run), steer: steerTo(run, target) });
  };
}

const actor = ({ world }: Sim, id: string) => world.actors.find((a) => a.id === id);
export const seen = (run: Sim): boolean => !!actor(run, 'other')?.visible;
/** The other road user has gone by, or has left the road. */
export function gone(run: Sim, id = 'other'): boolean {
  const other = actor(run, id);
  if (!other) return true;
  const { x, z, heading } = run.world.player;
  return (other.x - x) * Math.sin(heading) - (other.z - z) * Math.cos(heading) < -5;
}

/** What a careful driver does in each pass and variant. */
export function careful13(pass: string, variant: string): Driver {
  switch (pass) {
    case 'A':
      return script([forward(62), forward(68, 8, WIDE_LEFT), until(gone), forward(95)]);
    case 'B':
      return script([forward(88.5, 10), until(() => true), look(), back(75), back(70, 4, WIDE_LEFT), forward(105)]);
    case 'C':
      return script([until(seen), look(), back(75), back(66, 4, WIDE_LEFT), until(gone), forward(135)]);
    case 'D':
      if (variant === 'nothing') return script([forward(430, 16)]);
      if (variant === 'van') {
        // Stop, let it move, then go slowly behind it.
        return script([...approach(10), until((run) => run.world.actors[0].speed < 0 && away(run) > 40), forward(430, 4)]);
      }
      return script([...approach(), look(), back(333), back(324, 4, WIDE_LEFT), until(gone), forward(430)]);
    default: {
      // Stops too when the scooter behind stops and there is little room left.
      const close = (run: Sim): boolean => {
        const scooter = actor(run, 'scooter')!;
        return scooter.speed === 0 && Math.hypot(scooter.x - run.world.player.x, scooter.z - run.world.player.z) < 6;
      };
      return script([...approach(8), look(), back(333, 4, LANE, close), back(324, 4, WIDE_LEFT, close), until(gone), forward(430)]);
    }
  }
}

/** Drives toward the bend and stops as soon as something shows. */
export function approach(kmh = 14): Move[] {
  return [{ ...forward(0, kmh), done: seen }, until(seen)];
}

/** Metres from the player to the other road user. */
export function away({ world }: Sim): number {
  const other = world.actors[0];
  return Math.hypot(other.x - world.player.x, other.z - world.player.z);
}

/** `driver`, but standing for `seconds` on first reaching `u`. */
export function waitingAt(u: number, seconds: number, driver: Driver): Driver {
  let left = seconds / DT;
  return (run) => {
    if (left > 0 && run.progress.u >= u - 0.5 && run.progress.u <= u + 0.5) {
      left--;
      // Looks behind again before going on.
      return input({ brake: 0.7, clutch: 1, look: left <= 0 ? 'leftShoulder' : null });
    }
    return driver(run);
  };
}
