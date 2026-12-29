import type { HudModel } from '../index.ts';
import './airGauge.css';

/**
 * Air pressure as a number and a bar with a mark at the warning; low air hatches
 * the bar, so it does not need colour. The hint says the words.
 */
export function AirGauge(props: { model: HudModel }) {
  return (
    <div class="air-gauge" data-state="fine" role="img" aria-label={props.model.t('hud.air')} ref={(element) => (props.model.refs.air = element)}>
      <span class="air-number">
        <b ref={(element) => (props.model.refs.airValue = element)} /> <span class="air-unit">{props.model.t('hud.bar')}</span>
      </span>
      <span class="air-bar"><i /></span>
    </div>
  );
}
