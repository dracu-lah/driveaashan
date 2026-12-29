/** At a rail line with no gate the words stay and the button for the next step is lit. */
import { describe, expect, test } from 'vitest';
import { careful } from '../../src/app/autopilot.ts';
import { createSession, type HudValues } from '../../src/app/levelSession.ts';
import { createRecorder } from '../../src/sim/recorder.ts';
import type { DriveInput, VehicleId } from '../../src/sim/types.ts';
import { loadLevel } from '../drive/scene.ts';

/**
 * The first part of town.7 by the careful driver, who at the open line does only
 * what is lit, a second apart: the lit buttons and the words there.
 */
function atTheLine(vehicle: VehicleId) {
  const { level, roads } = loadLevel('town.7');
  let shown!: HudValues;
  let waited = 0;
  let held = false;
  const thumb = () => {
    const drive = careful(session.run);
    const { progress, world } = session.run;
    if (progress.u < 260 || progress.u > 272 || Math.abs(world.player.speed) >= 0.05 || !held && !shown?.glow) return drive;
    const lit = ++waited % 60 ? null : shown.glow;
    held = (held || lit === 'handbrake') && !shown.hint?.key.endsWith('checked');
    const look: DriveInput['look'] = lit === 'lookLeft' ? 'leftShoulder' : lit === 'lookRight' ? 'rightShoulder' : null;
    return { ...drive, look, handbrake: held };
  };
  const session = createSession({
    scenes: [{ level, pass: 'A', variants: ['nothing'] }],
    roads,
    vehicle,
    recorder: createRecorder(),
    input: { read: thumb, reset: () => {}, release: () => {} },
    stage: { load: () => {}, draw: () => {} },
    screens: {
      hud: { update: (values) => (shown = values), look: () => {}, reset: () => {} },
      showRewind: () => {}, showReplay: () => {}, showPause: () => {}, showStop: () => {}, showResults: () => {}, close: () => {},
    },
  });
  const lit: string[] = [];
  const lines = new Set<string>();
  for (let i = 0; i < 120 * 60 && session.phase !== 'done'; i++) {
    session.step();
    const { progress, world } = session.run;
    if (progress.u < 260 || progress.u > 272) continue;
    // The last word may come as the vehicle starts to roll.
    if (shown.hint && lines.size) lines.add(shown.hint.key);
    if (Math.abs(world.player.speed) >= 0.05) continue;
    if (shown.glow && shown.glow !== lit.at(-1)) lit.push(shown.glow);
    if (shown.hint) lines.add(shown.hint.key);
  }
  return { lit, lines: [...lines], phase: session.phase };
}

/** The first part of town.7 with a train at the gate: the words and lit buttons there, in order. */
function atTheGate(vehicle: VehicleId) {
  const { level, roads } = loadLevel('town.7');
  let shown!: HudValues;
  let held = false;
  let waited = 0;
  const session = createSession({
    scenes: [{ level, pass: 'A', variants: ['train'] }],
    roads,
    vehicle,
    recorder: createRecorder(),
    // At the open gate only what is lit is pressed, a second apart.
    input: {
      read: () => {
        const drive = careful(session.run);
        const glow = shown?.glow;
        const lit = ++waited % 60 ? null : glow;
        if (shown?.hint?.key.startsWith('town.gate_shut')) held ||= lit === 'handbrake';
        else if (shown?.hint?.key !== 'town.gate_open') return drive;
        else if (lit === 'handbrake') held = false;
        const look: DriveInput['look'] = lit === 'lookLeft' ? 'leftShoulder' : lit === 'lookRight' ? 'rightShoulder' : null;
        const stay = shown.hint!.key === 'town.gate_open' && (held || glow === 'lookLeft' || glow === 'lookRight');
        return { ...drive, look, handbrake: held, ...(stay ? { throttle: 0, brake: 1, frontBrake: 1 } : {}) };
      },
      reset: () => {},
      release: () => {},
    },
    stage: { load: () => {}, draw: () => {} },
    screens: {
      hud: { update: (values) => (shown = values), look: () => {}, reset: () => {} },
      showRewind: () => {}, showReplay: () => {}, showPause: () => {}, showStop: () => {}, showResults: () => {}, close: () => {},
    },
  });
  const seen: string[] = [];
  for (let i = 0; i < 120 * 60 && session.run.progress.u < 150; i++) {
    session.step();
    if (!shown.hint?.key.startsWith('town.gate')) continue;
    const now = `${shown.hint.key} ${shown.glow ?? '-'}`;
    if (now !== seen.at(-1)) seen.push(now);
  }
  return { seen, rewinds: session.run.world.rewinds, hint: shown.hint?.key };
}

