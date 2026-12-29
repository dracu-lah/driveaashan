/** The live 3D road behind a screen. The game has its canvas here. */
export function World(props: { view: 'tilted' | 'driver'; s?: number; dim?: boolean }) {
  return (
    <iframe
      class={['world', { dim: Boolean(props.dim) }]}
      src={`./style-road.html?view=${props.view}&s=${props.s ?? 46}`}
      tabindex={-1}
      aria-hidden="true"
      title=""
    />
  );
}
