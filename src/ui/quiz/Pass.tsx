import type { I18n } from '../../app/i18n.ts';
import { Badge } from './Badge.tsx';

/** The hidden card between two people. */
export function Pass(props: { i18n: I18n; seat: number; name: string; pad: boolean }) {
  /** The sentence on both sides of the name, whose place differs between languages. */
  const around = () => props.i18n.t(props.pad ? 'friends.passPad' : 'friends.pass', { name: '\n' }).split('\n');
  return (
    <div class="quiz-pass">
      <h2>
        {around()[0]}
        <Badge seat={props.seat} name={props.name} />
        {around()[1]}
      </h2>
      <p>{props.i18n.t('friends.hidden')}</p>
    </div>
  );
}
