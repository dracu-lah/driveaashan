/** A full licence text, read when it is first opened. */
import { createSignal } from 'solid-js';
import { read } from './aboutFiles.ts';

export function AboutText(props: { name: string; path: string; failed: string }) {
  const [text, setText] = createSignal('');
  const open = (element: HTMLDetailsElement) => {
    if (element.open && !text()) read(props.path).then(setText, () => setText(props.failed));
  };
  return (
    <details onToggle={(event) => open(event.currentTarget)}>
      <summary>{props.name}</summary>
      <pre>{text()}</pre>
    </details>
  );
}
