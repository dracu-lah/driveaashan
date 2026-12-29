/* The game's service worker. The build fills in the two constants (tools/pwa/worker.ts). */
const FILES = __FILES__;
const PREFIX = 'driveaashan-play-';
const CACHE = `${PREFIX}__VERSION__`;
const scope = () => self.registration.scope;
/** A file's place in the cache carries its hash, so an unchanged file is not fetched again. */
const key = (path) => `${new URL(path, scope()).href}?rev=${FILES[path]}`;

async function fill() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    Object.keys(FILES).map(async (path) => {
      if (await cache.match(key(path))) return;
      let response = await caches.match(key(path), { ignoreVary: true });
      // Names under assets/ change with their content; the rest must be asked about again.
      response ??= await fetch(new URL(path, scope()), { cache: path.startsWith('assets/') ? 'default' : 'no-cache' });
      if (!response.ok) throw new Error(`${response.status} ${path}`);
      await cache.put(key(path), response);
    }),
  );
}

async function tidy() {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  // Another open window may still be driving on the old files, so they stay until it is gone.
  if (windows.filter((client) => client.url.startsWith(scope())).length <= 1) {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)));
  }
  await self.clients.claim();
}

self.addEventListener('install', (event) => event.waitUntil(fill()));
self.addEventListener('activate', (event) => event.waitUntil(tidy()));
// A new version waits until the player asks for it.
self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = url.hash = '';
  if (!url.href.startsWith(scope())) return;
  let path = url.href.slice(scope().length);
  if (path === '' || path === 'index.html') path = './';
  const known = Object.hasOwn(FILES, path);
  // An old window may ask for a file that only the previous version had.
  if (!known && !path.startsWith('assets/')) return;
  event.respondWith(
    (async () => {
      const cached = known
        ? await (await caches.open(CACHE)).match(key(path), { ignoreVary: true })
        : await caches.match(request, { ignoreSearch: true, ignoreVary: true });
      return cached ?? fetch(request);
    })(),
  );
});
