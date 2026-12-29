/** Holds a new drive while a phone that should be sideways is upright. */
import type { FullScreen } from './fullScreen.ts';

/** Puts the card up; `gone` is called once it is away. */
type ShowTurnCard = (gone: () => void) => void;

export function createTurnGate(screen: Pick<FullScreen, 'wrongWay' | 'settling'>, show: ShowTurnCard) {
  /** The drive already looked at. */
  let seen: object | null = null;
  let up = false;
  return {
    /** A menu is over the road: whatever is driven next is a new start. */
    menu(): void {
      seen = null;
    },
    /** True while `drive` has to wait. */
    holds(drive: object): boolean {
      if (up) return true;
      if (drive === seen) return false;
      if (screen.wrongWay) {
        if (screen.settling) return true;
        up = true;
        show(() => (up = false));
      }
      seen = drive;
      return up;
    },
  };
}
