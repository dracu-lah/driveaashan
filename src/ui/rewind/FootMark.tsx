import './foot.css';

/** A right shoe over its pedal: lifted off the accelerator, or down on the brake. */
export function FootMark(props: { kind: 'lift' | 'brake' }) {
  return (
    <svg class={['foot-mark', props.kind]} viewBox="0 0 32 32" aria-hidden="true">
      <path class="pedal" d="M6 27h20" />
      <path class="shoe" d="M12 4h7c3 0 4 4 3 9l-2 8c-1 3-6 3-7 0l-2-9c-1-4-1-8 1-8z" />
      <path class="way" d={props.kind === 'lift' ? 'M27 18V6m-4 4 4-4 4 4' : 'M27 6v12m-4-4 4 4 4-4'} />
    </svg>
  );
}
