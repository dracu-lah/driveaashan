import { For } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import type { CoachPose } from '../../sim/vehicle/coach.ts';
import './picture.css';

/** The pedals from left to right, as the feet find them. */
const PEDALS = [
  ['clutch', 'gearCoach.pedal.clutch'],
  ['brake', 'hud.brake'],
  ['accelerator', 'hud.go'],
] as const;

export interface Picture {
  /** Where the renderer draws the hands and feet. Nothing is painted behind it here. */
  element: HTMLElement;
  /** Marks the pedal in use. */
  paint(pose: CoachPose): void;
}

/** The window onto the 3D hands and feet, with the pedals named. */
export function CoachPicture(props: { i18n: I18n; ref(picture: Picture): void }) {
  const names = new Map<string, HTMLElement>();
  const bind = (element: HTMLElement): void => {
    props.ref({
      element,
      paint(pose) {
        const braking = pose.rightFoot.on === 'brake' && pose.rightFoot.press > 0;
        names.get('clutch')?.toggleAttribute('data-lit', pose.clutch > 0.05);
        names.get('brake')?.toggleAttribute('data-lit', braking);
        names.get('accelerator')?.toggleAttribute('data-lit', pose.rightFoot.lit && !braking);
      },
    });
  };
  return (
    <div class="coach-picture" ref={bind}>
      <div class="coach-pedals">
        <For each={PEDALS}>
          {([name, key]) => (
            <span class="coach-pedal" ref={(element) => names.set(name, element)}>
              {props.i18n.t(key)}
            </span>
          )}
        </For>
      </div>
    </div>
  );
}
