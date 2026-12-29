import { VEHICLES } from '../sim/vehicle/index.ts';
import type { Lang, World } from '../sim/types.ts';
import { Cues, type Frame } from './cues.ts';
import { AFTER_SLIP, Funny, stateOf } from './funny.ts';
import { Player, type Volumes } from './player.ts';
import { REACTIONS, type Situation, type State, type StopCue } from './reactions.ts';

export { NO_ANSWER_TEXT } from './cues.ts';
export { chipFallback, type ChipKey } from './sounds.ts';

interface AudioOptions {
  /** Where `audio/` is served from. */
  base?: string;
  /** Show these as sound pictures. Called after every step. */
  onChips: (chips: Frame['chips'], time: number) => void;
  /** Show the `NO_ANSWER_TEXT` hint now. */
  onNoAnswer: () => void;
  /** The sound settings, 0 where switched off. */
  volumes?: () => Volumes;
}

export function createAudio(options: AudioOptions) {
  const player = new Player(options.base ?? import.meta.env.BASE_URL);
  const cues = new Cues();
  const funny = new Funny();
  let paused = false;
  let greeted = false;
  const settings = (): void => {
    if (options.volumes) player.setVolumes(options.volumes());
  };
  /** The situation reacted to, which is also a safe moment for a character to speak. */
  const react = (world: World, state: State | null): Situation | undefined => {
    const heard = funny.next(world, state);
    if (!heard) return;
    settings();
    player.react(heard, state === 'results' && REACTIONS[heard.situation].joke ? AFTER_SLIP : 0);
    return heard.situation;
  };
  const onClick = (event: MouseEvent) => {
    if (!(event.target as Element).closest('.screen button, .screen label')) return;
    settings();
    player.play('tap');
  };
  document.addEventListener('click', onClick);

  const wake = () => {
    if (!paused && !document.hidden) player.resume();
  };
  const onVisibility = () => (document.hidden ? player.suspend() : wake());
  document.addEventListener('visibilitychange', onVisibility);
  // After a call some browsers only allow sound again from the next tap.
  // A finger counts as permission only when it lifts, so both ends of a touch try.
  const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
  for (const type of GESTURES) document.addEventListener(type, wake, true);

  return {
    /** Call inside the language tap. */
    unlock() {
      settings();
      return player.unlock();
    },
    /** Call after every simulation step: `world.events` only lives that long. */
    step(world: World): Situation | undefined {
      settings();
      const frame = cues.step(world);
      player.render(frame, VEHICLES[world.config.vehicle]);
      options.onChips(frame.chips, world.time);
      if (world.player.speed !== 0) void player.prepare();
      funny.watch(world);
      const situation = react(world, stateOf(world));
      if (frame.noAnswer) options.onNoAnswer();
      return situation;
    },
    /** The end of a drive with no rewind card. `noted`: with something to remember. */
    done(world: World, moment: 'success' | 'missedBox' | 'noted'): Situation | undefined {
      if (moment === 'missedBox') funny.raise('missedBox', world);
      if (moment === 'success') {
        const bay = world.level.rules?.some((rule) => rule.type === 'notInBay');
        funny.raise(bay ? 'parkedPerfect' : 'cleanPass', world);
      }
      return react(world, 'results');
    },
    /** One sound of the Double Stop scene. */
    cue(name: StopCue): void {
      settings();
      player.cue(name);
    },
    /** A ding for each star, then the reaction for three. */
    celebrate(world: World, stars: number): void {
      settings();
      for (let i = 0; i < stars; i++) player.play('star', i * 0.35);
      if (stars !== 3) return;
      setTimeout(() => {
        funny.raise('threeStars', world);
        react(world, 'results');
      }, stars * 350 + 300);
    },
    /** Call on the start screen of a player who has been here before. */
    comingBack(world: World): void {
      if (greeted) return;
      greeted = true;
      settings();
      void player.prepare().then(() => {
        const sound = funny.pick('comingBack', world, 'menu');
        if (sound) player.react({ situation: 'comingBack', sound });
      });
    },
    setPaused(value: boolean): void {
      paused = value;
      settings();
      if (value) player.suspend();
      else player.resume();
    },
    /** `names` are the `voice` file names of the level's text lines. */
    loadVoices: (lang: Lang, names: string[]) => player.loadVoices(lang, names),
    say: (name: string) => player.say(name),
    /** Silences the scene. */
    stop: () => player.stop(),
    destroy(): void {
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('click', onClick);
      for (const type of GESTURES) document.removeEventListener(type, wake, true);
      player.stop();
      player.context?.close().catch(() => {});
    },
    /** For tests. */
    player,
  };
}
