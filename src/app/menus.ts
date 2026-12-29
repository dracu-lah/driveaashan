/** The title, the route map and what opens from it. */
import type { MapStop } from '../ui/map/index.tsx';
import type { QuizOptions } from '../ui/quiz/index.tsx';
import { askVehicle } from '../ui/start/askVehicle.tsx';
import { chooseLanguage, showHome } from '../ui/start/index.tsx';
import { BUSY, levels, needMap } from './content.ts';
import { loading } from './loading.ts';
import { askFree, FREE_LEVELS, type FreeSetup } from './free.ts';
import type { Game } from './game.ts';
import type { DriveOptions, Player } from './play.ts';
import { CHAPTER, LARGER_AFTER, largerOpen, neededFor, nextStop, PARKING, partsShown, routeOf, TOWN, townRoute } from './progress.ts';
import { legsOf, TRIPS } from './trip.ts';
import { habitKey } from './nextTime.ts';

export function createMenus(game: Game, player: () => Player) {
  const { query, save, i18n, offline, audio } = game;
  /** Takes the title or map back once settings, opened from it, are closed. */
  let afterSettings: (() => void) | null = null;
  /** The map shows the town page. */
  let town = false;

  const parent = (): HTMLElement => game.ui.hud.element.parentElement!;

  function cover(): void {
    game.choosing = true;
    game.ui.hud.setVisible(false);
  }

  function settingsFrom(back: () => void): void {
    afterSettings = back;
    game.ui.showSettings();
  }

  /** `toMap`: the address named no level there is. */
  function start(toMap = false): void {
    const firstVisit = save.data.lang === null;
    const title = {
      i18n,
      fullScreen: game.fullScreen,
      offline,
      settings: () => settingsFrom(start),
      note: save.status === 'newer' || save.status === 'stuck' ? 'save.newer' : save.canSave ? undefined : 'save.blocked',
    };
    cover();
    if (toMap && !firstVisit) return void map();
    // A first visit and a link to one drive go straight into driving.
    if (!firstVisit && !game.ride && !query.has('busy') && !query.has('level') && query.get('screen') !== 'quiz') {
      showHome(parent(), {
        ...title,
        resume() {
          audio.unlock();
          audio.comingBack(game.session.run.world);
          const { vehicle } = save.data.settings;
          const next = nextStop(save.data, routeOf(vehicle)) ?? nextStop(save.data, townRoute(vehicle));
          town = TOWN.includes(next ?? '');
          if (next) void player().drive(next, { back: () => start() });
          else void map();
        },
        map,
        free() {
          audio.unlock();
          game.fullScreen.playing();
          // A bus or a lorry has no town: its free drive is the ride on the practice road.
          const { vehicle } = save.data.settings;
          if (vehicle !== 'bus' && vehicle !== 'lorry') return void roam(start);
          freeRide(true);
          void player().drive(CHAPTER[0]!, { back: () => start() });
        },
        friends() {
          audio.unlock();
          game.fullScreen.playing();
          together();
        },
        park() {
          audio.unlock();
          void player().drive(nextStop(save.data, PARKING) ?? PARKING[0]!, { back: () => start() });
        },
      });
      return;
    }
    chooseLanguage(parent(), {
      ...title,
      current: save.data.lang,
      pick(lang) {
        audio.unlock();
        game.fullScreen.playing();
        if (!firstVisit) audio.comingBack(game.session.run.world);
        i18n.lang = lang;
        document.documentElement.lang = lang;
        // The overlay has a `lang` of its own, which the styles of a language read.
        parent().lang = lang;
        save.data.lang = lang;
        save.save();
        if (query.get('screen') === 'quiz') return void quiz();
        if (!firstVisit || game.ride || query.has('busy')) return drive();
        askVehicle(parent(), i18n, (answer) => {
          save.data.settings.vehicle = answer.vehicle;
          save.data.settings.gearbox = answer.gearbox;
          save.save();
          if (toMap) return void map();
          const first = routeOf(answer.vehicle)[0]!;
          // Each vehicle has a first lesson of its own; the car's is the one waiting.
          if (first !== CHAPTER[0]) return void player().drive(first, { back: map });
          if (game.hudStale()) player().again();
          drive();
        });
      },
    });
    /** On with the scene that is waiting. */
    function drive(): void {
      game.ui.hud.setVisible(true);
      game.ui.hud.refresh();
      game.choosing = false;
      // Puts the scene's first hint and numbers on the fresh HUD.
      game.session.refresh?.();
    }
  }

  /** The road questions, from "Train with friends" or `?screen=quiz`. */
  async function quiz(back: () => void = start, byLink: Pick<QuizOptions, 'friend' | 'send'> = {}): Promise<void> {
    cover();
    const { openQuiz } = await import('../ui/quiz/index.tsx');
    openQuiz(parent(), {
      i18n,
      cheer(right) {
        // Coming straight here, no language tap has unlocked the sound.
        void audio.unlock();
        for (let i = 0; i < right; i++) audio.player.play('star', i * 0.25);
      },
      close: back,
      ...byLink,
    });
  }

  const stars = (id: string): number => save.data.stars[id] ?? 0;

  function mapStops(route: string[]): MapStop[] {
    const next = nextStop(save.data, route);
    return route.map((id, at) => {
      const { level } = levels.get(id)!;
      const needed = neededFor(save.data, id);
      const skill = level.title.replace(/title$/, 'skill');
      return {
        n: at + 1,
        id,
        title: level.title,
        errand: level.errand,
        skill: i18n.line(skill) ? skill : undefined,
        stars: stars(id),
        needs: needed === undefined ? undefined : (route.includes(needed) ? route : routeOf(save.data.settings.vehicle)).indexOf(needed) + 1,
        village: needed !== undefined && !route.includes(needed),
        next: id === next,
        comeBack: !stars(id) && save.data.comeBack.includes(id),
        resumes: TRIPS.includes(id) && legsOf(save.data, level).length > 0,
        // One chapter note for the whole route, not one on every card.
        chapter: id === CHAPTER[0],
        habit: level.stars.careful[0] && habitKey(level.stars.careful[0]),
      };
    });
  }

  /** The drills and Sayippu's drives have pages of their own. */
  function leaveFor(page: 'drill' | 'coach'): void {
    game.fullScreen.playing();
    location.search = page;
  }

  /** `?ride=` is how a free ride on a two-wheeler is asked for. */
  function freeRide(on: boolean, loaded = false): void {
    if (loaded) query.set('load', 'full');
    else query.delete('load');
    if (on) query.set('ride', save.data.settings.vehicle);
    else query.delete('ride');
  }

  /** The free drive: the car picks its road, the small vehicles go to the town. */
  async function roam(left: () => void = map): Promise<void> {
    const { showFreeDrive } = await import('../ui/free/index.tsx');
    showFreeDrive(parent(), i18n, save.data.settings.vehicle === 'car' ? ['village', 'town'] : ['town'], (setup: FreeSetup) => {
      freeRide(false);
      askFree(query, setup);
      void player().drive(FREE_LEVELS[setup.road], { back: () => left() });
    }, () => left());
  }

  async function map(): Promise<void> {
    cover();
    // Whatever is driven next from here is not the free drive that was left.
    askFree(query, null);
    let needed: Awaited<ReturnType<typeof needMap>>;
    if (!(await loading(async () => (needed = await needMap()), (key) => i18n.t(key), () => start()))) return;
    const { showRouteMap } = needed!;
    const parts = partsShown(save.data);
    const { settings } = save.data;
    const larger = largerOpen(save.data);
    const inTown = townRoute(settings.vehicle);
    const onTown = town && inTown.length > 0;
    const close = showRouteMap(parent(), {
      i18n,
      fullScreen: game.fullScreen,
      stops: mapStops(onTown ? inTown : routeOf(settings.vehicle)),
      page: inTown.length
        ? {
            town: onTown,
            turn() {
              close();
              town = !onTown;
              void map();
            },
          }
        : undefined,
      vehicles: {
        chosen: settings.vehicle !== 'car' ? settings.vehicle : settings.largerCar && larger ? 'larger' : 'small',
        largerAfter: larger ? null : CHAPTER.indexOf(LARGER_AFTER) + 1,
      },
      parts: {
        basic: parts.basic ? { drills: () => leaveFor('drill') } : undefined,
        sayippu: parts.basic ? () => leaveFor('coach') : undefined,
        busy: parts.busy ? () => go(BUSY) : undefined,
        busyByCar: settings.vehicle !== 'car' && !levels.get(BUSY)!.level.vehicles?.includes(settings.vehicle),
        parking: { levels: PARKING.map((id) => ({ id, title: levels.get(id)!.level.title, stars: stars(id) })), pick: (id) => go(id) },
        spot: async () => {
          game.fullScreen.playing();
          close();
          const { openSpot } = await import('./spot/session.ts');
          await openSpot(game, parent(), map);
        },
        friends: () => {
          game.fullScreen.playing();
          close();
          together();
        },
      },
      drive: (id, options) => go(id, options),
      openAll() {
        close();
        save.data.opened = true;
        save.save();
        void map();
      },
      vehicle(choice) {
        close();
        if (choice === 'roam') return void roam();
        if (choice === 'free' || choice === 'freeLoaded') {
          freeRide(true, choice === 'freeLoaded');
          // The free ride has no level of its own.
          void player().drive(CHAPTER[0]!, { back: map });
          return;
        }
        settings.vehicle = choice === 'small' || choice === 'larger' ? 'car' : choice;
        if (settings.vehicle === 'car') settings.largerCar = choice === 'larger';
        save.save();
        void map();
      },
      settings() {
        close();
        settingsFrom(map);
      },
      back() {
        close();
        start();
      },
    });
    function go(id: string, options?: DriveOptions): void {
      close();
      freeRide(false);
      void player().drive(id, { ...options, back: map });
    }
  }

  /** What "Train with friends" opens: set by `ui/friends`. */
  let together = (): void => void quiz(map);

  return {
    start,
    map,
    quiz,
    onTogether(open: () => void): void {
      together = open;
    },
    /** True when the closed settings were opened from the title or the map, which is now back. */
    settingsClosed(): boolean {
      const back = afterSettings;
      afterSettings = null;
      back?.();
      return back !== null;
    },
  };
}
