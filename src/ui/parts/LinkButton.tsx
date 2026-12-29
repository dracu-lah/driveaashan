import type { JSX } from '@solidjs/web';
import './button.css';

/** A link that looks like a button, for going to another page. */
export function LinkButton(props: { href: string; primary?: boolean; class?: string; children: JSX.Element }) {
  return (
    <a href={props.href} class={['btn', props.class, { primary: Boolean(props.primary) }]}>
      <span>{props.children}</span>
    </a>
  );
}
