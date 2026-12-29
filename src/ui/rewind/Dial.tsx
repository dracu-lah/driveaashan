import './dial.css';

/** The point of the half circle at `share`, 0 (left) to 1 (right). */
function at(share: number): string {
  const angle = Math.PI * (1 - Math.max(0, Math.min(1, share)));
  return `${(50 + 40 * Math.cos(angle)).toFixed(1)} ${(46 - 40 * Math.sin(angle)).toFixed(1)}`;
}

export function Dial(props: { value: number; limit: number; label: string }) {
  return (
    <div class="dial">
      <svg viewBox="0 0 100 52" aria-hidden="true" fill="none">
        <path class="rim" d="M10 46A40 40 0 0 1 90 46" />
        <path class="band" d={`M10 46A40 40 0 0 1 ${at(props.limit)}`} />
        <path class="needle" d={`M50 46L${at(props.value)}`} />
      </svg>
      <span>{props.label}</span>
    </div>
  );
}
