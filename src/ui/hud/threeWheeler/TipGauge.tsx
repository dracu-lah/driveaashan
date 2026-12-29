import type { HudModel } from '../index.ts';
import './tipGauge.css';

/**
 * How near an auto-rickshaw is to lifting a wheel, seen from behind. It leans
 * towards the outside of the bend, the bar fills towards a mark, and a word says
 * what to do once the wheel is up: none of it needs colour. The HUD writes the
 * values straight to the elements.
 */
export function TipGauge(props: { model: HudModel }) {
  return (
    <div class="tip-gauge" data-state="calm" role="img" aria-label={props.model.t('hud.tipping')} ref={(element) => (props.model.refs.tip = element)}>
      <svg viewBox="0 0 48 36" aria-hidden="true">
        <path class="tip-ground" d="M2 33H46" />
        <g class="tip-auto">
          <path d="M12 27V13Q12 5 24 5T36 13V27Z" />
          <path class="tip-window" d="M17 13h14v6H17z" />
          <rect x="8" y="23" width="6" height="10" rx="2" />
          <rect x="34" y="23" width="6" height="10" rx="2" />
        </g>
      </svg>
      <span class="tip-bar"><i /></span>
      <span class="word tip-word">{props.model.t('hud.ease_off')}</span>
    </div>
  );
}
