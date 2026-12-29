import { For, Show } from 'solid-js';
import './setRow.css';
import './radioGroup.css';

interface RadioGroupProps {
  name: string;
  label?: string;
  /** Value and shown text. */
  options: [string, string][];
  value: string;
  onPick?(value: string): void;
}

export function RadioGroup(props: RadioGroupProps) {
  return (
    <div class="set-row" role="radiogroup" aria-labelledby={props.label ? `${props.name}-label` : undefined}>
      <Show when={props.label}>
        <span id={`${props.name}-label`}>{props.label}</span>
      </Show>
      <div class="choice">
        <For each={props.options}>
          {([value, text]) => (
            <label>
              <input type="radio" name={props.name} value={value} checked={value === props.value} onChange={() => props.onPick?.(value)} />
              <span>{text}</span>
            </label>
          )}
        </For>
      </div>
    </div>
  );
}
