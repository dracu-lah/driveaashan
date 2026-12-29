import { For } from 'solid-js';
import type { PageContext } from '../ui/context.ts';
import { FactSources } from './FactSources.tsx';
import type { Fact } from './guides.ts';

export function FactTable(props: { site: PageContext; title: string; facts: Fact[] }) {
  const t = (key: string) => props.site.i18n.t(key);
  return (
    <table aria-label={t(props.title)}>
      <tbody>
        <For each={props.facts}>
          {(fact) => (
            <tr>
              <th scope="row">
                {t(fact.key)}
                <FactSources site={props.site} fact={fact} />
              </th>
              <td>{t(`${fact.key}.v`)}</td>
            </tr>
          )}
        </For>
      </tbody>
    </table>
  );
}
