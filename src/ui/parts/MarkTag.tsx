import { Show } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import './mark.css';

/** Says whether a line is law or advice. Shows nothing for an unmarked line. */
export function MarkTag(props: { i18n: I18n; textKey: string }) {
  const mark = () => {
    const found = props.i18n.line(props.textKey)?.mark;
    return found === 'law' || found === 'advice' ? found : null;
  };
  return (
    <Show when={mark()}>
      <span class={`mark ${mark()}`}>{props.i18n.t(`tag.${mark()}`)}</span>
    </Show>
  );
}
