/**
 * The clip and the look back at it. While watching, the whole screen is one
 * button: a tap anywhere, Space, Enter or a pad's A.
 */
import { createSignal, Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import type { TextKey } from '../../sim/types.ts';
import { Button } from '../parts/Button.tsx';
import { bindMenuKeys } from '../parts/modal.ts';
import { Paper } from '../parts/Paper.tsx';
import './spot.css';

export interface Said {
  /** The word for the tap, or nothing for a clip with no danger. */
  grade?: TextKey;
  line: TextKey;
  notes: TextKey[];
}

export function createWatchModel() {
  const [taps, setTaps] = createSignal(0);
  const [paused, setPaused] = createSignal(false);
  /** Set once the look back has reached its moment. */
  const [said, setSaid] = createSignal<Said | null>(null);
  const [looking, setLooking] = createSignal(false);
  return { taps, setTaps, paused, setPaused, said, setSaid, looking, setLooking, ring: undefined as HTMLElement | undefined, zoom: undefined as HTMLCanvasElement | undefined };
}

export type WatchModel = ReturnType<typeof createWatchModel>;

export function Watch(props: { i18n: I18n; model: WatchModel; n: number; of: number; tap(): void; next(): void; leave(): void }) {
  const t = (key: TextKey) => props.i18n.t(key);
  const keyTap = (event: KeyboardEvent): void => {
    if (event.code !== 'Space' && event.code !== 'Enter' && event.code !== 'NumpadEnter') return;
    event.preventDefault();
    if (event.type === 'keydown' && !event.repeat) props.tap();
  };
  return (
    <dialog class="spot-watch" aria-label={t('spot.title')} ref={(element) => bindMenuKeys(element, () => props.leave())}>
      <Show when={!props.model.looking()}>
        <button
          type="button"
          class="spot-tap"
          aria-label={t('spot.tap')}
          onPointerDown={() => props.tap()}
          // Listened to on the button itself: the dialog stops keys before Solid's own handlers hear them.
          ref={(element) => {
            element.addEventListener('keydown', keyTap);
            element.addEventListener('keyup', keyTap);
          }}
          // A pad's A clicks what has the focus; a pointer and the keys have tapped already.
          onClick={(event) => event.detail === 0 && props.tap()}
        >
          <span class="spot-say">{t(props.model.paused() ? 'spot.paused' : 'spot.tap')}</span>
          {/* Drawn anew at each tap, so its fade runs again. */}
          <Show when={props.model.taps()} keyed>
            {(count) => (
              <span class="spot-noted" role="status" data-count={String(count)}>
                {t('spot.tapped')}
              </span>
            )}
          </Show>
        </button>
      </Show>
      <div class="spot-head">
        <p class="spot-count">{props.i18n.t('spot.clip', { n: props.n, of: props.of })}</p>
        <Button onPress={() => props.leave()}>{t('spot.leave')}</Button>
      </div>
      <div class="spot-ring" hidden ref={(element) => (props.model.ring = element)} />
      <canvas class="spot-zoom" width="300" height="300" hidden aria-hidden="true" ref={(element) => (props.model.zoom = element)} />
      <Show when={props.model.looking()}>
        <div class="spot-foot">
          <Show when={props.model.said()} fallback={<p class="spot-count">{t('spot.again_look')}</p>} keyed>
            {(said) => (
              <Paper class="spot-said">
                <div role="status">
                  <Show when={said.grade}>
                    <strong>{t(said.grade!)}</strong>
                  </Show>
                  <p>{t(said.line)}</p>
                  {said.notes.map((note) => (
                    <p>{t(note)}</p>
                  ))}
                </div>
                <Button primary ref={(element) => queueMicrotask(() => element.focus())} onPress={() => props.next()}>
                  {t('spot.next')}
                </Button>
              </Paper>
            )}
          </Show>
        </div>
      </Show>
    </dialog>
  );
}
