import { expect, test } from 'vitest';
import { createDrill } from '../../src/sim/drill.ts';
import { USUAL_BITE } from '../../src/sim/vehicle/clutch.ts';
import { DT } from '../../src/sim/world.ts';
import { input, loadLevel, sim } from '../drive/scene.ts';

test('a hill start ends with the clutch slid most of the way, and the bump line goes once the car moves', () => {
  const run = sim({ levelId: 'clutch-5', pass: 'A', variant: 'alone', vehicle: 'small', gearbox: 'manual' });
  const judge = createDrill(loadLevel('clutch-5').level.drill!, run);
  const bite = run.world.vehicle.bite ?? USUAL_BITE;
  /** Well past the bite, and short of fully up: about three quarters of the thumb's slide. */
  const held = bite.from - 0.7 * bite.span;
  expect(held).toBeGreaterThan(0.05);
  const step = (part: Parameters<typeof input>[0]) => {
    run.step(input(part));
    return judge.step(input(part), DT);
  };
  step({ clutch: 1, gear: 1, handbrake: true });
  judge.state.line = 'drill.touched';
  let clutch = 1;
  for (let i = 0; i < 60 * 30 && !judge.state.done; i++) {
    clutch = Math.max(held, clutch - 0.3 * DT);
    step({ clutch, throttle: 0.7, handbrake: clutch > bite.from - 0.45 * bite.span });
  }
  expect(judge.state.done).toBe(true);
  expect(judge.state.line).toBe('drill.good');
});
