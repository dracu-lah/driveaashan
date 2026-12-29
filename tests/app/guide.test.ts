/** A step's line waits for its tap, and a manual car is started one control at a time. */
import { describe, expect, test } from 'vitest';
import { createSession, type HudValues } from '../../src/app/levelSession.ts';
import { createRecorder } from '../../src/sim/recorder.ts';
import type { DriveInput, Gearbox } from '../../src/sim/types.ts';
import { input, loadLevel } from '../drive/scene.ts';

function drive(pass: string, gearbox: Gearbox) {
  const { level, roads } = loadLevel('1.1');
  let held: Partial<DriveInput> = {};
  let shown!: HudValues;
  const session = createSession({
    scenes: [{ level, pass, variants: [level.passes.find((p) => p.id === pass)!.variants[0]!.id] }],
    roads,
    gearbox: () => gearbox,
    recorder: createRecorder(),
    input: { read: () => input(held), reset: () => {}, release: () => {} },
    stage: { load: () => {}, draw: () => {} },
    screens: {
      hud: { update: (values) => (shown = values), look: () => {}, reset: () => {} },
      showRewind: () => {},
      showReplay: () => {},
      showPause: () => {},
      showStop: () => {},
      showResults: () => {},
      close: () => {},
    },
  });
  return (part: Partial<DriveInput>, seconds: number) => {
    held = part;
    for (let i = 0; i < seconds * 60; i++) {
      session.step();
      // A tap is one step long.
      held = { ...held, look: null, gear: null };
    }
    return { line: shown.hint?.key, lit: shown.glow };
  };
}

describe('1.1', () => {
  test('a step keeps its line and light until the tap', () => {
    const step = drive('steps', 'auto');
    expect(step({ brake: 1 }, 30)).toEqual({ line: 'level.1_1.inside_mirror', lit: 'insideMirror' });
  });

  test('the part driven alone opens with its own line', () => {
    expect(drive('alone', 'auto')({ brake: 1 }, 0.5).line).toBe('level.1_1.alone');
  });

  test('a manual car is taken through clutch, gear and accelerator', () => {
    const step = drive('first', 'manual');
    step({ look: 'rightShoulder' }, 1);
    expect(step({}, 1)).toEqual({ line: 'gears.go_clutch', lit: 'clutch' });
    expect(step({ clutch: 1 }, 1)).toEqual({ line: 'gears.go_gear', lit: 'gearKnob' });
    expect(step({ clutch: 1, gear: 1 }, 1)).toEqual({ line: 'gears.go_throttle', lit: 'accelerator' });
    expect(step({ clutch: 1, throttle: 1 }, 0.5)).toEqual({ line: 'gears.go_bite', lit: 'clutch' });
  });
});