/** Checks at the open line from a little short of it, then creeps on for too long. */
function creeping() {
  const { level, roads } = loadLevel('town.7');
  let shown!: HudValues;
  let checked = false;
  let steps = 0;
  const session = createSession({
    scenes: [{ level, pass: 'A', variants: ['nothing'] }],
    roads,
    recorder: createRecorder(),
    input: {
      read: () => {
        const drive = careful(session.run);
        const { progress, world } = session.run;
        if (progress.u < 255) return drive;
        const speed = Math.abs(world.player.speed);
        checked ||= shown.hint?.key === 'town.checked';
        const to = checked ? 0.15 : progress.u < 266 ? 1.5 : 0;
        const pedals = { throttle: speed < to ? 0.2 : 0, brake: to === 0 || speed > to + 0.1 ? 0.6 : 0 };
        const side = world.time % 2 < 1 ? 'leftShoulder' : 'rightShoulder';
        const look: DriveInput['look'] = !checked && ++steps % 60 === 0 ? side : null;
        return { ...drive, ...pedals, look, handbrake: !checked && to === 0 && speed < 0.05 };
      },
      reset: () => {},
      release: () => {},
    },
    stage: { load: () => {}, draw: () => {} },
    screens: {
      hud: { update: (values) => (shown = values), look: () => {}, reset: () => {} },
      showRewind: () => {}, showReplay: () => {}, showPause: () => {}, showStop: () => {}, showResults: () => {}, close: () => {},
    },
  });
  const lines: string[] = [];
  for (let i = 0; i < 120 * 60 && lines.at(-1) !== 'town.check_again'; i++) {
    session.step();
    if (shown.hint && shown.hint.key !== lines.at(-1)) lines.push(shown.hint.key);
  }
  return lines;
}

describe('town.7', () => {
  test('a shut gate is spoken of, then its opening', () => {
    const car = atTheGate('small');
    expect(car.seen).toEqual([
      'town.gate_shut brake', 'town.gate_shut handbrake', 'town.gate_shut -',
      'town.gate_open lookLeft', 'town.gate_open lookRight', 'town.gate_open handbrake', 'town.gate_open -',
    ]);
    expect(car.rewinds).toBe(0);
    expect(car.hint).not.toBe('town.gate_open');
  });

  test('a scooter at the gate is not told of a handbrake', () => {
    expect(atTheGate('scooter').seen.map((line) => line.split(' ')[0])).toContain('town.gate_shut_two');
  });

  test('a check left too long is said to have run out', () => {
    expect(creeping().slice(-2)).toEqual(['town.checked', 'town.check_again']);
  });

  // In this part a train comes once the looks are done.
  test('a car is shown the handbrake, then each look', () => {
    expect(atTheLine('small')).toEqual({ lit: ['handbrake', 'lookLeft', 'lookRight'], lines: ['town.check_line', 'town.train_wait', 'town.checked'], phase: 'done' });
  });

  test('a scooter is not told of a handbrake', () => {
    expect(atTheLine('scooter')).toEqual({ lit: ['lookLeft', 'lookRight'], lines: ['town.check_line_two', 'town.train_wait', 'town.checked'], phase: 'done' });
  });
});
