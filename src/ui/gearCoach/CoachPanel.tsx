import type { I18n } from '../../app/i18n.ts';
import { CoachPicture, type Picture } from './CoachPicture.tsx';
import './panel.css';

export interface PanelRefs {
  root: HTMLElement;
  picture: Picture;
  word: HTMLElement;
  /** Engine speed, drawn as `stroke-dashoffset` of a length of 1. */
  rpm: SVGPathElement;
}

/** The small panel of the drive. It takes no touch: a thumb on it steers. */
export function CoachPanel(props: { i18n: I18n; refs: PanelRefs }) {
  return (
    <div class="coach-panel" aria-hidden="true" ref={(element) => (props.refs.root = element)}>
      <CoachPicture i18n={props.i18n} ref={(picture) => (props.refs.picture = picture)} />
      <div class="coach-strip">
        <svg class="coach-rpm" viewBox="0 0 168 6" preserveAspectRatio="none">
          <path class="track" d="M2 5 Q84 -1 166 5" />
          <path class="level" d="M2 5 Q84 -1 166 5" pathLength="1" ref={(element) => (props.refs.rpm = element)} />
        </svg>
        <span class="coach-word" ref={(element) => (props.refs.word = element)} />
      </div>
    </div>
  );
}
