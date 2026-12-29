/** Setting up a drive. */
import { cardOf } from '../friends/cards.ts';
import { createRecorder } from '../sim/recorder.ts';
import { createBusyDrive } from './busy.ts';
import { createCompany } from './company.ts';
import { createYard, type Yard } from './parking.ts';
import { showBoard } from '../ui/map/board.tsx';
import { showParking } from '../ui/parking/index.tsx';
import { isParking } from './loader.ts';
import { BUSY, levels, need, WARMUP } from './content.ts';
import { freeFrom, freeLevel } from './free.ts';
import type { Game } from './game.ts';
import { bendScenes, createSession, type Session, type SessionEvent } from './levelSession.ts';
import { chapterOf } from './loader.ts';
import { loading } from './loading.ts';
import { largerOpen, nextAfter } from './progress.ts';
import { bikeSetup, rideFrom, rideScene } from './ride.ts';
import { askToKeep, keepBestStars } from './save.ts';
import { boardAt, goOn, keepLegs, otherLegs, TRIPS } from './trip.ts';

export function createPlayer(game: Game, map: () => void) {
  const { query, save, input, stage, audio, screens, stopRest } = game;
  /** Busy drives since the page opened: two things at once come from the third. */
  let busyDrives = 0;
  let playing = '';
  let yard: Yard | undefined;
  /** The level session on screen, which is also `game.session`. */
  let current: Session;
  /** Two soft taps: the helper's "vaa vaa". */
  const call = (): void => {
    audio.player.play('tap');
    audio.player.play('tap', 0.2);
  };
  const leave = (): void => {
    yard?.close();
    map();
  };
  const company = createCompany({ chosen: () => save.data.settings.company, strength: () => save.data.settings.scolding });

  /** The scooter or motorcycle of the two-wheeler levels. `?bike=` picks one for a test. */
  const bikeChosen = () => {
    const asked = query.get('bike') ?? save.data.settings.vehicle;
    return asked === 'motorcycle' ? 'motorcycle' : 'scooter';
  };

  /** Fetches what `play` will need. A free ride is on the first drive's road, whatever the level. */
  const load = (id: string): Promise<void> => need(rideFrom(query, save.data.settings) ? WARMUP : id);

  /** Level 1.1 of an automatic ends with the offer of the gear coach, once. */
  function offerGear(id: string, go: () => void): void {
    const { settings } = save.data;
    if (id !== '1.1' || settings.gearCoach !== 'unset' || settings.gearbox !== 'auto') return go();
    game.ui.showGearOffer((choice) => {
      if (choice !== 'show') {
        settings.gearCoach = 'off';
        save.save();
      }
      if (choice === 'clutch') {
        game.fullScreen.playing();
        location.search = 'drill';
      } else go();
    });
  }

  /** "Come back later" leaves its mark, and a resumed trip is practised again from its first leg. */
  function follow(session: Session, id: string, resumed: boolean): void {
    const on = session.on;
    session.on = (event: SessionEvent) => {
      if (event.type === 'rewind' && event.action === 'later' && session.phase === 'card' && !save.data.comeBack.includes(id)) {
        save.data.comeBack.push(id);
        save.save();
      }
      if (resumed && session.phase === 'results' && event.type === 'results' && event.action !== 'next' && event.action !== 'map') {
        play(id);
        current.refresh();
      } else if (session.phase === 'results' && event.type === 'results' && event.action === 'map') offerGear(id, () => on(event));
      else on(event);
    };
  }

  /** Sets up the level's scenes, with the HUD of the player's vehicle and gearbox. */
  function play(id: string, { lastPartOnly = false, fromStart = false }: DriveOptions = {}): void {
    if (fromStart && TRIPS.includes(id)) {
      save.data.trip = otherLegs(save.data, levels.get(id)!.level);
      save.save();
    }
    game.ride = rideFrom(query, save.data.settings);
    const free = freeFrom(query);
    const chapter = chapterOf(id);
    // The busy road and the town are by the vehicle chosen, where the level has that one; else by car.
    const mine = save.data.settings.vehicle;
    const ownRide = (id === BUSY || chapter === 'town' || free) && mine !== 'car' && levels.get(id)!.level.vehicles?.includes(mine) ? mine : null;
    const ridden = chapter === '2w' ? bikeChosen() : chapter === 'auto' || chapter === 'bus' || chapter === 'lorry' ? chapter : ownRide;
    game.bike = !game.ride && ridden ? bikeSetup(ridden, query, save.data.settings) : null;
    game.refreshUi();
    playing = id;
    const { bike, ui } = game;
    const large = save.data.settings.largerCar && largerOpen(save.data);
    // A free drive is a ride too: no reveal, stars or cards, and no end.
    const ride = game.ride ?? (free ? {
      vehicle: bike?.vehicle ?? (large ? 'larger' as const : 'small' as const),
      gearbox: bike?.gearbox ?? save.data.settings.gearbox,
      free: true,
    } : undefined);
    ui.hud.setVisible(true);
    ui.hud.refresh();
    audio.setPaused(false);
    // `?busy&seed=4` gives the same drive again; `&scene=cow` looks at one scene.
    const busy = id === BUSY ? createBusyDrive(levels.get(BUSY)!, Number(query.get('seed') ?? Math.floor(Math.random() * 1e6)), ++busyDrives, query.get('scene') ?? undefined, stopRest) : null;
    const { scenes, roads } = game.ride
      ? { scenes: rideScene(levels.get(WARMUP)!.level, query.get('load') ?? undefined), roads: levels.get(WARMUP)!.roads }
      : free ? { scenes: bendScenes(undefined, freeLevel(levels.get(id)!.level, free)), roads: levels.get(id)!.roads }
      : busy ?? levels.get(id)!;
    const trip = TRIPS.includes(id) && !lastPartOnly && !ride;
    // The last part is the one driven without help.
    // Whoever did bus.1 knows the air: lorry.2 is then its short part alone.
    const short = id === 'lorry.2' && (save.data.stars['bus.1'] ?? 0) > 0;
    // A warm-up once passed is not asked for again, though the level is not finished yet.
    const warmed = !ride && save.data.finishedScenes[id]?.includes(WARMUP);
    const own = warmed ? scenes.filter((scene) => scene.level.id !== WARMUP) : scenes;
    const driven = lastPartOnly || short ? scenes.slice(-1) : trip ? goOn(save.data, scenes) : own;
    const resume = trip ? boardAt(save.data, scenes[0]!.level) : undefined;
    game.tripOn = trip ? scenes[0]!.level : undefined;
    game.bayCard = cardOf(id);
    yard?.close();
    yard = isParking(id) ? createYard((walk) => showParking(ui.hud.element.parentElement!, game.i18n, walk), call) : undefined;
    const session = (current = createSession({
      scenes: driven,
      roads, resume, input, stage, screens, sound: audio, recorder: createRecorder(),
      vehicle: (chapter === 'lorry' && bike ? undefined : bike?.vehicle) ?? (large ? 'larger' : undefined),
      gearbox: () => bike?.gearbox ?? save.data.settings.gearbox,
      pathHelp: () => save.data.settings.pathHelp,
      scolding: () => save.data.settings.scolding,
      still: () => game.ui.reduced,
      company,
      cards: { store: () => save.data, changed: (act) => save.cardChanged(act), keep: () => void save.save() },
      coach: busy?.coach,
      // `?variant=4` fixes the draw, to look at one case.
      draw: (count) => (query.has('variant') ? Math.min(count - 1, Number(query.get('variant'))) : Math.floor(Math.random() * count)),
      ride,
      yard,
      board: (levelId, ways, chosen, signalled, pick) => showBoard(ui.hud.element.parentElement!, game.i18n, { levelId, ways, chosen, signalled, pick }),
      onMap: leave,
      // Read once this level has its stars.
      get nextName() {
        const next = nextAfter(save.data, id);
        return next && levels.get(next)?.level.title;
      },
      onNext() {
        const next = nextAfter(save.data, id);
        // Each group ends at the map.
        offerGear(id, () => (next ? void drive(next, { back: map }) : map()));
      },
      onWarmup() {
        save.data.finishedScenes[id] = [...new Set([...(save.data.finishedScenes[id] ?? []), WARMUP])];
        save.save();
      },
      onStars(level, stars) {
        const first = !Object.values(save.data.stars).some(Boolean);
        keepBestStars(save.data, level, stars);
        if (trip) save.data.trip = otherLegs(save.data, scenes[0]!.level);
        save.data.picture = stage.settled;
        save.save();
        // Or the browser may clear the stars when the phone runs short of room.
        if (first && stars > 0) void askToKeep();
      },
    }));
    game.session = session;
    if (trip) keepLegs(session, scenes, save);
    follow(session, id, !!resume || (driven.length < own.length && !lastPartOnly));
    game.expose();
  }

  /**
   * Takes the screen over the scene away and starts to drive, from a tap. While
   * the level loads nothing else can be tapped; `back` is where a failed load leads.
   */
  async function drive(id: string, options: DriveOptions & { back: () => void }): Promise<void> {
    // Before the wait, while the tap still counts for the sound.
    audio.unlock();
    game.fullScreen.playing();
    if (!(await loading(() => load(id), (key) => game.i18n.t(key), options.back))) return;
    play(id, options);
    game.choosing = false;
    current.refresh();
  }

  return {
    load,
    play,
    drive,
    /** The drive on screen once more, after a setting changed what it needs. */
    again(): void {
      play(playing);
      current.refresh();
    },
  };
}

export type Player = ReturnType<typeof createPlayer>;

export interface DriveOptions {
  /** Only the level's last scene. */
  lastPartOnly?: boolean;
  /** The whole trip from its first leg, whatever was saved. */
  fromStart?: boolean;
}
