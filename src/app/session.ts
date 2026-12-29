/**
 * What the loop, the keys and the picture need of whatever is being played: a
 * level (`levelSession.ts`), a clutch drill (`drill/`) or Sayippu's drive
 * (`coach/`).
 */
import type { Sim } from '../sim/world.ts';
import type { Limbs, SessionEvent, SessionPhase } from './level/types.ts';

export interface GameSession {
  step(): void;
  draw(alpha: number, dt: number): void;
  on(event: SessionEvent): void;
  pause(): void;
  /** Puts the numbers on a fresh HUD. The drills draw theirs as they start. */
  refresh?(): void;
  readonly paused: boolean;
  readonly run: Sim;
  /** Levels only. */
  readonly phase?: SessionPhase;
  readonly ride?: Limbs;
}
