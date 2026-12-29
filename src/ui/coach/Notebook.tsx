/** Sayippu and Bittu guess what a horn or a flash means; the learner picks a careful act. */
import { createSignal, For, Show } from 'solid-js';
import { CHOICES, PAGES, type Choice } from '../../app/coachSayippu.ts';
import type { TextKey } from '../../sim/types.ts';
import { Button } from '../parts/Button.tsx';
import { Screen } from '../parts/Screen.tsx';

export function Notebook(props: { t(key: TextKey): string; close(): void }) {
  const [at, setAt] = createSignal(0);
  const [picked, setPicked] = createSignal<Choice | null>(null);
  const page = () => PAGES[at()]!;
  const last = () => at() === PAGES.length - 1;
  const turn = () => {
    if (last()) return props.close();
    setPicked(null);
    setAt(at() + 1);
  };
  const guess = (who: TextKey, line: TextKey) => (
    <p>
      <b>{props.t(who)}</b> {props.t(line)}
    </p>
  );

  return (
    <Screen
      name="coach"
      title={props.t('coach.book')}
      titleScrolls
      onBack={() => props.close()}
      actions={
        <>
          <Button onPress={() => props.close()}>{props.t('ui.back')}</Button>
          <Show when={picked()}>
            <Button primary onPress={turn}>
              {props.t(last() ? 'settings.done' : 'coach.next')}
            </Button>
          </Show>
        </>
      }
    >
      <p class="signal">{props.t(page().signal)}</p>
      {guess('coach.name.sayippu', page().sayippu)}
      {guess('coach.name.bittu', page().bittu)}
      <Show
        when={picked()}
        fallback={
          <>
            <p>{props.t('coach.choose')}</p>
            <div class="choices">
              <For each={CHOICES}>{(choice) => <Button onPress={() => setPicked(() => choice)}>{props.t(`coach.${choice}`)}</Button>}</For>
            </div>
          </>
        }
      >
        <div role="status">
          <p>{props.t(`coach.said.${picked()!}`)}</p>
          <p>
            <b>{props.t(picked() === page().safest ? 'coach.safest_yes' : `coach.safest.${page().safest}`)}</b>
          </p>
          <p class="note">{props.t(page().note)}</p>
        </div>
      </Show>
    </Screen>
  );
}
