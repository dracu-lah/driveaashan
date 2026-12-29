import { describe, expect, test } from 'vitest';
import { createFrame, createRecorder } from '../../../src/sim/recorder.ts';
import type { DriveInput, Gearbox, PlayerState, World } from '../../../src/sim/types.ts';
import { CARS } from '../../../src/sim/vehicle/index.ts';
import { gearAdvice, resetShift } from '../../../src/sim/vehicle/shift.ts';
import { stepVehicle } from '../../../src/sim/vehicle/step.ts';
import { DT, makeInput, makePlayer } from '../vehicle/drive.ts';

const car = CARS.small;

function atRest(): PlayerState {
  const player = makePlayer();
  resetShift(player, car);
  return player;
}

/** Steps with the input, calling `seen` after each one. */
function drive(player: PlayerState, part: Partial<DriveInput>, seconds: number, seen?: () => void, gearbox: Gearbox = 'auto', slope = 0): void {
  const conditions = { slope, limit: Infinity, brakeScale: 1, ayMax: 3, aim: null, gearbox };
  const input = makeInput(part);
  for (let i = 0; i < seconds / DT; i++) {
    stepVehicle(player, input, car, conditions, DT);
    input.gear = null;
    seen?.();
  }
}

interface Change {
  kind: string;
  from: number;
  to: number;
  kmh: number;
  time: number;
}

/** Drives up, then brakes to rest, noting every change and checking rpm and the gear on the way. */
function upAndDown(throttle: number, brake: number): Change[] {
  const player = atRest();
  const changes: Change[] = [];
  let time = 0;
  let count = 0;
  let rpm = player.rpm;
  let gear = player.gear;
  let previous = { gear: -9, at: -9 };
  const watch = () => {
    time += DT;
    expect(Math.abs(player.rpm - rpm)).toBeLessThanOrEqual(400);
    expect(player.rpm).toBeGreaterThanOrEqual(car.engine.idleRpm);
    expect(player.clutch).toBe(0);
    rpm = player.rpm;
    if (player.gear !== gear) {
      // Neutral and first at a standstill are a stop and a move off, not a flip.
      if (player.gear === previous.gear && gear > 0 && player.gear > 0) expect(time - previous.at).toBeGreaterThanOrEqual(2);
      previous = { gear, at: time };
      gear = player.gear;
    }
    if (player.shift.count !== count) {
      const { kind, from, to } = player.shift;
      count = player.shift.count;
      changes.push({ kind: kind!, from, to, kmh: Math.abs(player.speed) * 3.6, time });
    }
  };
  drive(player, { throttle }, 30, watch);
  drive(player, { brake }, 60, watch);
  expect(player.speed).toBe(0);
  expect(player.gear).toBe(0);
  return changes;
}

describe('the automatic with gears', () => {
  test.each([0.3, 0.6])('changes at its speeds at throttle %f', (throttle) => {
    const changes = upAndDown(throttle, 0.15);
    expect(changes[0]).toMatchObject({ kind: 'moveOff', from: 0, to: 1 });
    const at = (from: number, to: number) => changes.find((c) => c.from === from && c.to === to)!.kmh;
    for (const [from, to, kmh] of [[1, 2, 18], [2, 3, 30], [3, 4, 43]]) {
      expect(at(from, to)).toBeGreaterThanOrEqual(kmh);
      expect(at(from, to)).toBeLessThan(kmh + 0.5);
    }
    for (const [from, to, kmh] of [[3, 2, 20], [2, 1, 11]]) {
      expect(at(from, to)).toBeLessThan(kmh);
      expect(at(from, to)).toBeGreaterThan(kmh - 0.5);
    }
    expect(changes.at(-1)).toMatchObject({ kind: 'stop', to: 0 });
    expect(changes.at(-1)!.kmh).toBeLessThan(7);
  });

  test.each([[1, 1], [1, 0.15], [0.6, 1]])('throttle %f then brake %f ends in neutral with a calm engine', (throttle, brake) => {
    expect(upAndDown(throttle, brake).at(-1)!.kind).toBe('stop');
  });

  test('first gear is left near the shift rpm', () => {
    const player = atRest();
    let before = 0;
    drive(player, { throttle: 0.3 }, 20, () => {
      if (player.shift.kind === 'up' && player.shift.from === 1 && !before) before = player.rpm;
    });
    expect(before).toBeGreaterThan(2400);
    expect(before).toBeLessThan(2800);
  });

  test('a change takes 1.6 s: clutch, lever, half clutch, accelerator', () => {
    const player = atRest();
    const seen: [number, number, number][] = [];
    drive(player, { throttle: 0.5 }, 1.7, () => seen.push([player.gear, player.shift.clutch, player.shift.lift]));
    const at = (seconds: number) => seen[Math.round(seconds / DT) - 1];
    expect(at(0.4)).toEqual([0, expect.closeTo(1), expect.closeTo(1)]);
    expect(at(0.9)[0]).toBe(1);
    expect(at(1.4)[1]).toBeCloseTo(0.5);
    expect(player.shift.kind).toBeNull();
    expect(at(1.65)).toEqual([1, 0, 0]);
  });

  test('a rolling start is already in gear', () => {
    const player = makePlayer(35);
    resetShift(player, car);
    expect(player.gear).toBe(3);
    expect(player.rpm).toBeGreaterThan(1500);
  });

  test('R and N', () => {
    const player = atRest();
    drive(player, { gear: 'R', throttle: 0.3 }, 2);
    expect(player.gear).toBe(-1);
    expect(player.speed).toBeLessThan(0);
    drive(player, { brake: 1 }, 3);
    drive(player, { gear: 'N' }, DT);
    expect(player.gear).toBe(0);
  });
});

