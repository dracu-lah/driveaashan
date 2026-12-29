/** A quiet offer on the start screen, never during a drive: a new version first, else installing. */
import { Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import type { Offline } from '../../app/offline.ts';
import { Button } from '../parts/Button.tsx';
import './appOffers.css';

export function AppOffers(props: { i18n: I18n; install: boolean; update: boolean; offline: Offline }) {
  return (
    <div class="app-offers">
      <Show when={props.update}>
        <p>{props.i18n.t('app.update_ready')}</p>
        <Button arrow onPress={() => props.offline.update()}>{props.i18n.t('app.update')}</Button>
      </Show>
      <Show when={props.install && !props.update}>
        <Button arrow onPress={() => props.offline.install()}>{props.i18n.t('app.install')}</Button>
      </Show>
    </div>
  );
}
