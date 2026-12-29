import { DT } from '../sim/world.ts';
import { coachFrame } from './coachFrame.ts';
import { createFriends } from '../ui/friends/index.ts';
import { BEHIND, BUSY, needMap } from './content.ts';
import { createEvents } from './events.ts';
import { createGame } from './game.ts';
import { loaded } from './loading.ts';
import { hasLevel } from './loader.ts';
import { createLoop, SLOWER } from './loop.ts';
import { createMenus } from './menus.ts';
import { createPlayer, type Player } from './play.ts';
import type { GameSession } from './session.ts';
import { createTurnGate } from './turnGate.ts';

const game = createGame();
const { query, drilling, coaching, stage } = game;
/** Drills and Sayippu's drives have screens of their own in place of the levels. */
const standalone = drilling || coaching;
let player: Player;
const menus = createMenus(game, () => player);
player = createPlayer(game, menus.map);
const friends = createFriends(game, menus);
menus.onTogether(friends.open);

async function drillSession(): Promise<GameSession> {
  const { createDrillSession } = await import('./drill/session.ts');
  return createDrillSession({
    ui: game.ui, i18n: game.i18n, input: game.input, stage, canvas: game.canvas, sound: game.audio, settings: game.save.data.settings,
    onPick: () => {
      game.audio.unlock();
      game.fullScreen.playing();
    },
    finished: () => game.save.data.drillsDone,
    onFinished(id) {
      if (game.save.data.drillsDone.includes(id)) return;
      game.save.data.drillsDone.push(id);
      game.save.save();
    },
  });
}

async function coachSession(): Promise<GameSession> {
  const { createCoachSession } = await import('./coach/session.ts');
  return createCoachSession({
    ui: game.ui, i18n: game.i18n, input: game.input, stage, sound: game.audio, settings: game.save.data.settings,
    onStart: () => {
      game.audio.unlock();
      game.fullScreen.playing();
    },
  });
}

const unknown = query.has('level') && !hasLevel(query.get('level')!);
if (standalone) {
  game.session = await (coaching ? coachSession() : drillSession());
  game.expose();
} else {
  // `?level=town.1` opens a level that is not on the map.
  // A level nobody built opens the map.
  if (unknown) query.delete('level');
  const first = query.get('level') ?? (query.has('busy') ? BUSY : BEHIND);
  await player.load(first);
  player.play(first);
}

const turnGate = createTurnGate(game.fullScreen, (gone) => {
  const upright = (): void => {
    game.save.data.settings.screen = 'held';
    game.save.save();
  };
  void import('../ui/turn/turnCard.tsx').then((card) => card.showTurnCard(document.body, game.i18n, game.fullScreen, upright, gone), gone);
});

const loop = createLoop({
  step: () => {
    if (game.choosing) turnGate.menu();
    if (stage.busy || game.choosing || turnGate.holds(game.session)) return;
    game.session.step();
    if (!game.session.paused) game.stopRest.step(DT);
    if (!game.session.paused && !standalone) game.ui.coach.update(coachFrame(game.session));
  },
  draw: (alpha, dt) => game.session.draw(alpha, dt),
  // "Bigger and slower" also gives more real time for each moment of the road.
  pace: () => (game.save.data.settings.biggerAndSlower ? SLOWER : 1),
  accept: stage.accept,
  onHidden: () => {
    // The title, the map and their screens stand over a scene that is already waiting.
    if (!game.choosing) game.session.pause();
    // The session holds the pause; the loop goes on so its screens stay live.
    loop.resume();
  },
});

game.onEvent = createEvents(game, player, menus.settingsClosed);
game.onLoadFailed = menus.map;

// The road and whatever stands over it are there to take its place.
loaded();
/** Practice, questions and a friend's link pass the title by, and with it a test build's notice. */
const pastTitle = standalone || (game.save.data.lang !== null && (query.get('screen') === 'quiz' || location.hash.length > 1));
async function open(): Promise<void> {
  if (import.meta.env.MODE === 'beta' && pastTitle) {
    game.choosing = true;
    const { betaNotice } = await import('../ui/start/betaNotice.tsx');
    await betaNotice(document.body, game.i18n);
    game.choosing = false;
  }
  if (standalone) return;
  if (query.get('screen') === 'quiz' && game.save.data.lang) void menus.quiz();
  else if (!friends.boot()) menus.start(unknown);
}
void open();
loop.start();
// The rest comes after the first picture of the road, and so does the offline copy of everything.
void (standalone ? Promise.resolve() : stage.shown).then(() => {
  game.offline.begin();
  // The next level's title, for the results of this one. A tap on the map asks again if it fails.
  return needMap().catch(() => {});
});
