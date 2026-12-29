import { createAudio } from '../../../src/audio/index.ts';
import type { ActorSpec, ActorState, SimEvent, World } from '../../../src/sim/types.ts';
import { createSoundPictures } from '../../../src/ui/soundPictures/index.ts';

const pictures = createSoundPictures(document.body);
let noAnswerAt = -1;
let world: World;

const audio = createAudio({
  base: '/',
  onChips: (chips, time) => pictures.show(chips, time),
  onNoAnswer: () => (noAnswerAt = world.time),
});

/** Only the fields the sound code reads. */
function scene(bend: boolean, actors: ActorSpec[] = []): void {
  noAnswerAt = -1;
  pictures.clear();
  world = {
    config: { pass: 'A', variant: 'v', vehicle: 'small' },
    level: {
      passes: [{ id: 'A', bend: bend ? { piece: 'p', line: 0, exit: 1 } : undefined, variants: [{ id: 'v', actors }] }],
    },
    roads: {
      p: { left: [3], right: [3], stations: { original: [0, 100] }, humps: [{ s: 10, length: 4, height: 0.1 }] },
    },
    time: 0,
    attempt: 1,
    weather: 'dry',
    player: {
      piece: 'p',
      s: 0,
      t: 0,
      x: 0,
      z: 0,
      heading: 0,
      speed: 0,
      throttle: 0,
      brake: 0,
      pedal: 0,
      handbrake: false,
      gear: 1,
      rpm: 800,
      engineOn: true,
      stalled: false,
      indicator: 'off',
      horn: false,
      roadIndex: 0,
    },
    actors: [],
    lamps: [],
    sight: { exitVisible: false },
    events: [],
  } as unknown as World;
}

/** A road user 20 m straight ahead (negative `z`) or behind. */
const actor = (part: Partial<ActorState>): ActorState =>
  ({ id: 'other', type: 'scooter', x: 0, z: -20, speed: 5, visible: true, horn: false, ...part }) as ActorState;

function run(seconds: number, events: SimEvent[] = []): void {
  for (let i = 0; i < Math.max(1, Math.round(seconds * 60)); i++) {
    world.time += 1 / 60;
    world.events = i === 0 ? events : [];
    audio.step(world);
  }
}

scene(false);
document.querySelector('#lang')!.addEventListener('click', () => {
  void audio.unlock().then(() => (document.body.dataset.loaded = String(audio.player.loaded)));
});

const fixture = { audio, pictures, scene, actor, run, world: () => world, noAnswerAt: () => noAnswerAt };
export type Fixture = typeof fixture;
Object.assign(window, { fixture });
