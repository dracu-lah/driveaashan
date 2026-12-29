/** Sounds of a heavy vehicle's own parts and their pictures. */
import { describe, expect, it } from 'vitest';
import { Cues } from '../../src/audio/cues.ts';
import { ownSounds } from '../../src/audio/player.ts';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';
import { run, scene } from '../sim/rules/straight.ts';

function bus() {
  const sim = scene({}, { vehicle: 'bus', gearbox: 'auto' });
  const cues = new Cues();
  const step = () => {
    run(sim, 0.02, { brake: 1 });
    return cues.step(sim.world);
  };
  step();
  return { player: sim.world.player, step, cues, sim };
}

describe('a bus', () => {
  it('buzzes under the warning pressure and says so', () => {
    const { player, step } = bus();
    expect(step().buzzer).toBe(false);
    player.air = 4.9;
    const low = step();
    expect(low.buzzer).toBe(true);
    expect(low.chips).toContain('chip.airLow');
    player.air = 3;
    expect(step().chips).toContain('chip.airLock');
  });

  it('sounds its door, and rings with a picture as the door shuts', () => {
    const { player, step } = bus();
    player.door = 'open';
    expect(step().shots.map((s) => s.sound)).toEqual(['airDoor']);
    player.door = 'closed';
    const shut = step();
    expect(shut.shots.map((s) => s.sound)).toEqual(['airDoor', 'busBell']);
    expect(shut.chips).toContain('chip.bell');
  });

  it('lets air out as the brake comes off', () => {
    const { cues, sim, player } = bus();
    player.brake = 0.8;
    cues.step(sim.world);
    player.brake = 0;
    expect(cues.step(sim.world).shots.map((s) => s.sound)).toContain('airHiss');
  });
});

it('every vehicle has its own horn and engine', () => {
  for (const vehicle of Object.values(VEHICLES)) {
    const sounds = ownSounds(vehicle);
    expect(sounds.horn, vehicle.id).toBeTruthy();
    expect(!!sounds.engine, vehicle.id).toBe(vehicle.family !== 'car');
  }
});
