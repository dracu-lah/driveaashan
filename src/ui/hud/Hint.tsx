import { createMemo, Show } from 'solid-js';
import { Icon } from '../parts/Icon.tsx';
import type { HudModel, HintState } from './index.ts';
import './hint.css';

export function Hint(props: { model: HudModel }) {
  const hint = createMemo((): HintState => JSON.parse(props.model.hint()));
  const mark = () => {
    const found = hint().key ? props.model.mark(hint().key!) : undefined;
    // Advice marks are left for the mistake card and the quiz, where there is time to read.
    return found === 'law' ? found : '';
  };
  return (
    <div class="hud-hint" ref={(element) => (props.model.refs.hint = element)} role="status" data-empty={!hint().key} data-waiting={hint().waiting} data-short={hint().short}>
      <span class="wait-icon">
        <Icon name="pause" />
      </span>
      <span class="tag" data-mark={mark()} textContent={mark() ? props.model.t(`tag.${mark()}`) : ''} />
      <span class="hint-text">
        <Show when={hint().key}>
          <span class="long">{props.model.t(hint().key!, hint().params)}</span>
          <span class="short">{props.model.short(hint().key!, hint().params)}</span>
        </Show>
      </span>
    </div>
  );
}
