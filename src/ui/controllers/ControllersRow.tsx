/** The settings row that opens the wheel setup over the settings. */
import { createSignal, Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import { Button } from '../parts/Button.tsx';
import { ControllersScreen } from './ControllersScreen.tsx';

export function ControllersRow(props: { i18n: I18n }) {
  const [open, setOpen] = createSignal(false);
  return (
    <section>
      <h2>{props.i18n.t('pads.heading')}</h2>
      <div class="buttons">
        <Button onPress={() => setOpen(true)}>{props.i18n.t('pads.title')}</Button>
      </div>
      <Show when={open()}>
        <ControllersScreen i18n={props.i18n} onClose={() => setOpen(false)} />
      </Show>
    </section>
  );
}
