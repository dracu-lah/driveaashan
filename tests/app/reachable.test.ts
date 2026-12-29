/**
 * A phone player has only the buttons on the screen. So in every level, part and
 * vehicle, whatever the game asks for has a button there and a key: what the
 * careful driver presses, what a hint names or a glow lights, and what a beat,
 * a rule or a star waits for.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { careful } from '../../src/app/autopilot.ts';
import { levelControls } from '../../src/app/controls.ts';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';
import { habitLooks } from '../../src/sim/stars.ts';
import type { DriveInput, GearRequest, Gearbox, Level, LookTarget, VehicleId } from '../../src/sim/types.ts';
import { CAR_AUTOMATIC, CAR_CHOOSE, CAR_MANUAL, CLUTCH_DRILL, knobRequest, knobReverses, rideControls, type ControlId, type RideId } from '../../src/ui/hud/controls.ts';
import { SPECS } from '../../src/ui/hud/specs.ts';
import { stepVehicle } from '../../src/sim/vehicle/step.ts';
import { DT, makePlayer } from '../sim/vehicle/drive.ts';
import { play } from '../drive/drivers.ts';
import { loadLevel, sim } from '../drive/scene.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../content/${path}`, import.meta.url), 'utf8'));
const ids = readdirSync(new URL('../../content/levels', import.meta.url)).map((name) => name.replace('.json', ''));
const words: Record<string, { text: string }> = Object.assign(
  {},
  ...readdirSync(new URL('../../content/text/en', import.meta.url)).map((name) => read(`text/en/${name}`)),
);

const CARS: VehicleId[] = ['small', 'larger'];
const REST: DriveInput = {
  steer: 0, throttle: 0, brake: 0, frontBrake: 0, clutch: 0, handbrake: false, gear: null, look: null, indicator: null,
  horn: false, holdSpeed: false, door: null, beam: null,
};
/** A need is met by any one of these buttons. */
type Need = [why: string, any: ControlId[]];

/** The buttons that make a look: there is none behind, so a shoulder look is it. */
const buttonsFor = (look: LookTarget): ControlId[] =>
  (Object.keys(SPECS) as ControlId[]).filter((id) => {
    const input = SPECS[id].input;
    if (typeof input !== 'object' || !('look' in input)) return false;
    return look === 'rear' ? input.look.endsWith('Shoulder') : input.look === look;
  });

const GLOWS: Record<string, ControlId[][]> = {
  brake: [['brake', 'rearBrake', 'rearLever']],
  horn: [['horn']],
  mirror: [['roadMirror']],
  mirrors: [['leftMirror'], ['rightMirror']],
  insideMirror: [['insideMirror']],
  leftMirror: [['leftMirror']],
  rightMirror: [['rightMirror']],
  look: [['lookRight']],
  signal: [['signalLeft'], ['signalRight']],
  gear: [['gear', 'gearKnob']],
  handbrake: [['handbrake']],
  signalLeft: [['signalLeft']],
  beam: [['beam']],
};

/** What the words of a hint ask a hand to do. */
const NAMED: [RegExp, ControlId[][]][] = [
  [/\bhorn\b/i, [['horn']]],
  [/over (your |the )?(right |left )?shoulder|look (both ways|behind)/i, [['lookLeft', 'lookRight']]],
  [/signal (left|right)\b|\b(left|right) signal/i, [['signalLeft'], ['signalRight']]],
  [/handbrake/i, [['handbrake']]],
  [/reverse \(R\)|select R\b/i, [['gear', 'gearKnob']]],
];

