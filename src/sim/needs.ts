/**
 * What a pass cannot do without: the stop in its box, the people who wait to get
 * on, and an end that is not driven past. The part starts again with the reason.
 */
import { pathU, type Path } from './path.ts';
import type { Actor } from './traffic.ts';
import type { DoorPlace } from './stops.ts';
import type { Level, Pass, TextKey } from './types.ts';

/** Metres either side of a box that still count, unless the level says otherwise. */
const MARGIN = 2;
/** Metres the door may be past a waiting person before they are left behind. */
const LEFT_BEHIND = 8;
/** Metres past the end of a pass at which it is over without being done. */
const OVERSHOOT = 8;
/** Forward speed that counts as driving on, m/s. */
const MOVING = 0.3;
const AWAY = 1;

export interface Needs {
  reset(front: number): void;
  /** The reason the pass cannot go on, or null. */
  step(u: number, front: number, stopped: boolean, speed: number, actors: readonly Actor[]): TextKey | null;
}

export function createNeeds(level: Level, pass: Pass, path: Path, stop: DoorPlace, yard: boolean): Needs {
  const wanted = pass.stopIn ?? pass.mustStop;
  const box = wanted && { from: pathU(path, wanted.piece, wanted.from), to: pathU(path, wanted.piece, wanted.to) };
  const rule = level.rules.find((r) => r.type === 'missedStopBox');
  const margin = (rule && 'distance' in rule ? rule.distance : undefined) ?? MARGIN;
  const endU = pathU(path, pass.end.piece, pass.end.s);
  let boxed = false;
  return {
    reset(front) {
      // Restarted beyond it, the stop was made before.
      boxed = !!box && front > box.to + margin;
    },
    step(u, front, stopped, speed, actors) {
      if (box && !boxed) {
        boxed = stopped && front >= box.from - margin && front <= box.to + margin;
        if (!boxed && speed > MOVING && front > box.to + margin) return 'stop.past_box';
      }
      if (stop.carries) {
        for (const actor of actors) {
          if (actor.state.after !== 'board' || actor.state.served) continue;
          if (u + stop.ahead - actor.homeU > LEFT_BEHIND && speed > MOVING) return 'stop.left_waiting';
          const onTheWay = Math.hypot(actor.u - actor.homeU, actor.t - actor.home) > MOVING;
          if (onTheWay && speed > AWAY) return 'stop.getting_on';
        }
      }
      // A yard's end is its places, not a station of the road.
      return !yard && speed > MOVING && u > endU + OVERSHOOT ? 'drive.past_end' : null;
    },
  };
}
