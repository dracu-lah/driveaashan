import type { HudModel } from './index.ts';
import { MIRRORS } from './mirrors.ts';
import './mirrors.css';

/** The frames the renderer draws open mirrors inside. */
export function MirrorFrames(props: { model: HudModel }) {
  return MIRRORS.map((id) => (
    <div class={`mirror-frame frame-${id}`} aria-hidden="true" data-open={props.model.open(id)} ref={(element) => props.model.frames.set(id, element)} />
  ));
}
