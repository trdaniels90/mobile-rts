// The baked ground and crags as a computer draws them, against the simulation's own map (2026.12.12.3 hotfix: on Copper Bluffs
// 2026.12.12.1 drew water under the bases and the bridge on dry grass on computers with HD graphics, and its crags as plain
// blocks). Browser (Playwright, WebGL through SwiftShader), the repo served over http as the PC app and the web build load it.
//   node tools/sim/terrain-bakes.js <repo> [maps, default every map] [shots dir]
// For each map, with HD graphics off and on:
//  - bakes: a map that has a baked ground (grounds/, grounds-hd/ with HD) or crags (cliffs/, cliffs-hd/) has the key play
//    computes (groundKey), so the bake is used and is the one made for this layout; the crags' sheets load; a 2x HD ground
//    is never put in the resident sheets (gl.js resStart, which read it at 1x: the 2026.12.12.1 bug);
//  - pixels: fog off, at each start and at every bridge, normal zoom: each open-water cell's middle drawn blue, each dry flat
//    cell's middle not (cells next to the shore, trees, rock, raised ground and anything standing on a cell left out).
// Copper Bluffs must pass everything; other maps print the same numbers and fail on a water mismatch. Ends PASS or FAIL.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || '.'), only = (process.argv[3] || '').split(',').filter(Boolean), shots = process.argv[4] || '';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/json' };
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
let fails = 0;
const fail = (m) => { fails++; console.log('  FAIL', m); }, ok = (m) => console.log('  ok', m);
(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const maps = only.length ? only : await (async () => { const p = await b.newPage(); await p.goto(base); await p.waitForFunction(() => typeof MAPS !== 'undefined'); const m = await p.evaluate(() => Object.keys(MAPS)); await p.close(); return m; })();
  for (const id of maps) for (const hd of [false, true]) {
    console.log(id, hd ? 'HD' : 'standard');
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript((hd) => { localStorage.setItem('rh-hd', hd ? '1' : ''); let s = 7; Math.random = () => ((s = Math.imul(s, 1103515245) + 12345 >>> 0) / 4294967296); }, hd);
    await ctx.route(/fonts\.(googleapis|gstatic)|supabase\.co|fly\.dev/, (r) => r.abort());
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(base);
    await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    await p.evaluate((id) => { __ps.mapId = id; __ps.startGame(7); document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove(); G.paused = true; }, id);
    await p.waitForFunction(() => { const d = document.getElementById('deploying'), vis = !!d && !d.hidden && getComputedStyle(d).display !== 'none', now = performance.now();
      if (vis || window.__okT === undefined) window.__okT = now; return !vis && now - window.__okT > 1500; }, null, { timeout: 180000, polling: 100 });
    await p.waitForTimeout(3000);
    await p.waitForFunction(() => { const L = G.cliff && typeof cliffLookFor === 'function' ? cliffLookFor() : null; return !L || L.bake === null || (L.bake && (L.bake.ready || L.bake.failed)); }, null, { timeout: 60000 }).catch(() => {});
    const st = await p.evaluate(() => {
      const id = validMap(G.mapId), gm = GroundSheets.manifest, hm = GroundSheetsHD.manifest, cm = CliffSheets.manifest, L = typeof cliffLookFor === 'function' && G.cliff ? cliffLookFor() : null;
      return { GK, ground: groundKey(G), crag: groundKey(G, true), gMan: gm && gm.maps[id] && gm.maps[id].key, hdMan: hm && hm.maps && hm.maps[id] && hm.maps[id].key, cMan: cm && cm.maps && cm.maps[id] && cm.maps[id].key, cDir: CliffSheets.dir,
        baked: !!G.ground.baked, k: G.ground.src ? G.ground.src.k : null, resident: !!G.ground.resident, cliffBake: L ? (L.bake === null ? 'none' : L.bake && (L.bake.ready ? 'ready' : L.bake.failed ? 'failed' : 'loading')) : 'no crags', gl: GLR.on };
    });
    const gWant = st.GK > 1 ? st.hdMan : st.gMan;
    if (gWant) { if (gWant === st.ground && st.baked) ok(`baked ground used (${st.GK > 1 ? 'grounds-hd' : 'grounds'} key ${gWant})`); else fail(`baked ground key ${gWant}, play computes ${st.ground} (baked ${st.baked})`); }
    if (st.cMan) { if (st.cMan === st.crag && st.cliffBake === 'ready') ok(`baked crags used (${st.cDir} key ${st.cMan})`); else fail(`crags: ${st.cDir} key ${st.cMan}, play computes ${st.crag}, bake ${st.cliffBake}`); }
    if (st.k > 1 && st.resident) fail('a 2x HD ground in the resident sheets'); else if (st.k > 1) ok('2x HD ground kept in tiles');
    // the pixels: each view, its cells
    const views = await p.evaluate(() => {
      const v = G.teams.map((t, i) => { const e = G.entities.find((e) => e.team === i); return e && ['start' + i, Math.floor(e.x / CELL), Math.floor(e.y / CELL)]; }).filter(Boolean);
      const seen = new Set(); let n = 0;
      for (let c = 0; c < NCELLS; c++) if (G.terr[c] === 5 && !seen.has(c)) {   // one view per bridge: its cells joined
        const q = [c]; seen.add(c); let sx = 0, sy = 0;
        for (let i = 0; i < q.length; i++) { const x = cellX(q[i]), y = cellY(q[i]); sx += x; sy += y; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (!inMap(x + dx, y + dy)) continue; const d = idx(x + dx, y + dy); if (G.terr[d] === 5 && !seen.has(d)) { seen.add(d); q.push(d); } } }
        if (q.length >= 4 && n < 4) v.push(['bridge' + n++, Math.round(sx / q.length), Math.round(sy / q.length)]);
      }
      G.fog[G.me].fill(1); G.seen = G.fog[G.me]; G.shroudDirty = true; if (typeof LOOK !== 'undefined') LOOK.fog = false;
      return v;
    });
    const W = [], D = [];
    for (const [name, cx, cy] of views) {
      await p.evaluate(([cx, cy]) => { const cam = __ps.cam; cam.z = 3; const f = __ps.fieldRect(), [sx, sy] = EditorHooks.w2s((cx + 0.5) * CELL, (cy + 0.5) * CELL);
        cam.x += (sx - (f.x0 + f.x1) / 2) / cam.z; cam.y += (sy - (f.y0 + f.y1) / 2) / cam.z; }, [cx, cy]);
      await p.waitForTimeout(3500);
      const png = await p.screenshot();
      if (shots) fs.writeFileSync(path.join(shots, `${id}-${hd ? 'hd' : 'sd'}-${name}.png`), png);
      const r = await p.evaluate(async (b64) => {
        const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
        const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
        const px = x.getImageData(0, 0, c.width, c.height).data, f = __ps.fieldRect(), sc = c.width / innerWidth;
        const busy = new Set(); for (const e of G.entities) if (e.alive !== false) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x0 = Math.floor(e.x / CELL) + dx, y0 = Math.floor(e.y / CELL) + dy; if (inMap(x0, y0)) busy.add(idx(x0, y0)); }
        const near = (c, d, f2) => { for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) { const x0 = cellX(c) + i, y0 = cellY(c) + j; if (inMap(x0, y0) && f2(idx(x0, y0))) return true; } return false; };
        // blueness of the 5x5 pixels round a cell's middle: (blue - red) over brightness, their median
        const score = (sx, sy) => { const v = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const o = ((Math.round(sy * sc) + j) * c.width + Math.round(sx * sc) + i) * 4; v.push((px[o + 2] - px[o]) / Math.max(20, (px[o] + px[o + 1] + px[o + 2]) / 3)); } v.sort((p, q) => p - q); return v[12]; };
        // (cells on a concrete pad, art.js mapExtra `pads`: Copper Bluffs' start pads, Rivergate City's paved streets, are grey on purpose)
        const pads = (typeof mapExtra === 'function' && (mapExtra(G.mapId, true) || {}).pads) || [], onPad = (x0, y0) => pads.some(([a, b, w, h]) => x0 >= a - 1 && y0 >= b - 1 && x0 <= a + w && y0 <= b + h);
        const W = [], D = [];
        for (let cI = 0; cI < NCELLS; cI++) {
          const t = G.terr[cI]; if (busy.has(cI)) continue;
          const [sx, sy] = EditorHooks.w2s((cellX(cI) + 0.5) * CELL, (cellY(cI) + 0.5) * CELL);
          if (sx < f.x0 + 20 || sy < f.y0 + 20 || sx > f.x1 - 20 || sy > f.y1 - 20) continue;
          if (t === 4) { if (near(cI, 1, (d) => G.terr[d] !== 4)) continue; W.push(score(sx, sy)); }
          else if (t === 0 || t === 1) { if (onPad(cellX(cI), cellY(cI)) || near(cI, 2, (d) => G.terr[d] >= 2 || G.block[d] || (G.hgt && Math.abs(G.hgt[d] - G.hgt[cI]) > 0.5))) continue; D.push(score(sx, sy)); }
        }
        return { W, D };
      }, png.toString('base64'));
      W.push(...r.W); D.push(...r.D);
    }
    // Water must read bluer than the dry ground around it (each map's own light: snow and the night map are bluish all over):
    // a cut halfway between the two medians, 85% of water cells above it and at most 15% of dry ones (Heron Fen's painted
    // puddles and lamp light reach 14%; the 2026.12.12.2 fault put 40% of dry cells above it and its water at dry's median).
    const med = (a) => { const v = a.slice().sort((p, q) => p - q); return v.length ? v[v.length >> 1] : 0; };
    const mw = med(W), md = med(D), cut = (mw + md) / 2, wr = W.length ? W.filter((v) => v > cut).length / W.length : 1, lr = D.length ? D.filter((v) => v > cut).length / D.length : 0;
    const line = `drawn water: ${W.length} open-water and ${D.length} dry cells; blueness median ${mw.toFixed(2)} water, ${md.toFixed(2)} dry; ${(wr * 100).toFixed(0)}% of water and ${(lr * 100).toFixed(1)}% of dry above the cut; views ${views.map((v) => v[0]).join(' ')}`;
    if (W.length >= 10 && D.length >= 50 && (mw - md < 0.15 || wr < 0.85 || lr > 0.15)) fail(line); else ok(line + (W.length < 10 ? ' (too little open water in view to judge)' : ''));
    if (errs.length) fail('page errors: ' + errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await b.close(); server.close();
  console.log(fails ? `FAIL (${fails})` : 'PASS');
  process.exit(fails ? 1 : 0);
})();
