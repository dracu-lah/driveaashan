/**
 * What the HUD of a bus or a lorry writes each frame, straight to the elements:
 * the air gauge, the door and "hold speed". `heavy.css` shows the buttons from
 * the marks put on the HUD here.
 */
import type { Door } from '../../../sim/types.ts';
import type { ControlId } from '../controls.ts';

export interface HeavyState {
  /** Bar. Absent without air brakes. */
  air?: number;
  airFull: number;
  airWarn: number;
  /** The brakes have started to fade. */
  hot: boolean;
  door: Door;
  holdSpeed: boolean;
  /** The gear "hold speed" has taken, 0 none. */
  gear: number;
}

export interface HeavyRefs {
  root: HTMLElement;
  air?: HTMLElement;
  airValue?: HTMLElement;
  holdGear?: HTMLElement;
}

/** Below this the vehicle counts as stopped, so the door button shows, km/h. */
const MOVING = 1;

export function updateHeavy(refs: HeavyRefs, buttons: Map<ControlId, HTMLButtonElement>, state: HeavyState, kmh: number): void {
  refs.root.toggleAttribute('data-moving', Math.abs(kmh) > MOVING);
  if (refs.root.dataset.door !== state.door) refs.root.dataset.door = state.door;
  buttons.get('holdSpeed')?.setAttribute('aria-pressed', String(state.holdSpeed));
  buttons.get('door')?.setAttribute('aria-pressed', String(state.door === 'open'));
  const gear = state.gear > 0 ? String(state.gear) : '';
  if (refs.holdGear && refs.holdGear.textContent !== gear) refs.holdGear.textContent = gear;

  const gauge = refs.air;
  if (!gauge) return;
  gauge.hidden = state.air === undefined;
  if (state.air === undefined) return;
  const word = state.air < state.airWarn ? 'low' : state.hot ? 'hot' : 'fine';
  if (gauge.dataset.state !== word) gauge.dataset.state = word;
  // Rounded down, so that "5" never shows under the warning.
  const bar = (Math.floor(state.air * 10) / 10).toFixed(1);
  if (refs.airValue!.textContent !== bar) {
    refs.airValue!.textContent = bar;
    gauge.style.setProperty('--share', String(Math.min(1, state.air / state.airFull)));
    gauge.style.setProperty('--warn', String(state.airWarn / state.airFull));
  }
}
