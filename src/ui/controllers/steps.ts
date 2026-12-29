/** The questions of "Set up your wheel", and the profiles their answers make. */
import {
  type ButtonName, createWatcher, emptyProfile, findSteer, type Found, type PedalBinding, type PedalName, type Profiles,
  type SteerBinding,
} from '../../input/gamepadProfile.ts';

export type Step =
  | { kind: 'left' }
  | { kind: 'right' }
  | { kind: 'pedal'; name: PedalName }
  | { kind: 'gear'; gear: number }
  | { kind: 'button'; name: ButtonName };

export const STEPS: readonly Step[] = [
  { kind: 'left' },
  { kind: 'right' },
  ...(['throttle', 'brake', 'clutch'] as const).map((name): Step => ({ kind: 'pedal', name })),
  ...[1, 2, 3, 4, 5, -1].map((gear): Step => ({ kind: 'gear', gear })),
  ...(
    ['up', 'down', 'horn', 'indicatorLeft', 'indicatorRight', 'lookLeft', 'lookRight', 'insideMirror', 'handbrake', 'view', 'pause'] as const
  ).map((name): Step => ({ kind: 'button', name })),
];

/** Gears and buttons answer themselves; the wheel and pedals wait for "Next". */
export const answersItself = (step: Step): boolean => step.kind === 'gear' || step.kind === 'button';

export function createAnswers() {
  const made: Profiles = {};
  let left = new Map<string, number[]>();
  let steer: Found<SteerBinding> | null = null;
  const profile = (id: string) => (made[id] ??= emptyProfile());

  return {
    made,
    /** False when nothing was moved, so the step stays. */
    take(step: Step, watcher: ReturnType<typeof createWatcher>): boolean {
      if (step.kind === 'left') {
        left = watcher.axes();
        return left.size > 0;
      }
      if (step.kind === 'right') {
        steer = findSteer(left, watcher.axes());
        if (steer) profile(steer.id).steer = steer.value;
        return steer !== null;
      }
      if (step.kind === 'pedal') {
        const found: Found<PedalBinding> | null = watcher.pedal((id, axis) => id === steer?.id && axis === steer.value.axis);
        if (found) profile(found.id).pedals[step.name] = found.value;
        return found !== null;
      }
      const found = watcher.button();
      if (!found) return false;
      if (step.kind === 'gear') profile(found.id).gears[step.gear] = found.value;
      else profile(found.id).buttons[step.name] = found.value;
      return true;
    },
  };
}
