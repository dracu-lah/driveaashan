/** A paper star lamp: ten folded faces when lit, a dotted outline when not. */
import './lampStar.css';

const point = (i: number, r: number): string => {
  const turn = (i / 10) * Math.PI * 2;
  return `${(Math.sin(turn) * r).toFixed(1)} ${(-Math.cos(turn) * r).toFixed(1)}`;
};
const rim = Array.from({ length: 10 }, (_, i) => point(i, i % 2 ? 10.5 : 22));

export function LampStar(props: { lit: boolean; size?: number }) {
  return (
    <svg class={['lamp', { lit: props.lit }]} style={`--size:${props.size ?? 24}px`} viewBox="-25 -25 50 50" aria-hidden="true">
      <polygon class="rim" points={rim.join(' ')} />
      {props.lit && rim.map((from, i) => <polygon class={i % 2 ? 'fold' : 'face'} points={`0 0 ${from} ${rim[(i + 1) % 10]}`} />)}
      {props.lit && <circle class="heart" r="4.2" />}
    </svg>
  );
}
