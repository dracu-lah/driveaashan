/** Stops, checks both mirrors, lets anyone behind get across, then backs into the box. */
import { pathU } from '../../../src/sim/path.ts';
import { frontReach } from '../../../src/sim/vehicle/shape.ts';
import type { Sim } from '../../../src/sim/world.ts';
import { input, loadLevel } from '../scene.ts';
import { notes, start } from '../bus/driver.ts';

export function backToBox(id: string, pass: string, variant: string, { look = true, wait = true, began }: { look?: boolean; wait?: boolean; began?: (run: Sim) => void } = {}): Sim {
  const run = start(id, pass, variant);
  began?.(run);
  const box = loadLevel(id).level.passes.find((p) => p.id === pass)!.stopIn!;
  const goal = pathU(run.path, box.piece, (box.from + box.to) / 2);
  const crossing = () => run.world.actors.some((a) => a.speed !== 0 || a.t < 1);
  for (let i = 0; i < 1200 && wait && crossing(); i++) run.step(input({ brake: 0.6 }));
  if (look) for (const target of ['leftMirror', 'rightMirror'] as const) run.step(input({ brake: 0.6, look: target }));
  run.step(input({ brake: 0.6, gear: 'R' }));
  for (let i = 0; i < 3600 && run.world.phase === 'driving'; i++) {
    const left = run.progress.u + frontReach(run.world.vehicle) - goal;
    const slow = run.world.player.speed > -1;
    run.step(input(left > 0.6 ? { throttle: slow ? 0.25 : 0 } : { brake: 0.6 }));
  }
  return run;
}

export const outcome = (run: Sim) => [run.world.phase, notes(run)];
