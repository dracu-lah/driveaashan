import './bar.css';

/** `share` is a length as a share of the longest, 0 to 1. */
export function Bar(props: { kind: string; label: string; share: number }) {
  return (
    <div class={`bar ${props.kind}`}>
      <span>{props.label}</span>
      <i style={`inline-size:${Math.round(Math.max(0.05, Math.min(1, props.share)) * 100)}%`} />
    </div>
  );
}
