import { For } from 'solid-js';

const SIZES = [[640, 360], [360, 640]] as const;

/** Every screen in both languages and sizes, and the game's road. */
export function Gallery(props: { screens: string[] }) {
  return (
    <main class="gallery">
      <h1>DriveAashan: style sample</h1>
      <h2>Road</h2>
      <For each={['tilted', 'driver']}>
        {(view) => <iframe loading="lazy" title={view} width="640" height="360" src={`./style-road.html?view=${view}`} />}
      </For>
      <For each={props.screens}>
        {(screen) => (
          <>
            <h2>{screen}</h2>
            <For each={['en', 'ml']}>
              {(lang) => (
                <p>
                  <For each={SIZES}>
                    {([width, height]) => (
                      <iframe loading="lazy" title={`${screen}, ${lang}, ${width} x ${height}`} width={width} height={height} src={`?screen=${screen}&lang=${lang}`} />
                    )}
                  </For>
                </p>
              )}
            </For>
          </>
        )}
      </For>
    </main>
  );
}
