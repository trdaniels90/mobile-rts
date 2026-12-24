// Offline support and updates. Network first (always asking the server whether a file changed),
// so a new version is picked up as soon as the game is next loaded; the cache is only used when
// there is no connection. Each version keeps its own cache, and older ones are cleared out.
importScripts('src/version.js');
const CACHE = 'red-horizon-' + VERSION;
// The soundtrack is big, so it is fetched in the background after install (never blocking an update).
// The baked sprites (models.js SpriteSheets): the main colours and wrecks with the music; teammate colours are kept when first used.
// The baked ground (art.js GroundSheets): the manifest and previews here; a map's sheets are kept as a battle loads them.
// The baked crags (look.js CliffSheets): the manifest here; a map's sheets are kept as a battle loads them.
const ART = ['grounds/manifest.json', 'cliffs/manifest.json', 'grounds-hd/manifest.json', 'cliffs-hd/manifest.json', 'grounds/bluffs/preview.webp', 'grounds/copperbay/preview.webp',
  // (Copper Bluffs' own art, from claude/ra2-terrain-integration: kept in the background, never blocking an update)
  'textures/ground-detail.webp', 'textures/grass-pic.webp', 'textures/dirt-pic.webp', 'textures/rocky-pic.webp', 'textures/drygrass-pic.webp',
  'textures/grassrock-pic.webp', 'textures/sand-pic.webp', 'textures/water-pic.webp', 'textures/v8/grass.webp', 'textures/v8/road.webp', 'textures/v8/worn.webp',
  'pics/veg-v7.webp', 'tpack/veg-v7.json', 'pics/rocks-v9.webp', 'tpack/rocks-v9.json', 'pics/rocks-v9f.webp', 'tpack/rocks-v9f.json', 'pics/res-v10.webp',
  'tpack/res-v10.json', 'tpack/cliff_v5.js', 'tpack/v6_art.js', 'pics/boulders-v5.webp', 'pics/boulders-v6.webp', 'pics/rocks.webp', 'grounds/bridge/preview.webp', 'grounds/river/preview.webp', 'grounds/snowbound/preview.webp', 'grounds/lakes/preview.webp', 'grounds/twinlakes/preview.webp', 'grounds/village/preview.webp', 'grounds/city/preview.webp', 'grounds/frost/preview.webp', 'grounds/marsh/preview.webp', 'grounds/berlin/preview.webp', 'grounds/isles/preview.webp', 'sprites/manifest.json', 'sprites/allies0.webp', 'sprites/soviets0.webp', 'sprites/burnt.webp', 'normals/manifest.json', 'normals/allies0.webp', 'normals/soviets0.webp', 'normals/burnt.webp'];
const TRACKS = [];   // the soundtrack was removed (2026-11-25)
// Keep both runs and alternate ends in the install transaction for offline play.
const BRIDGES = ['pics/bridge-v11r4-x.webp', 'tpack/bridge-v11r4.json', 'pics/bridge-v11r4-y.webp', 'pics/bridge-v11r4-x-ends.webp', 'pics/bridge-v11r4-y-ends.webp'];
const FILES = [...BRIDGES, './', 'index.html', 'style.css', 'src/diag.js', 'src/version.js', 'src/data.js', 'src/maps.js', 'src/voxel.js', 'src/models.js', 'src/art.js', 'src/tpackpics.js', 'src/cliffpic.js', 'src/look.js', 'src/lookfx.js', 'src/gl.js', 'tpack/cliff.js', 'tpack/cliff_v4.js', 'src/tpack.js', 'src/lookstorm.js', 'src/lookstructs.js', 'src/world.js', 'src/aftermath.js', 'src/smartattack.js', 'src/rank.js', 'src/income.js', 'src/ai.js', 'src/voices.js', 'src/sfx.js', 'src/music.js', 'src/audio.js', 'src/keys.js', 'src/manual.js', 'src/debrief.js', 'src/report.js', 'src/profile.js', 'src/netcore.js', 'src/net.js', 'src/chat.js', 'src/alerts.js', 'src/replay.js', 'src/save.js', 'src/editor.js', 'src/share.js', 'src/genicons.js', 'src/ui.js',
  'manifest.webmanifest', 'maps/bridge.png', 'maps/river.png', 'maps/snowbound.png', 'maps/lakes.png', 'maps/twinlakes.png', 'maps/village.png', 'maps/city.png', 'maps/frost.png', 'maps/marsh.png', 'maps/berlin.png', 'maps/isles.png', 'maps/bluffs.png', 'maps/copperbay.png', 'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png', 'images/loading.jpg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  caches.open(CACHE).then((c) => ART.concat(TRACKS).reduce((p, t) => p.then(() => c.match(t).then((hit) => hit || c.add(t))).catch(() => {}), Promise.resolve()));
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // The community website (community/) is not part of the game: left to the browser, never cached here.
  if (url.pathname.includes('/community/') || /\/community$/.test(url.pathname)) return;
  e.respondWith(
    fetch(e.request.url, { cache: 'no-cache' })   // revalidate: GitHub Pages lets browsers keep files for 10 minutes
      .then((res) => {
        // A page load the server redirected (Cloudflare Pages sends foo.html on to foo) cannot be answered with the
        // redirected response ("page cannot be reached"): send the browser to the new address instead.
        if (res.redirected && e.request.mode === 'navigate') return Response.redirect(res.url, 302);
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return res; })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match(e.request, { ignoreSearch: true })))   // (sheets are asked for with their bake's hash: ?h=)
  );
});
