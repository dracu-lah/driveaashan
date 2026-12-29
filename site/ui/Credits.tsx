import { For } from 'solid-js';
import type { PageContext } from './context.ts';
import { play } from './links.ts';

/** Our terms in short, the notices the data licences require, and a line for each file by others. */
export function Credits(props: { site: PageContext }) {
  const t = (key: string) => props.site.i18n.t(key);
  const terms = (file: string) => `${play(props.site)}licences/${file}`;
  const ours: [string, string, string][] = [
    ['credits.code', 'GNU AGPL 3.0 or later', 'LICENSE'],
    ['credits.art', 'CC BY-NC-SA 4.0', 'LICENSES/CC-BY-NC-SA-4.0.txt'],
    ['credits.roads', 'ODbL 1.0', 'LICENSES/ODbL-1.0.txt'],
    ['credits.name', '', 'TRADEMARKS.md'],
  ];
  return (
    <article class="band prose">
      <h1>{t('credits.title')}</h1>
      <p class="lead">{t('credits.lead')}</p>
      <h2>{t('credits.ours_h')}</h2>
      <ul>
        <For each={ours}>
          {([what, licence, file]) => (
            <li>
              {t(what)}
              {licence ? ': ' : '. '}
              <a href={terms(file)}>{licence || 'TRADEMARKS'}</a>
            </li>
          )}
        </For>
      </ul>
      <p>
        <a href={terms('NOTICE.md')}>{t('credits.full')}</a>
      </p>
      <h2>{t('credits.map_h')}</h2>
      <div lang="en">
        <p>
          Road data © OpenStreetMap contributors, available under the{' '}
          <a href="https://www.openstreetmap.org/copyright">Open Database License (ODbL) 1.0</a>.
        </p>
        <p>
          Road heights use values adapted from the Copernicus height model: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and ©
          Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The
          organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the
          Copernicus WorldDEM-30, and do not endorse this game.
        </p>
      </div>
      <h2>{t('credits.others_h')}</h2>
      <ul class="files" lang="en">
        <For each={props.site.credits}>
          {(file) => (
            <li>
              {file.attribution} (<a href={file.source}>source</a>, <a href={file.licenceUrl}>{file.licence}</a>)
            </li>
          )}
        </For>
      </ul>
      <p>
        <a href={terms('packages.json')}>{t('credits.packages')}</a>
      </p>
    </article>
  );
}
