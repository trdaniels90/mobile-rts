// The baked ground and crags as a computer draws them, against the simulation's own map (2026.12.12.3 hotfix: on Copper Bluffs
// 2026.12.12.1 drew water under the bases and the bridge on dry grass on computers with HD graphics, and its crags as plain
// blocks). Browser (Playwright, WebGL through SwiftShader), the repo served over http as the PC app and the web build load it.
//   node tools/sim/terrain-bakes.js <repo> [maps, default every map] [shots dir]
// For each map, with HD graphics off and on:
//  - bakes: a map that has a baked ground (grounds/, grounds-hd/ with HD) or crags (cliffs/, cliffs-hd/) has the key play
//    computes (groundKey), so the bake is used and is the one made for this layout; the crags' sheets load; a 2x HD ground
//    is never put in the resident sheets (gl.js resStart, which read it at 1x: the 2026.12.12.1 bug);
//  - pixels: fog off, at each start and at every bridge, normal zoom: each open-water cell's middle drawn as water, each dry
//    flat cell's middle not (cells next to the shore, trees, rock, raised ground and anything standing on a cell left out).
//    Two measurements of the same shots (tools/sim/lib/drawn-water.js): the ORIGINAL (one framing, 5x5 blueness, HUD cells
//    included) printed for comparison only, and the NEW one that decides (HUD cells left out, five fixed camera framings each
//    judged, a 15 px hue- and brightness-aware sample; every framing must pass). Phase 2.11, Heron Fen HD diagnosis.
// Copper Bluffs must pass everything; other maps print the same numbers and fail on a water mismatch. Ends PASS or FAIL.
// Env: TB_PORT (fixed local port), TB_DUMP=<dir> (every sampled cell as JSON), TB_INJECT=<file> (a fault drill, below).
// Only the local http server is used; fonts, Supabase and the public game server (fly.dev) are blocked.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || '.'), only = (process.argv[3] || '').split(',').filter(Boolean), shots = process.argv[4] || '';
const DW = require('./lib/drawn-water.js'), dump = process.env.TB_DUMP || '', inject = process.env.TB_INJECT ? fs.readFileSync(process.env.TB_INJECT, 'utf8') : '';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/json' };
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
let fails = 0, origFails = 0;
const fail = (m) => { fails++; console.log('  FAIL', m); }, ok = (m) => console.log('  ok', m);
(async () => {
  await new Promise((r) => server.listen(+process.env.TB_PORT || 0, '127.0.0.1', r));   // (TB_PORT: a fixed local port)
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
    // (TB_INJECT=<file>: a fault drill, evaluated in the page before the battle starts with window.__tbMap set; it may set
    // window.__tbPost, run once the ground is in. For proving the check catches faults; never part of a normal run.)
    if (inject) { console.log('  INJECTED fault drill ' + process.env.TB_INJECT); await p.evaluate(([src, id]) => { window.__tbMap = id; return (0, eval)(src); }, [inject, id]); }
    await p.evaluate((id) => { __ps.mapId = id; __ps.startGame(7); document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove(); G.paused = true; }, id);
    await p.waitForFunction(() => { const d = document.getElementById('deploying'), vis = !!d && !d.hidden && getComputedStyle(d).display !== 'none', now = performance.now();
      if (vis || window.__okT === undefined) window.__okT = now; return !vis && now - window.__okT > 1500; }, null, { timeout: 180000, polling: 100 });
    await p.waitForTimeout(3000);
    await p.waitForFunction(() => { const L = G.cliff && typeof cliffLookFor === 'function' ? cliffLookFor() : null; return !L || L.bake === null || (L.bake && (L.bake.ready || L.bake.failed)); }, null, { timeout: 60000 }).catch(() => {});
    if (inject) { await p.evaluate(() => window.__tbPost && window.__tbPost()); await p.waitForTimeout(1500); }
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
    // the pixels: the ORIGINAL measurement on the first framing of each view, and the NEW one on every framing (lib/drawn-water.js)
    const W = [], D = [], byOff = DW.OFFSETS.map(() => []), covers = {};
    for (const [name, cx, cy] of views) {
      const base = await p.evaluate(([cx, cy]) => { const cam = __ps.cam; cam.z = 3; const f = __ps.fieldRect(), [sx, sy] = EditorHooks.w2s((cx + 0.5) * CELL, (cy + 0.5) * CELL);
        cam.x += (sx - (f.x0 + f.x1) / 2) / cam.z; cam.y += (sy - (f.y0 + f.y1) / 2) / cam.z; return [cam.x, cam.y]; }, [cx, cy]);
      for (let oi = 0; oi < DW.OFFSETS.length; oi++) {
        const [ox, oy] = DW.OFFSETS[oi];
        // (the first framing waits as the original did; the shifted ones only for the few pixels of new ground to be painted)
        await p.evaluate(([bx, by, ox, oy]) => { const cam = __ps.cam; cam.x = bx + ox / cam.z; cam.y = by + oy / cam.z; }, [base[0], base[1], ox, oy]);
        await p.waitForTimeout(oi === 0 ? 3500 : 1500);
        // (and every ground tile on screen painted, not a stand-in: a loaded machine can be slower than the waits)
        await p.waitForFunction(() => !G.ground || !(G.ground.missing > 0), null, { timeout: 30000, polling: 100 }).catch(() => console.log('    (ground tiles still missing after 30 s)'));
        const png = await p.screenshot();
        if (shots) fs.writeFileSync(path.join(shots, `${id}-${hd ? 'hd' : 'sd'}-${name}${oi ? `-o${ox}_${oy}` : ''}.png`), png);
        const r = await p.evaluate(DW.sampleInPage, [png.toString('base64'), DW.PATCH]);
        if (oi === 0) { W.push(...r.W); D.push(...r.D); }
        for (const q of r.cells) { q.view = name; byOff[oi].push(q); }
        for (const [k, n] of Object.entries(r.covers)) covers[k] = (covers[k] || 0) + n;
      }
      await p.evaluate(([bx, by]) => { __ps.cam.x = bx; __ps.cam.y = by; }, base);
    }
    if (dump) fs.writeFileSync(path.join(dump, `${id}-${hd ? 'hd' : 'sd'}.json`), JSON.stringify({ id, hd, views, offsets: DW.OFFSETS, byOff }));
    // ORIGINAL (informational since Phase 2.11): water must read bluer than the dry ground around it (each map's own light:
    // snow and the night map are bluish all over): a cut halfway between the two medians, 85% of water cells above it and at
    // most 15% of dry ones (Heron Fen's painted puddles and lamp light reach 14%; the 2026.12.12.2 fault put 40% of dry cells
    // above it and its water at dry's median). It samples HUD cells and flips with a 2 px camera shift: see lib/drawn-water.js.
    const o = DW.original(W, D);
    const line = `drawn water: ${o.nW} open-water and ${o.nD} dry cells; blueness median ${o.mw.toFixed(2)} water, ${o.md.toFixed(2)} dry; ${(o.wr * 100).toFixed(0)}% of water and ${(o.lr * 100).toFixed(1)}% of dry above the cut; views ${views.map((v) => v[0]).join(' ')}`;
    console.log(`  original method (informational): ${o.fail ? 'WOULD FAIL' : 'pass'}: ${line}${o.judged ? '' : ' (too little open water in view to judge)'}`);
    if (o.fail) origFails++;
    // NEW (the verdict): HUD cells left out, every framing judged on its own, hue and brightness aware; every framing must pass
    const js = byOff.map((cells) => DW.judge(cells)), judged = js.filter((j) => j.judged), bad = js.filter((j) => j.fail);
    for (let oi = 0; oi < js.length; oi++) { const j = js[oi], [ox, oy] = DW.OFFSETS[oi];
      console.log(`    framing ${ox},${oy}: ${j.nW} water, ${j.nD} dry cells (${j.hud} under the HUD left out); blueness median ${j.wRel.toFixed(2)} water, ${j.dRel.toFixed(2)} dry; ${(j.wr * 100).toFixed(1)}% of water and ${(j.lr * 100).toFixed(1)}% of dry read as water${j.judged ? (j.fail ? ' FAIL' : ' ok') : ' (too little open water to judge)'}`); }
    const span = (k) => judged.length ? `${(Math.min(...judged.map((j) => j[k])) * 100).toFixed(1)}-${(Math.max(...judged.map((j) => j[k])) * 100).toFixed(1)}%` : '-';
    const nline = `drawn water (hue and brightness aware, ${js.length} framings, HUD left out): water read as water ${span('wr')}, dry read as water ${span('lr')}; ${bad.length} of ${judged.length} judged framings fail${Object.keys(covers).length ? '; HUD cells: ' + Object.entries(covers).map(([k, n]) => k + ' ' + n).join(', ') : ''}`;
    if (bad.length) fail(nline); else ok(nline + (judged.length ? '' : ' (too little open water in view to judge)'));
    if (errs.length) fail('page errors: ' + errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await b.close(); server.close();
  if (inject) console.log('INJECTED FAULT DRILL: ' + process.env.TB_INJECT + ' (not the game as shipped)');
  console.log(`original drawn-water method (informational): ${origFails} map views would fail`);
  console.log(fails ? `FAIL (${fails})` : 'PASS');
  process.exit(fails ? 1 : 0);
})();
