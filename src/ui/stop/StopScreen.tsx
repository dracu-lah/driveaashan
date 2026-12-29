/** Who speaks and what, under the frozen road. A tap anywhere goes on or answers. */
import { For, onSettled, Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import type { StopCard } from '../../app/stopScene.ts';
import { AsideLine } from '../parts/AsideLine.tsx';
import { Button } from '../parts/Button.tsx';
import { CardLine } from '../parts/CardLine.tsx';
import { Screen } from '../parts/Screen.tsx';
import './stop.css';

export function StopScreen(props: { i18n: I18n; card: StopCard; onAct(action: 'tap' | 'skip' | 'go'): void }) {
  let words!: HTMLDivElement;
  onSettled(() => {
    const dialog = words.closest('dialog')!;
    const tap = (event: MouseEvent) => {
      if (!(event.target as Element).closest('button')) props.onAct('tap');
    };
    dialog.addEventListener('click', tap);
    return () => dialog.removeEventListener('click', tap);
  });
  const ends = () => props.card.step === 'drive' || props.card.step === 'retry';

  return (
    <Screen
      name="stop"
      actions={
        <>
          <Show when={props.card.step === 'next'}>
            <Button onPress={() => props.onAct('skip')}>{props.i18n.t('stop.skip')}</Button>
          </Show>
          <Button primary onPress={() => props.onAct(ends() ? 'go' : 'tap')}>
            {props.i18n.t(props.card.step === 'next' ? 'stop.next' : props.card.step === 'ask' ? 'stop.look' : props.card.step === 'drive' ? 'stop.drive_on' : 'ui.try_again')}
          </Button>
        </>
      }
    >
      <div class="stop-words" aria-live="polite" ref={(element) => (words = element)}>
        <Show when={props.card.speaker}>
          <p class="speaker">{props.i18n.t(props.card.speaker!)}</p>
        </Show>
        {/* At the end: one badge beside the one line to keep. */}
        <Show when={props.card.badge} fallback={<For each={props.card.lines}>{(key) => <p class="said">{props.i18n.t(key)}</p>}</For>}>
          {(badge) => (
            <CardLine i18n={props.i18n} card={badge()}>
              <p class="said">{props.i18n.t(props.card.lines[0]!)}</p>
            </CardLine>
          )}
        </Show>
        <Show when={props.card.aside}>{(aside) => <AsideLine t={(key) => props.i18n.t(key)} aside={aside()} />}</Show>
      </div>
    </Screen>
  );
}
