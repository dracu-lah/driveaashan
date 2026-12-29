import type { JSX } from '@solidjs/web';
import './paper.css';

/** A cream card with a running stitch and a kasavu edge. `tilt` in degrees, for cards nobody types in or scrolls. */
export function Paper(props: { class?: string; tilt?: number; children: JSX.Element }) {
  return (
    <section class={['paper', props.class]} style={`--tilt:${props.tilt ?? 0}deg`}>
      {props.children}
    </section>
  );
}
