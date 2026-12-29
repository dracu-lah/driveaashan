import './logo.css';

const ROAD = 'M-20 152C60 176 96 118 176 124S270 172 350 128';

/** The name painted like a bus name, on a road that bends. */
export function Logo(props: { name: string }) {
  const words = () => props.name.replace(/([a-z])([A-Z])/, '$1 $2').split(' ');
  return (
    <h1 class="logo" aria-label={props.name}>
      <svg viewBox="0 0 330 178" aria-hidden="true">
        <path class="road" d={ROAD} />
        <path class="dash" d={ROAD} />
        <g transform="rotate(-4 150 80)">
          <text class="name under" x="166" y="101">{words()[0]}</text>
          <text class="name" x="166" y="95">{words()[0]}</text>
        </g>
        <g transform="translate(222 138) rotate(-7)">
          <path class="plate" d="M-70-23H74L66 23H-78Z" />
          <path class="plate-line" d="M-64-18H67L61 18H-71Z" />
          <text class="second" x="-2" y="10">{words()[1]}</text>
        </g>
      </svg>
    </h1>
  );
}
