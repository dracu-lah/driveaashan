/** The parts of the running game, shared by the menus, the drives and the settings. */
import type { CardId } from '../friends/cards.ts';
import type { Level } from '../sim/types.ts';
import { createAudio } from '../audio/index.ts';
import { createInput } from '../input/index.ts';
import type { OpenMirrors } from '../render/player/mirrors.ts';
import { MIRRORS } from '../ui/hud/mirrors.ts';
import { BRAKE_ONLY, CAR_AUTOMATIC, CAR_MANUAL, CLUTCH_DRILL, createUi, isHeavyRide, type Ui, type UiEvent } from '../ui/index.ts';
import type { Screens } from './levelSession.ts';
import type { GameSession } from './session.ts';
import { createI18n } from './i18n.ts';
import { createOffline } from './offline.ts';
import { createFullScreen } from './fullScreen.ts';
import { createConnection } from './online.ts';
import { bikeSetup, rideFrom } from './ride.ts';
import { openSave, saveWhenHidden } from './save.ts';
import { createStage } from './scene/stage.ts';
import { createStopRest } from './stopRest.ts';
import { legsOf } from './trip.ts';

export function createGame() {
  // First, so the browser's install offer is not missed while the levels load.
  const offline = createOffline();
  const connection = createConnection();
  const query = new URLSearchParams(location.search);
  /** `?drill` opens the clutch drills in place of the level. */
  const drilling = query.has('drill');
  /** `?coach`: Sayippu drives and the learner brakes. */
  const coaching = query.has('coach');
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
  const save = openSave();
  saveWhenHidden(save);
  const fullScreen = createFullScreen({ settings: () => save.data.settings, keep: () => void save.save() });
  const i18n = createI18n(save.data.lang ?? 'en');
  document.documentElement.lang = i18n.lang;

  const input = createInput({
    onView: () => game.session.on({ type: 'view' }),
    onPause: () => game.onEvent({ type: game.session.paused ? 'resume' : 'pause' }),
    onDeviceLost: () => game.session.pause(),
    rider: () => (game.ride ?? game.bike)?.rider() ?? null,
    heavy: () => isHeavyRide(game.ride?.vehicle),
    state: () => game.ui.hud.keyState(),
    onConfirm: () => document.querySelector<HTMLElement>('.hud-offer:not([hidden]), .drill-panel .btn.primary')?.click(),
  });
  /** The HUD's controls are fixed when it is built, so another vehicle or gearbox builds it anew. */
  const makeUi = (): Ui => {
    const two = game.ride ?? game.bike;
    const { settings } = save.data;
    return createUi(document.body, {
      i18n,
      fullScreen,
      // The gear coach reads the gearbox too; what the settings screen writes still reaches the save.
      settings: forced ? new Proxy(settings, { get: (of, key) => (key === 'gearbox' ? forced : Reflect.get(of, key)) }) : settings,
      input,
      on: (event) => game.onEvent(event),
      coached: () => save.data.coached,
      controls: coaching ? BRAKE_ONLY : drilling ? CLUTCH_DRILL : two?.controls ?? ((forced ?? settings.gearbox) === 'manual' ? CAR_MANUAL : CAR_AUTOMATIC),
      ride: two?.vehicle,
      beam: () => {
        const world = game.session?.run.world;
        return world?.light === 'night' ? world.player.beam : null;
      },
      splitBrakes: two?.splitBrakes,
    });
  };
  /** A friend's bay is driven with the gearbox its link names, whatever is saved. */
  let forced: 'auto' | 'manual' | undefined;
  /** What a HUD built now would be for. */
  const hudKind = (): string => `${forced} ${save.data.settings.gearbox} ${(game.ride ?? game.bike)?.vehicle} ${(game.ride ?? game.bike)?.gearbox}`;
  let built = '';

  const audio = createAudio({
    onChips: (chips, time) => game.ui.hud.chips.show(chips, time),
    onNoAnswer: () => {},
    volumes: () => {
      const { settings } = save.data;
      return {
        vehicles: settings.sound ? settings.vehicleVolume : 0,
        voice: settings.voice ? settings.voiceVolume : 0,
        funny: settings.funnySounds ? settings.funnyVolume : 0,
      };
    },
  });
  const openMirrors: OpenMirrors = {};
  const stage = createStage(canvas, {
    quality: save.data.settings.lighterGraphics ? 'low' : (save.data.picture?.quality ?? 'medium'),
    ratio: save.data.picture?.ratio,
    mirrors() {
      for (const id of MIRRORS) openMirrors[id] = game.ui.hud.mirrorRect(id);
      return openMirrors;
    },
    driving: () => !game.choosing && !game.ui.open && !game.session.paused,
    title: () => game.choosing,
    watching: () => game.session.phase === 'watching',
    reducedMotion: () => game.ui.reduced,
    held: () => input.held(),
    brightNight: () => save.data.settings.brightNight,
    // `session` is not there yet while its first scene loads.
    ride: () => game.session?.ride && { ...game.session.ride, reducedMotion: game.ui.reduced },
    coach: () => game.ui.coach.view(),
    failed: () => game.onLoadFailed(),
    onContext(lost) {
      if (lost) game.session.pause();
      else game.session.on({ type: 'restart' });
    },
  });
  // The driving controls make way for the mistake card, so the reveal is clear.
  const screens: Screens = {
    get hud() {
      return game.ui.hud;
    },
    showPause: (view) => game.ui.showPause({ ...view, saved: !!game.tripOn && legsOf(save.data, game.tripOn).length > 0 }),
    showRewind(view) {
      game.ui.hud.setVisible(false);
      game.ui.showRewind(view);
    },
    showReplay(view) {
      game.ui.hud.setVisible(false);
      game.ui.showReplay(view);
    },
    showStop(card) {
      game.ui.hud.setVisible(false);
      game.ui.showStop(card);
    },
    showResults(view) {
      game.ui.hud.setVisible(false);
      game.ui.showResults({ ...view, sendBay: game.bayCard !== null && view.stars?.finished.got });
    },
    close() {
      game.ui.coach.reset();
      game.ui.hud.setVisible(true);
      game.ui.close();
    },
  };

  const game = {
    query,
    drilling,
    coaching,
    canvas,
    save,
    offline,
    connection,
    fullScreen,
    i18n,
    input,
    audio,
    stage,
    screens,
    stopRest: createStopRest(),
    /** The two-wheeler of a free ride: `?ride=` or the vehicle list. */
    ride: rideFrom(query, save.data.settings),
    /** Set on a two-wheeler level. */
    bike: null as ReturnType<typeof bikeSetup> | null,
    /** The drive on screen is a trip that saves each leg. */
    tripOn: undefined as Level | undefined,
    /** The title or the route map stands over a waiting scene. */
    choosing: false,
    // Assigned by `main.ts`; the keys and screens only call them once the game is running.
    session: undefined as unknown as GameSession,
    ui: undefined as unknown as Ui,
    onEvent: undefined as unknown as (event: UiEvent) => void,
    onLoadFailed: undefined as unknown as () => void,
    /** True when the HUD on screen is for another vehicle or gearbox. */
    hudStale: (): boolean => built !== hudKind(),
    /** `gearbox` is a friend try's own; without it the saved one. */
    refreshUi(gearbox?: 'auto' | 'manual'): void {
      forced = gearbox;
      if (built === hudKind()) return;
      built = hudKind();
      game.ui?.destroy();
      game.ui = makeUi();
    },
    /** The friend card of the parking level on screen, if it has one. */
    bayCard: null as CardId | null,
    /** Set by `ui/friends`: "Send this bay" on those results. */
    sendBay: undefined as unknown as (card: CardId) => void,
    /** Ends the friend try on screen; null when none is. */
    dropTry: null as null | (() => void),
    /** For the tests, which read the game through `window`. */
    expose(): void {
      if (query.has('test')) Object.assign(window, { session: game.session, stage, connection, input });
    },
  };
  game.refreshUi();
  return game;
}

export type Game = ReturnType<typeof createGame>;