function needs(level: Level, pass: Level['passes'][number], vehicle: VehicleId): Need[] {
  const { looks, family } = VEHICLES[vehicle];
  const found: Need[] = [];
  const add = (why: string, ...groups: ControlId[][]) => groups.forEach((any) => found.push([why, any]));
  // A look the vehicle has no way to make is not asked of it.
  const look = (why: string, target: LookTarget) => looks.includes(target) && add(why, buttonsFor(target));
  // A two-wheeler stands on a foot, not on a handbrake.
  const hand = (why: string) => family !== 'twoWheeler' && add(why, ['handbrake']);
  for (const { when, do: actions } of pass.beats) {
    if ('look' in when) look('beat look', when.look);
    if ('signalled' in when) add('beat signalled', ['signalLeft'], ['signalRight']);
    if ('handbrake' in when) hand('beat handbrake');
    if ('selector' in when) add('beat selector', ['gear', 'gearKnob']);
    for (const action of actions) {
      if ('glow' in action && action.glow !== 'off' && action.glow !== 'leftEdge') {
        if (action.glow === 'handbrake') hand('glow handbrake');
        else if (action.glow === 'insideMirror') look('glow insideMirror', 'insideMirror');
        else add(`glow ${action.glow}`, ...GLOWS[action.glow]!);
      }
      if (!('hint' in action)) continue;
      const text = words[action.hint]?.text ?? '';
      for (const [pattern, groups] of NAMED) {
        if (!pattern.test(text)) continue;
        if (groups[0]![0] === 'handbrake') hand(`hint ${action.hint}`);
        else add(`hint ${action.hint}`, ...groups);
      }
    }
  }
  const sides = (why: string, targets: LookTarget[]) => targets.forEach((target) => look(why, target));
  for (const rule of level.rules) {
    if (rule.passes && !rule.passes.includes(pass.id)) continue;
    if ('looks' in rule && rule.looks) sides(rule.type, rule.looks);
    if (rule.type === 'reversedWithoutLook') look(rule.type, 'rear');
    if (rule.type === 'turnSignal' || rule.type === 'passSignal') add(rule.type, ['signalLeft'], ['signalRight']);
    if (rule.type === 'noShortHorn') add(rule.type, ['horn']);
  }
  for (const habit of level.stars.careful) {
    if (habit.passes && !habit.passes.includes(pass.id)) continue;
    if (habit.type === 'lookedBefore') sides('star', habitLooks(habit, level));
    if (habit.type === 'signalled' || habit.type === 'signalAfterMirror') add('star signal', ['signalLeft'], ['signalRight']);
    if (habit.type === 'parkedWheels') hand('star parkedWheels');
  }
  if (pass.endOnHandbrake) hand('ends on the handbrake');
  if (pass.lines?.some((line) => line.kind === 'rail')) {
    hand('rail line');
    sides('rail line', ['leftShoulder', 'rightShoulder']);
  }
  return found;
}

/** The buttons the careful driver's inputs stand for, over a whole part. */
function driven(level: Level, pass: Level['passes'][number], vehicle: VehicleId, gearbox: Gearbox): Need[] {
  const run = sim({ levelId: level.id, pass: pass.id, variant: pass.variants[0]!.id, vehicle, gearbox });
  const found = new Map<string, Need>();
  const add = (why: string, any: ControlId[]) => found.set(why, [why, any]);
  play(run, (scene) => {
    const input = careful(scene);
    if (input.look) add(`drive look ${input.look}`, input.look === 'rear' ? [] : buttonsFor(input.look));
    if (input.indicator && input.indicator !== 'off') add(`drive signal ${input.indicator}`, [input.indicator === 'left' ? 'signalLeft' : 'signalRight']);
    if (input.handbrake && VEHICLES[vehicle].family !== 'twoWheeler') add('drive handbrake', ['handbrake']);
    if (input.horn) add('drive horn', ['horn']);
    if (input.holdSpeed) add('drive holdSpeed', ['holdSpeed']);
    if (input.door) add('drive door', ['door']);
    return input;
  }, 60);
  return [...found.values()];
}

/** The dipper is added by the screen itself, on a level that judges the beam. */
function onScreen(level: Level, vehicle: VehicleId, gearbox: Gearbox): Set<ControlId> {
  const screen = driving(level, vehicle, gearbox);
  if (level.rules.some((rule) => rule.type === 'highBeamAtOthers')) screen.add('beam');
  return screen;
}

