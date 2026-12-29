/** Round bushes and palms, drawn flat, for bands and maps. */
import './plants.css';

export function Bush(props: { x: number; y: number; size?: number }) {
  return (
    <g transform={`translate(${props.x} ${props.y}) scale(${props.size ?? 1})`}>
      <ellipse class="shade" cx="5" cy="4" rx="30" ry="8" />
      <circle class="bush-low" cx="-13" cy="-7" r="13" />
      <circle class="bush-low" cx="14" cy="-8" r="14" />
      <circle class="bush" cx="0" cy="-15" r="16" />
      <circle class="bush-lit" cx="-5" cy="-21" r="8" />
    </g>
  );
}

export function Palm(props: { x: number; y: number; size?: number }) {
  return (
    <g transform={`translate(${props.x} ${props.y}) scale(${props.size ?? 1})`}>
      <ellipse class="shade" cx="12" cy="2" rx="22" ry="5" />
      <path class="trunk" d="M0 2C2-22 4-40 11-60" />
      {[-165, -125, -75, -30, 5, 40].map((turn, i) => (
        <path class={i % 2 ? 'frond-lit' : 'frond'} d="M0 0C12-13 30-12 40 6C28 1 12 2 0 0Z" transform={`translate(11 -60) rotate(${turn + 20})`} />
      ))}
    </g>
  );
}
