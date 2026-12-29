import type { HudModel } from '../index.ts';
import './heavy.css';

/** The words of the two buttons a bus and a lorry add. */
export function HeavyWords(props: { id: 'holdSpeed' | 'door'; model: HudModel }) {
  if (props.id === 'door') {
    return (
      <>
        <span class="word door-open">{props.model.t('hud.door_open')}</span>
        <span class="word door-shut">{props.model.t('hud.door_shut')}</span>
      </>
    );
  }
  return (
    <>
      <span class="gear-letter" ref={(element) => (props.model.refs.holdGear = element)} />
      <span class="word">{props.model.t('hud.hold')}</span>
    </>
  );
}
