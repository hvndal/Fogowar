// App files: network first, so updates arrive; the copy kept here is for no signal. Map tiles: kept, with a cap.
const APP = 'mosswalk-app-v1';
const TILES = 'mosswalk-tiles-v1';
const TILE_CAP = 600;
const MAP_HOST = 'tiles.openfreemap.org';

// everything the app is made of, kept at install so it opens with no signal; a missing file is not a failure
const CORE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'fonts/DotGothic16-OFL.txt',
  'fonts/Jersey15-OFL.txt',
  'fonts/dotgothic16.woff2',
  'fonts/jersey15.woff2',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'js/art-data.js',
  'js/art.js',
  'js/backup.js',
  'js/cards.js',
  'js/cells.js',
  'js/famous.js',
  'js/i18n.js',
  'js/main.js',
  'js/menu.js',
  'js/native.js',
  'js/postcard.js',
  'js/private.js',
  'js/sky.js',
  'js/sound.js',
  'js/store.js',
  'js/stories.js',
  'js/tracker.js',
  'js/ui.js',
  'js/map/canvas.js',
  'js/map/clouds.js',
  'js/map/fog.js',
  'js/map/geo.js',
  'js/map/geography.js',
  'js/map/gestures.js',
  'js/map/index.js',
  'js/map/labels.js',
  'js/map/mvt.js',
  'js/map/palette.js',
  'js/map/raster.js',
  'js/map/sprites.js',
  'js/map/tiler.js',
  'js/map/worker.js',
  'js/strings/en-CA.js',
  'js/strings/en-US.js',
  'js/strings/es-US.js',
  'js/strings/fr-CA.js',
  'js/strings/ja.js',
  'js/strings/pt-BR.js',
];

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(APP);
  await Promise.allSettled(CORE.map(u => cache.add(new Request(u, { cache: 'no-cache' }))));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('mosswalk-') && name !== APP && name !== TILES) await caches.delete(name);
  await trimTiles();
  await self.clients.claim();
})()));

async function networkFirst(request, name) {
  const cache = await caches.open(name);
  try {
    const res = await fetch(request, request.mode === 'navigate' ? undefined : { cache: 'no-cache' });
    if (res.ok) await cache.put(request, res.clone()).catch(() => {});
    return res;
  } catch (e) {
    const kept = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });
    if (kept) return kept;
    throw e;
  }
}

async function trimTiles() {
  const cache = await caches.open(TILES);
  const keys = await cache.keys();                              // oldest first
  await Promise.all(keys.slice(0, Math.max(0, keys.length - TILE_CAP)).map(k => cache.delete(k)));
}

// a sleeping worker forgets its count, so the first tile kept after each start trims too
let puts = 0;
async function tileFirst(request) {
  const cache = await caches.open(TILES);
  const kept = await cache.match(request);
  if (kept) return kept;
  const res = await fetch(request);
  if (res.ok) {
    await cache.put(request, res.clone()).catch(() => {});
    if (puts++ % 40 === 0) await trimTiles().catch(() => {});
  }
  return res;
}

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) e.respondWith(networkFirst(request, APP));
  else if (url.hostname === MAP_HOST) {
    // the tile list changes with each new map; the tiles under one address never do
    e.respondWith(url.pathname === '/planet' ? networkFirst(request, TILES) : tileFirst(request));
  }
});
