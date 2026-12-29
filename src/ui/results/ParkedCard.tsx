/** The numbers of a parked vehicle: room to the lines, angle and changes of direction. No time. */
import type { I18n } from '../../app/i18n.ts';
import type { Parked } from '../../sim/types.ts';

export function ParkedCard(props: { i18n: I18n; parked: Parked }) {
  return (
    <>
      <p>
        {props.i18n.t('results.parked_room', {
          left: props.parked.left.toFixed(2),
          right: props.parked.right.toFixed(2),
          angle: props.parked.degrees.toFixed(0),
        })}
      </p>
      <p>{props.i18n.t('results.parked_moves', { changes: String(props.parked.changes) })}</p>
    </>
  );
}
