import { For } from 'solid-js';
import type { I18n } from '../../app/i18n.ts';
import { MarkTag } from '../parts/MarkTag.tsx';
import { Paper } from '../parts/Paper.tsx';
import type { KeyRow } from './keyRows.ts';
import './keyList.css';

export function KeyList(props: { i18n: I18n; rows: KeyRow[] }) {
  return (
    <Paper class="keys">
      <h2>{props.i18n.t('keys.title')}</h2>
      <table>
        <tbody>
          <For each={props.rows}>
            {(row) => (
              <tr>
                <th scope="row">
                  {props.i18n.t(row.name)} <MarkTag i18n={props.i18n} textKey={row.name} />
                </th>
                <td>{row.hold ? props.i18n.t('keys.held', { key: row.keys }) : row.keys}</td>
              </tr>
            )}
          </For>
        </tbody>
      </table>
    </Paper>
  );
}
