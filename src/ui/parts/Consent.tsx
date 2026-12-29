/** Yes or no to the recording. `ask` is the one-time question; without it, the choice in the privacy screen. */
import { createSignal, Show } from 'solid-js';
import { answer, mayAsk, mayRecord, sayYesOrNo } from '../../app/clarity.ts';
import type { I18n } from '../../app/i18n.ts';
import './consent.css';

export function Consent(props: { i18n: I18n; ask?: boolean }) {
  const [given, setGiven] = createSignal(answer());
  const shown = props.ask ? mayAsk() : mayRecord();
  const button = (yes: boolean) => (
    <button
      type="button"
      class="btn"
      aria-pressed={props.ask ? undefined : given() === (yes ? 'yes' : 'no') ? 'true' : 'false'}
      onClick={() => {
        sayYesOrNo(yes);
        setGiven(yes ? 'yes' : 'no');
      }}
    >
      <span>{props.i18n.t(yes ? 'consent.yes' : 'consent.no')}</span>
    </button>
  );
  return (
    <Show when={shown && !(props.ask && given())}>
      <div class="consent" role="group" aria-label={props.i18n.t('consent.title')}>
        <p>{props.i18n.t('consent.ask')}</p>
        <div class="consent-answers">
          {button(true)}
          {button(false)}
        </div>
      </div>
    </Show>
  );
}
