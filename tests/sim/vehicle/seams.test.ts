/** What the simulation hands to the family, rule and traffic files. */
import { expect, it, vi } from 'vitest';
import { createFrame, createRecorder } from '../../../src/sim/recorder.ts';
import { vSafeFor } from '../../../src/sim/sight.ts';
import type { RuleContext } from '../../../src/sim/rules/index.ts';
import { FAMILY_RULES } from '../../../src/sim/rules/family.ts';
import type { Ahead } from '../../../src/sim/traffic.ts';
import { leanEye } from '../../../src/sim/vehicle/eyeLean.ts';
import { FAMILY_STEPS, type DriveStep } from '../../../src/sim/vehicle/family.ts';
import { eyePoint } from '../../../src/sim/vehicle/shape.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { careful } from '../../drive/drivers.ts';
import { input, level, sim } from '../../drive/scene.ts';
import { run, scene } from '../rules/straight.ts';

const doors: string[] = [];
vi.mock('../../../src/sim/vehicle/eyeLean.ts', () => ({ leanEye: vi.fn((eye) => eye) }));
vi.mock('../../../src/sim/traffic.ts', async (original) => {
  const traffic = await original<typeof import('../../../src/sim/traffic.ts')>();
  return {
    ...traffic,
    stepActor: (...args: Parameters<typeof traffic.stepActor>) => {
      doors.push((args[2] as Ahead).door);
      traffic.stepActor(...args);
    },
  };
});

/** Runs `check` while `see` is called before every car step. */
function watching(see: (step: DriveStep) => void, check: () => void): void {
  const { before } = FAMILY_STEPS.car;
  FAMILY_STEPS.car.before = see;
  try {
    check();
  } finally {
    FAMILY_STEPS.car.before = before;
  }
}

it('passes the lean on to the eye', () => {
  const at = { x: 0, y: 0, z: 0, heading: 0 };
  eyePoint({ ...at, lean: 0.2 }, VEHICLES.scooter);
  expect(vi.mocked(leanEye)).toHaveBeenLastCalledWith(expect.anything(), VEHICLES.scooter, 0.2);
});

it('tells a rule which axle is past the edge, and where the road heads', () => {
  const { car } = FAMILY_RULES;
  let seen: RuleContext | undefined;
  FAMILY_RULES.car = (_rule, _state, context) => void (seen = { ...context });
  try {
    const drive = scene({ kmh: 10, t: -1.9, rules: [{ type: 'rearCut', then: 'note', text: 'x' }] });
    run(drive, 0.7, { steer: -1 });
    expect(seen!.frontPastEdge).toBeGreaterThan(seen!.rearPastEdge);
    expect(seen!.pastEdge).toBe(Math.max(seen!.frontPastEdge, seen!.rearPastEdge));
    expect(seen!.roadHeading).toBe(0);
  } finally {
    FAMILY_RULES.car = car;
  }
});

it('slows the safe speed by half the air ramp, and not for a car', () => {
  for (const vehicle of ['small', 'bus']) {
    const defaults = { ...scene().world.level.defaults, vehicle };
    const { world } = scene({ level: { defaults } }, { vehicle });
    const lag = vehicle === 'bus' ? VEHICLES.bus.air!.ramp / 2 : 0;
    expect(world.sight.vSafe).toBe(vSafeFor(world.sight.distance, defaults.vSafe, 1, lag));
  }
  expect(vSafeFor(30, level.defaults.vSafe, 1, 0.4)).toBeLessThan(vSafeFor(30, level.defaults.vSafe));
});

it('moves the door as asked and shows it to the road users', () => {
  const drive = scene({ actors: [{ id: 'a', type: 'walker', heading: 'oncoming', after: 'walkOn' }] });
  drive.step(input({ door: 'open' }));
  drive.step(input());
  expect([drive.world.player.door, doors.at(-1)]).toEqual(['open', 'open']);
  drive.step(input({ door: 'closed' }));
  expect([drive.world.player.door, doors.at(-1)]).toEqual(['closed', 'closed']);
});

it('mirrors a patch whose direction differs from the path', () => {
  // Pass C drives P05 reversed from station 54. Find that place as P05 itself counts it.
  const length = sim().path.pieces[0].road.stations.original.at(-1)!;
  const patches = [
    { piece: 'P05', from: length - 70, to: length - 40 },
    { piece: 'P05', rev: true, from: 40, to: 70 },
  ];
  for (const patch of patches) {
    const drive = sim({}, { ...level, patches: [{ ...patch, ground: 'gravel' }] });
    let ground = '';
    watching(
      (step) => void (ground = step.conditions.ground!.rear),
      () => drive.step(input()),
    );
    expect(ground).toBe('gravel');
  }
});

it('records the second timer', () => {
  const drive = scene();
  const recorder = createRecorder();
  drive.world.player.slowFor = 1.5;
  recorder.push(drive.world, input());
  expect(recorder.read(0, createFrame()).player.slowFor).toBe(1.5);
});

it('says when the rider looks toward the exit of a bend', () => {
  // Over the right shoulder, then the left one: only the side of the bend counts.
  const flags = (['rightShoulder', 'leftShoulder'] as const).map((look) => {
    const drive = sim({ pass: 'B', variant: 'nothing' });
    const middle = (drive.progress.lineU + drive.progress.exitU) / 2;
    for (let i = 0; i < 3600 && drive.progress.u < middle; i++) drive.step(careful(drive));
    expect(drive.progress.u).toBeGreaterThanOrEqual(middle);
    let flag = false;
    watching(
      (step) => void (flag = step.conditions.looksToExit!),
      () => drive.step(input({ look })),
    );
    return flag;
  });
  expect(flags.filter(Boolean)).toHaveLength(1);
});
