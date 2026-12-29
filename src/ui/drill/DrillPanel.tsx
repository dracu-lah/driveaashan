import { Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import type { TextKey } from '../../sim/types.ts';
import { Button } from '../parts/Button.tsx';
import { ClutchPlates } from './ClutchPlates.tsx';
import './panel.css';

export interface DrillRefs {
  rolled: HTMLElement;
  stops: HTMLElement;
  plates: HTMLElement;
}

export function DrillPanel(props: {
  i18n: I18n;
  title: TextKey;
  done: boolean;
  refs: DrillRefs;
  onAgain(): void;
  onList(): void;
}) {
  return (
    <>
      {/* The hint says what to do, so the name is only read out: on screen it reached the Pause button. */}
      <section class="drill-panel" aria-label={props.i18n.t(props.title)} hidden={props.done}>
        <p ref={(element) => (props.refs.rolled = element)} />
        <p ref={(element) => (props.refs.stops = element)} />
        <ClutchPlates label={props.i18n.t('drill.plates')} bite={props.i18n.t('drill.bite')} ref={(element) => (props.refs.plates = element)} />
      </section>
      <Show when={props.done}>
        <div class="drill-actions">
          <Button onPress={() => props.onAgain()}>{props.i18n.t('drill.again')}</Button>
          <Button onPress={() => props.onList()}>{props.i18n.t('drill.all')}</Button>
        </div>
      </Show>
    </>
  );
}
