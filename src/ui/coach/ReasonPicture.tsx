/** The road from above: our car below, and what made us slow. */
import { Match, Switch } from 'solid-js';
import type { Reason } from '../../app/coachSayippu.ts';

export function ReasonPicture(props: { reason: Reason }) {
  return (
    <svg class="reason-picture" viewBox="0 0 80 60" aria-hidden="true">
      <path class="road" d="M22 60V34Q22 8 52 8H80V34H56Q48 34 48 42V60Z" />
      <rect class="ours" x="27" y="42" width="10" height="16" rx="3" />
      <Switch>
        <Match when={props.reason === 'hidden'}>
          <path class="bank" d="M48 60V42Q48 34 56 34H80V60Z" />
          <path class="hidden-road" d="M50 9 80 9V33H50Z" />
        </Match>
        <Match when={props.reason === 'walker'}>
          <circle class="other" cx="36" cy="22" r="5" />
          <path class="other-line" d="M36 27v9m-6-6h12m-10 12 4-6 4 6" />
        </Match>
        <Match when={props.reason === 'vehicle'}>
          <rect class="other" x="54" y="14" width="22" height="13" rx="3" />
          <path class="other-line" d="M52 21H42m4-4-4 4 4 4" />
        </Match>
      </Switch>
    </svg>
  );
}
