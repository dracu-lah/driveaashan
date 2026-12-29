/** What the screens over the drive ask for. */
import { PROFILE_KEY } from '../input/gamepadProfile.ts';
import type { UiEvent } from '../ui/index.ts';
import type { Game } from './game.ts';
import type { SessionEvent } from './levelSession.ts';
import type { Player } from './play.ts';

export function createEvents(game: Game, player: Player, settingsClosed: () => boolean) {
  const { save, i18n } = game;

  /** Stars, cards and settings of this game go, and the page starts over with them gone. */
  function erase(): void {
    save.eraseProgress();
    try {
      localStorage.removeItem(PROFILE_KEY);
    } catch {
      // Storage that cannot be reached holds nothing to remove.
    }
    location.reload();
  }

  return (event: UiEvent): void => {
    if (event.type === 'settings') {
      document.documentElement.lang = i18n.lang;
      save.data.lang = i18n.lang;
      save.save();
      game.fullScreen.apply();
    } else if (event.type === 'erase') erase();
    else if (event.type === 'results' && event.action === 'sendBay') game.sendBay(game.bayCard!);
    else if (event.type === 'settingsClosed' && settingsClosed()) return;
    else if (event.type === 'settingsClosed' && game.hudStale()) {
      // A friend's try cannot be set up again under new settings: it ends first.
      if (game.dropTry) game.dropTry();
      else player.again();
    }
    // The session ignores what it has no part in.
    else game.session.on(event as SessionEvent);
  };
}
