/** The screens of the brake-only drives: the two choices, the shared card, the reasons and the notebook. */
import { createSignal, flush, Match, Switch } from 'solid-js';
import { render } from '@solidjs/web';
import type { Reason } from '../../app/coachSayippu.ts';
import type { I18n, Params } from '../../app/i18n.ts';
import type { ScoldingStrength } from '../../app/stopScene.ts';
import type { Act } from '../../sim/cards.ts';
import type { TextKey } from '../../sim/types.ts';
import { Button } from '../parts/Button.tsx';
import { CardLine } from '../parts/CardLine.tsx';
import { openModal } from '../parts/modal.ts';
import { Screen } from '../parts/Screen.tsx';
import { Notebook } from './Notebook.tsx';
import { Reasons } from './Reasons.tsx';
import './coach.css';

interface CoachScreens {
  i18n: I18n;
  strength(): ScoldingStrength;
  drive(): void;
  retry(): void;
  next(): void;
  menu(): void;
  back(): void;
}

/** His card: what the player's job was, what happened, what to do next time. */
interface Late {
  act: Act;
  job: TextKey;
  reason: TextKey;
  next: TextKey;
  params: Params;
  joke: TextKey;
}

type Shown =
  | { name: 'menu' | 'book' | 'done' | 'none' }
  | ({ name: 'late' } & Late)
  | { name: 'ask'; right: Reason };

export function showCoach(parent: HTMLElement, options: CoachScreens) {
  const root = document.createElement('div');
  parent.append(root);
  const t = (key: TextKey) => options.i18n.t(key);
  const [shown, setShown] = createSignal<Shown>({ name: 'none' }, { equals: false });

  const show = (next: Shown): void => {
    setShown(next);
    flush();
    const dialog = root.querySelector('dialog');
    if (dialog && !dialog.open) openModal(dialog);
  };
  const button = (key: TextKey, onPress: () => void, primary = false) => (
    <Button primary={primary} onPress={onPress}>
      {t(key)}
    </Button>
  );

  render(
    () => (
      <Switch>
        <Match when={shown().name === 'menu'}>
          <Screen name="coach" title={t('coach.title')} onBack={options.back} actions={button('ui.back', options.back)}>
            {button('coach.drive', options.drive, true)}
            {button('coach.book', () => show({ name: 'book' }))}
          </Screen>
        </Match>
        <Match when={shown().name === 'late' && (shown() as Extract<Shown, { name: 'late' }>)}>
          {(late) => (
            <Screen
              name="coach-late"
              actions={
                <>
                  {button('ui.back', options.menu)}
                  {button('ui.try_again', options.retry, true)}
                </>
              }
            >
              <p class="job">{t(late().job)}</p>
              <CardLine
                i18n={options.i18n}
                card={{ color: 'red', word: options.strength() === 'gentle' ? 'card.red.gentle' : 'card.red', about: `card.act.${late().act}` }}
              />
              <p>{t(late().reason)}</p>
              <p class="next-time">{options.i18n.t(late().next, late().params)}</p>
              <p>
                <b>{t('coach.name.sayippu')}</b> {t(late().joke)}
              </p>
            </Screen>
          )}
        </Match>
        <Match when={shown().name === 'ask' && (shown() as Extract<Shown, { name: 'ask' }>)}>
          {(ask) => <Reasons t={t} right={ask().right} next={options.next} menu={options.menu} />}
        </Match>
        <Match when={shown().name === 'book'}>
          <Notebook t={t} close={options.menu} />
        </Match>
        <Match when={shown().name === 'done'}>
          <Screen name="coach" title={t('coach.title')} onBack={options.menu} actions={button('ui.back', options.menu, true)}>
            <p>{t('coach.done')}</p>
          </Screen>
        </Match>
      </Switch>
    ),
    root,
  );

  return {
    menu: () => show({ name: 'menu' }),
    late: (card: Late) => show({ name: 'late', ...card }),
    ask: (right: Reason) => show({ name: 'ask', right }),
    done: () => show({ name: 'done' }),
    close: () => show({ name: 'none' }),
  };
}
