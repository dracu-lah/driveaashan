# Solid 2 in this project

`solid-js` 2.0.6, `@solidjs/web` 2.0.6, `@solidjs/vite-plugin` 3.0.1 (replaces `vite-plugin-solid`,
which supports 1.x only). Sources: `documentation/solid-2.0/` in github.com/solidjs/solid
(`MIGRATION.md`) and the plugin README. Do not write Solid from 1.x memory.

Working example of everything below: `tests/browser/fixtures/solid.panel.tsx`, `tests/browser/solid.spec.ts`.

## Patterns

- One component per file, `.tsx`, with its own CSS file.
- Imports: `render` from `@solidjs/web`; signals, stores, control flow from `solid-js`.
- Plain code never sees Solid. `src/ui/` exports plain functions that call `render()` and return
  methods plus `dispose` (the value `render` returns).
- A method called from plain code that sets a signal ends with `flush()` if the DOM must be
  current when it returns.

```tsx
export function mountThing(parent: HTMLElement) {
  const [names, setNames] = createSignal<string[]>([]);
  const dispose = render(() => <Thing names={names()} />, parent);
  return { set(all: string[]) { setNames(all); flush(); }, dispose };
}
```

- State: `createSignal`; derived values: `createMemo`; nested objects: `createStore` with draft
  setters (`setStore((s) => { s.a.b = 1; })`).
- Lists: `<For each={list}>{(item, i) => ...}</For>`. `item` is the value, `i` is a function.
  `keyed={false}` (was `Index`) makes `item` a function and `i` a number.
- Conditions: `<Show when={x} fallback={...}>`, `<Switch>`/`<Match>`.
- Events: camelCase (`onClick`, `onPointerDown`).
- Setup and cleanup: `onSettled(() => { ...; return () => cleanup; })`.

## What changed from 1.x

| 1.x habit | 2.0 |
| --- | --- |
| Read a signal right after setting it | Old value until the next microtask or `flush()` |
| `createEffect(() => ...)` | Two functions: `createEffect(compute, apply)`; `apply` returns the cleanup |
| `onMount` | `onSettled` |
| `solid-js/web`, `solid-js/store` | `@solidjs/web`, `solid-js` |
| `JSX` types from `solid-js` | From `@solidjs/web` |
| `classList={{ on }}` | `class={['base', { on: flag() }]}` |
| `onclick`, `on:click`, `use:x` | `onClick`; `ref={x()}` |
| `mergeProps`, `splitProps` | `merge`, `omit` (`undefined` overrides in `merge`) |
| `<Context.Provider>` | `<Context value={...}>` |
| `Suspense`, `ErrorBoundary`, `createResource` | `Loading`, `Errored`, async `createMemo` |
| `ref` callback calls `onCleanup` | Ref callbacks have no owner; use `onSettled` |
| `createRoot` inside a component outlives it | It is disposed with the parent |

Dev builds warn or throw on two more mistakes:

- Reading a signal or prop at the top of a component body, including destructuring props.
  Read it in JSX, a memo, an effect's compute function or a handler.
- Setting a signal inside a memo, a compute function or a component body. Derive instead.

## Per-frame values

Speed, stopping strip, pedal pressure: keep the element from a `ref` and write to it. No signal,
no `flush()`.

```tsx
let speed!: HTMLElement;
// in JSX: <output ref={(el) => (speed = el)} />, with no reactive child inside
const setSpeed = (kmh: number) => { speed.textContent = String(Math.round(kmh)); };
```

`render` attaches synchronously when nothing is async, so the element exists once it returns.
For bars and strips write `el.style.transform`. Skip the write if the shown value is unchanged.

## Tests

- Vitest runs in `node`, where Solid resolves to its server build: `flush()` updates signals but
  memos do not recompute, and nothing renders. Unit test plain TypeScript; test components with
  Playwright.
- A test page needs its own Vite dev server (see `solid.spec.ts`). Fail it on console warnings,
  because that is where the dev build reports misuse.

## Ready HTML at build time

`site/render.tsx` turns each website page into HTML with `renderToString` from `@solidjs/web`.
Those components run only at build time.
