/** What a town pass adds to the simulation, as one handle for the world, the rules and the picture. */
import type { Path } from '../path.ts';
import type { Blocking } from '../sight.ts';
import type { Actor } from '../traffic.ts';
import type { Pass, PieceId, Road, World } from '../types.ts';
import type { Paving } from './box.ts';
import { createCrossings, type Crossings, type Learner } from './crossings.ts';
import { createLamps, type Lamps } from './lamps.ts';
import { lightSees, reach } from './light.ts';
import { placeLines, type PlacedLine } from './lines.ts';
import { createTracks, type Tracks } from './tracks.ts';

interface TownParts {
  world: World;
  roads: Record<PieceId, Road>;
  pass: Pass;
  /** The learner's path. */
  path: Path;
  paving: Paving;
  blocking: Blocking;
  /** The road users of this attempt, in `World.actors` order. */
  actors: () => readonly Actor[];
}

export interface Town {
  readonly world: World;
  readonly pass: Pass;
  readonly path: Path;
  readonly paving: Paving;
  readonly blocking: Blocking;
  readonly actors: readonly Actor[];
  readonly tracks: Tracks;
  readonly lines: readonly PlacedLine[];
  readonly lamps: Lamps;
  readonly crossings: Crossings;
  /** Lamps and lines, one step; before the road users are stepped. */
  step(learner: Learner): void;
  reset(): void;
  /** Cuts the farthest `u` in view to what the lights reach. */
  reach(seen: number, eyeU: number): number;
  lightSees(actor: Actor): boolean;
}

export function createTown({ world, roads, pass, path, paving, blocking, actors }: TownParts): Town {
  const tracks = createTracks(roads, pass, path, world, actors);
  const lines = placeLines(path, pass.lines);
  const lamps = createLamps(path, pass.lamps);
  const crossings = createCrossings(path, lines, lamps, tracks.paths, actors);
  const town: Town = {
    world,
    pass,
    path,
    paving,
    blocking,
    get actors() {
      return actors();
    },
    tracks,
    lines,
    lamps,
    crossings,
    step(learner) {
      lamps.step(learner.time, learner.front, crossings.holds);
      crossings.step(learner);
    },
    reset() {
      lamps.reset();
      crossings.reset();
      tracks.reset();
    },
    reach: (seen, eyeU) => reach(town, seen, eyeU),
    lightSees: (actor) => lightSees(town, actor),
  };
  return town;
}
