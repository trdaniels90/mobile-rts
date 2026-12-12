const { chromium } = require('playwright');
const fs = require('fs');
// Round 25 (PRIVATE): the rendered frame time of late Hard battles with the 100-unit cap against 120 (ai-units-r25.js saves
// late-<map>-<seed>-<a>-<b>-<cap>.json at 24:00). EMULATED: headless Chromium (software WebGL) on this machine, 1366 x 768 at
// scale 1: the numbers compare the two caps with each other, not with a phone. Each save is put in the autosave slot (IndexedDB),
// the page reloaded and Continue pressed (the normal load), the camera centred on the most crowded part of the map (the cell with
// the most units within 12 cells), 3 s to settle, then the gaps between frames (requestAnimationFrame) for 10 s: median, 95th
// percentile, worst, frames over 33 ms; with the units on the map and on screen. Both sides keep playing (computer v computer).
//   node tools/sim/frame-late-r25.js <repo> <saveDir> <outFile> [name filter]
(async () => {
  const [root0, dir, outFile, filt = ''] = process.argv.slice(2);
  const root = require('path').resolve(root0);
  const files = fs.readdirSync(dir).filter((f) => /^late-.*\.json$/.test(f) && f.includes(filt)).sort();
  const b = await chromium.launch();
  const res = [];
  for (const f of files) {
    const rec = JSON.parse(fs.readFileSync(dir + '/' + f, 'utf8'));
    const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.route(/fonts|supabase\.co|fly\.dev/, (r) => r.abort());
    await p.goto('file://' + root + '/index.html');
    await p.waitForFunction(() => typeof SaveGame !== 'undefined' && typeof mapSize === 'function');
    const put = await p.evaluate((rec) => new Promise((res) => {
      const st = rec.state, me = 0;
      const meta = { at: Date.now(), t: rec.t, faction: 'allies', foe: 'soviets', diffKey: 'hard', version: VERSION, map: rec.map, size: mapSize(rec.map), hbase: 1, match: null, slot: 'auto', gid: 'r25', device: '', uid: '' };
      const r = indexedDB.open('red-horizon');
      r.onsuccess = () => { const d = r.result; const t = d.transaction('save', 'readwrite'), s = t.objectStore('save');
        s.put({ meta, state: st, cam: null, ms: 0 }, 'skirmish'); s.put(meta, 'skirmish-meta'); t.oncomplete = () => res('ok'); t.onerror = () => res('err ' + t.error); };
      r.onerror = () => res('open err');
    }), rec);
    await p.reload();
    await p.waitForSelector('#continueBtn:not([hidden])', { timeout: 20000 });
    await p.click('#continueBtn');
    await p.waitForFunction((t) => typeof G !== 'undefined' && G && G.t >= t, rec.t, { timeout: 30000 });
    // the most crowded part of the map
    await p.evaluate(() => {
      const us = G.entities.filter((e) => e.alive && e.kind === 'unit');
      let best = null, bn = -1;
      for (const u of us) { const n = us.filter((v) => Math.abs(v.x - u.x) < 12 * CELL && Math.abs(v.y - u.y) < 12 * CELL).length; if (n > bn) { bn = n; best = u; } }
      if (best) UIBridge.lookAt(best.x, best.y);
      window.__crowd = bn;
    });
    await p.waitForTimeout(3000);
    const m = await p.evaluate(() => new Promise((res) => {
      const d = []; let last = performance.now(); const end = last + 10000;
      const f = (now) => { d.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else res(d); };
      requestAnimationFrame(f);
    }));
    const info = await p.evaluate(() => ({ t: Math.round(G.t), units: G.entities.filter((e) => e.alive && e.kind === 'unit').length, crowd: window.__crowd, gl: !!(window.GLR && GLR.on) }));
    const s = m.slice(1).sort((x, y) => x - y), q = (k) => Math.round(s[Math.min(s.length - 1, Math.floor(k * s.length))] * 10) / 10;
    const row = { file: f, map: rec.map, cap: +f.match(/-(\d+)\.json$/)[1], unitsSaved: rec.units, ...info, frames: s.length, med: q(0.5), p95: q(0.95), worst: Math.round(s[s.length - 1]), over33: s.filter((x) => x > 33.4).length, errs: errs.slice(0, 2) };
    console.log(JSON.stringify(row));
    res.push(row);
    await ctx.close();
  }
  await b.close();
  fs.writeFileSync(outFile, JSON.stringify(res, null, 1));
})();
