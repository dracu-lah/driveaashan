import type { JSX } from '@solidjs/web';
import { Show } from 'solid-js';
import { BARS_LOCK, WHEEL_LOCK } from '../../input/wheel.ts';
import { Icon } from '../parts/Icon.tsx';
import type { IconName } from '../parts/icons.ts';
import type { ControlId } from './controls.ts';
import type { HudModel } from './index.ts';
import { SPECS } from './specs.ts';
import './control.css';

interface ControlProps {
  id: ControlId;
  model: HudModel;
  /** Drawn under the icon and word. */
  before?: JSX.Element;
  children?: JSX.Element;
}

/** One button of the driving HUD. `createHud` attaches the input layer to it. */
export function Control(props: ControlProps) {
  const spec = () => SPECS[props.id];
  const icon = (): IconName | undefined => (props.id === 'view' && props.model.viewLocked() ? 'viewLocked' : spec().icon);
  return (
    <button
      type="button"
      class={`control control-${props.id}`}
      tabindex="-1"
      data-key={spec().keys?.endsWith('+') ? props.model.t('hud.hold_key', { key: spec().keys!.slice(0, -1) }) : spec().keys}
      data-stays={props.id === 'clutch' && props.model.wheel() ? '' : undefined}
      data-turn={props.id === 'steer' && props.model.wheel() ? (props.model.bars ? BARS_LOCK : WHEEL_LOCK) : undefined}
      data-off={props.model.off(props.id)}
      data-glow={props.model.glow() === props.id}
      data-blink={props.model.blinks(props.id)}
      aria-label={props.model.t(spec().name)}
      ref={(element) => props.model.buttons.set(props.id, element)}
      onClick={() => props.model.press(props.id)}
      // A second finger gives no click, and the gear is tapped with a thumb on a pedal.
      onPointerDown={() => props.id === 'gear' && props.model.askGear()}
    >
      {props.before}
      <Show when={icon()}>
        <Icon name={icon()!} />
      </Show>
      <Show when={spec().word}>
        <span class="word">{props.model.t(spec().word!)}</span>
      </Show>
      {props.children}
    </button>
  );
}
