import './badge.css';

/** A player's colour and shape, so that names can be told apart without reading. */
export function Badge(props: { seat: number; name: string }) {
  return (
    <span class={`badge seat-${props.seat}`}>
      <i aria-hidden="true" />
      {props.name}
    </span>
  );
}
