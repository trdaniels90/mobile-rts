const { chromium } = require('playwright');
// Unit visibility comparison (art.js UNITVIS, docs/NOTES.md "Unit visibility"): one seeded battle per scene, paused, then
// the same frame drawn with each variant, at a computer's zoom and a phone's, and its cost measured.
//   node tools/look/unit-vis.js <url of the game> <out dir> <scene> [hd]
// scenes: day (Crossroads Village at noon), dusk (Twin Lakes, its own dim light), night (Crossroads Village at midnight), bare (Berlin's death strip by day), base (soldiers
// round a base, Bridge, 3 minutes), mixed (Three Crossings, 8 minutes), army (3 v 3 on Lakes, 12 minutes), snow (Snowbound).
// Writes <out>/<scene>-<hd|sd>-<desk|phone>-<variant>.png and <out>/<scene>-<hd|sd>.json (frame times, calls, quads, memory).
const SCENES = {
  day: { map: 'village', min: 8, fight: true, clock: 0.5 },
  dusk: { map: 'twinlakes', min: 8, fight: true },
  night: { map: 'village', min: 8, fight: true, clock: 0.0 },
  bare: { map: 'berlin', min: 9, fight: true, clock: 0.5 },
  base: { map: 'bridge', min: 3.5, base: true },
  mixed: { map: 'river', min: 8, fight: true },
  army: { map: 'lakes', min: 12, fight: true, mode: '3v3' },
  snow: { map: 'snowbound', min: 9, fight: true },
};
const VARIANTS = {
  A: { P: 'classic' },
  B: { P: 'classic', outline: true },
  C15: { P: { lum: 1.15, sat: 0.3, tlum: 0.1, night: 0.4, edge: 0, ell: 0 } },
  C25: { P: { lum: 1.25, sat: 0.45, tlum: 0.15, night: 0.5, edge: 0, ell: 0 } },
  C35: { P: { lum: 1.35, sat: 0.6, tlum: 0.2, night: 0.6, edge: 0, ell: 0 } },
  D: { P: 'enhanced' },
  E: { P: { lum: 1, sat: 0, tlum: 0, night: 0, edge: 0, ell: 0.85 } },
  Comp: { P: 'competitive' },
};
(async () => {
  const [url, out, scene, hd] = process.argv.slice(2), S = SCENES[scene], tag = `${scene}-${hd ? 'hd' : 'sd'}`;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.addInitScript((hd) => { let s = 7; Math.random = () => ((s = Math.imul(s, 1103515245) + 12345 >>> 0) / 4294967296); try { localStorage.setItem('rh-hd', hd ? '1' : ''); localStorage.setItem('rh-unitvis', 'classic'); } catch (_) {} }, !!hd);
  await p.route(/fonts|supabase/, (r) => r.abort());
  await p.goto(url); await p.waitForTimeout(1500);
  await p.click('#startBtn');
  const go = () => p.waitForFunction(() => !/Loading/.test(document.querySelector('#maps [data-map-go]').textContent), null, { timeout: 180000 });
  await go();
  if (S.mode) { await p.click(`[data-mode="${S.mode}"]`); await go(); }
  await p.click(`#maps [data-map="${S.map}"]`); await go();
  await p.click('#maps [data-map-go]');
  await p.waitForFunction(() => typeof G !== 'undefined' && G && G.entities && G.entities.length && !(document.querySelector('.rl-fill') && document.querySelector('.rl-fill').offsetParent), null, { timeout: 300000, polling: 500 });
  await p.waitForFunction(() => { const f = GLR.frames; return new Promise((r) => setTimeout(() => r(GLR.frames > f + 3), 500)); }, null, { timeout: 120000 });
  await p.waitForTimeout(2000);
  const focus = await p.evaluate((S) => {
    if (S.clock !== undefined) MAPS[G.mapId].clock = S.clock;
    for (const t of G.teams) { t.isAI = true; t.auto = !!S.fight; }
    for (let i = 0; i < S.min * 60 * 30; i++) __ps.update(1 / 30);
    G.paused = true; for (const f of G.fog) f.fill(1); G.shroudDirty = true; LOOK.fog = false;
    const us = G.entities.filter((e) => e.alive && e.kind === 'unit' && e.cls !== 'air');
    let bb = null;
    if (S.base) {   // soldiers near buildings: the most infantry within 5 cells of a structure
      for (const u of us) { if (u.cls !== 'inf') continue; let n = 0; for (const w of us) if (w.cls === 'inf' && Math.hypot(w.x - u.x, w.y - u.y) < 160) n++; const nb = G.entities.some((e) => e.kind === 'bld' && e.alive && Math.hypot(e.x - u.x, e.y - u.y) < 130); if (nb && (!bb || n > bb.n)) bb = { n, x: u.x, y: u.y }; }
    }
    if (!bb) for (const u of us) { let n = 0, m = 0; for (const w of us) if (Math.hypot(w.x - u.x, w.y - u.y) < 220) { n++; if (w.team !== u.team) m++; } const sc = n + m * 2; if (!bb || sc > bb.n) bb = { n: sc, x: u.x, y: u.y }; }
    return { x: bb.x, y: bb.y, units: us.length, near: bb.n };
  }, S);
  const zooms = { desk: { w: 1280, h: 720, z: 1.5 }, phone: { w: 844, h: 390, z: 2 } };
  const res = { scene, hd: !!hd, focus, errs: [], variants: {} };
  for (const [zk, Z] of Object.entries(zooms)) {
    await p.setViewportSize({ width: Z.w, height: Z.h });
    await p.evaluate(([f, z]) => { const [X, Y] = toView(f.x, f.y); __ps.cam.z = z; __ps.cam.x = X - (innerWidth - 220) / 2 / z; __ps.cam.y = Y - innerHeight / 2 / z; }, [focus, Z.z]);
    await p.waitForTimeout(zk === 'desk' ? 9000 : 3000);   // (sprites and normal maps settle)
    for (const [vk, V] of Object.entries(VARIANTS)) {
      await p.evaluate((V) => { UNITVIS.P = Object.assign({}, typeof V.P === 'string' ? UNITVIS.PRESETS[V.P] : V.P); OUTLINE.on = !!V.outline; OUTLINE.mode = 'team'; }, V);
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
      const cw = Math.min(Z.w - 230, 1000), ch = Math.min(Z.h - 40, 560);
      await p.screenshot({ path: `${out}/${tag}-${zk}-${vk}.png`, clip: { x: Math.max(0, (Z.w - 220 - cw) / 2), y: Math.max(36, (Z.h - ch) / 2), width: cw, height: ch } });
      if (zk === 'desk') {   // cost: 3 s of frames, the WebGL counters and memory
        const m = await p.evaluate(async () => {
          const ft = []; let last = performance.now(); const a = last; let calls = 0, quads = 0, n = 0, rec = 0;
          while (performance.now() - a < 3000) { await new Promise((r) => requestAnimationFrame(r)); const t = performance.now(); ft.push(t - last); last = t; calls += GLR.calls; quads += GLR.quads; rec += GLR.ms ? GLR.ms.rec : 0; n++; }
          ft.sort((x, y) => x - y);
          const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576 * 10) / 10 : null;
          const tx = GLR.diag ? GLR.diag() : null;
          return { frames: n, msMedian: +ft[ft.length >> 1].toFixed(2), msP95: +ft[Math.floor(ft.length * 0.95)].toFixed(2), recMs: +(rec / n).toFixed(2), calls: Math.round(calls / n), quads: Math.round(quads / n), heapMB: mem, tex: tx, outlineCanvases: OUTLINE.made || 0, ellPics: ellPics.size };
        });
        res.variants[vk] = m;
      }
    }
  }
  res.errs = errs.slice(0, 5);
  require('fs').writeFileSync(`${out}/${tag}.json`, JSON.stringify(res, null, 1));
  console.log(tag, JSON.stringify(focus), errs.slice(0, 3));
  await b.close();
})();
