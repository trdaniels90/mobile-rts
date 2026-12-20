// The baked ground and crags as a computer draws them, against the simulation's own map (2026.12.12.3 hotfix: on Copper Bluffs
// 2026.12.12.1 drew water under the bases and the bridge on dry grass on computers with HD graphics, and its crags as plain
// blocks). Browser (Playwright, WebGL through SwiftShader), the repo served over http as the PC app and the web build load it.
//   node tools/sim/terrain-bakes.js <repo> [maps, default every map] [shots dir]
// For each map, with HD graphics off and on, four results, each PASS, FAIL or SKIP (a SKIP is never counted as a pass):
//  1 BAKE (ground bake availability, apart from how water looks): the map's baked ground (grounds/, or grounds-hd/ with HD)
//    and crags (cliffs/, cliffs-hd/) are in their manifests, every file the manifest names is on disk, play computes the
//    same key (groundKey), so the bake is used and is the one made for this layout; every sheet fetched came back (no
//    error response), the ground is still drawn from the sheets at the end (G.ground.bakedOk) and the crag sheets are in;
//    a 2x HD ground is never put in the resident sheets (gl.js resStart, which read it at 1x: the 2026.12.12.1 bug).
//    SKIP: the map has no bake in this mode (painted live by design: only Copper Bluffs and Copper Bay have an HD ground
//    bake, "A Bridge Too Far" has none).
//  2 WATER (pixels): fog off, at each start, at every bridge and (Phase 2.12) at the largest open water's shore ("water0",
//    the camera framed where most open water and shoreline show together), normal zoom: each open-water cell's middle drawn
//    as water, each dry flat cell's middle not (cells next to the shore, trees, rock, raised ground and anything standing on a
//    cell left out). Two measurements of the same shots (lib/drawn-water.js): the ORIGINAL (one framing, 5x5 blueness, HUD
//    cells included) printed for comparison only, and the one that decides (HUD cells left out, five fixed camera framings
//    each judged, a 15 px hue- and brightness-aware sample; every framing must pass; Phase 2.11). Judged twice:
//     - pooled over the start and bridge views, exactly as in Phase 2.11;
//     - per view: that view's open water against the framing's dry ground (all views). The water0 view decides; the start
//       and bridge views' own results are printed for information (the pooled result decides for them, as before: Berlin's
//       trees and roofs on the canal bank cover water in one bridge view).
//    A view or pool with fewer than 10 open-water cells (or 50 dry) is SKIP; the map's water is FAIL if the pool or water0
//    fails, PASS if either passes and neither fails, SKIP when both are SKIP.
//  3 SHORELINE (Phase 2.12): the drawn water/land edge against the map's water cells, all views of a framing together,
//    slid in 1/6-cell steps; the best match must be less than half a cell off on each axis the shoreline constrains
//    (lib/drawn-water.js shoreJudge). This catches a ground drawn one cell off the map, which the water check cannot see.
//  4 FALLBACK (known limitation, not counted): Heron Fen standard with its baked sheets failing to load (served as 404), so
//    the game paints the ground live (art.js bk.failed). Its water and shoreline results are printed on their own.
// Ends with "<n> passed, <n> failed, <n> skipped" and PASS or FAIL; exit 1 on any FAIL (a SKIP alone is not a failure).
// Env: TB_PORT (fixed local port), TB_DUMP=<dir> (every sampled cell as JSON, shore points gzipped), TB_INJECT=<file> (a
// fault drill, below; no fallback pass then), TB_MODES=sd|hd|sd,hd (default both), TB_FALLBACK=<map>:<sd|hd>,... (default marsh:sd when marsh runs; '' for none).
// Only the local http server is used; fonts, Supabase and the public game server (fly.dev) are blocked.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const root = path.resolve(process.argv[2] || '.'), only = (process.argv[3] || '').split(',').filter(Boolean), shots = process.argv[4] || '';
const DW = require('./lib/drawn-water.js'), dump = process.env.TB_DUMP || '', inject = process.env.TB_INJECT ? fs.readFileSync(process.env.TB_INJECT, 'utf8') : '';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/json' };
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
let fails = 0, origFails = 0;
const tally = { bake: { PASS: 0, FAIL: 0, SKIP: 0 }, water: { PASS: 0, FAIL: 0, SKIP: 0 }, view: { PASS: 0, FAIL: 0, SKIP: 0 }, shore: { PASS: 0, FAIL: 0, SKIP: 0 } };
const rows = [], fallbackRows = [];
const fail = (m) => { fails++; console.log('  FAIL', m); }, ok = (m) => console.log('  ok', m), skip = (m) => console.log('  SKIP', m);
const say = (v, m) => (v === 'FAIL' ? fail(m) : v === 'PASS' ? ok(m) : skip(m));
const readJSON = (f) => { try { return JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); } catch (_) { return null; } };
const MAN = { g: readJSON('grounds/manifest.json'), h: readJSON('grounds-hd/manifest.json'), c: readJSON('cliffs/manifest.json'), ch: readJSON('cliffs-hd/manifest.json') };
// the files a manifest entry names, missing on disk
function missingFiles(dir, id, m, crag) {
  if (!m) return [];
  const want = crag ? ['index.json'].concat(Array.from({ length: m.files || 1 }, (_, i) => i + '.webp')) : ['preview.webp'].concat(Array.from({ length: m.files }, (_, i) => i + '.webp'), m.etc ? Array.from({ length: m.files }, (_, i) => i + '.etc') : []);
  return want.filter((f) => !fs.existsSync(path.join(root, dir, id, f))).map((f) => dir + '/' + id + '/' + f);
}
const fbSpec = process.env.TB_FALLBACK === undefined ? 'marsh:sd' : process.env.TB_FALLBACK;
(async () => {
  const T0 = Date.now();
  await new Promise((r) => server.listen(+process.env.TB_PORT || 0, '127.0.0.1', r));   // (TB_PORT: a fixed local port)
  const base = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const maps = only.length ? only : await (async () => { const p = await b.newPage(); await p.goto(base); await p.waitForFunction(() => typeof MAPS !== 'undefined'); const m = await p.evaluate(() => Object.keys(MAPS)); await p.close(); return m; })();
  const runs = [];
  const modes = (process.env.TB_MODES || 'sd,hd').split(',');
  for (const id of maps) for (const hd of [false, true]) if (modes.includes(hd ? 'hd' : 'sd')) runs.push({ id, hd, fallback: false });
  if (!inject) for (const spec of fbSpec.split(',').filter(Boolean)) { const [id, m] = spec.split(':'); if (maps.includes(id)) runs.push({ id, hd: m === 'hd', fallback: true }); }
  // (a stalled page, a crashed renderer: that map and mode is a FAIL, "could not be measured", and the run goes on; never a
  // pass and never a hang of the whole suite. Seen on a machine loaded far past its cores: Twin Lakes HD made no frame for 18 min)
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));   // (node's own timer: Playwright's waitForTimeout hung with the page)
  const limit = (pr, ms, what) => Promise.race([pr, new Promise((_, no) => setTimeout(() => no(new Error(what + ' took over ' + ms / 1000 + ' s')), ms))]);
  for (const run of runs) {
    let ctxR = null;
    try { await measure(run, (c) => { ctxR = c; }); }
    catch (e) { const tag = `${run.id} ${run.hd ? 'HD' : 'standard'}${run.fallback ? ' FALLBACK' : ''}`;
      if (run.fallback) console.log(`  ${tag} could not be measured (not counted): ${e.message}`);
      else { fail(`${tag} could not be measured: ${e.message}`); rows.push({ map: run.id, mode: run.hd ? 'HD' : 'SD', bake: 'FAIL', water: 'FAIL', shore: 'FAIL', pool: 'FAIL', views: {}, orig: '-', lr: '-', shoreTxt: 'not measured: ' + e.message }); for (const k of ['bake', 'water', 'shore']) tally[k].FAIL++; } }
    if (ctxR) await limit(ctxR.close(), 60000, 'closing the page').catch(() => {});
  }
  async function measure({ id, hd, fallback }, keep) {
    const tag = `${id} ${hd ? 'HD' : 'standard'}`;
    console.log(fallback ? `${tag} FALLBACK (known limitation, not counted): the baked ground sheets fail to load (404), so the game paints the ground live` : tag);
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); keep(ctx);
    await ctx.addInitScript((hd) => { localStorage.setItem('rh-hd', hd ? '1' : ''); let s = 7; Math.random = () => ((s = Math.imul(s, 1103515245) + 12345 >>> 0) / 4294967296); }, hd);
    await ctx.route(/fonts\.(googleapis|gstatic)|supabase\.co|fly\.dev/, (r) => r.abort());
    if (fallback) await ctx.route(new RegExp(`/grounds(-hd)?/${id}/\\d+\\.(webp|etc)`), (r) => r.fulfill({ status: 404, body: '' }));
    const p = await ctx.newPage(), errs = [], net = { ok: 0, bad: [] };
    p.on('pageerror', (e) => errs.push(e.message)); p.on('crash', () => console.log('    (the page crashed)'));
    p.on('response', (r) => { const u = new URL(r.url()).pathname; if (/^\/(grounds|grounds-hd|cliffs|cliffs-hd)\/[^/]+\/[^/]+$/.test(u)) { if (r.ok()) net.ok++; else net.bad.push(u + ' ' + r.status()); } });
    await p.goto(base);
    await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    // (TB_INJECT=<file>: a fault drill, evaluated in the page before the battle starts with window.__tbMap set; it may set
    // window.__tbPost, run once the ground is in. For proving the check catches faults; never part of a normal run.)
    if (inject) { console.log('  INJECTED fault drill ' + process.env.TB_INJECT); await p.evaluate(([src, id]) => { window.__tbMap = id; return (0, eval)(src); }, [inject, id]); }
    await p.evaluate((id) => { __ps.mapId = id; __ps.startGame(7); document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove(); G.paused = true; }, id);
    await p.waitForFunction(() => { const d = document.getElementById('deploying'), vis = !!d && !d.hidden && getComputedStyle(d).display !== 'none', now = performance.now();
      if (vis || window.__okT === undefined) window.__okT = now; return !vis && now - window.__okT > 1500; }, null, { timeout: 180000, polling: 100 });
    await sleep(3000);
    await p.waitForFunction(() => { const L = G.cliff && typeof cliffLookFor === 'function' ? cliffLookFor() : null; return !L || L.bake === null || (L.bake && (L.bake.ready || L.bake.failed)); }, null, { timeout: 60000 }).catch(() => {});
    if (inject) { await p.evaluate(() => window.__tbPost && window.__tbPost()); await sleep(1500); }
    const stOf = () => p.evaluate(() => {
      const id = validMap(G.mapId), gm = GroundSheets.manifest, hm = GroundSheetsHD.manifest, cm = CliffSheets.manifest, L = typeof cliffLookFor === 'function' && G.cliff ? cliffLookFor() : null;
      return { GK, ground: groundKey(G), crag: groundKey(G, true), gMan: gm && gm.maps[id] && gm.maps[id].key, hdMan: hm && hm.maps && hm.maps[id] && hm.maps[id].key, cMan: cm && cm.maps && cm.maps[id] && cm.maps[id].key, cDir: CliffSheets.dir,
        baked: !!G.ground.baked, bakedOk: !!G.ground.bakedOk, k: G.ground.src ? G.ground.src.k : null, resident: !!G.ground.resident,
        cliffBake: L ? (L.bake === null ? 'none' : L.bake && (L.bake.ready ? 'ready' : L.bake.failed ? 'failed' : 'loading')) : 'no crags', gl: GLR.on };
    });
    const st = await stOf();
    // the pixels: each view, its cells
    const views = await p.evaluate(() => {
      const v = G.teams.map((t, i) => { const e = G.entities.find((e) => e.team === i); return e && ['start' + i, Math.floor(e.x / CELL), Math.floor(e.y / CELL)]; }).filter(Boolean);
      const seen = new Set(); let n = 0;
      for (let c = 0; c < NCELLS; c++) if (G.terr[c] === 5 && !seen.has(c)) {   // one view per bridge: its cells joined
        const q = [c]; seen.add(c); let sx = 0, sy = 0;
        for (let i = 0; i < q.length; i++) { const x = cellX(q[i]), y = cellY(q[i]); sx += x; sy += y; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (!inMap(x + dx, y + dy)) continue; const d = idx(x + dx, y + dy); if (G.terr[d] === 5 && !seen.has(d)) { seen.add(d); q.push(d); } } }
        if (q.length >= 4 && n < 4) v.push(['bridge' + n++, Math.round(sx / q.length), Math.round(sy / q.length)]);
      }
      // (Phase 2.12) water0: on the open water, the camera where the most open water (cells with water all round, up to 60) and
      // shoreline (open water next to flat land, up to 40) show together, in a screen of cells at zoom 3; every 2nd water cell tried
      const f = __ps.fieldRect(), hw = Math.floor((f.x1 - f.x0) / (3 * CELL) / 2) - 1, hh = Math.floor((f.y1 - f.y0) / (3 * CELL) / 2) - 1;
      const inner = (c) => { const x = cellX(c), y = cellY(c); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (inMap(x + i, y + j) && G.terr[idx(x + i, y + j)] !== 4) return false; return true; };
      const shoreC = (c) => { const x = cellX(c), y = cellY(c); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inMap(x + i, y + j) && G.terr[idx(x + i, y + j)] <= 1) return true; return false; };
      const IW = new Uint8Array(NCELLS), SH = new Uint8Array(NCELLS);
      for (let c = 0; c < NCELLS; c++) if (G.terr[c] === 4) { IW[c] = inner(c) ? 1 : 0; SH[c] = shoreC(c) ? 1 : 0; }
      let best = null, bs = 0;
      for (let y = 0; y < MAP; y += 2) for (let x = 0; x < MAP; x += 2) {
        if (G.terr[idx(x, y)] !== 4) continue;
        let iw = 0, sh = 0;
        for (let j = -hh; j <= hh; j++) for (let i = -hw; i <= hw; i++) { if (!inMap(x + i, y + j)) continue; const c = idx(x + i, y + j); iw += IW[c]; sh += SH[c]; }
        const sc = Math.min(iw, 60) + Math.min(sh, 40); if (sc > bs) { bs = sc; best = [x, y]; }
      }
      if (best) v.push(['water0', best[0], best[1]]);
      G.fog[G.me].fill(1); G.seen = G.fog[G.me]; G.shroudDirty = true; if (typeof LOOK !== 'undefined') LOOK.fog = false;
      return v;
    });
    const [terr, ford] = await p.evaluate(() => [Array.from(G.terr), G.ford ? Array.from(G.ford) : null]), MAPN = Math.round(Math.sqrt(terr.length)), sdist = DW.shoreDist(terr, MAPN, ford);
    // the pixels: the ORIGINAL measurement on the first framing of each view, and the NEW one on every framing (lib/drawn-water.js)
    const W = [], D = [], byOff = DW.OFFSETS.map(() => []), shoreBy = DW.OFFSETS.map(() => []), covers = {};
    for (const [name, cx, cy] of views) {
      const base = await p.evaluate(([cx, cy]) => { const cam = __ps.cam; cam.z = 3; const f = __ps.fieldRect(), [sx, sy] = EditorHooks.w2s((cx + 0.5) * CELL, (cy + 0.5) * CELL);
        cam.x += (sx - (f.x0 + f.x1) / 2) / cam.z; cam.y += (sy - (f.y0 + f.y1) / 2) / cam.z; return [cam.x, cam.y]; }, [cx, cy]);
      for (let oi = 0; oi < DW.OFFSETS.length; oi++) {
        const [ox, oy] = DW.OFFSETS[oi];
        // (the first framing waits as the original did; the shifted ones only for the few pixels of new ground to be painted)
        await limit(p.evaluate(([bx, by, ox, oy]) => { const cam = __ps.cam; cam.x = bx + ox / cam.z; cam.y = by + oy / cam.z; }, [base[0], base[1], ox, oy]), 120000, 'moving the camera');
        await sleep(oi === 0 ? 3500 : 1500);
        // (and every ground tile on screen painted, not a stand-in: a loaded machine can be slower than the waits)
        await limit(p.waitForFunction(() => !G.ground || !(G.ground.missing > 0), null, { timeout: 30000, polling: 100 }), 40000, 'tiles').catch(() => console.log('    (ground tiles still missing after 30 s)'));
        // (Playwright's own screenshot timeout did not fire when a loaded machine's compositor made no frame: Twin Lakes HD,
        // 12 min; so a hard limit, and one more try after a pause)
        let png = null;
        for (let t = 0; t < 2 && !png; t++) png = await limit(p.screenshot({ timeout: 180000 }), 240000, `screenshot of ${name}`).catch((e) => { if (t) throw e; console.log(`    (${e.message}: trying again)`); return sleep(10000).then(() => null); });
        if (shots) fs.writeFileSync(path.join(shots, `${id}-${hd ? 'hd' : 'sd'}${fallback ? '-fallback' : ''}-${name}${oi ? `-o${ox}_${oy}` : ''}.png`), png);
        const r = await limit(p.evaluate(DW.sampleInPage, [png.toString('base64'), DW.PATCH, DW.SHORE_K, DW.SHORE_PATCH]), 300000, `sampling ${name}`);
        if (oi === 0 && name !== 'water0') { W.push(...r.W); D.push(...r.D); }
        for (const q of r.cells) { q.view = name; byOff[oi].push(q); }
        r.shore.view = name; shoreBy[oi].push(r.shore);
        for (const [k, n] of Object.entries(r.covers)) covers[k] = (covers[k] || 0) + n;
      }
      await p.evaluate(([bx, by]) => { __ps.cam.x = bx; __ps.cam.y = by; }, base);
    }
    const st2 = await stOf();   // (the bake still in use after every view was drawn)
    if (dump) { const nm = `${id}-${hd ? 'hd' : 'sd'}${fallback ? '-fallback' : ''}`; fs.writeFileSync(path.join(dump, nm + '.json'), JSON.stringify({ id, hd, fallback, views, offsets: DW.OFFSETS, byOff }));
      fs.writeFileSync(path.join(dump, nm + '-shore.json.gz'), zlib.gzipSync(JSON.stringify({ id, hd, fallback, MAP: MAPN, terr, ford, shoreBy }))); }
    const row = { map: id, mode: hd ? 'HD' : 'SD', fallback };

    // ---- 1 BAKE: present on disk, keys match, fetched, used (apart from the water) ----
    {
      const gDir = st.GK > 1 ? 'grounds-hd' : 'grounds', gEnt = st.GK > 1 ? MAN.h && MAN.h.maps[id] : MAN.g && MAN.g.maps[id];
      const cDir = st.cDir.replace(/\/$/, ''), cEnt = (cDir === 'cliffs-hd' ? MAN.ch : MAN.c), cE = cEnt && cEnt.maps[id];
      const notes = [], bad = [];
      if (!gEnt && !cE) { row.bake = 'SKIP'; skip(`bake: no baked ground or crags for this map in this mode (painted live by design)`); }
      else {
        if (gEnt) {
          const miss = missingFiles(gDir, id, gEnt, false);
          if (miss.length) bad.push(`${miss.length} ground files missing on disk (${miss.slice(0, 3).join(', ')})`);
          if (gEnt.key !== st.ground) bad.push(`${gDir} key ${gEnt.key}, play computes ${st.ground}`);
          else if (!st.baked) bad.push(`${gDir} key matches but the ground is not drawn from the bake`);
          else if (!st2.bakedOk) bad.push(`${gDir} sheets stopped loading (the ground fell back to painting live)`);
          else notes.push(`ground ${gDir} key ${gEnt.key} used${gEnt.etc && !hd ? ', .etc copies on disk' : ''}`);
        } else notes.push(`no ${gDir} bake (ground painted live by design)`);
        if (cE) {
          const miss = missingFiles(cDir, id, cE, true);
          if (miss.length) bad.push(`${miss.length} crag files missing on disk (${miss.slice(0, 3).join(', ')})`);
          if (cE.key !== st.crag || st2.cliffBake !== 'ready') bad.push(`crags: ${cDir} key ${cE.key}, play computes ${st.crag}, bake ${st2.cliffBake}`);
          else notes.push(`crags ${cDir} key ${cE.key} ready`);
        }
        const gBad = net.bad.filter((u) => /\/(grounds|grounds-hd|cliffs|cliffs-hd)\//.test(u));
        if (gBad.length) bad.push(`${gBad.length} bake requests failed (${gBad.slice(0, 3).join(', ')})`);
        notes.push(`${net.ok} bake files fetched`);
        if (st2.k > 1 && st2.resident) bad.push('a 2x HD ground in the resident sheets'); else if (st2.k > 1) notes.push('2x HD ground kept in tiles');
        row.bake = bad.length ? 'FAIL' : 'PASS';
        if (fallback) console.log(`  bake (fallback, not counted): ${bad.concat(notes).join('; ')}`);
        else say(row.bake, `bake: ${bad.concat(notes).join('; ')}`);
      }
    }

    // ---- 2 WATER ----
    // ORIGINAL (informational since Phase 2.11): water must read bluer than the dry ground around it (each map's own light:
    // snow and the night map are bluish all over): a cut halfway between the two medians, 85% of water cells above it and at
    // most 15% of dry ones (Heron Fen's painted puddles and lamp light reach 14%; the 2026.12.12.2 fault put 40% of dry cells
    // above it and its water at dry's median). It samples HUD cells and flips with a 2 px camera shift: see lib/drawn-water.js.
    // (Over the start and bridge views only, as before: water0 is new in Phase 2.12.)
    const o = DW.original(W, D), poolViews = views.filter((v) => v[0] !== 'water0').map((v) => v[0]);
    const line = `drawn water: ${o.nW} open-water and ${o.nD} dry cells; blueness median ${o.mw.toFixed(2)} water, ${o.md.toFixed(2)} dry; ${(o.wr * 100).toFixed(0)}% of water and ${(o.lr * 100).toFixed(1)}% of dry above the cut; views ${poolViews.join(' ')}`;
    console.log(`  original method (informational): ${o.fail ? 'WOULD FAIL' : o.judged ? 'pass' : 'SKIP'}: ${line}${o.judged ? '' : ' (too little open water in view to judge)'}`);
    if (o.fail && !fallback) origFails++;
    row.orig = o.fail ? 'FAIL' : o.judged ? 'PASS' : 'SKIP';
    // NEW (the verdict), pooled over the start and bridge views as in Phase 2.11: HUD cells left out, every framing judged on
    // its own, hue and brightness aware; every framing must pass
    const pooled = byOff.map((cells) => cells.filter((q) => q.view !== 'water0'));
    const js = pooled.map((cells) => DW.judge(cells)), judged = js.filter((j) => j.judged), bad = js.filter((j) => j.fail);
    for (let oi = 0; oi < js.length; oi++) { const j = js[oi], [ox, oy] = DW.OFFSETS[oi];
      console.log(`    framing ${ox},${oy}: ${j.nW} water, ${j.nD} dry cells (${j.hud} under the HUD left out); blueness median ${j.wRel.toFixed(2)} water, ${j.dRel.toFixed(2)} dry; ${(j.wr * 100).toFixed(1)}% of water and ${(j.lr * 100).toFixed(1)}% of dry read as water${j.judged ? (j.fail ? ' FAIL' : ' PASS') : ' SKIP (too little open water to judge)'}`); }
    const span = (L, k) => { const J = L.filter((j) => j.judged); return J.length ? `${(Math.min(...J.map((j) => j[k])) * 100).toFixed(1)}-${(Math.max(...J.map((j) => j[k])) * 100).toFixed(1)}%` : '-'; };
    const poolV = DW.verdictOf(js.map((j) => (j.judged ? (j.fail ? 'FAIL' : 'PASS') : 'SKIP')));
    const nline = `pooled start and bridge views (hue and brightness aware, ${js.length} framings, HUD left out): water read as water ${span(js, 'wr')}, dry read as water ${span(js, 'lr')}; ${bad.length} of ${judged.length} judged framings fail${Object.keys(covers).length ? '; HUD cells: ' + Object.entries(covers).map(([k, n]) => k + ' ' + n).join(', ') : ''}`;
    console.log(`  water ${poolV}: ${nline}${judged.length ? '' : ' (too little open water in these views to judge)'}`);
    // per view: that view's open water against the framing's dry ground (all views' dry cells)
    row.views = {};
    for (const [name] of views) {
      const vj = byOff.map((cells) => DW.judge(cells.filter((q) => q.k === 'D' || q.view === name)));
      const vv = DW.verdictOf(vj.map((j) => (j.nW >= DW.MIN_W ? (j.wr < DW.BOUND_W || j.sep < DW.MIN_SEP ? 'FAIL' : 'PASS') : 'SKIP')));
      row.views[name] = vv;
      const txt = `view ${name}: ${vj.map((j) => j.nW).join('/')} open-water cells per framing, ${span(vj.map((j) => Object.assign({}, j, { judged: j.nW >= DW.MIN_W })), 'wr')} read as water, separation ${Math.min(...vj.map((j) => j.sep)).toFixed(2)}${vv === 'SKIP' ? ' (too little open water in view to judge)' : ''}`;
      if (name === 'water0') { if (!fallback) tally.view[vv]++; if (fallback) console.log(`  ${vv} ${txt} (fallback, not counted)`); else say(vv, txt); }
      else console.log(`    (per view, informational: the pool decides) ${vv} ${txt}`);
    }
    const w0 = row.views.water0 || 'SKIP';
    row.pool = poolV; row.water = poolV === 'FAIL' || w0 === 'FAIL' ? 'FAIL' : poolV === 'PASS' || w0 === 'PASS' ? 'PASS' : 'SKIP';
    row.wr = span(js, 'wr'); row.lr = span(js, 'lr');
    const wtxt = `water: pooled views ${poolV}, water0 ${w0}${row.water === 'SKIP' ? ' (no view has enough open water to judge: not a pass)' : ''}`;
    if (fallback) console.log(`  ${row.water} ${wtxt} (fallback, not counted)`); else say(row.water, wtxt);

    // ---- 3 SHORELINE ----
    const sj = shoreBy.map((pts, oi) => DW.shoreJudge(pts, terr, MAPN, DW.judge(byOff[oi]).isWater, sdist, ford));   // (the framing's classifier, every view's dry ground)
    for (let oi = 0; oi < sj.length; oi++) { const j = sj[oi], [ox, oy] = DW.OFFSETS[oi];
      console.log(`    shoreline framing ${ox},${oy}: ${j.nW} water and ${j.nL} land points by the map${j.sx !== undefined ? `; drawn best at ${j.sx.toFixed(2)},${j.sy.toFixed(2)} cells (axes ${j.consX ? 'x' : '-'}${j.consY ? 'y' : '-'} constrained: ${j.nx} and ${j.ny} points cross the shore with a 1-cell shift), match ${j.ba.toFixed(3)} (at 0,0: ${j.ba0.toFixed(3)})` : ''} ${j.verdict}${j.why ? ' (' + j.why + ')' : ''}`); }
    row.shore = DW.verdictOf(sj.map((j) => j.verdict));
    const sJ = sj.filter((j) => j.verdict !== 'SKIP');
    row.shoreTxt = sJ.length ? `${Math.min(...sJ.map((j) => j.sx)).toFixed(2)}..${Math.max(...sJ.map((j) => j.sx)).toFixed(2)}, ${Math.min(...sJ.map((j) => j.sy)).toFixed(2)}..${Math.max(...sJ.map((j) => j.sy)).toFixed(2)} cells; match ${Math.min(...sJ.map((j) => j.ba)).toFixed(3)}` : '-';
    const stxt = `shoreline: ${sJ.length} of ${sj.length} framings judged, ${sj.filter((j) => j.verdict === 'FAIL').length} fail; drawn offset x ${row.shoreTxt}${row.shore === 'SKIP' ? ' (' + sj[0].why + ')' : ''}`;
    if (fallback) console.log(`  ${row.shore} ${stxt} (fallback, not counted)`); else say(row.shore, stxt);

    if (errs.length) { if (fallback) console.log('  page errors (fallback): ' + errs.slice(0, 3).join(' | ')); else fail('page errors: ' + errs.slice(0, 3).join(' | ')); }
    if (fallback) fallbackRows.push(row);
    else { rows.push(row); for (const k of ['bake', 'water', 'shore']) if (row[k]) tally[k][row[k]]++; }
  }
  await b.close(); server.close();
  if (inject) console.log('INJECTED FAULT DRILL: ' + process.env.TB_INJECT + ' (not the game as shipped)');
  console.log('\nsummary (map, mode: bake | water (pool / water0) | shoreline | original method, informational)');
  for (const r of rows) console.log(`  ${r.map} ${r.mode}: bake ${r.bake} | water ${r.water} (${r.pool} / ${r.views.water0 || '-'}; dry read as water ${r.lr}) | shoreline ${r.shore} (${r.shoreTxt}) | original ${r.orig}`);
  for (const r of fallbackRows) console.log(`  KNOWN LIMITATION, not counted: ${r.map} ${r.mode} with its bake failing to load (live-painted fallback): water ${r.water} (pool ${r.pool}, dry read as water ${r.lr}; water0 ${r.views.water0 || '-'}) | shoreline ${r.shore} (${r.shoreTxt}) | original ${r.orig}`);
  for (const k of ['bake', 'water', 'shore']) console.log(`  ${k === 'shore' ? 'shoreline' : k}: ${tally[k].PASS} PASS, ${tally[k].FAIL} FAIL, ${tally[k].SKIP} SKIP`);
  console.log(`  water0 views: ${tally.view.PASS} PASS, ${tally.view.FAIL} FAIL, ${tally.view.SKIP} SKIP`);
  console.log(`original drawn-water method (informational): ${origFails} map views would fail`);
  const P = ['bake', 'water', 'shore'].reduce((a, k) => a + tally[k].PASS, 0), S = ['bake', 'water', 'shore'].reduce((a, k) => a + tally[k].SKIP, 0);
  console.log(`${P} passed, ${fails} failed, ${S} skipped (${((Date.now() - T0) / 60000).toFixed(1)} min)`);
  console.log((fails ? `FAIL (${fails})` : 'PASS') + (S ? ` (${S} SKIP: not judged, not counted as passes)` : ''));
  process.exit(fails ? 1 : 0);
})();
