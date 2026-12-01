const { chromium } = require('playwright');
// Unit visibility: memory and caches over a running battle (3 v 3 on Lakes, computers on every side, the camera on the
// biggest fight, moving with it), every 30 s for 4 minutes.  node tools/look/unit-vis-memtrend.js <url> <kind> [hd]
(async () => {
  const [url, kind, hd] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
  const p = await (await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(([hd, kind]) => { try { localStorage.setItem('rh-hd', hd ? '1' : ''); localStorage.setItem('rh-unitvis', kind); } catch (_) {} }, [!!hd, kind]);
  await p.route(/fonts|supabase/, (r) => r.abort());
  await p.goto(url + '?unitvis=1'); await p.waitForTimeout(1500); await p.click('#startBtn');
  const go = () => p.waitForFunction(() => !/Loading/.test(document.querySelector('#maps [data-map-go]').textContent), null, { timeout: 240000 });
  await go(); await p.click('[data-mode="3v3"]'); await go(); await p.click('#maps [data-map="lakes"]'); await go(); await p.click('#maps [data-map-go]');
  await p.waitForFunction(() => typeof G !== 'undefined' && G && G.entities && G.entities.length && !(document.querySelector('.rl-fill') && document.querySelector('.rl-fill').offsetParent), null, { timeout: 300000, polling: 500 });
  await p.evaluate(() => { for (const t of G.teams) { t.isAI = true; t.auto = true; } for (let i = 0; i < 6 * 60 * 30; i++) __ps.update(1 / 30); G.speed = 4; LOOK.fog = false; for (const f of G.fog) f.fill(1); G.shroudDirty = true; });
  const rows = [];
  for (let s = 0; s <= 8; s++) {
    const r = await p.evaluate(async () => {
      const us = G.entities.filter((e) => e.alive && e.kind === 'unit' && e.cls !== 'air'); let bb = null;
      for (const u of us) { let n = 0; for (const w of us) if (w.team !== u.team && Math.hypot(w.x - u.x, w.y - u.y) < 200) n++; if (!bb || n > bb.n) bb = { n, x: u.x, y: u.y }; }
      if (bb) { const c = __ps.cam, [X, Y] = toView(bb.x, bb.y); c.z = 2; c.x = X - 322 / 2; c.y = Y - 195 / 2; }
      const ft = []; let last = performance.now(); const t0 = last;
      while (performance.now() - t0 < 3000) { await new Promise((q) => requestAnimationFrame(q)); const t = performance.now(); ft.push(t - last); last = t; }
      ft.sort((a, b) => a - b); if (window.gc) window.gc(); const d = GLR.diag();
      return { gameMin: +(G.t / 60).toFixed(1), units: us.length, mode: UNITVIS.mode, p50: +ft[ft.length >> 1].toFixed(0), p95: +ft[Math.floor(ft.length * 0.95)].toFixed(0), heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(0), tex: d.texOf, texMB: d.texOfMB, pages: d.atlPages, emptied: d.atlEmptied, calls: GLR.calls, ell: ellPics.size, fx: UNITVIS.fx.filter(Boolean).length };
    });
    rows.push(r); if (s < 8) await p.waitForTimeout(27000);
  }
  const lost = await p.evaluate(() => document.querySelector('canvas').getContext('webgl2').isContextLost());
  console.log(JSON.stringify({ kind, hd: !!hd, lost, errs: errs.slice(0, 3), rows }));
  await b.close();
})();
