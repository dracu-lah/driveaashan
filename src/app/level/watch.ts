/** "Watch me once": a recorded careful drive of the scene, from its start. */
import { demoKey, loadDemos, replay, type Demo } from '../demos.ts';
import { hint } from './hud.ts';
import { build, hold, settings } from './scenes.ts';
import type { State } from './state.ts';

export const loadRecordings = (s: State): Promise<unknown> =>
  Promise.all([...new Set(s.options.scenes.map((scene) => scene.level.id))].map((id) => loadDemos(id).then((found) => Object.assign(s.demos, found))));

/** The recording of the scene on the road, if there is one. */
export const demo = ({ demos, run, options, index, variant }: State): Demo | undefined =>
  demos[demoKey(run.world.level.id, run.pass.id, options.scenes[index]!.variants[variant]!, run.world.vehicle.id)];

export function watch(s: State): void {
  const recorded = demo(s);
  if (!recorded) return;
  s.shown = { next: replay(recorded.frames), pathHelp: recorded.pathHelp };
  build(s);
  s.phase = 'watching';
  hint(s, 'rewind.watching');
}

export function myTurn(s: State): void {
  s.shown = null;
  Object.assign(s.run.world.config, settings(s));
  s.run.restart();
  hold(s);
  s.noted = [];
  hint(s, 'rewind.your_turn', Infinity);
}
