import './plates.css';

/**
 * The two clutch plates, side on: the engine's and the gearbox's. `--pedal` (0 to
 * 1) sets the gap and `data-state` the colour; both are written straight to it.
 */
export function ClutchPlates(props: { label: string; bite: string; ref: (element: HTMLElement) => void }) {
  return (
    <div class="clutch-plates" role="img" aria-label={props.label} data-state="apart" ref={props.ref}>
      <span class="plate plate-engine" />
      <span class="plate plate-gearbox" />
      <span class="bite-word">{props.bite}</span>
    </div>
  );
}
