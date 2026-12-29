import { For } from 'solid-js';
import type { PageContext } from '../ui/context.ts';
import { FactSources } from './FactSources.tsx';
import type { Fact } from './guides.ts';

export function FactList(props: { site: PageContext; facts: Fact[] }) {
  return (
    <ul>
      <For each={props.facts}>
        {(fact) => (
          <li>
            {props.site.i18n.t(fact.key)}
            <FactSources site={props.site} fact={fact} />
          </li>
        )}
      </For>
    </ul>
  );
}
