// Bakes the game's sprites into image sheets (sprites/*.webp and sprites/manifest.json), so the game loads finished
// pictures instead of rendering voxel models while you play (models.js SpriteSheets). Every unit in every facing, look
// and soldier pose, every structure, in each team colour (both factions, the teammate colours of 2 v 2 and 3 v 3), and
// the burnt hulls and turrets of wrecks. Rendered by the game's own code in headless Chromium, so they match exactly.
//   node tools/bake-sprites.js <repo>           bake
//   node tools/bake-sprites.js <repo> --check   exit 1 if the sheets are stale (models, voxel renderer or colours changed)
//   node tools/bake-sprites.js <repo> --hd [--check]   the HD graphics' sheets (art.js HD): sprites-hd/ and their normal maps,
//     normals-hd/ (the same layout), the models built at 4x detail (tools/hd-vox.js) and drawn at 2 pixels per world pixel,
//     with soft shadows. Also hashes src/lookstructs.js (the structures are baked with its models) and tools/hd-vox.js.
//   node tools/bake-sprites.js <repo> --rm [--check]   the remaster prototype's small sheets (art.js RM, ?remaster=units):
//     sprites-rm/ and normals-rm/, made as --hd makes them but only the Allied Medium Tank, Rifleman, Ore Refinery and
//     Construction Yard (and its crane's jib), in the three Allied colours: about a tenth of an HD sheet each.
// Rebake after changing src/models.js, src/voxel.js or FACTIONS colours in src/data.js (the release checklist runs --check).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const [root, ...flags] = process.argv.slice(2);
const flag = flags.includes('--check') ? '--check' : null, RMB = flags.includes('--rm'), HDB = flags.includes('--hd') || RMB;
const HD_D = 4, HD_K = 2;   // (the detail the models are built at, and the pictures' pixels per world pixel)
const outDir = path.join(root, RMB ? 'sprites-rm' : HDB ? 'sprites-hd' : 'sprites'), nrmDir = path.join(root, RMB ? 'normals-rm' : 'normals-hd');

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.route(/fonts|supabase|fly\.dev/, (r) => r.abort());
  await p.goto('file://' + path.resolve(root) + '/index.html'); await p.waitForTimeout(800);
  const colours = await p.evaluate(() => JSON.stringify([FACTIONS, BURNT]));
  const hh = crypto.createHash('sha1').update(fs.readFileSync(path.join(root, 'src/models.js'))).update(fs.readFileSync(path.join(root, 'src/voxel.js'))).update(colours);
  if (HDB) {
    hh.update(fs.readFileSync(path.join(root, 'src/lookstructs.js'))).update(fs.readFileSync(path.join(root, 'tools/hd-vox.js'))).update(`hd${HD_D}x${HD_K}`);
    if (RMB) hh.update('rm1:mtank,rifle,refinery,cy');
    hh.update(await p.evaluate(() => (GLR.nrmPic ? GLR.nrmPic.toString() : '') + softShadow.toString()));
    await p.addScriptTag({ path: path.join(root, 'tools/hd-vox.js') });
    await p.evaluate(([D, K]) => installHdVox(D, K), [HD_D, HD_K]);
  }
  const hash = hh.digest('hex').slice(0, 16);
  if (flag === '--check') {
    let old = null;
    try { old = JSON.parse(fs.readFileSync(path.join(outDir, 'manifest.json'), 'utf8')).hash; } catch (_) {}
    console.log(old === hash ? 'sprites up to date' : `sprites STALE (baked ${old}, now ${hash}): run node tools/bake-sprites.js <repo>`);
    await b.close(); process.exit(old === hash ? 0 : 1);
  }
  for (const d of HDB ? [outDir, nrmDir] : [outDir]) {
    fs.mkdirSync(d, { recursive: true });
    for (const f of fs.readdirSync(d)) fs.unlinkSync(path.join(d, f));
  }
  // Each set: the sprites one palette makes (faction and variant), or the burnt ones. Rendered in the page, packed
  // into a sheet there, sent back as lossless WebP (PNG if WebP does not come back pixel for pixel).
  const sets = [];
  if (RMB) for (const v of [0, 1, 2]) sets.push({ faction: 'allies', v, rm: true });
  else {
    for (const faction of ['allies', 'soviets']) for (const v of [0, 1, 2]) sets.push({ faction, v });
    sets.push({ burnt: true });
  }
  const manifest = HDB ? { hash, k: HD_K, structs: await p.evaluate(() => !!LOOK.structs), sheets: [] } : { hash, sheets: [] };
  if (RMB) manifest.rm = ['mtank', 'rifle', 'refinery', 'cy'];
  const nman = { hash: hash + 'n', sprites: hash, sheets: [] }, nlay = new Map();
  let total = 0;
  for (const set of sets) {
    const r = await p.evaluate(async ([set, HDB]) => {
      spriteSpend = -1e9;
      const before = new Set(spriteCache2.keys());
      const keep = drawVar;
      drawVar = set.v || 0;
      const T = Math.PI * 2;
      try {
        if (set.rm) {   // (the remaster prototype's units only: as the full bake makes them)
          const f = set.faction, pal = () => palFor(f);
          for (const type of ['mtank', 'rifle']) {
            const def = UNIT_DEFS[type];
            if (def.cls === 'inf') { for (let pose = 0; pose < 16; pose++) for (let i = 0; i < 16; i++) infSprite({ type, faction: f, face: i * T / 16 }, pal(), pose); continue; }
            for (let i = 0; i < FACINGS; i++) { const a = i * T / FACINGS; hullSprite({ def, faction: f, face: a }, pal()); turretSprite({ def, faction: f, tface: a }, pal()); }
          }
          for (const type of ['refinery', 'cy']) structureSprite(type, f);
          for (let i = 0; i < FACINGS; i++) spinnerSprite('cy', f, i * T / FACINGS, 0);
        } else if (set.burnt) {
          for (const def of Object.values(UNIT_DEFS)) {
            if (def.cls === 'inf' || def.cls === 'air') continue;
            for (let i = 0; i < FACINGS; i++) { const a = i * T / FACINGS; hullSprite({ def, face: a, tface: a, load: 0 }, BURNT); turretSprite({ def, tface: a }, BURNT); }
          }
        } else {
          const f = set.faction, pal = () => palFor(f);
          for (const [type, def] of Object.entries(UNIT_DEFS)) {
            if (!def.factions.includes(f)) continue;
            if (def.cls === 'inf') { for (let pose = 0; pose < 16; pose++) for (let i = 0; i < 16; i++) infSprite({ type, faction: f, face: i * T / 16 }, pal(), pose); continue; }
            const looks = def.draw === 'v2' ? [0, 1, 2, 3].flatMap((k) => [{ cd: 0, setup: k / 3 }, { cd: 2, setup: k / 3 }]) : def.draw === 'sandstorm' ? [0, 1, 2, 3].flatMap((k) => [{ cd: 0, setup: k / 3 }, { cd: 5, setup: k / 3 }]) : def.draw === 'harv' ? [{ load: 0 }, { load: def.capacity }]
              : def.type === 'comanche' ? [0, 1, 2].map((k) => ({ bay: k / 2 })) : [{}];
            for (let i = 0; i < FACINGS; i++) {
              const a = i * T / FACINGS;
              for (const l of looks) hullSprite({ def, faction: f, face: a, ...l }, pal());
              turretSprite({ def, faction: f, tface: a }, pal());
              if (def.draw === 'apc') turretSprite({ def, faction: f, tface: a, fireT: 1, shots: 1 }, pal());   // the gun kicked back
            }
          }
          for (const type of Object.keys(BUILD_DEFS)) if (BUILD_DEFS[type].factions.includes(f)) { try { structureSprite(type, f); } catch (_) {} }
        }
      } finally { drawVar = keep; }
      const keys = [...spriteCache2.keys()].filter((k) => !before.has(k));
      // Shelf packing, tallest first, 2048 wide, a pixel of space round each picture.
      const pics = [];
      for (const k of keys) { const s = spriteCache2.get(k); pics.push({ k, c: s.img, part: 'img' }); if (s.sh) pics.push({ k, c: s.sh, part: 'sh' }); }
      pics.sort((a, b) => b.c.height - a.c.height);
      const W = 2048; let x = 0, y = 0, rowH = 0;
      for (const q of pics) { if (x + q.c.width + 1 > W) { x = 0; y += rowH + 1; rowH = 0; } q.x = x; q.y = y; x += q.c.width + 1; rowH = Math.max(rowH, q.c.height); }
      const sheet = document.createElement('canvas'); sheet.width = W; sheet.height = y + rowH; const g = sheet.getContext('2d');
      for (const q of pics) g.drawImage(q.c, q.x, q.y);
      // HD: the normal maps in the same layout (gl.js nrmPic, from the very models these pictures were rendered from).
      let nsheet = null;
      if (HDB) {
        nsheet = document.createElement('canvas'); nsheet.width = W; nsheet.height = sheet.height; const ng = nsheet.getContext('2d');
        for (const q of pics) if (q.part === 'img') { const n = GLR.nrmPic(q.c); if (n) ng.drawImage(n, q.x, q.y); }
      }
      const at = new Map(pics.map((q) => [q.k + '/' + q.part, q]));
      const entries = keys.map((k) => {
        const s = spriteCache2.get(k), a = at.get(k + '/img'), e = [k, a.x, a.y, s.img.width, s.img.height, s.ox, s.oy];
        if (s.sh) { const h = at.get(k + '/sh'); e.push(h.x, h.y, s.sh.width, s.sh.height, s.sox, s.soy); }
        return e;
      });
      // Lossless WebP if it decodes back to the same pixels, else PNG.
      const toB64 = async (blob) => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
      const same = async (blob, src) => {
        const bmp = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = W; c.height = sheet.height;
        const cg = c.getContext('2d'); cg.drawImage(bmp, 0, 0);
        const a = src.getContext('2d').getImageData(0, 0, W, sheet.height).data, bb = cg.getImageData(0, 0, W, sheet.height).data;
        // Solid pixels exact; see-through edge pixels within 4/255 (the canvas keeps colours premultiplied by alpha).
        for (let i = 0; i < a.length; i++) { const al = a[i + 3 - (i % 4)]; if (al === 255 ? a[i] !== bb[i] : al && Math.abs(a[i] - bb[i]) > 4) return false; }
        return true;
      };
      const enc = async (sheet) => {
        let blob = await new Promise((res) => sheet.toBlob(res, 'image/webp', 1)), ext = 'webp';
        if (!blob || blob.type !== 'image/webp' || !(await same(blob, sheet))) { blob = await new Promise((res) => sheet.toBlob(res, 'image/png')); ext = 'png'; }
        return { ext, data: await toB64(blob) };
      };
      const main = await enc(sheet), nrm = nsheet ? await enc(nsheet) : null;
      return { entries, w: W, h: sheet.height, ext: main.ext, data: main.data, nrm, lay: JSON.stringify(entries.map((e) => e.slice(1, 5))) };
    }, [set, HDB]);
    const name = (set.burnt ? 'burnt' : set.faction + set.v) + '.' + r.ext;
    const buf = Buffer.from(r.data, 'base64');
    fs.writeFileSync(path.join(outDir, name), buf);
    total += buf.length;
    manifest.sheets.push({ file: name, w: r.w, h: r.h, sprites: r.entries });
    console.log(name, r.entries.length, 'sprites,', r.w + 'x' + r.h, (buf.length / 1e6).toFixed(2), 'MB');
    if (r.nrm) {   // (the team colours share a layout: one normal map sheet for them)
      if (nlay.has(r.lay)) nman.sheets.push({ file: nlay.get(r.lay), of: name });
      else {
        const nn = (set.burnt ? 'burnt' : set.faction + set.v) + '.' + r.nrm.ext, nb = Buffer.from(r.nrm.data, 'base64');
        fs.writeFileSync(path.join(nrmDir, nn), nb); total += nb.length; nlay.set(r.lay, nn); nman.sheets.push({ file: nn, of: name });
        console.log('  normals', nn, (nb.length / 1e6).toFixed(2), 'MB');
      }
    }
  }
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest));
  if (HDB) fs.writeFileSync(path.join(nrmDir, 'manifest.json'), JSON.stringify(nman));
  console.log('total', (total / 1e6).toFixed(2), 'MB; manifest', (fs.statSync(path.join(outDir, 'manifest.json')).size / 1e3).toFixed(0), 'KB; hash', hash);
  await b.close();
})();
