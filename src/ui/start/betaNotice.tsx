/** A test build's notice for a start that passes the title by. */
import { flush } from 'solid-js';
import { render } from '@solidjs/web';
import type { I18n } from '../../app/i18n.ts';
import { Button } from '../parts/Button.tsx';
import { openModal } from '../parts/modal.ts';
import { Screen } from '../parts/Screen.tsx';
import './betaNotice.css';

/** Resolves once the player has tapped it away. */
export function betaNotice(parent: HTMLElement, i18n: I18n): Promise<void> {
  const root = document.createElement('div');
  root.className = 'vd-ui';
  parent.append(root);
  return new Promise((done) => {
    const close = (): void => {
      root.querySelector('dialog')!.close();
      dispose();
      root.remove();
      done();
    };
    const dispose = render(
      () => (
        <Screen
          name="notice"
          onBack={close}
          actions={
            <Button primary onPress={close}>
              {i18n.t('beta.ok')}
            </Button>
          }
        >
          <p>{i18n.t('beta.notice')}</p>
        </Screen>
      ),
      root,
    );
    flush();
    openModal(root.querySelector('dialog')!);
  });
}
