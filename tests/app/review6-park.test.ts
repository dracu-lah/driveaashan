/** Round 6: a gear car is parked by doing what the parking lines say, a little late. */
import { expect, test } from 'vitest';
import { createSession, type HudValues } from '../../src/app/levelSession.ts';
import { createYard } from '../../src/app/parking.ts';
import { createRecorder } from '../../src/sim/recorder.ts';
import type { DriveInput } from '../../src/sim/types.ts';
import { input, loadLevel } from '../drive/scene.ts';

const BEHIND = ['leftMirror', 'rightMirror', 'leftShoulder', 'rightShoulder', 'rear'] as const;
/** Steps between hearing and doing. */
const LATE = 24;

test.each(['park.1', 'park.7'])('%s with gears', (id) => {
  const { level, roads } = loadLevel(id);
  let held: Partial<DriveInput> = {};
  let shown!: HudValues;
  const cards: unknown[] = [];
  const session = createSession({
    scenes: [{ level, pass: 'A', variants: [level.passes[0]!.variants[0]!.id] }],
    roads, vehicle: 'small', gearbox: () => 'manual', recorder: createRecorder(),
    yard: createYard(() => ({ walking() {}, canWalk() {}, helper() {}, turn() {}, close() {} }) as never, () => {}),
    input: { read: () => input(held), reset: () => {}, release: () => {} },
    stage: { load: () => {}, draw: () => {} },
    screens: { hud: { update: (v) => (shown = v), look: () => {}, reset: () => {} }, showRewind: (c) => void cards.push(c), showReplay: () => {}, showPause: () => {}, showStop: () => {}, showResults: () => {}, close: () => {} },
  });
  session.refresh();
  let clutch = 0;
  let steer = 0;
  let parked = false;
  let looked = 0;
  const heard: (string | undefined)[] = [];
  /** Lines and lights from the word for R until the car backs. */
  const change: string[] = [];
  for (let i = 0; i < 60 * 150 && session.phase !== 'done' && !cards.length; i++) {
    heard.push(shown.hint?.key);
    let line = heard[heard.length - 1 - LATE];
    parked ||= line === 'park.guide.stop';
    if (parked) line = 'park.guide.stop';
    const { player } = session.run.world;
    const said = `${shown.hint?.key} ${shown.glow}`;
    if ((change.length || shown.hint?.key === 'gears.r_clutch') && player.speed > -0.15 && change.at(-1) !== said) change.push(said);
    const moving = Math.abs(player.speed);
    const part: Partial<DriveInput> = {};
    const stop = () => {
      clutch = 1;
      part.brake = 1;
    };
    const creep = () => {
      clutch = moving > 0.9 ? 1 : Math.max(0.35, clutch - 0.4 / 60);
      if (moving > 0.9) part.brake = 0.1;
      else part.throttle = 0.3;
    };
    if (line === 'gears.go_clutch') clutch = 1;
    else if (line === 'gears.go_gear') {
      clutch = 1;
      if (i % 20 === 0) part.gear = 1;
    } else if (line === 'gears.go_throttle') {
      clutch = 1;
      part.throttle = 0.3;
    } else if (line === 'gears.go_bite') {
      part.throttle = 0.3;
      clutch = Math.max(0.3, clutch - 0.4 / 60);
    } else if (line === 'gears.r_clutch') {
      stop();
    } else if (line === 'park.guide.r' || line === 'park.guide.past') {
      stop();
      // R is tapped only once the clutch is named and down.
      if (moving < 0.05 && change.length) {
        if (looked < BEHIND.length) part.look = BEHIND[looked++]!;
        else if (i % 30 === 0) part.gear = -1;
      }
    } else if (line === 'park.guide.stop') {
      steer = 0;
      stop();
      part.handbrake = moving < 0.05;
    } else {
      steer = line === 'park.guide.left' ? -1 : line === 'park.guide.right' ? 1 : 0;
      creep();
    }
    held = { ...part, clutch, steer };
    session.step();
  }
  expect(change[0]).toBe('gears.r_clutch clutch');
  expect(change.some((said) => said.endsWith(' gearKnob'))).toBe(true);
  expect(change).toContain('gears.go_bite clutch');
  expect(session.phase).toBe('done');
  expect(cards).toEqual([]);
  expect(session.run.world.mistakes).toEqual([]);
});
