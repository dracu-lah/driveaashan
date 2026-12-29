/** A few lines that work offline, and the way to the website's page where the game is served beside it. */
import { createSignal, onSettled, Show } from 'solid-js';
import { RECORDING } from '../../app/clarity.ts';
import type { I18n } from '../../app/i18n.ts';
import { privacySuffix } from '../../app/privacyText.ts';
import { COUNTING } from '../../app/visitorCount.ts';
import { Button } from '../parts/Button.tsx';
import { Consent } from '../parts/Consent.tsx';
import { openModal } from '../parts/modal.ts';
import { Screen } from '../parts/Screen.tsx';

export function PrivacyScreen(props: { i18n: I18n; onClose(): void }) {
  const [page, setPage] = createSignal('');
  let holder!: HTMLDivElement;
  onSettled(() => {
    openModal(holder.querySelector('dialog')!);
    // The website has the game in `play/`, so its page is one folder up. A game on its own has none.
    const address = `../${props.i18n.lang}/privacy/`;
    fetch(address)
      .then(async (answer) => answer.ok && (await answer.text()).includes('/privacy/"') && setPage(address))
      .catch(() => {});
  });

  return (
    <div ref={(element) => (holder = element)}>
      <Screen
        name="privacy"
        title={props.i18n.t('about.privacy')}
        onBack={props.onClose}
        actions={
          <Button primary onPress={() => props.onClose()}>
            {props.i18n.t('ui.back')}
          </Button>
        }
      >
        <p>{props.i18n.t(`privacy.short${privacySuffix(COUNTING, RECORDING)}`)}</p>
        <Show when={RECORDING}>
          <Consent i18n={props.i18n} />
        </Show>
        <Show when={page()}>
          <p>
            <a href={page()} target="_blank">
              {props.i18n.t('privacy.full')}
            </a>
          </p>
        </Show>
      </Screen>
    </div>
  );
}
