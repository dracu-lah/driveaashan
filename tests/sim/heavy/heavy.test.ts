/** Bus and lorry through `stepVehicle`: the limits of the heavy vehicles. */
import { describe, expect, it } from 'vitest';
import type { DriveInput, PlayerState, SimEvent, Vehicle } from '../../../src/sim/types.ts';
import { footprintOf } from '../../../src/sim/vehicle/shape.ts';
import { movePose } from '../../../src/sim/vehicle/steering.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { stepVehicle, type VehicleConditions } from '../../../src/sim/vehicle/step.ts';
import { DT, makeInput, makePlayer } from '../vehicle/drive.ts';

const { bus, lorry, schoolBus, van } = VEHICLES;
const EMPTY = -1;
const FULL_BUS = 0;
const FULL_LORRY = 1;

function ground(vehicle: Vehicle, part: Partial<VehicleConditions> = {}): VehicleConditions {
  return { slope: 0, limit: Infinity, brakeScale: 1, ayMax: vehicle.ayMax, aim: null, ...part };
}

function seated(vehicle: Vehicle, kmh: number, load = EMPTY): PlayerState {
  return { ...makePlayer(kmh), load, air: vehicle.air?.full ?? 0 };
}

function run(player: PlayerState, vehicle: Vehicle, seconds: number, input: Partial<DriveInput>, conditions = ground(vehicle)): SimEvent[] {
  const events: SimEvent[] = [];
  const given = makeInput(input);
  for (let i = 0; i < Math.round(seconds / DT); i++) stepVehicle(player, given, vehicle, conditions, DT, events);
  return events;
}

/** Seconds until `done`, or Infinity. */
function until(player: PlayerState, vehicle: Vehicle, input: Partial<DriveInput>, done: () => boolean, conditions = ground(vehicle), most = 120): number {
  const given = makeInput(input);
  for (let i = 1; i <= most / DT; i++) {
    stepVehicle(player, given, vehicle, conditions, DT);
    if (done()) return i * DT;
  }
  return Infinity;
}

function stopping(vehicle: Vehicle, kmh: number, load = EMPTY): number {
  const player = seated(vehicle, kmh, load);
  until(player, vehicle, { brake: 1 }, () => player.speed === 0);
  // Heading 0 points to -z.
  return -player.z;
}

/** Slope that falls `grade` metres a metre. */
const downhill = (grade: number) => ({ slope: -Math.atan(grade) });

describe('air brakes', () => {
  it('stops in the chosen distances, inside rule 96', () => {
    expect(stopping(bus, 30)).toBeCloseTo(10.9, 0);
    expect(stopping(bus, 40)).toBeCloseTo(18, 0);
    for (const [vehicle, load] of [[bus, FULL_BUS], [lorry, EMPTY], [lorry, FULL_LORRY]] as const) {
      expect(stopping(vehicle, 30, load)).toBeLessThan(13);
      expect(stopping(vehicle, 40, load)).toBeLessThan(21);
    }
  });

  it('builds the brake over 0.8 s and lets it go at once', () => {
    const player = seated(bus, 40);
    run(player, bus, 0.4, { brake: 1 });
    expect(player.brake).toBeCloseTo(0.5, 2);
    run(player, bus, DT, {});
    expect(player.brake).toBe(0);
  });

  it('reaches the warning after pumping eight times, then will not move off', () => {
    const player = seated(bus, 0);
    const events: SimEvent[] = [];
    for (let press = 0; press < 8; press++) {
      events.push(...run(player, bus, 0.2, { brake: 1 }), ...run(player, bus, 0.3, {}));
    }
    expect(player.air).toBeLessThan(bus.air!.warn);
    expect(events.filter((e) => e.type === 'airLow')).toHaveLength(1);
    run(player, bus, 0.5, { throttle: 1 });
    expect(player.speed).toBe(0);
    expect(player.handbrake).toBe(true);
    expect(until(player, bus, { throttle: 1 }, () => player.speed > 1)).toBeLessThan(10);
  });

  it('puts the parking brake on under the lock pressure', () => {
    const player = { ...seated(bus, 30), air: bus.air!.lock + 0.1 };
    const events = run(player, bus, DT, { brake: 1 });
    expect(events.map((e) => e.type)).toContain('airLock');
    run(player, bus, 1, {});
    expect(player.handbrake).toBe(true);
  });

  it('leaves a van with hydraulic brakes alone', () => {
    const player = seated(van, 30);
    run(player, van, 0.1, { brake: 1 });
    expect(player.brake).toBe(1);
  });
});

