import { render } from '@solidjs/web';
import { createSignal, Show } from 'solid-js';
import { Button } from '../parts/Button.tsx';

const KEY = 'KeyI';
/** Milliseconds "I stop here" waits for its second press. */
const ASKED_FOR = 4000;

interface StopHereWords {
  stop: string;
  /** Said on the button after the first press. */
  sure: string;
  /** Said while the handbrake is on outside the bay. */
  notIn: string;
}

/**
 * "I stop here" over the drive, by tap or by key, hidden while a card is open, and a word when Hand is
 * on outside the bay. The first press asks, the second stops. Returns what takes it away.
 */
export function showStopHere(parent: HTMLElement, words: StopHereWords, notIn: () => boolean, stop: () => void): () => void {
  const root = document.createElement('div');
  root.className = 'friend-stop';
  parent.append(root);
  const [asked, setAsked] = createSignal(false);
  const [out, setOut] = createSignal(false);
  let forget = 0;
  let armed = false;
  const press = (): void => {
    clearTimeout(forget);
    if (armed) return stop();
    armed = true;
    setAsked(true);
    forget = window.setTimeout(() => {
      armed = false;
      setAsked(false);
    }, ASKED_FOR);
  };
  const watch = window.setInterval(() => setOut(notIn()), 250);
  const dispose = render(
    () => (
      <>
        <Button hint="I" onPress={press}>{asked() ? words.sure : words.stop}</Button>
        <Show when={out()}>
          <p role="status">{words.notIn}</p>
        </Show>
      </>
    ),
    root,
  );
  const onKey = (event: KeyboardEvent) => {
    if (event.code === KEY && !event.repeat && root.checkVisibility()) press();
  };
  window.addEventListener('keydown', onKey);
  return () => {
    clearTimeout(forget);
    clearInterval(watch);
    window.removeEventListener('keydown', onKey);
    dispose();
    root.remove();
  };
}
