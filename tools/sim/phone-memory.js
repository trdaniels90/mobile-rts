// Phone memory over a long battle (2026-12-16; a tester's iPhone 17 Pro Max died several times late in a 3 v 3 on Berlin
// with all three factions, continuing the save each time). Emulated iPhone (portrait 440 x 894, DPR 3, touch, iPhone UA,
// so not GROUND_ROOMY and the replay records at the phone's rate), the same six sides (Allies, Soviets, Rebels v Soviets,
// Soviets, Allies; Normal), every side a computer. The battle runs in 10 s steps; after each the view goes to the biggest
// fight (every third step a random spot) and a few frames are drawn, so pictures and textures build up as in play. The
// battle is recorded for its replay as in a real skirmish. Every `every` game minutes: JS heap, live canvases (count and
// MB), WebGL textures (GLR.diag), the replay's text so far, CPU a game minute. At `saveAt` minutes the battle is saved and
// continued (save size and time, load time, the ground's load), as the tester did.
// Serve the repo first (python3 -m http.server 8765 --bind 127.0.0.1, from the repo), then:
// node tools/sim/phone-memory.js <url> [minutes=45] [saveAt=39] [every=3] [map=berlin] [seed=777]
// Software WebGL in a desktop Chromium: the sizes are what the game holds, not what an iPhone's Safari charges for them.
const { chromium } = require('playwright');
(async () => {
  const [url, mins = '45', saveAt = '39', every = '3', map = 'berlin', seed = '777'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
  const pc = !!process.env.PC;   // PC=1: a computer instead (1920 x 1080, DPR 1, mouse, deviceMemory kept, so GROUND_ROOMY); add ?hd=1 to the url for HD
  const ctx = await b.newContext(pc ? { viewport: { width: 1920, height: 1080 } } : { viewport: { width: 440, height: 894 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript((pc) => {
    if (!pc) try { Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => undefined }); } catch (_) {}   // (Safari has none: else headless Chromium's 8 GB makes it a computer, GROUND_ROOMY)
    const live = []; window.__cv = live;
    const ce = Document.prototype.createElement;
    Document.prototype.createElement = function (t, o) { const e = ce.call(this, t, o); if (String(t).toLowerCase() === 'canvas') live.push(new WeakRef(e)); return e; };
    if (typeof OffscreenCanvas === 'function') { const O = OffscreenCanvas; window.OffscreenCanvas = function (w, h) { const c = new O(w, h); live.push(new WeakRef(c)); return c; }; window.OffscreenCanvas.prototype = O.prototype; }
  }, pc);
  await p.route(/fonts|supabase\.co|fly\.dev/, (r) => r.abort());
  await p.goto(url);
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  await p.evaluate(([map, seed]) => {
    __ps.mapId = map;
    __ps.startGame(+seed, [{ faction: 'allies', ally: 0, ai: false }, { faction: 'soviets', ally: 0, ai: true, diff: 'normal' }, { faction: 'rebels', ally: 0, ai: true, diff: 'normal' },
      { faction: 'soviets', ally: 1, ai: true, diff: 'normal' }, { faction: 'soviets', ally: 1, ai: true, diff: 'normal' }, { faction: 'allies', ally: 1, ai: true, diff: 'normal' }]);
    document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove();
  }, [map, seed]);
  await p.waitForTimeout(3000);
  await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden; }, null, { timeout: 300000, polling: 500 });
  const aiAll = () => p.evaluate(() => { for (const t of G.teams) { t.isAI = true; t.auto = true; if (!t.diffKey) t.diffKey = 'normal'; } G.paused = false; Replay.recording || Replay.start('skirmish'); });
  await aiAll();
  if (process.env.PICS) await p.evaluate(() => { window.__pics = 1; });
  // BUILDT=1: time every model build (first builds and rebuilds of models the cap dropped) and count the slow ones
  if (process.env.BUILDT) await p.evaluate(() => {
    const B = window.__bt = { builds: 0, rebuilds: 0, over16: 0, rebOver16: 0, max: 0, rebMs: 0 };
    const o = model; model = function (key, build) {
      const had = modelCache.get(key); if (had && !had.stub) return o(key, build);
      const t = performance.now(), m = o(key, build), d = performance.now() - t;
      if (had) { B.rebuilds++; B.rebMs += d; if (d > 16.7) B.rebOver16++; } else B.builds++;
      if (d > 16.7) B.over16++; if (d > B.max) B.max = +d.toFixed(1);
      return m;
    };
  });
  const measure = () => p.evaluate(async () => {
    if (window.gc) { window.gc(); await new Promise((r) => setTimeout(r, 50)); window.gc(); }
    let n = 0, px = 0; for (const r of __cv) { const c = r.deref(); if (c && c.width * c.height > 0) { n++; px += c.width * c.height; } }
    const d = typeof GLR === 'object' && GLR.diag ? GLR.diag() : {}, rc = Replay.rec;
    // (PICS=1: what the sprite pictures, spriteCache2, hold: pictures, their normal maps and cast shadows, by kind of key)
    let pics; if (window.__pics) { const sz = (c) => (c && c.width ? c.width * c.height * 4 : 0), byK = new Map(); let img = 0, nrm = 0, sh = 0, bmp = 0;
      for (const [k, v] of spriteCache2) { if (!v || !v.img) continue; const isB = typeof ImageBitmap !== 'undefined' && v.img instanceof ImageBitmap;
        const a = isB ? 0 : sz(v.img), b = sz(v.img._nrm), c = sz(v.sh); if (isB) bmp++; img += a; nrm += b; sh += c;
        const cl = String(k).replace(/\|.*/, '').replace(/^(S|P)hv:house.*/, '$1house').replace(/\d+/g, '#').slice(0, 24); const o = byK.get(cl) || [0, 0]; o[0]++; o[1] += a + b + c; byK.set(cl, o); }
      const M = (x) => Math.round(x / 1048576);
      const dims = new Map(); for (const r of __cv) { const c = r.deref(); if (c && c.width * c.height > 0) { const k = c.width + 'x' + c.height; const o = dims.get(k) || [0, 0]; o[0]++; o[1] += c.width * c.height * 4; dims.set(k, o); } }
      window.__dims = [...dims].sort((x, y) => y[1][1] - x[1][1]).slice(0, 8).map(([k, o]) => k + ' ' + o[0] + ' ' + M(o[1]));
      pics = { dims: window.__dims, n: spriteCache2.size, bitmaps: bmp, imgMB: M(img), nrmMB: M(nrm), shMB: M(sh), top: [...byK].sort((x, y) => y[1][1] - x[1][1]).slice(0, 8).map(([c, o]) => c + ' ' + o[0] + ' ' + M(o[1])) }; }
    return { min: +(G.t / 60).toFixed(1), ents: G.entities.length, alive: G.entities.filter((e) => e.alive).length, marks: G.marks ? G.marks.length : null,
      heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576), canvases: n, canvasMB: Math.round(px * 4 / 1048576),
      tex: d.texOf, texMB: d.texOfMB, atlPages: d.atlPages, atlEmptied: d.atlEmptied, groundTex: d.groundTex,
      gl: typeof GLR === 'object' ? !!GLR.on : null, res: typeof GLR === 'object' && GLR.resStats ? GLR.resStats() : null, replayMB: rc ? +(rc.bytes / 1048576).toFixed(1) : null, chunks: rc ? rc.k + 1 : null, dpr: __ps.dpr, roomy: GROUND_ROOMY, pics, bt: window.__bt ? { ...window.__bt, rebMs: Math.round(window.__bt.rebMs) } : undefined, modelMB: typeof modelStats === "object" ? +(modelStats.bytes / 1048576).toFixed(0) : undefined };
  });
  const rows = []; let cpu0 = Date.now(), lastMin = 0;
  const log = (o) => { rows.push(o); console.log(JSON.stringify(o)); };
  // HEAPAT=12,30 HEAPDIR=<dir>: heap snapshots at those game minutes (the first measurement at or past each), to compare.
  const heapAt = (process.env.HEAPAT || '').split(',').filter(Boolean).map(Number);
  async function heapSnap(file) {
    const cdp = await ctx.newCDPSession(p), fs = require('fs'), fd = fs.openSync(file, 'w');
    cdp.on('HeapProfiler.addHeapSnapshotChunk', (e) => fs.writeSync(fd, e.chunk));
    await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
    fs.closeSync(fd); await cdp.detach();
  }
  log({ ...(await measure()), cpuS: 0 });
  let step = 0, saved = false;
  while (true) {
    const t = await p.evaluate(() => G.t);
    if (t >= +mins * 60 || (await p.evaluate(() => !!G.over))) break;
    if (!saved && t >= +saveAt * 60) {
      saved = true;
      log({ ...(await measure()), note: 'before save' });
      const sv = await p.evaluate(async () => { const t0 = performance.now(); await SaveGame.save({ faction: 'allies', diffKey: 'normal', cam: { x: __ps.cam.x, y: __ps.cam.y, z: __ps.cam.z, view: VIEW.rot }, match: null }); const ms = Math.round(performance.now() - t0);
        const st = JSON.stringify(SaveGame.freeze(G)); return { saveMs: ms, saveMB: +(st.length / 1048576).toFixed(1) }; });
      const ld = await p.evaluate(async () => { const t0 = performance.now(); const ok = await __ps.continueMission('auto'); return { ok, loadMs: Math.round(performance.now() - t0) }; });
      const g0 = Date.now();
      await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden; }, null, { timeout: 600000, polling: 250 });
      await aiAll();
      for (let i = 0; i < 20; i++) await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
      log({ ...(await measure()), note: 'after continue', ...sv, ...ld, deployS: Math.round((Date.now() - g0) / 1000) });
    }
    await p.evaluate(() => { clockFix = 0; for (let i = 0; i < 300; i++) { __ps.update(1 / 30); if (G.over) break; Replay.tick(); } });
    step++;
    await p.evaluate((rnd) => {
      const cam = __ps.cam, c = document.getElementById('game'), Wc = c.clientWidth, Hc = c.clientHeight; let x, y;
      if (rnd) { x = Math.random() * WORLD; y = Math.random() * WORLD; }
      else {
        const us = G.entities.filter((e) => e.alive && e.kind === 'unit'); let bn = -1;
        for (let i = 0; i < us.length; i += 3) { const u = us[i]; let n = 0; for (const v of us) if (v.team !== u.team && Math.abs(v.x - u.x) < 200 && Math.abs(v.y - u.y) < 200) n++; if (n > bn) { bn = n; x = u.x; y = u.y; } }
        if (x === undefined) { x = WORLD / 2; y = WORLD / 2; }
      }
      const [X, Y] = toView(x, y); cam.x = X - Wc / cam.z / 2; cam.y = Y - Hc / cam.z / 2;
    }, step % 3 === 0);
    for (let i = 0; i < 6; i++) await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
    const m = await p.evaluate(() => Math.floor(G.t / 60));
    if (m >= lastMin + +every) {
      lastMin = m - (m % +every); log({ ...(await measure()), cpuS: Math.round((Date.now() - cpu0) / 1000) });
      while (heapAt.length && m >= heapAt[0]) { const f = require('path').join(process.env.HEAPDIR || '.', 'h' + heapAt.shift() + '.heapsnapshot'); await heapSnap(f); console.log('heap snapshot', f); }
    }
  }
  log({ ...(await measure()), note: 'end', errors: errs.length, firstErrors: errs.slice(0, 3) });
  // MODELS=1: the voxel model cache (models.js modelCache) by key pattern: count and MB.
  if (process.env.MODELS) console.log(await p.evaluate(() => {
    const g = new Map(); let tot = 0, n = 0;
    for (const [k, m] of modelCache) { const sz = m && m.col ? m.col.byteLength + m.mat.byteLength + (m.surf ? (m.surf.xs || []).length * 60 : 0) : 0; tot += sz; n++;
      const pat = String(k).replace(/-?\d+(\.\d+)?/g, '#').slice(0, 50); const a = g.get(pat) || [0, 0, String(k).slice(0, 60)]; a[0] += sz; a[1]++; g.set(pat, a); }
    return JSON.stringify(typeof modelStats === 'object' ? modelStats : null) + ' pieces ' + JSON.stringify(typeof pieceStats === 'object' ? pieceStats : null) + ' sets ' + (typeof pieceSets === 'object' ? pieceSets.size : null) + ' modelCache ' + n + ' entries, ' + (tot / 1048576).toFixed(0) + ' MB\n' + [...g].sort((x, y) => y[1][0] - x[1][0]).slice(0, 15).map(([p, [sz, c, ex]]) => (sz / 1048576).toFixed(1) + ' MB ' + c + ' ' + p + '   e.g. ' + ex).join('\n');
  }));
  // HEAP=1: what the heap holds at the end, by constructor (self size), from a heap snapshot.
  if (process.env.HEAP) {
    const cdp = await ctx.newCDPSession(p); let buf = [];
    cdp.on('HeapProfiler.addHeapSnapshotChunk', (e) => buf.push(e.chunk));
    await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
    if (process.env.HEAPFILE) require('fs').writeFileSync(process.env.HEAPFILE, buf.join(''));
    const snap = JSON.parse(buf.join('')); buf = null;
    const f = snap.snapshot.meta.node_fields, nf = f.length, T = snap.snapshot.meta.node_types[0], N = snap.nodes, S = snap.strings;
    const it = f.indexOf('type'), iname = f.indexOf('name'), isz = f.indexOf('self_size'), agg = new Map();
    for (let i = 0; i < N.length; i += nf) { const k = T[N[i + it]] + ' ' + String(S[N[i + iname]]).slice(0, 60); const a = agg.get(k) || [0, 0]; a[0] += N[i + isz]; a[1]++; agg.set(k, a); }
    const top = [...agg].sort((x, y) => y[1][0] - x[1][0]).slice(0, +process.env.HEAP > 1 ? +process.env.HEAP : 30);
    for (const [k, [sz, n]] of top) console.log((sz / 1048576).toFixed(1).padStart(8), 'MB', String(n).padStart(9), k);
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