describe('holding speed downhill', () => {
  const conditions = (gearbox: 'auto' | 'choose' = 'auto') => ground(bus, { ...downhill(0.06), gearbox });
  const held = (gear: number) => {
    const player = { ...seated(bus, 22, FULL_BUS), gear };
    run(player, bus, 20, { holdSpeed: true, gear }, conditions('choose'));
    return player.speed * 3.6;
  };

  it('holds 22 km/h in 2nd, near it in 3rd and not in 4th', () => {
    expect(held(2)).toBeCloseTo(22, 0);
    expect(held(3)).toBeLessThan(28);
    expect(held(4)).toBeGreaterThan(30);
  });

  it('takes 2nd itself in easy ride and holds', () => {
    const player = { ...seated(bus, 22, FULL_BUS), gear: 3 };
    run(player, bus, 30, { holdSpeed: true }, conditions());
    expect(player.gear).toBe(2);
    // It gains a little while the gear goes in, then holds.
    const reached = player.speed;
    run(player, bus, 10, { holdSpeed: true }, conditions());
    expect(player.speed).toBeCloseTo(reached, 1);
    expect(player.speed * 3.6).toBeLessThan(27);
    expect(player.heat).toBe(0);
  });

  it('never slows on the flat by itself more than the gear change does', () => {
    const player = { ...seated(bus, 40), gear: 4 };
    const coasting = { ...seated(bus, 40), gear: 4 };
    run(player, bus, 5, { holdSpeed: true });
    run(coasting, bus, 5, {});
    expect(player.speed).toBeCloseTo(coasting.speed, 6);
  });

  it('fades when the foot brake does all the work for 45 s', () => {
    const player = seated(bus, 22, FULL_BUS);
    // The pedal that just holds 6% with cold brakes.
    run(player, bus, 45, { brake: 0.125 }, conditions());
    expect(player.heat).toBeGreaterThan(0.5);
    expect(player.speed * 3.6).toBeGreaterThan(24);
    expect(stopping(bus, 30, FULL_BUS)).toBeLessThan(13);
  });
});

describe('load and speed', () => {
  it('starts a full lorry on 10%', () => {
    const player = seated(lorry, 0, FULL_LORRY);
    run(player, lorry, 8, { throttle: 1 }, ground(lorry, { slope: Math.atan(0.1) }));
    expect(player.speed).toBeGreaterThan(1);
  });

  it('takes a full lorry at least twice as long to 30 km/h', () => {
    const seconds = (load: number) => {
      const player = seated(lorry, 0, load);
      return until(player, lorry, { throttle: 1 }, () => player.speed * 3.6 >= 30);
    };
    expect(seconds(FULL_LORRY)).toBeGreaterThan(2 * seconds(EMPTY));
  });

  it.each([bus, schoolBus])('is governed to its top speed: $id', (vehicle) => {
    const player = seated(vehicle, 0);
    run(player, vehicle, 120, { throttle: 1 });
    expect(player.speed * 3.6).toBeLessThanOrEqual(vehicle.topKmh! + 0.5);
    expect(player.speed * 3.6).toBeGreaterThan(vehicle.topKmh! - 5);
  });
});

describe('long body', () => {
  it.each([[bus, 0.55], [lorry, 0.53]] as const)('swings its tail out at full lock: $0.id', (vehicle, metres) => {
    const player = seated(vehicle, 5);
    const corners = footprintOf(vehicle);
    const leftmost = () =>
      Math.min(...corners.map(([right, ahead]) => player.x + right * Math.cos(player.heading) + ahead * Math.sin(player.heading)));
    const start = leftmost();
    let out = 0;
    for (let i = 0; i < 600; i++) {
      stepVehicle(player, makeInput({ steer: 1, throttle: 0.1 }), vehicle, ground(vehicle), DT);
      out = Math.max(out, start - leftmost());
    }
    expect(out).toBeGreaterThan(metres * 0.9);
    expect(out).toBeLessThan(metres * 1.1);
  });

  it.each([[lorry, 12, 1.18], [bus, 15, 0.98]] as const)('runs its rear wheels inside: $0.id', (vehicle, radius, cut) => {
    const rear = Math.sqrt(radius ** 2 - vehicle.wheelbase ** 2);
    const player = { ...seated(vehicle, 0), steer: Math.atan(vehicle.wheelbase / rear) };
    let far = 0;
    for (let i = 0; i < 2000; i++) {
      movePose(player, vehicle, 0.05);
      far = Math.max(far, player.x);
    }
    expect(radius - far / 2).toBeGreaterThan(cut * 0.97);
    expect(radius - far / 2).toBeLessThan(cut * 1.03);
  });
});
