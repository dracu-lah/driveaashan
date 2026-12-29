/**
 * The whole trip is driven in legs. Each finished leg is saved with what the
 * stars need of it, so a later sitting goes on from there. The session is
 * watched from outside: it says its phase and scene, not its results.
 */
import type { PassResult } from '../sim/stars.ts';
import type { Level } from '../sim/types.ts';
import type { Scene, Session, SessionEvent } from './levelSession.ts';
import type { SaveData, SaveStore } from './save.ts';
import { earlier } from './verdict.ts';

/** The level driven in legs, each one a pass of it. */
export const TRIP = '1.6';
/** Every level that saves its legs. Their pass names differ, so they share one list. */
export const TRIPS = [TRIP, 'town.10'];

type Saved = Pick<SaveData, 'trip'>;

/**
 * The saved legs of this level, in the order driven. A leg counts only if the
 * one before it leads there: the next pass in line, or a way on its board.
 */
export function legsOf(data: Saved, level: Level): PassResult[] {
  const boarded = level.passes.some((p) => p.next);
  const legs: PassResult[] = [];
  let ways = level.passes.slice(0, 1).map((p) => p.id);
  for (;;) {
    const leg = data.trip.find((old) => ways.includes(old.pass));
    if (!leg) return legs;
    legs.push(leg);
    const at = level.passes.findIndex((p) => p.id === leg.pass);
    const after = boarded ? Object.values(level.passes[at]!.next ?? {}) : level.passes.slice(at + 1, at + 2).map((p) => p.id);
    ways = after.filter((id) => !legs.some((old) => old.pass === id));
  }
}

/** The legs saved for other levels, to keep when this one starts afresh. */
export function otherLegs(data: Saved, level: Level): PassResult[] {
  return data.trip.filter((leg) => !level.passes.some((p) => p.id === leg.pass));
}

/** Where boards choose: the pass whose board a resumed trip starts at. */
export function boardAt(data: Saved, level: Level): string | undefined {
  return level.passes.some((p) => p.next) ? legsOf(data, level).at(-1)?.pass : undefined;
}

/** The scenes still to drive, and the stars told what came before them. */
export function goOn(data: Saved, scenes: Scene[]): Scene[] {
  const legs = legsOf(data, scenes[0]!.level);
  const boarded = scenes[0]!.level.passes.some((p) => p.next);
  if (!legs.length || (!boarded && legs.length === scenes.length)) return scenes;
  const level = { ...scenes[0]!.level };
  earlier.set(level, legs);
  // Boards pick among all the scenes, so none is left out.
  const skip = boarded ? 0 : legs.length;
  return scenes.slice(skip).map((scene) => ({ ...scene, level }));
}

/** Saves each leg as it ends. The last one is followed by the results, so it is not kept. */
export function keepLegs(session: Session, scenes: Scene[], save: SaveStore): void {
  const boarded = scenes.some((s) => s.level.passes.some((p) => p.next));
  let scene = -1;
  let rewinds = 0;
  let assisted = false;
  let wasRewinding = false;
  // A trip resumed at a board starts done: that leg is saved already.
  let was: Session['phase'] = session.phase;
  const step = session.step;
  session.step = () => {
    step();
    const { phase, sceneIndex, run } = session;
    if (sceneIndex !== scene) {
      scene = sceneIndex;
      rewinds = 0;
      assisted = false;
    }
    const rewinding = phase === 'freeze' || (phase === 'stop' && run.world.phase === 'rewind');
    // A free one, such as the wrong road, costs nothing.
    if (rewinding && !wasRewinding && !run.world.mistakes.at(-1)?.free) rewinds++;
    wasRewinding = rewinding;
    const more = boarded ? !!run.pass.next : sceneIndex < scenes.length - 1;
    if (phase === 'done' && was !== 'done' && more) {
      const leg: PassResult = { pass: run.pass.id, finished: true, rewinds, assisted, habits: [...run.world.habits], parked: run.world.parked };
      save.data.trip = [...save.data.trip.filter((old) => old.pass !== leg.pass), leg];
      save.save();
    }
    was = phase;
  };
  const on = session.on;
  session.on = (event: SessionEvent) => {
    if (event.type === 'rewind' && event.action === 'help') assisted = true;
    on(event);
  };
}
