import type { Aside } from '../../app/company.ts';
import type { TextKey } from '../../sim/types.ts';
import './aside.css';

/** What the character riding along says, with the name. */
export function AsideLine(props: { t(key: TextKey): string; aside: Aside }) {
  return (
    <p class="aside-line">
      <b>{props.t(props.aside.who)}</b> {props.t(props.aside.text)}
    </p>
  );
}
