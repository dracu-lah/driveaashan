/** The title over the waiting road: the name, a signpost of choices and the limit line. */
import type { JSX } from '@solidjs/web';
import { For, Show } from 'solid-js';
import type { TextKey } from '../../sim/types.ts';
import { RECORDING } from '../../app/clarity.ts';
import { createI18n, LANGS, type I18n } from '../../app/i18n.ts';
import { Consent } from '../parts/Consent.tsx';
import '../parts/eave.css';
import { bindMenuKeys } from '../parts/modal.ts';
import { Logo } from './Logo.tsx';
import './title.css';

export function Title(props: { i18n: I18n; note?: TextKey; both?: boolean; ask?: boolean; children: JSX.Element }) {
  return (
    <dialog class="title-screen" aria-label={props.i18n.t('app.name')} ref={(element) => bindMenuKeys(element, () => {})}>
      <Logo name={props.i18n.t('app.name')} />
      <nav class="post">{props.children}</nav>
      <Show when={RECORDING && props.ask}>
        <Consent i18n={props.i18n} ask />
      </Show>
      {/* The camera keeps the road clear of whatever carries `screen-start`. */}
      <p class="screen-start">
        <Show when={props.both} fallback={props.i18n.t('title.limits')}>
          <For each={LANGS}>
            {(lang) => (
              <span class="limit-line" lang={lang}>
                {createI18n(lang).t('title.limits')}
              </span>
            )}
          </For>
        </Show>
        <Show when={import.meta.env.MODE === 'beta'}>
          <For each={LANGS}>
            {(lang) => (
              <span class="beta-line" lang={lang}>
                {createI18n(lang).t('beta.notice')}
              </span>
            )}
          </For>
        </Show>
        <Show when={props.note}>
          <br />
          <span role="status">{props.i18n.t(props.note!)}</span>
        </Show>
      </p>
    </dialog>
  );
}
