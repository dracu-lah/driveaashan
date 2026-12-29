/** What the drive knows and the gear coach cannot see for itself. */
import type { CoachFrame } from '../ui/index.ts';
import type { GameSession } from './session.ts';

/** A moving road user this close keeps the panel away, and so does a bend line this far ahead. */
const WITHIN = 60;

export function coachFrame(session: GameSession): CoachFrame {
  const { world, progress, pass } = session.run;
  const { player } = world;
  const toBend = progress.lineU - progress.u;
  return {
    player,
    ride: session.ride,
    control: world.vehicle.gearControl,
    gearbox: world.config.gearbox,
    near: world.actors.some((a) => a.visible && a.speed !== 0 && Math.hypot(a.x - player.x, a.z - player.z) < WITHIN),
    unprompted: !pass.prompted,
    ahead: toBend > 0 && toBend < WITHIN,
    rewind: session.phase === 'freeze' || session.phase === 'card',
    // The first drive is the warm-up.
    intro: world.level.id === 'warmup',
  };
}
