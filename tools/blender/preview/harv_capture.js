// The current (voxel) Ore Truck's pictures as the game draws them, for harv_gate1_ref.py: hullSprite at the eight directions,
// both factions, loads 0, 250, 400, 1000. Served over http (python3 -m http.server 8765 --bind 127.0.0.1). Not part of the game.
//   node tools/blender/preview/harv_capture.js <out dir>
const { chromium } = require('playwright'); const fs = require('fs');
const out = process.argv[2];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] }); const p = await b.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html'); await p.waitForFunction(() => typeof hullSprite === 'function' && typeof UNIT_DEFS !== 'undefined', null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  for (let t = 0; t < 40; t++) {   // (facingSprite bakes lazily: ask for every picture until none is a placeholder)
    const n = await p.evaluate(() => { const def = UNIT_DEFS.harv; let small = 0;
      for (const f of ['allies', 'soviets']) for (let k = 0; k < 8; k++) for (const load of [0, 250, 400, 1000]) { const s = hullSprite({ def, faction: f, face: k * Math.PI / 4, load }, palFor(f)); if (!s || s.img.width < 4) small++; }
      return small; });
    if (!n) break; await p.waitForTimeout(500);
  }
  const r = await p.evaluate(() => {
    const def = UNIT_DEFS.harv, o = [];
    for (const f of ['allies', 'soviets']) for (const k of [0, 1, 2, 3, 4, 5, 6, 7]) for (const load of [0, 250, 400, 1000]) {
      const s = hullSprite({ def, faction: f, face: k * Math.PI / 4, load }, palFor(f)); if (!s) continue;
      const im = s.img, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0);
      o.push({ f, k, load, url: c.toDataURL(), ox: s.ox, oy: s.oy, kk: im._k || null, w: im.width, h: im.height });
    }
    return o;
  });
  for (const v of r) fs.writeFileSync(`${out}/${v.f}_${v.k}_${v.load}.png`, Buffer.from(v.url.split(',')[1], 'base64'));
  fs.writeFileSync(`${out}/meta.json`, JSON.stringify(r.map(({ url, ...x }) => x)));
  console.log(r.length, 'sprites', JSON.stringify(r[0] && { ox: r[0].ox, oy: r[0].oy, kk: r[0].kk, w: r[0].w, h: r[0].h }), errs.length ? errs : 'no errors');
  await b.close();
})();
