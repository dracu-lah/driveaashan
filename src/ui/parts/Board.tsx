import type { JSX } from '@solidjs/web';
import './board.css';

/** A flower as painted on lorry panels. */
function Rosette() {
  return (
    <svg class="rosette" viewBox="-12 -12 24 24" aria-hidden="true">
      {[0, 45, 90, 135, 180, 225, 270, 315].map((turn) => (
        <ellipse cx="0" cy="-6.4" rx="2.9" ry="4.6" transform={`rotate(${turn})`} />
      ))}
      <circle r="3" />
    </svg>
  );
}

/** The title of a screen, on a painted bus board that hangs from the eave. */
export function Board(props: { children: JSX.Element; small?: boolean }) {
  return (
    <div class={['board', { small: Boolean(props.small) }]}>
      <Rosette />
      {props.small ? <h2>{props.children}</h2> : <h1>{props.children}</h1>}
      <Rosette />
    </div>
  );
}
