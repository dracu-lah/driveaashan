/** A learner who does only what the parking lines say, half a second after they are said. */
import { expect, test } from 'vitest';
import { createParkGuide, type ParkLine } from '../../../src/app/parkGuide.ts';
import type { LookTarget, VehicleId } from '../../../src/sim/types.ts';
import { input } from '../scene.ts';
import { start } from '../drivers/park.ts';
import { start as onGround } from '../drivers/ground.ts';

const BEHIND: LookTarget[] = ['leftMirror', 'rightMirror', 'leftShoulder', 'rightShoulder', 'rear'];
/** `slow` steps pass between hearing and doing; `pace` is the creep, m/s. */
export function followLines(id: 'park.1' | 'park.7', vehicle: VehicleId, slow = 30, pace = 0.9) {
  const run = id === 'park.1' ? start(id, 'A', vehicle).run : onGround(id, 'A', vehicle).run;
  const guide = createParkGuide();
  const said: string[] = [];
  const heard: (ParkLine | null)[] = [];
  let steer = 0;
  let selector: 'D' | 'R' = 'D';
  let parked = false;
  for (let i = 0; i < 60 * 120 && run.world.phase === 'driving'; i++) {
    const line = guide(run);
    if (line && said.at(-1) !== line.key) said.push(line.key);
    heard.push(line);
    const does = heard[heard.length - 1 - slow];
    const key = does?.key;
    let drive = { throttle: 0, brake: 0 };
    let extra: Parameters<typeof input>[0] = {};
    const creep = () => (Math.abs(run.world.player.speed) < pace ? { throttle: 0.25, brake: 0 } : { throttle: 0, brake: 0.1 });
    if (key === 'park.guide.stop') parked = true;
    if (parked) {
      steer = 0;
      drive = { throttle: 0, brake: 1 };
      extra = { handbrake: Math.abs(run.world.player.speed) < 0.05 };
    } else if (key === 'park.guide.r' && selector === 'D') {
      drive = { throttle: 0, brake: 1 };
      if (Math.abs(run.world.player.speed) < 0.05) {
        for (const look of BEHIND) run.step(input({ brake: 1, look }));
        selector = 'R';
        extra = { gear: 'R' };
      }
    } else if (key) {
      if (does!.turn) steer = does!.turn === 'left' ? -1 : 1;
      else if (key !== 'park.guide.r') steer = 0;
      drive = creep();
    }
    run.step(input({ ...drive, steer, ...extra }));
  }
  return { run, said };
}

const WAYS = {
  'park.1': ['park.back.go_past', 'park.guide.r', 'park.guide.straight', 'park.guide.left'],
  'park.7': ['park.parallel.start', 'park.guide.r', 'park.guide.straight', 'park.guide.left', 'park.guide.right'],
} as const;

export function lines(vehicle: VehicleId) {
  for (const id of ['park.1', 'park.7'] as const) {
    test.each([[15, 0.9], [30, 0.9], [30, 0.5]])(`${id}, ${vehicle}: doing what the lines say parks the car, %i steps late at %f m/s`, (slow, pace) => {
      const { run, said } = followLines(id, vehicle, slow, pace);
      expect(said.slice(0, WAYS[id].length)).toEqual(WAYS[id]);
      expect(said.at(-1)).toBe('park.guide.stop');
      expect(run.world.mistakes.map((m) => m.text)).toEqual([]);
      expect(run.world.phase).not.toBe('driving');
    });
  }
}
