/**
 * Traffic lights and gates. One stands in its first state until the learner's
 * front passes `change`, then runs through its steps by the sim clock and stays
 * in the last.
 */
import { pathU, type Path } from '../path.ts';
import type { Lamp, LampNow } from '../types.ts';

export interface Lamps {
  /** `World.lamps`: changed in place. */
  now: LampNow[];
  reset(): void;
  /** `frontU` is the learner's front on the pass path. `hold`: a shut gate whose train has not passed. */
  step(time: number, frontU: number, hold?: (id: string) => boolean): void;
  /** `World.time` at which it began its steps, NaN while in `first`. */
  startedAt(id: string): number;
}

/** Times are sums of 1/60 s. */
const EPS = 1e-6;

export function createLamps(path: Path, lamps: Lamp[] = []): Lamps {
  const now: LampNow[] = lamps.map(({ id, kind, first }) => ({ id, kind, state: first, since: -1 }));
  const changeU = lamps.map(({ change }) => pathU(path, change.piece, change.s));
  const step = lamps.map(() => -1);
  const started = lamps.map(() => NaN);
  return {
    now,
    reset() {
      lamps.forEach((lamp, i) => {
        Object.assign(now[i]!, { state: lamp.first, since: -1 });
        step[i] = -1;
        started[i] = NaN;
      });
    },
    step(time, frontU, hold) {
      lamps.forEach(({ id, steps }, i) => {
        const lamp = now[i]!;
        const at = step[i]!;
        if (at < 0) {
          if (frontU < changeU[i]!) return;
          started[i] = time;
        } else {
          if (at >= steps.length - 1 || time - lamp.since < steps[at]!.seconds - EPS) return;
          if (lamp.state === 'shut' && hold?.(id)) return;
        }
        step[i] = at + 1;
        lamp.state = steps[at + 1]!.state;
        lamp.since = time;
      });
    },
    startedAt: (id) => started[now.findIndex((lamp) => lamp.id === id)] ?? NaN,
  };
}
