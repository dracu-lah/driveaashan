import { Icon } from './Icon.tsx';
import './gearButton.css';

/** The way into settings, the same round button wherever it is. */
export function GearButton(props: { label: string; onPress(): void }) {
  return (
    <button type="button" class="gear-button" aria-label={props.label} onClick={() => props.onPress()}>
      <Icon name="gear" />
    </button>
  );
}
