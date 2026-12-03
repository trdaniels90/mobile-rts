// Bakes the ground of the fixed maps (those traced from a design, `rows` in MAPS) into pictures, so the game shows
// them instead of painting the ground while you play (art.js GroundSheets, makeGround): grounds/<map>/<i>.webp, the
// ground in GROUND_SHEET squares row by row (bridges and scenery included, no marks of battle), grounds/<map>/preview.webp
// at a quarter size (the stand-in while a sheet loads), and grounds/manifest.json. The tall crags' shadows (look.js
// cliffShadowPaint) are painted in, so the game does not draw them (manifest `shadows`), and so are the soft patches
// (lookPatchTile, `patched`) and, on maps where it never changes, the ground dressing (lookDress, the map's `dressed`). Painted by the game's own code in
// headless Chromium. Lossy WebP: the ground is noisy, so lossless would be several times the size.
//   node tools/bake-ground.js <repo>           bake
//   node tools/bake-ground.js <repo> --check   exit 1 if stale (the ground painter, scenery models or a map changed)
//   --restamp: only record the new code in the manifest (a change to the code that leaves every picture as it was)
//   --only <ids>: rebake only those maps (comma-separated), keeping the others' sheets (when a change leaves their ground as it was)
//   --hd: the HD ground (V13 Phase 2 pilot): grounds-hd/, painted at HD_K pixels per world pixel, only the maps in HD_MAPS (or
//     --only); the game uses it with HD ground on (art.js GroundSheetsHD). Quality HD_QUALITY. Then tools/bake-etc.js <repo> --hd.
// Rebake after changing the ground painting in src/art.js (groundPixels, groundPainter and the functions they call),
// scenery in src/models.js / src/voxel.js, or a fixed map's layout. A map whose layout changed without a rebake is
// painted as before (its `key` no longer matches), so a stale bake never shows the wrong ground.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ONLY = (() => { const a = process.argv.indexOf('--only'); if (a < 0) return null; const v = process.argv[a + 1].split(','); process.argv.splice(a, 2); return v; })();   // --only <ids>: rebake those maps, keep the rest
const HDB = process.argv.includes('--hd'); if (HDB) process.argv.splice(process.argv.indexOf('--hd'), 1);
const [root, flag] = process.argv.slice(2);
const HD_K = 2, HD_MAPS = ['bluffs'], HD_QUALITY = 0.9;   // (the pilot: Copper Bluffs only, a little finer than the 1x bake's 0.8)
const K = HDB ? HD_K : 1, outDir = path.join(root, HDB ? 'grounds-hd' : 'grounds'), QUALITY = HDB ? HD_QUALITY : 0.8;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.route(/fonts|supabase|fly\.dev/, (r) => r.abort());
  await p.goto('file://' + path.resolve(root) + '/index.html'); await p.waitForTimeout(800);
  await p.addScriptTag({ path: path.join(root, 'tpack/cliff_v5.js') });
  if (fs.existsSync(path.join(root, 'tpack/v6_art.js'))) await p.addScriptTag({ path: path.join(root, 'tpack/v6_art.js') });   // (the V6 package, when supplied)   // (the V5 artwork: fetched in play only for its map)
  // What the ground is painted with: the painting functions' source, scenery (models.js, voxel.js), and each map's key.
  const info = await p.evaluate((HDMAPS) => {
    const src = [rng, groundPixels, mesaTops, groundPainter, cliffCells, paintCliffs, paintRuts, fordStone, bridgeGround, bridgeTop, groundSeed, groundKey,
      cliffLookFor, cliffHeight, cliffPts, cliffShadowPaint, mesaShade, hash3, lookPatchTile, patchPicMake, dressFor, dressOne, lookDress, bakeTileLook].map(String).join('\n')
      + JSON.stringify([CLIFF_UP, CLIFF_TOP, CLIFF_SL, CLIFF_SDX, CLIFF_SDY, CLIFF_SA, LOOK, DRESS_TILE]);
    const maps = {};
    // The ground dressing is baked in where it is the same in every battle (not where it depends on the village's houses).
    const dressKey = (seed, k) => { newWorld('allies', 'hard', seed, 0, false, MAPS_ID, k > 2 ? Array.from({ length: k }, (_, i) => ({ faction: i % 2 ? 'soviets' : 'allies', ally: i % 2, ai: i > 0 })) : null); dressLook = null; return JSON.stringify(dressFor().by); };
    let MAPS_ID = null;
    for (const id of Object.keys(MAPS)) if (MAPS[id].rows && (!HDMAPS || HDMAPS.includes(id))) {
      MAPS_ID = id; const d0 = dressKey(7, 2), dressed = d0 === dressKey(99, 2) && d0 === dressKey(4242, 4);
      newWorld('allies', 'hard', 1, 0, false, id); maps[id] = { key: groundKey(G), size: WORLD, sheet: GROUND_SHEET, dressed };
    }
    return { src, maps };
  }, HDB ? (ONLY || HD_MAPS) : null);
  const code = crypto.createHash('sha1').update(info.src).update(fs.readFileSync(path.join(root, 'src/models.js'))).update(fs.readFileSync(path.join(root, 'src/voxel.js'))).update(String(QUALITY)).update(HDB ? 'hd' + HD_K : '').digest('hex').slice(0, 16);
  if (flag === '--restamp') {   // (the code changed but not the pictures: record the new code, rebake nothing)
    const mp = path.join(outDir, 'manifest.json'), old = JSON.parse(fs.readFileSync(mp, 'utf8'));
    old.code = code; fs.writeFileSync(mp, JSON.stringify(old)); console.log('restamped', outDir, code); await b.close(); return;
  }
  if (flag === '--check') {
    let old = null;
    try { old = JSON.parse(fs.readFileSync(path.join(outDir, 'manifest.json'), 'utf8')); } catch (_) {}
    const stale = !old || old.code !== code || Object.keys(info.maps).some((id) => !old.maps[id] || old.maps[id].key !== info.maps[id].key);
    console.log(stale ? 'grounds STALE: run node tools/bake-ground.js <repo>' : 'grounds up to date');
    await b.close(); process.exit(stale ? 1 : 0);
  }
  let kept = {};
  if (ONLY) { try { kept = JSON.parse(fs.readFileSync(path.join(outDir, 'manifest.json'), 'utf8')).maps; } catch (_) {} for (const id of ONLY) { delete kept[id]; fs.rmSync(path.join(outDir, id), { recursive: true, force: true }); } }
  else fs.rmSync(outDir, { recursive: true, force: true });
  let total = 0;
  for (const id of Object.keys(info.maps).filter((id) => !ONLY || HDB || ONLY.includes(id))) {
    const dir = path.join(outDir, id); fs.mkdirSync(dir, { recursive: true });
    const n = await p.evaluate((id) => {
      newWorld('allies', 'hard', 1, 0, false, id); cliffLook = null; dressLook = null;
      window.__painter = groundPainter(G.terr, groundSeed(G), G.road, G.bridges, G.cliff, G.ford, mapTheme(id), MAPS[id].bridge, G.hgt, mesaTops(id), mapExtra(id));
      window.__pv = mkCanvas(Math.ceil(WORLD / 4), Math.ceil(WORLD / 4));
      return Math.ceil(WORLD / GROUND_SHEET);
    }, id);
    const toB64 = 'async (blob) => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }';
    for (let i = 0; i < n * n; i++) {
      const data = await p.evaluate(async ([i, n, q, toB64, dressed, K]) => {
        const S = GROUND_SHEET, x = (i % n) * S, y = Math.floor(i / n) * S, w = Math.min(S, WORLD - x), h = Math.min(S, WORLD - y);
        const c = document.createElement('canvas'); c.width = w * K; c.height = h * K;
        const g = c.getContext('2d');
        window.__painter.paint(g, x, y, w, h, 0, 0, K);   // (K > 1: the HD ground, as makeGround paints a tile with HD ground on)
        g.save(); g.scale(K, K);
        cliffShadowPaint(g, x, y, w, h);   // (the tall crags' shadows: look.js, not drawn in play when baked)
        bakeTileLook(g, x, y, w, h, dressed);   // (the soft patches, and the dressing where it is fixed: look.js)
        g.restore();
        const pg = window.__pv.getContext('2d'); pg.imageSmoothingEnabled = true; pg.imageSmoothingQuality = 'high';
        pg.drawImage(c, 0, 0, w * K, h * K, x / 4, y / 4, w / 4, h / 4);
        return (eval(toB64))(await new Promise((r) => c.toBlob(r, 'image/webp', q)));
      }, [i, n, QUALITY, toB64, info.maps[id].dressed, K]);
      const buf = Buffer.from(data, 'base64'); fs.writeFileSync(path.join(dir, i + '.webp'), buf); total += buf.length;
    }
    const pv = Buffer.from(await p.evaluate(async ([q, toB64]) => (eval(toB64))(await new Promise((r) => window.__pv.toBlob(r, 'image/webp', q))), [QUALITY, toB64]), 'base64');
    fs.writeFileSync(path.join(dir, 'preview.webp'), pv); total += pv.length;
    info.maps[id].files = n * n;
    const sz = fs.readdirSync(dir).reduce((a, f) => a + fs.statSync(path.join(dir, f)).size, 0);
    console.log(id, n * n, 'sheets +preview,', (sz / 1e6).toFixed(2), 'MB');
  }
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify({ code, shadows: true, patched: true, ...(HDB ? { k: HD_K } : {}), maps: ONLY ? Object.assign(kept, ...ONLY.map((id) => ({ [id]: info.maps[id] }))) : info.maps }));
  console.log('total', (total / 1e6).toFixed(2), 'MB; code', code);
  await b.close();
})();