function driving(level: Level, vehicle: VehicleId, gearbox: Gearbox): Set<ControlId> {
  if (level.drill) return new Set(CLUTCH_DRILL);
  if (!CARS.includes(vehicle)) return new Set(rideControls(vehicle as RideId, gearbox === 'manual'));
  const { now, later } = levelControls(level, gearbox);
  const car = gearbox === 'manual' ? CAR_MANUAL : CAR_AUTOMATIC;
  return new Set([...now, ...later].filter((id) => car.includes(id)));
}

const boxes = (vehicle: VehicleId): Gearbox[] =>
  vehicle === 'motorcycle' ? ['manual'] : vehicle === 'scooter' ? ['auto'] : ['auto', 'manual'];

describe.each(ids)('%s', (id) => {
  const { level } = loadLevel(id);
  const vehicles = level.drill ? (['small'] as VehicleId[]) : (level.vehicles ?? [level.defaults.vehicle]);

  test('asks for nothing that has no button and key', () => {
    const missing = new Set<string>();
    for (const vehicle of vehicles) {
      for (const pass of level.passes) {
        // The two cars have the same buttons, so one of them drives.
        const drives = level.drill || vehicle === 'larger' ? [] : driven(level, pass, vehicle, vehicle === 'motorcycle' ? 'manual' : 'auto');
        for (const gearbox of level.drill ? (['manual'] as Gearbox[]) : boxes(vehicle)) {
          const screen = onScreen(level, vehicle, gearbox);
          for (const [why, any] of [...needs(level, pass, vehicle), ...drives]) {
            // A manual's knob has R, so it stands for the gear lever.
            const met = any.some((button) => (screen.has(button) || (button === 'gear' && screen.has('gearKnob'))) && SPECS[button].keys !== '');
            if (!met) missing.add(`${pass.id} ${vehicle} ${gearbox}: ${why} (${any.join(' or ') || 'no button'})`);
          }
        }
      }
    }
    expect([...missing]).toEqual([]);
  }, 300_000);
});

/** Every vehicle with a reverse, by each gearbox: R and back, by what a thumb can press. */
describe.each(Object.values(VEHICLES).filter((vehicle) => vehicle.reverseGear > 0).map((vehicle) => vehicle.id))('%s', (id) => {
  const car = CARS.includes(id);
  test.each(car ? (['auto', 'choose', 'manual'] as const) : (['auto', 'manual'] as const))('%s: reverse is reached from the screen, and left again', (gearbox) => {
    const vehicle = VEHICLES[id];
    const ride: RideId = vehicle.family === 'threeWheeler' ? 'auto' : 'bus';
    const screen = car ? { auto: CAR_AUTOMATIC, choose: CAR_CHOOSE, manual: CAR_MANUAL }[gearbox] : rideControls(ride, gearbox === 'manual');
    const player = makePlayer();
    const step = (gear: GearRequest | null) =>
      stepVehicle(player, { ...REST, gear, clutch: gearbox === 'manual' ? 1 : 0, brake: 1 }, vehicle, { slope: 0, limit: 20, brakeScale: 1, gearbox, ayMax: vehicle.ayMax, aim: null }, DT);
    if (gearbox === 'manual') player.gear = 0;
    step(null);
    // The lever button asks for the other of D and R; the knob goes by the letter it shows.
    const lever = () => (player.selector === 'R' ? 'D' : 'R') as GearRequest;
    const knob = screen.includes('gearKnob') && knobReverses(screen, car ? undefined : ride);
    expect(knob || screen.includes('gear')).toBe(true);
    step(knob ? knobRequest(false, 'N', true) : lever());
    expect(player.selector).toBe('R');
    step(knob ? knobRequest(true, 'R', true) : lever());
    expect(player.selector).toBe(knob ? 'N' : 'D');
  });
});

test('the knob asks for reverse only below neutral, and only where it has it', () => {
  expect(knobRequest(false, '1', true)).toBe('down');
  expect(knobRequest(false, 'N', false)).toBe('down');
  expect(knobRequest(false, 'R', true)).toBeNull();
});

test('a town and a parking ground keep the gear button', () => {
  const without = ids.filter((id) => /^(town|park)\./.test(id) && !levelControls(loadLevel(id).level, 'auto').now.includes('gear'));
  expect(without).toEqual([]);
});
