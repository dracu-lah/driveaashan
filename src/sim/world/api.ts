/** What the rest of the game sees of a running pass. */
import type { Course, CoursePlace } from '../course.ts';
import type { Path } from '../path.ts';
import type { Town } from '../town/town.ts';
import type { PlacedGround } from '../road/grounds.ts';
import type { Blocking } from '../sight.ts';
import type { DriveInput, Pass, Rule, World } from '../types.ts';

export interface Sim {
  readonly world: World;
  readonly pass: Pass;
  readonly rules: readonly Rule[];
  readonly path: Path;
  /** Where path help would steer, and its part of the wheel: 1 is all of it. Read by the careful driver. */
  readonly help: Readonly<{ alpha: number; lookahead: number; share?: number }>;
  /** Metres to where path help lets go for a taught turn, while path help is on and that is still ahead. */
  helpGoesIn(): number | null;
  /** What hides the road, for a sight line from anywhere. */
  readonly blocking: Blocking;
  /** The practice ground of the pass, built for this vehicle, and how many of its places are reached. */
  readonly ground: PlacedGround | undefined;
  readonly reached: number;
  /** The level's line to be ridden, and the player's place on it. */
  readonly course: Course | undefined;
  readonly onCourse: Readonly<CoursePlace>;
  /** Tracks, lines, lamps and road users of a town pass; empty of them elsewhere. */
  readonly town: Town;
  /** Distance along the path of the player, the bend line, the bend exit and the end. */
  readonly progress: { u: number; lineU: number; exitU: number; endU: number };
  /** One step of `DT`. Does nothing once the phase has left `driving`. */
  step(input: DriveInput): void;
  /** Same variant and seed, from the restart pose. */
  restart(): void;
}

export interface SimOptions {
  /** Keeps the body still. */
  reducedMotion?: boolean;
  /** The instructor stopped everything too recently: meet the danger with the ordinary rules. */
  doubleStopResting?: boolean;
}
