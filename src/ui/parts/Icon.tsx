import { ICONS, type IconName } from './icons.ts';
import './icon.css';

export function Icon(props: { name: IconName }) {
  return <span class="icon" innerHTML={ICONS[props.name]} />;
}
