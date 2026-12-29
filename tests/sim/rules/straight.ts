/** A small made-up level on a straight road, for running the whole simulation. */
import type { ActorSpec, Beat, DriveInput, Hump, Level, Pass, Road, Rule, SceneConfig, SimEvent } from '../../../src/sim/types.ts';
import { createSim, DT, type Sim, type SimOptions } from '../../../src/sim/world.ts';
import { config, input } from '../../drive/scene.ts';

/** Northward, so station `s` is at `z = -s`. */
function straightRoad(length: number, width: number, humps?: Hump[]): Road {
  const count = length + 1;
  const all = (value: number): number[] => Array<number>(count).fill(value);
  return {
    schema: 1, id: 'S', step: 1, length, x: all(0), z: Array.from({ length: count }, (_, i) => -i), y: all(0),
    heading: all(0), curvature: all(0), left: all(width / 2), right: all(width / 2),
    stations: { original: [0, length], smoothed: [0, length] }, crossfall: 0, humps,
  };
}

export interface Scene {
  width?: number;
  humps?: Hump[];
  actors?: ActorSpec[];
  rules?: Rule[];
  beats?: Beat[];
  /** Start speed, km/h, station and lane position. */
  kmh?: number;
  s?: number;
  t?: number;
  level?: Partial<Level>;
  pass?: Partial<Pass>;
}

export function scene(part: Scene = {}, drive: Partial<SceneConfig> = {}, options: SimOptions = {}): Sim {
  const { width = 5.5, actors = [], rules = [], beats = [], kmh = 0, s = 20, t = -1.2 } = part;
  const start = { piece: 'S', s, t, kmh };
  const level: Level = {
    schema: 1, id: 'test', title: 'x', errand: 'x', cargo: 'x', roads: ['S'], profile: {}, blockers: [], props: [],
    defaults: {
      vehicle: 'small', otherSpeedKmh: 15, otherDelay: 1, otherBrake: 3.5,
      vSafe: { delay: 1.5, brake: 3.5, share: 0.5, gap: 2 },
    },
    passes: [{
      id: 'A', prompted: false, path: [{ piece: 'S' }], start, restart: start, camera: [], beats,
      variants: [{ id: 'v', weight: 1, actors }], end: { piece: 'S', s: 290 }, ...part.pass,
    }],
    rules,
    stars: { safe: { passes: ['A'], rewinds: 0 }, careful: [] },
    ...part.level,
  };
  return createSim(config({ pass: 'A', variant: 'v', pathHelp: 'off', ...drive }), level, { S: straightRoad(300, width, part.humps) }, options);
}

/** Steps for `seconds` with one input, collecting every event. */
export function run(sim: Sim, seconds: number, drive: Partial<DriveInput> | ((sim: Sim) => Partial<DriveInput>) = {}): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT) && sim.world.phase === 'driving'; i++) {
    sim.step(input(typeof drive === 'function' ? drive(sim) : drive));
    events.push(...sim.world.events);
  }
  return events;
}
