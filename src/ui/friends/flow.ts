/** What the friend flows share. */
import type { Attempt, Setup } from '../../app/attempt.ts';
import type { Game } from '../../app/game.ts';
import type { PathPoint } from '../../friends/path.ts';
import type { Question } from '../../friends/questions.ts';
import type { QuizOptions } from '../quiz/index.tsx';
import type { CardFacts } from '../../friends/cards.ts';
import type { Score } from '../../friends/score.ts';
import type { SheetView } from './Sheet.tsx';

export interface Flow {
  game: Game;
  show(view: SheetView): void;
  change(view: SheetView): void;
  /** The player's own gearbox. */
  gearbox(): Setup['gearbox'];
  /** The "With friends" panel. */
  panel(): void;
  /** Null when the player left the try, 'dropped' when a new link has taken the screen. */
  /** With `follow`, their way is shown on the ground while driving. */
  drive(setup: Setup, follow?: PathPoint[]): Promise<Attempt | null | 'dropped'>;
  facts(setup: Omit<Setup, 'gearbox'>): Promise<CardFacts>;
  score(tried: Attempt, facts: CardFacts): Score;
  /** Run when the friend screens close. */
  cleanup(run: () => void): void;
  /** Called before a wait. The answer is false once anything else has taken the screen. */
  claim(): () => boolean;
  questions(): Promise<Question[]>;
  /** Leaves these screens for the road questions. */
  quiz(byLink: Pick<QuizOptions, 'friend' | 'send'>): void;
}
