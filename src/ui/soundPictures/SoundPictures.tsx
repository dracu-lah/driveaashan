import { For } from 'solid-js';
import type { Chip } from './store.ts';
import './soundPictures.css';

export function SoundPictures(props: { chips: Chip[]; ref?: (element: HTMLUListElement) => void }) {
  return (
    <ul class="sound-pictures" role="log" ref={(element) => props.ref?.(element)}>
      <For each={props.chips}>{(chip) => <li data-chip={chip.key} data-side={chip.key.endsWith('.left') ? 'left' : 'right'}>{chip.text}</li>}</For>
    </ul>
  );
}
