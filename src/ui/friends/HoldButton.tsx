import type { JSX } from '@solidjs/web';

const HOLD_MS = 600;
const KEYS = ['Enter', 'Space'];

/** For the pass card: a passing hand does not start it. A gamepad's press, with no key or pointer, goes straight through. */
export function HoldButton(props: { onHeld(): void; children: JSX.Element }) {
  let timer = 0;
  let held = false;
  /** Event time of the press; null once it has been answered or dropped. */
  let since: number | null = null;
  const fire = () => {
    since = null;
    props.onHeld();
  };
  const down = (button: HTMLButtonElement, at: number) => {
    held = true;
    since = at;
    clearTimeout(timer);
    button.classList.add('holding');
    timer = window.setTimeout(fire, HOLD_MS);
  };
  /** A busy phone can handle the release before the timer: the events' own times decide. */
  const up = (button: HTMLButtonElement, at?: number) => {
    clearTimeout(timer);
    button.classList.remove('holding');
    if (at !== undefined && since !== null && at - since >= HOLD_MS) fire();
    since = null;
    // The click that follows a release comes before the next task.
    window.setTimeout(() => (held = false));
  };

  return (
    <button
      type="button"
      class="btn primary friend-hold"
      onPointerDown={(e) => down(e.currentTarget, e.timeStamp)}
      onPointerUp={(e) => up(e.currentTarget, e.timeStamp)}
      onPointerLeave={(e) => up(e.currentTarget)}
      onPointerCancel={(e) => up(e.currentTarget)}
      onKeyDown={(e) => {
        if (!KEYS.includes(e.code)) return;
        e.preventDefault();
        if (!e.repeat) down(e.currentTarget, e.timeStamp);
      }}
      onKeyUp={(e) => {
        if (!KEYS.includes(e.code)) return;
        e.preventDefault();
        up(e.currentTarget, e.timeStamp);
      }}
      onClick={() => !held && props.onHeld()}
    >
      <span>{props.children}</span>
    </button>
  );
}
