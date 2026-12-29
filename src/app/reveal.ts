/** The reveal after a careful pass round a bend: what was hidden, and the last moment it still was. */
import { createSightState } from '../sim/sight.ts';
import type { SightState, TextKey } from '../sim/types.ts';
import type { Sim } from '../sim/world.ts';
import { copy, snapshot } from './snapshot.ts';

/** How far past the bend the car is eased to a stop for the reveal. */
const PAST_BEND = 12;
/** With nobody hidden, the reveal shows what could be seen this far before the bend. */
const EMPTY_BEFORE = 8;
/** A road user further than this when last hidden is not shown. */
const NEAR = 80;
/** Levels on a road where two cannot pass, so "you had room" would be untrue. */
const NARROW = new Set(['1.3', '1.3-practice']);

/** What could be seen when the hidden thing was about to come out. */
export interface Moment {
  sight: SightState;
  u: number;
}

export function createReveal() {
  const moment = { sight: createSightState(), u: 0, shot: snapshot() };
  let kept = false;
  let out = false;
  /** A road user that was always in view was never hidden. */
  let unseen = false;
  /** Backing for a road user is the answer to having had no room. */
  let backed = false;

  return {
    moment,
    reset(): void {
      kept = out = unseen = backed = false;
    },
    /** Call each step. Only a pass with a bend has something to hide. */
    keep(run: Sim): void {
      const { world, progress, pass } = run;
      if (world.player.selector === 'R') backed = true;
      // A pass that ends in a bay ends far from its bend, so it shows nothing afterwards.
      if (out || !pass.bend || pass.parkIn) return;
      const actor = world.actors[0];
      const shown = actor ? actor.visible : progress.lineU - progress.u < EMPTY_BEFORE;
      if (actor && !actor.visible) unseen = true;
      if (shown && kept) {
        out = true;
        return;
      }
      kept = true;
      moment.u = progress.u;
      moment.sight.cells.set(world.sight.cells);
      moment.sight.from = world.sight.from;
      moment.sight.distance = world.sight.distance;
      copy(moment.shot, world.player, world.actors);
    },
    /** Past the bend with every road user behind. A pass that ends in a bay is driven to it. */
    bendIsOver(run: Sim): boolean {
      const { world, progress, pass } = run;
      const { player } = world;
      return !!pass.bend && !pass.parkIn && progress.u > progress.exitU + PAST_BEND && world.actors.every((actor) =>
        (actor.x - player.x) * Math.sin(player.heading) - (actor.z - player.z) * Math.cos(player.heading) < 0);
    },
    /** The line to say, or nothing where nothing was hidden. */
    line(run: Sim): TextKey | null {
      if (!run.pass.bend || !kept) return null;
      const actor = run.world.actors[0];
      // "The road was empty" means something only where another take of this pass has someone on it.
      if (!actor) return run.pass.variants.some((variant) => variant.actors.length > 0) ? 'reveal.nobody' : null;
      // Far off, it was not what the bend hid from this driver.
      const { player } = moment.shot;
      const hidden = moment.shot.actors[0]!;
      if (!unseen || Math.hypot(hidden.x - player.x, hidden.z - player.z) >= NEAR) return null;
      return backed || NARROW.has(run.world.level.id) ? 'reveal.narrow' : `reveal.${actor.type}`;
    },
  };
}
