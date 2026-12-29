/**
 * "With friends": the panel, and the way in
 * from a link or from a contest broken off by a reload.
 */
import { attempt, type Running } from '../../app/attempt.ts';
import { levels, need, needMap } from '../../app/content.ts';
import { showGuides } from '../../app/followPath.ts';
import type { Game } from '../../app/game.ts';
import { loading } from '../../app/loading.ts';
import { keptContest } from '../../app/turns.ts';
import { CARDS, cardFacts } from '../../friends/cards.ts';
import { score } from '../../friends/score.ts';
import { VEHICLES } from '../../sim/vehicle/index.ts';
import type { QuizOptions } from '../quiz/index.tsx';
import { chooseLanguage } from '../start/index.tsx';
import type { Flow } from './flow.ts';
import { linkFlow } from './linkFlow.ts';
import { openSheet, type OpenSheet } from './open.tsx';
import type { SheetView } from './Sheet.tsx';
import { showStopHere } from './StopHere.tsx';
import { turnsFlow } from './turnsFlow.ts';
import { t } from './words.ts';

/** The link being looked at, for a reload. */
const LINK = 'driveaashan-friend-link';
const IS_LINK = /^#f\d/;

export interface Menus {
  map(): Promise<void>;
  quiz(back: () => void, byLink?: Pick<QuizOptions, 'friend' | 'send'>): Promise<void>;
}

