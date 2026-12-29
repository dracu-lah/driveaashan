/** Holds Go and never brakes, steers or looks: how far each part of a level gets. */
import { createSession } from '../../../src/app/levelSession.ts';
import { createRecorder } from '../../../src/sim/recorder.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import { input, loadLevel } from '../scene.ts';

interface Careless {
  pass: string;
  finished: boolean;
  /** The line of the mistake card, or where the part was left standing. */
  why: string;
}

export function carelessly(id: string, pass: string, seconds = 150): Careless {
  const { level, roads } = loadLevel(id);
  const variants = level.passes.find((p) => p.id === pass)!.variants.map((v) => v.id);
  let run!: Sim;
  let why = '';
  const session = createSession({
    scenes: [{ level, pass, variants }],
    roads,
    recorder: createRecorder(),
    input: { read: () => input({ throttle: 1 }), reset: () => {}, release: () => {} },
    stage: { load: (next) => (run = next), draw: () => {} },
    screens: {
      hud: { update: () => {}, look: () => {}, reset: () => {} },
      showRewind: (card) => (why = card.explain),
      showReplay: () => {},
      showResults: () => {},
      showStop: () => (why = 'doubleStop'),
      showPause: () => {},
      close: () => {},
    },
  });
  for (let i = 0; i < seconds / DT; i++) {
    session.step();
    if (session.phase === 'done' || session.phase === 'card' || session.phase === 'stop') break;
  }
  const finished = session.phase === 'done';
  return { pass, finished, why: why || `${session.phase} u=${run.progress.u.toFixed(0)}` };
}
