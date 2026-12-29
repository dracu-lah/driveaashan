import './setRow.css';
import './toggle.css';

interface ToggleProps {
  name: string;
  label: string;
  checked: boolean;
  onToggle?(checked: boolean): void;
}

export function Toggle(props: ToggleProps) {
  return (
    <label class="set-row switch">
      <span>{props.label}</span>
      <input type="checkbox" role="switch" name={props.name} checked={props.checked} onChange={(event) => props.onToggle?.(event.currentTarget.checked)} />
    </label>
  );
}