export function createFriends(game: Game, menus: Menus) {
  const { i18n } = game;
  let sheet: OpenSheet | null = null;
  let running: Running | null = null;
  /** Grows when a link takes the screen, so an older try says nothing. */
  let taken = 0;
  /** Grows with every screen, so that an answer that comes late is dropped. */
  let screen = 0;
  const cleanups: (() => void)[] = [];

  const parent = (): HTMLElement => game.ui.hud.element.parentElement!;

  function close(): void {
    screen++;
    sheet?.close();
    sheet = null;
    for (const run of cleanups.splice(0)) run();
  }

  function show(view: SheetView): void {
    screen++;
    game.choosing = true;
    game.ui.hud.setVisible(false);
    if (sheet) sheet.show(view);
    else sheet = openSheet(parent(), view, () => t(i18n, 'back'));
  }

  /** A level's files, with "try again" when they do not come. Never settles if the player goes back instead. */
  async function fetched(level: string): Promise<void> {
    if (!(await loading(() => need(level), (key) => i18n.t(key), () => void panel()))) await new Promise(() => {});
  }

  const flow: Flow = {
    game,
    show,
    change: (view) => sheet?.change(view),
    panel: () => void panel(),
    gearbox: () => (game.save.data.settings.gearbox === 'manual' ? 'manual' : 'auto'),
    async drive(setup, follow) {
      const mine = taken;
      // Before the wait, while the tap still counts for the sound.
      void game.audio.unlock();
      await fetched(CARDS[setup.card].level);
      if (mine !== taken) return 'dropped';
      // The HUD may be built anew, and the dialog would go with it.
      close();
      const run = await attempt(game, setup, () => mine === taken);
      if (!run) return 'dropped';
      running = run;
      const { bay } = await flow.facts(setup);
      if (mine !== taken) return 'dropped';
      const unguide = showGuides(game, bay, follow, VEHICLES[setup.vehicle]);
      const words = { stop: t(i18n, 'stop_here'), sure: t(i18n, 'stop_sure'), notIn: t(i18n, 'not_in') };
      const stop = showStopHere(parent(), words, run.notIn, run.stop);
      const tried = await run.done;
      stop();
      unguide();
      running = null;
      return mine === taken ? tried : 'dropped';
    },
    async facts({ card, seed, vehicle }) {
      const { level } = CARDS[card];
      await fetched(level);
      const loaded = levels.get(level)!;
      return cardFacts(card, loaded.level, loaded.roads, vehicle, seed);
    },
    score: (tried, facts) => score(tried.way, facts.aim, tried.finished),
    cleanup: (run) => void cleanups.push(run),
    claim() {
      const mine = ++screen;
      return () => mine === screen;
    },
    questions: async () => (await import('../../app/quizData.ts')).quizPool(),
    quiz(byLink) {
      close();
      void menus.quiz(panel, byLink);
    },
  };

  const links = linkFlow(flow);
  const turns = turnsFlow(flow);
  game.sendBay = links.sendBay;

  async function panel(): Promise<void> {
    sessionStorage.removeItem(LINK);
    // No approved question, no row.
    let questions = false;
    const back = (): void => {
      close();
      void menus.map();
    };
    if (!(await loading(async () => ({ friends: questions } = await needMap()), (key) => i18n.t(key), back))) return;
    const contest = keptContest(sessionStorage);
    const pick = (key: string, onPress: () => void) => ({ label: t(i18n, key), note: t(i18n, `${key}_note`), onPress });
    show({
      title: t(i18n, 'menu'),
      picks: [
        // A contest a link or a reload broke off.
        ...(contest ? [{ label: t(i18n, 'resume'), onPress: () => turns.resume(contest) }] : []),
        pick('turns', () => turns.who()),
        ...(questions
          ? [
              {
                label: i18n.t('friends.title'),
                note: t(i18n, 'quiz_note'),
                onPress: () => flow.quiz({ send: links.sendQuiz }),
              },
            ]
          : []),
        pick('send', links.cards),
        ...(links.kept() ? [{ label: t(i18n, 'kept'), onPress: links.results }] : []),
        { label: t(i18n, 'paste'), onPress: links.paste },
      ],
      actions: [],
      back,
    });
  }


  /** Takes a link out of the address bar; null when there is none. */
  function fromAddress(): string | null {
    const { hash, pathname, search } = location;
    if (!IS_LINK.test(hash)) return null;
    history.replaceState(history.state, '', pathname + search);
    // A very long one is not worth keeping; it is refused when read.
    const fragment = hash.slice(0, 2000);
    sessionStorage.setItem(LINK, fragment);
    return fragment;
  }

  /** The dialog that stands over a drive while the player decides. */
  let asking: OpenSheet | null = null;

  /** A link during a drive is not opened over it unasked. */
  function arrive(fragment: string): void {
    asking?.close();
    asking = null;
    const { phase } = game.session;
    if (game.choosing || phase === 'ready' || phase === 'results') return takeLink(fragment);
    game.choosing = true;
    game.input.release();
    game.audio.setPaused(true);
    const answer = (): void => {
      asking!.close();
      asking = null;
    };
    const carryOn = (): void => {
      answer();
      sessionStorage.removeItem(LINK);
      game.choosing = false;
      if (!game.session.paused) game.audio.setPaused(false);
    };
    asking = openSheet(
      parent(),
      {
        title: t(i18n, 'ask_title'),
        lines: [t(i18n, 'ask_line')],
        actions: [
          {
            label: t(i18n, 'open'),
            onPress() {
              answer();
              takeLink(fragment);
            },
          },
          { label: t(i18n, 'carry_on'), primary: true, onPress: carryOn },
        ],
        back: carryOn,
      },
      () => t(i18n, 'back'),
    );
  }

  function takeLink(fragment: string): void {
    taken++;
    running?.leave();
    game.choosing = true;
    game.ui.close();
    close();
    if (game.save.data.lang !== null || !links.good(fragment)) return void links.receive(fragment);
    // A new player chooses a language first and goes straight on to the bay.
    game.ui.hud.setVisible(false);
    chooseLanguage(parent(), {
      i18n,
      offline: game.offline,
      settings: () => game.ui.showSettings(),
      current: null,
      pick(lang) {
        game.audio.unlock();
        i18n.lang = lang;
        document.documentElement.lang = lang;
        game.ui.hud.element.parentElement!.lang = lang;
        game.save.data.lang = lang;
        game.save.save();
        void links.receive(fragment);
      },
    });
  }

  window.addEventListener('hashchange', () => {
    const fragment = fromAddress();
    if (fragment) arrive(fragment);
  });

  return {
    open: () => void panel(),
    /** True when a link or a broken-off contest has the screen instead of the title. */
    boot(): boolean {
      const link = fromAddress() ?? sessionStorage.getItem(LINK);
      if (link) {
        takeLink(link);
        return true;
      }
      const contest = game.save.data.lang && keptContest(sessionStorage);
      if (!contest) return false;
      turns.resume(contest);
      return true;
    },
  };
}
