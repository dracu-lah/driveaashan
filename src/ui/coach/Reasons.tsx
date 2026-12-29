/** Why we slowed, picked from three pictures. A wrong one is only looked at again. */
import { createSignal, For, Show } from 'solid-js';
import { REASONS, type Reason } from '../../app/coachSayippu.ts';
import type { TextKey } from '../../sim/types.ts';
import { Button } from '../parts/Button.tsx';
import { Screen } from '../parts/Screen.tsx';
import { ReasonPicture } from './ReasonPicture.tsx';

export function Reasons(props: { t(key: TextKey): string; right: Reason; next(): void; menu(): void }) {
  const [picked, setPicked] = createSignal<Reason | null>(null);
  const solved = () => picked() === props.right;

  return (
    <Screen
      name="coach"
      title={props.t('coach.why')}
      actions={
        <>
          <Button onPress={() => props.menu()}>{props.t('ui.back')}</Button>
          <Button primary disabled={!solved()} onPress={() => props.next()}>
            {props.t('coach.next')}
          </Button>
        </>
      }
    >
      <div class="reasons">
        <For each={REASONS}>
          {(reason) => (
            <button type="button" class="reason" aria-pressed={picked() === reason ? 'true' : 'false'} onClick={() => void setPicked(reason)}>
              <ReasonPicture reason={reason} />
              <span>{props.t(`coach.reason.${reason}`)}</span>
            </button>
          )}
        </For>
      </div>
      <p role="status">
        <Show when={picked()}>{props.t(solved() ? 'coach.right' : 'coach.again_look')}</Show>
      </p>
    </Screen>
  );
}
