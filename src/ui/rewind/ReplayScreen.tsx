/**
 * "See it again": a low strip under the replayed picture. It names the right
 * foot's clue, or in the other road user's seat takes the tap and marks when
 * they could first see the player.
 */
import { Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import type { ReplayView } from '../../app/replay.ts';
import { Button } from '../parts/Button.tsx';
import { MarkTag } from '../parts/MarkTag.tsx';
import { Screen } from '../parts/Screen.tsx';
import { FootMark } from './FootMark.tsx';
import { Timeline } from './Timeline.tsx';
import './replay.css';

export type ReplayAction = 'seat' | 'tap' | 'next' | 'back';

export function ReplayScreen(props: { i18n: I18n; view: ReplayView; onAct(action: ReplayAction): void }) {
  const tapping = () => props.view.seated && props.view.playing && props.view.line === 'rewind.tap_when';
  return (
    <Screen
      name="replay"
      onBack={() => props.onAct('back')}
      actions={
        <>
          <Show when={props.view.seatOffered}>
            <Button class="seat" onPress={() => props.onAct('seat')}>
              {props.i18n.t(props.view.seated ? 'rewind.my_seat' : 'rewind.their_seat')}
            </Button>
          </Show>
          <Show when={props.view.still}>
            <Button class="next" onPress={() => props.onAct('next')}>
              {props.i18n.t('rewind.next_picture')}
            </Button>
          </Show>
          <Show when={tapping()}>
            <Button primary class="tap" onPress={() => props.onAct('tap')}>
              {props.i18n.t('rewind.tap_see')}
            </Button>
          </Show>
          <Button primary={!tapping()} class="back" onPress={() => props.onAct('back')}>
            {props.i18n.t('ui.back')}
          </Button>
        </>
      }
    >
      <Show when={props.view.line}>
        <p class="replay-line" aria-live="polite">
          <Show when={props.view.foot}>
            <FootMark kind={props.view.foot!} />
          </Show>
          <span>{props.i18n.t(props.view.line!)}</span>
          <MarkTag i18n={props.i18n} textKey={props.view.line!} />
        </p>
      </Show>
      <Show when={props.view.marks}>
        <Timeline
          first={props.view.marks!.first!}
          firstLabel={props.i18n.t('rewind.first_mark')}
          tap={props.view.marks!.tap}
          tapLabel={props.i18n.t('rewind.tap_mark')}
        />
      </Show>
    </Screen>
  );
}
