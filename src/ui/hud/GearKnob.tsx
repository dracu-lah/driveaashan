import { knobRequest, knobReverses } from './controls.ts';
import type { HudModel } from './index.ts';
import { SPECS } from './specs.ts';
import './gearKnob.css';

/** A shorter slide than this is a tap. */
const FLICK = 16;

/** The manual's knob: flick up or down, or tap its upper or lower half. */
export function GearKnob(props: { model: HudModel }) {
  const foot = () => props.model.ride === 'motorcycle';
  const reverses = () => knobReverses(props.model.controls, props.model.ride);
  let startY = 0;
  let pointer: number | null = null;
  const down = (event: PointerEvent & { currentTarget: HTMLElement }): void => {
    event.preventDefault();
    pointer = event.pointerId;
    startY = event.clientY;
    event.currentTarget.setPointerCapture(pointer);
  };
  const up = (event: PointerEvent & { currentTarget: HTMLElement }): void => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    const slid = event.clientY - startY;
    const box = event.currentTarget.getBoundingClientRect();
    const upward = Math.abs(slid) >= FLICK ? slid < 0 : event.clientY < box.top + box.height / 2;
    // A motorcycle's foot gears go down for the next gear, so the thumb does too.
    const request = knobRequest(upward !== foot(), props.model.gear(), reverses());
    if (request !== null) props.model.flick(request);
  };

  return (
    <button
      type="button"
      class={['control', 'control-gearKnob', { foot: foot() }]}
      tabindex="-1"
      data-key={SPECS.gearKnob.keys}
      data-off={props.model.off('gearKnob')}
      data-glow={props.model.glow() === 'gearKnob'}
      aria-label={`${props.model.t(foot() ? 'hud.gear_down' : 'hud.gear_up')} / ${props.model.t(foot() ? 'hud.gear_up' : 'hud.gear_down')}`}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={() => (pointer = null)}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span aria-hidden="true">{foot() ? '\u25B2 \u22121' : '\u25B2'}</span>
      <span class="gear-letter" textContent={props.model.gear()} />
      <span aria-hidden="true">{foot() ? '\u25BC +1' : reverses() && props.model.gear() === 'N' ? '\u25BC R' : '\u25BC'}</span>
    </button>
  );
}
