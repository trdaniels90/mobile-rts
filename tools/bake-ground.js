// Bakes the ground of the fixed maps (those traced from a design, `rows` in MAPS, or made from a `layoutSeed`) into pictures, so the game shows
// them instead of painting the ground while you play (art.js GroundSheets, makeGround): grounds/<map>/<i>.webp, the
// ground in GROUND_SHEET squares row by row (bridges and scenery included, no marks of battle), grounds/<map>/preview.webp
// at a quarter size (the stand-in while a sheet loads), and grounds/manifest.json. The tall crags' shadows (look.js
// cliffShadowPaint) are painted in, so the game does not draw them (manifest `shadows`), and so are the soft patches
// (lookPatchTile, `patched`) and, on maps where it never changes, the ground dressing (lookDress, the map's `dressed`). Painted by the game's own code in
// headless Chromium. Lossy WebP: the ground is noisy, so lossless would be several times the size.
//   node tools/bake-ground.js <repo>           bake
//   node tools/bake-ground.js <repo> --check   exit 1 if stale (the ground painter, scenery models or a map changed)
// Rebake after changing the ground painting in src/art.js (groundPixels, groundPainter and the functions they call),
// scenery in src/models.js / src/voxel.js, or a fixed map's layout. A map whose layout changed without a rebake is
// painted as before (its `key` no longer matches), so a stale bake never shows the wrong ground.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const [root, flag] = process.argv.slice(2);
// ONLY=<map> (round 9, private): bake that map alone; every other map's sheets and manifest entry are kept as they were, and the
// manifest's shared `code` too (the map's entry records the code it was baked with). OUT=<dir>: bake into another folder (to compare).
const ONLY = process.env.ONLY || '', outDir = process.env.OUT || path.join(root, 'grounds'), QUALITY = 0.8;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.route(/fonts|supabase|fly\.dev/, (r) => r.abort());
  // BASE=<http url of the repo> (round 9, private): load the game over http and, with ONLY, start a battle on that map and wait for its
  // loading card first, so the terrain pack's textures and artwork are in (over file:// they fail to load: the wrong look is baked).
  await p.goto((process.env.BASE ? process.env.BASE.replace(/\/$/, '') : 'file://' + path.resolve(root)) + '/index.html'); await p.waitForTimeout(800);
  if (process.env.BASE && ONLY) {
    await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    await p.evaluate((id) => { __ps.mapId = id; __ps.startGame(7, [{ faction: 'allies', ally: 0, ai: false }, { faction: 'soviets', ally: 1, ai: false }]); }, ONLY);
    for (let i = 0; i < 90; i++) { await p.waitForTimeout(2000); if (await p.evaluate(() => { const d = document.getElementById('deploying'); return !d || d.hidden; })) break; }
    await p.waitForTimeout(3000);
  }
  // What the ground is painted with: the painting functions' source, scenery (models.js, voxel.js), and each map's key.
  const info = await p.evaluate(() => {
    const src = [rng, groundPixels, mesaTops, groundPainter, cliffCells, paintCliffs, paintRuts, fordStone, bridgeGround, bridgeTop, groundSeed, groundKey,
      cliffLookFor, cliffHeight, cliffPts, cliffShadowPaint, mesaShade, hash3, lookPatchTile, patchPicMake, dressFor, dressOne, lookDress, bakeTileLook].map(String).join('\n')
      + JSON.stringify([CLIFF_UP, CLIFF_TOP, CLIFF_SL, CLIFF_SDX, CLIFF_SDY, typeof CLIFF_SA_ === "function" ? CLIFF_SA_() : CLIFF_SA, LOOK, DRESS_TILE]);
    const maps = {};
    // The ground dressing is baked in where it is the same in every battle (not where it depends on the village's houses).
    const dressKey = (seed, k) => { newWorld('allies', 'hard', seed, 0, false, MAPS_ID, k > 2 ? Array.from({ length: k }, (_, i) => ({ faction: i % 2 ? 'soviets' : 'allies', ally: i % 2, ai: i > 0 })) : null); dressLook = null; return JSON.stringify(dressFor().by); };
    let MAPS_ID = null;
    for (const id of Object.keys(MAPS)) if (mapFixed(id)) {
      MAPS_ID = id; const d0 = dressKey(7, 2), dressed = d0 === dressKey(99, 2) && d0 === dressKey(4242, 4);
      newWorld('allies', 'hard', 1, 0, false, id); maps[id] = { key: groundKey(G), size: WORLD, sheet: GROUND_SHEET, dressed };
    }
    const tp = Object.keys(maps).filter((id) => typeof tpackMap === 'function' && tpackMap(id));
    return { src, maps, tp };
  });
  const code = crypto.createHash('sha1').update(info.src).update(fs.readFileSync(path.join(root, 'src/models.js'))).update(fs.readFileSync(path.join(root, 'src/voxel.js'))).update(String(QUALITY)).digest('hex').slice(0, 16);
  // The terrain pack's maps (art.js tpackMap: Copper Bluffs) draw with artwork that never loads over file://, so a bake or a key
  // made here would be the wrong look under a key play never computes (2026.12.12.1 shipped exactly that: Copper Bluffs' baked
  // ground and crags replaced, its crags made in play as plain blocks). Without BASE they are held: files and manifest entry
  // kept, left out of --check. Bake one with BASE=<http url of the repo> ONLY=<map>; tools/sim/terrain-bakes.js checks them.
  const HELD = process.env.BASE ? [] : info.tp.filter((id) => !ONLY || id === ONLY);
  if (HELD.length && ONLY) throw new Error(ONLY + ' uses the terrain pack: bake it with BASE=<http url of the repo> ONLY=' + ONLY);
  if (HELD.length) console.log('held (terrain pack, needs BASE=<http url> ONLY=<map>):', HELD.join(', '));
  if (flag === '--check') {
    let old = null;
    try { old = JSON.parse(fs.readFileSync(path.join(outDir, 'manifest.json'), 'utf8')); } catch (_) {}
    const stale = !old || old.code !== code || Object.keys(info.maps).some((id) => !HELD.includes(id) && (!old.maps[id] || old.maps[id].key !== info.maps[id].key));
    console.log(stale ? 'grounds STALE: run node tools/bake-ground.js <repo>' : 'grounds up to date');
    await b.close(); process.exit(stale ? 1 : 0);
  }
  let prev = null; try { prev = JSON.parse(fs.readFileSync(path.join(root, 'grounds', 'manifest.json'), 'utf8')); } catch (_) {}
  if (ONLY) { if (!info.maps[ONLY]) throw new Error('no fixed map ' + ONLY); fs.rmSync(path.join(outDir, ONLY), { recursive: true, force: true }); }
  else if (!HELD.length) fs.rmSync(outDir, { recursive: true, force: true });
  else if (fs.existsSync(outDir)) for (const f of fs.readdirSync(outDir)) if (!HELD.includes(f)) fs.rmSync(path.join(outDir, f), { recursive: true, force: true });
  let total = 0;
  for (const id of Object.keys(info.maps)) {
    if ((ONLY && id !== ONLY) || HELD.includes(id)) continue;
    const dir = path.join(outDir, id); fs.mkdirSync(dir, { recursive: true });
    const n = await p.evaluate((id) => {
      newWorld('allies', 'hard', 1, 0, false, id); cliffLook = null; dressLook = null;
      window.__painter = (typeof makeMapPainter === 'function' ? makeMapPainter : groundPainter)(G.terr, groundSeed(G), G.road, G.bridges, G.cliff, G.ford, mapTheme(id), MAPS[id].bridge, G.hgt, mesaTops(id), typeof makeMapPainter === 'function' ? id : mapExtra(id));   // (mapExtra: the terrain pack's maps, as in play; null elsewhere)
      window.__pv = mkCanvas(Math.ceil(WORLD / 4), Math.ceil(WORLD / 4));
      return Math.ceil(WORLD / GROUND_SHEET);
    }, id);
    const toB64 = 'async (blob) => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }';
    for (let i = 0; i < n * n; i++) {
      const data = await p.evaluate(async ([i, n, q, toB64, dressed]) => {
        const S = GROUND_SHEET, x = (i % n) * S, y = Math.floor(i / n) * S, w = Math.min(S, WORLD - x), h = Math.min(S, WORLD - y);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        window.__painter.paint(c.getContext('2d'), x, y, w, h, 0, 0);
        paintPackedSquare(c.getContext('2d'), x, y, w, h);
        cliffShadowPaint(c.getContext('2d'), x, y, w, h);   // (the tall crags' shadows: look.js, not drawn in play when baked)
        bakeTileLook(c.getContext('2d'), x, y, w, h, dressed);   // (the soft patches, and the dressing where it is fixed: look.js)
        const pg = window.__pv.getContext('2d'); pg.imageSmoothingEnabled = true; pg.imageSmoothingQuality = 'high';
        pg.drawImage(c, 0, 0, w, h, x / 4, y / 4, w / 4, h / 4);
        return (eval(toB64))(await new Promise((r) => c.toBlob(r, 'image/webp', q)));
      }, [i, n, QUALITY, toB64, info.maps[id].dressed]);
      const buf = Buffer.from(data, 'base64'); fs.writeFileSync(path.join(dir, i + '.webp'), buf); total += buf.length;
    }
    const pv = Buffer.from(await p.evaluate(async ([q, toB64]) => (eval(toB64))(await new Promise((r) => window.__pv.toBlob(r, 'image/webp', q))), [QUALITY, toB64]), 'base64');
    fs.writeFileSync(path.join(dir, 'preview.webp'), pv); total += pv.length;
    info.maps[id].files = n * n;
    const sz = fs.readdirSync(dir).reduce((a, f) => a + fs.statSync(path.join(dir, f)).size, 0);
    console.log(id, n * n, 'sheets +preview,', (sz / 1e6).toFixed(2), 'MB');
  }
  for (const id of HELD) { if (prev && prev.maps[id]) info.maps[id] = prev.maps[id]; else delete info.maps[id]; }   // (held: as they were)
  if (ONLY && prev) { const maps = { ...prev.maps, [ONLY]: { ...info.maps[ONLY], code } }; fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify({ ...prev, maps })); }
  else fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify({ code, shadows: true, patched: true, maps: info.maps }));
  console.log('total', (total / 1e6).toFixed(2), 'MB; code', code);
  await b.close();
})();
