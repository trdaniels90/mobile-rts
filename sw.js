// Offline support and updates. Network first (always asking the server whether a file changed),
// so a new version is picked up as soon as the game is next loaded; the cache is only used when
// there is no connection. Each version keeps its own cache, and older ones are cleared out.
importScripts('src/version.js');
const CACHE = 'red-horizon-' + VERSION;
// The soundtrack is big, so it is fetched in the background after install (never blocking an update).
// The baked sprites (models.js SpriteSheets): the main colours and wrecks with the music; teammate colours are kept when first used.
// The baked ground (art.js GroundSheets): the manifest and previews here; a map's sheets are kept as a battle loads them.
// The baked crags (look.js CliffSheets): the manifest here; a map's sheets are kept as a battle loads them.
// V12 Phase 1: Copper Bluffs' own artwork (V7 trees, V9 rocks, V10 resources, the V11 bridge, V8 ground textures) with them;
// its baked ground and crag sheets are kept as a battle loads them, like other maps'. The generic ore, gem and bridge
// pictures (models.js, fetched only by the maps that draw them) are kept in the background too, not on install. With HD
// (the HD look's default): the HD sheets' manifests and main colours, as the ordinary sheets'.
const ART = ['grounds-hd/manifest.json', 'grounds/manifest.json', 'cliffs/manifest.json', 'grounds/river/preview.webp',
  'grounds/snowbound/preview.webp', 'grounds/lakes/preview.webp', 'grounds/twinlakes/preview.webp',
  'grounds/village/preview.webp', 'grounds/city/preview.webp', 'grounds/frost/preview.webp', 'grounds/marsh/preview.webp',
  'grounds/berlin/preview.webp', 'grounds/isles/preview.webp', 'vehicles/mtank/manifest.json', 'vehicles/mtank/color.webp',
  'vehicles/mtank/mask.webp', 'vehicles/mtank/normal.webp', 'vehicles/mtank/shadow.webp', 'vehicles/htank/manifest.json',
  'vehicles/htank/color.webp', 'vehicles/htank/mask.webp', 'vehicles/htank/normal.webp', 'vehicles/htank/shadow.webp',
  'vehicles/ltank/manifest.json', 'vehicles/ltank/color.webp', 'vehicles/ltank/mask.webp', 'vehicles/ltank/normal.webp',
  'vehicles/ltank/shadow.webp', 'vehicles/mammoth/manifest.json', 'vehicles/mammoth/color.webp',
  'vehicles/mammoth/mask.webp', 'vehicles/mammoth/normal.webp', 'vehicles/mammoth/shadow.webp',
  'vehicles/ranger/manifest.json', 'vehicles/ranger/color.webp', 'vehicles/ranger/mask.webp', 'vehicles/ranger/normal.webp',
  'vehicles/ranger/shadow.webp', 'vehicles/apc/manifest.json', 'vehicles/apc/color.webp', 'vehicles/apc/mask.webp',
  'vehicles/apc/normal.webp', 'vehicles/apc/shadow.webp', 'vehicles/btr/manifest.json', 'vehicles/btr/color.webp',
  'vehicles/btr/mask.webp', 'vehicles/btr/normal.webp', 'vehicles/btr/shadow.webp', 'vehicles/harv/manifest.json',
  'vehicles/harv/color.webp', 'vehicles/harv/mask.webp', 'vehicles/harv/normal.webp', 'vehicles/harv/shadow.webp',
  'vehicles/harv_sov/manifest.json', 'vehicles/harv_sov/color.webp', 'vehicles/harv_sov/mask.webp',
  'vehicles/harv_sov/normal.webp', 'vehicles/harv_sov/shadow.webp', 'sprites/manifest.json', 'sprites/allies0.webp',
  'sprites/soviets0.webp', 'sprites/burnt.webp', 'normals/manifest.json', 'normals/allies0.webp', 'normals/soviets0.webp',
  'normals/burnt.webp', 'pics/veg-v7.webp', 'tpack/veg-v7.json', 'pics/rocks-v9.webp', 'tpack/rocks-v9.json',
  'pics/rocks-v9f.webp', 'tpack/rocks-v9f.json', 'pics/res-v10.webp', 'tpack/res-v10.json', 'pics/bridge-v11r4-x.webp',
  'tpack/bridge-v11r4.json', 'textures/v8/grass.webp', 'textures/v8/road.webp', 'textures/v8/worn.webp',
  'grounds/bluffs/preview.webp', 'sprites-hd/manifest.json', 'normals-hd/manifest.json', 'cliffs-hd/manifest.json',
  'sprites-hd/allies0.webp', 'sprites-hd/soviets0.webp', 'sprites-hd/burnt.webp', 'normals-hd/allies0.webp',
  'normals-hd/soviets0.webp', 'normals-hd/burnt.webp', 'pics/ore.webp', 'pics/gems.webp', 'pics/bridge.webp',
  'tpack/cliff_v5.js', 'tpack/v6_art.js', 'pics/boulders-v6.webp'];
const TRACKS = [];   // the soundtrack was removed (2026-11-25)
const FILES = ['src/share.js', './', 'index.html', 'style.css', 'src/diag.js', 'src/version.js', 'src/data.js',
  'src/maps.js', 'src/voxel.js', 'src/models.js', 'src/art.js', 'src/look.js', 'src/lookfx.js', 'src/gl.js',
  'src/lookstorm.js', 'src/lookstructs.js', 'src/voxmodels.js', 'src/vxl.js', 'src/rhveh.js', 'src/perf.js', 'src/world.js',
  'src/ai.js', 'src/voices.js', 'src/sfx.js', 'src/music.js', 'src/audio.js', 'src/manual.js', 'src/debrief.js',
  'src/report.js', 'src/profile.js', 'src/netcore.js', 'src/net.js', 'src/chat.js', 'src/save.js', 'src/editor.js',
  'src/ui.js', 'src/replay.js', 'manifest.webmanifest', 'maps/bridge.png', 'maps/river.png', 'maps/snowbound.png',
  'maps/lakes.png', 'maps/twinlakes.png', 'maps/village.png', 'maps/city.png', 'maps/frost.png', 'maps/marsh.png',
  'maps/berlin.png', 'maps/isles.png', 'icons/icon.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png',
  'images/loading.jpg', 'src/cliffpic.js', 'textures/ground-detail.webp', 'textures/grass-pic.webp',
  'textures/dirt-pic.webp', 'textures/rocky-pic.webp', 'textures/drygrass-pic.webp', 'textures/grassrock-pic.webp',
  'textures/sand-pic.webp', 'textures/water-pic.webp', 'pics/cy_allies.webp', 'pics/trees.webp', 'pics/rocks.webp',
  'pics/civilian.webp', 'pics/barracks_allies.webp', 'pics/barracks_allies_mask.webp', 'pics/factory_allies.webp',
  'pics/factory_allies_mask.webp', 'pics/cy_allies_mask.webp', 'src/tpack.js', 'tpack/cliff.js', 'tpack/cliff_v4.js',
  'pics/boulders-v5.webp', 'pics/ore-bluffs.webp', 'pics/gems-bluffs.webp', 'pics/gems-pack2.webp', 'maps/bluffs.png'];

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
