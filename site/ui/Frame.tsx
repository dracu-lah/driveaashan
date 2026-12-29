import type { JSX } from '@solidjs/web';
import { Show } from 'solid-js';
import { Consent } from './Consent.tsx';
import type { PageContext } from './context.ts';
import { Footer } from './Footer.tsx';
import { Header } from './Header.tsx';

export function Frame(props: { site: PageContext; children: JSX.Element }) {
  return (
    <>
      <a class="skip" href="#main">
        {props.site.i18n.t('nav.skip')}
      </a>
      <Show when={props.site.recording}>
        <Consent site={props.site} ask />
      </Show>
      <Header site={props.site} />
      <main id="main">{props.children}</main>
      <Footer site={props.site} />
    </>
  );
}