describe('choose', () => {
  test('a number or up and down picks the gear', () => {
    const player = atRest();
    drive(player, { throttle: 0.6 }, 4, undefined, 'choose');
    expect(player.gear).toBe(1);
    drive(player, { gear: 'up', throttle: 0.6 }, 2, undefined, 'choose');
    expect(player.gear).toBe(2);
    drive(player, { gear: 5, throttle: 0.6 }, 2, undefined, 'choose');
    expect(player.gear).toBe(5);
    drive(player, { gear: 'down', throttle: 0.6 }, 2, undefined, 'choose');
    expect(player.gear).toBe(4);
  });

  test.each([1, 2, 3, 4, 5])('gear %i is never faster than automatic, on the flat or a slope', (gear) => {
    for (const slope of [0, 0.1, -0.1]) {
      for (const throttle of [0.3, 1]) {
        const auto = atRest();
        const chosen = atRest();
        drive(auto, { throttle }, 4, undefined, 'auto', slope);
        drive(chosen, { throttle }, 4, undefined, 'choose', slope);
        for (let i = 0; i < 40; i++) {
          drive(auto, { throttle }, 0.5, undefined, 'auto', slope);
          drive(chosen, { gear: i === 0 ? gear : null, throttle }, 0.5, undefined, 'choose', slope);
          expect(chosen.speed).toBeLessThanOrEqual(auto.speed + 1e-9);
          expect(chosen.stalled).toBe(false);
          expect(chosen.engineOn).toBe(true);
          expect(chosen.rpm).toBeGreaterThanOrEqual(car.engine.idleRpm);
        }
      }
    }
  });

  test('the car waits in the gear it was left in, and pulls away only in first', () => {
    const player = atRest();
    drive(player, { throttle: 0.6 }, 3, undefined, 'choose');
    drive(player, { gear: 3, throttle: 0.6 }, 3, undefined, 'choose');
    drive(player, { brake: 1 }, 5, undefined, 'choose');
    expect(player.gear).toBe(3);
    drive(player, { throttle: 1 }, 2, undefined, 'choose');
    expect(player.speed).toBe(0);
    expect(gearAdvice(player, car)).toBe('gears.tooHigh');
    drive(player, { gear: 1, throttle: 1 }, 2, undefined, 'choose');
    expect(player.speed).toBeGreaterThan(1);
  });

  test('a low gear held asks for the next one', () => {
    const player = atRest();
    drive(player, { throttle: 1 }, 15, undefined, 'choose');
    expect(gearAdvice(player, car)).toBe('gears.shiftUp');
    expect(player.speed * 3.6).toBeLessThan(45);
  });
});

test('the recorder keeps the change under way', () => {
  const player = atRest();
  drive(player, { throttle: 0.5 }, 0.6);
  const world = { time: 0, sight: { distance: 0, vSafe: 0 }, player, actors: [] } as unknown as World;
  const recorder = createRecorder();
  recorder.push(world, makeInput({ gear: 5 }));
  recorder.push(world, makeInput({ gear: 'R' }));
  const frame = createFrame();
  expect(recorder.read(0, frame).shift).toEqual(player.shift);
  expect(frame.input.gear).toBe(5);
  expect(recorder.read(1, frame).input.gear).toBe('R');
});
