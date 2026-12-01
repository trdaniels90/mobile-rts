const { chromium } = require('playwright');
// Unit visibility, final validation (2026-12-01; docs/NOTES.md "Unit visibility"). One paused 3 v 3 (Lakes, 10 minutes, the
// other teams' squads set beside the focus group: all six colours), phone screen 844 x 390 at 2x and the game's zoom.
//   node tools/look/unit-vis-validate.js <url of the game> <out dir> [hd] [gl=off]
// Writes <out>/val-<sd|hd>-<gl|2d>.json and screenshots: each approved kind; taps on soldiers' drawn heads; fog and a
// submerged submarine; an APC boarding and unloading; a camera sweep with zoom per kind; 300 switches between kinds.
(async () => {
  const [url, out, ...flags] = process.argv.slice(2), hd = flags.includes('hd'), off = flags.includes('gl=off'), tag = `${hd ? 'hd' : 'sd'}-${off ? '2d' : 'gl'}`;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--expose-gc', '--enable-precise-memory-info'] });
  const p = await (await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/ERR_FAILED|fonts/.test(m.text()) && errs.push(m.text()));
  await p.addInitScript((hd) => { let s = 11; Math.random = () => ((s = Math.imul(s, 1103515245) + 12345 >>> 0) / 4294967296); try { localStorage.setItem('rh-hd', hd ? '1' : ''); localStorage.removeItem('rh-unitvis'); } catch (_) {} }, hd);
  await p.route(/fonts|supabase/, (r) => r.abort());
  await p.goto(url + '?unitvis=1' + (off ? '&gl=off' : '')); await p.waitForTimeout(1500);
  const R = { tag, errs };
  R.defaultMode = await p.evaluate(() => UNITVIS.mode);
  await p.click('#startBtn');
  const go = () => p.waitForFunction(() => !/Loading/.test(document.querySelector('#maps [data-map-go]').textContent), null, { timeout: 240000 });
  await go(); await p.click('[data-mode="3v3"]'); await go(); await p.click('#maps [data-map="lakes"]'); await go(); await p.click('#maps [data-map-go]');
  await p.waitForFunction(() => typeof G !== 'undefined' && G && G.entities && G.entities.length && !(document.querySelector('.rl-fill') && document.querySelector('.rl-fill').offsetParent), null, { timeout: 300000, polling: 500 });
  await p.waitForTimeout(2500);
  const frames = (n) => p.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const mode = (m) => p.evaluate((m) => UNITVIS.set(m), m);
  // the battle, paused, staged, centred
  R.focus = await p.evaluate(() => {
    for (const t of G.teams) { t.isAI = true; t.auto = true; }
    for (let i = 0; i < 10 * 60 * 30; i++) __ps.update(1 / 30);
    G.paused = true; LOOK.fog = false;
    const us = G.entities.filter((e) => e.alive && e.kind === 'unit' && e.cls !== 'air'), mine = us.filter((u) => u.team === G.me && u.cls === 'inf');
    let bb = null;
    for (const u of mine) { let n = 0; for (const w of mine) if (Math.hypot(w.x - u.x, w.y - u.y) < 160) n++; if (!bb || n > bb.n) bb = { n, x: u.x, y: u.y }; }
    const near = (x, y) => { for (let r = 0; r < 60; r += 4) for (let a = 0; a < 6.28; a += 0.5) { const X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; if (passableAt(X, Y)) return [X, Y]; } return null; };
    const others = G.teams.map((t, i) => i).filter((i) => i !== G.me);
    others.forEach((ti, k) => {
      const ang = k / others.length * Math.PI * 2 + 0.4, cx = bb.x + Math.cos(ang) * 125, cy = bb.y + Math.sin(ang) * 95;
      const own = us.filter((u) => u.team === ti), inf = own.filter((u) => u.cls === 'inf').slice(0, 10), veh = own.filter((u) => u.cls !== 'inf').slice(0, 2);
      inf.concat(veh).forEach((u, j) => { const P = j < inf.length ? near(cx + ((j % 4) - 1.5) * 12, cy + (Math.floor(j / 4) - 1) * 10) : near(cx + (j - inf.length - 0.5) * 34, cy + 30); if (P) { u.x = P[0]; u.y = P[1]; u.face = u.tface = Math.atan2(bb.y - u.y, bb.x - u.x); u.moving = false; u.path = null; } });
    });
    for (const f of G.fog) f.fill(1); G.shroudDirty = true;
    const z = Math.max(1, Math.min(2.5, Math.round((innerWidth / (CELL * 18)) * 4) / 4)); __ps.cam.z = z;
    const [X, Y] = toView(bb.x, bb.y); __ps.cam.x = X - (innerWidth - 200) / 2 / z; __ps.cam.y = Y - innerHeight / 2 / z;
    return { x: bb.x, y: bb.y, z, teams: G.teams.length, units: us.length };
  });
  await p.waitForTimeout(8000);
  // 1. each kind: picture, what it says in Options, whether it is in force
  R.kinds = {};
  for (const m of ['classic', 'enhanced', 'competitive']) {
    await mode(m); await frames(4);
    await p.screenshot({ path: `${out}/val-${tag}-${m}.png` });
    R.kinds[m] = await p.evaluate(() => { __ps.syncMenu(); const bt = document.getElementById('unitVisBtn'), st = document.getElementById('unitVisStatus'); return { supported: UNITVIS.supported(), infK: UNITVIS.infK(), drawn: GLR.ufxTeams ? GLR.ufxTeams.reduce((a, b) => a + b, 0) : null, option: bt.hidden ? 'hidden' : bt.textContent, status: st.textContent }; }).catch((e) => ({ err: e.message }));
  }
  // 2. taps: soldiers of this side standing alone (no unit within 26 px), tapped where they are drawn: the head (the
  // picture's top solid row, read from the sprite), the middle of the body and the feet. Each tap must select that soldier.
  R.taps = {};
  for (const [m, unscaled] of [['classic'], ['enhanced'], ['enhanced', true]]) {
    await mode(m); await frames(2);
    R.taps[m + (unscaled ? ' (control: tap area left at Classic size)' : '')] = await p.evaluate((unscaled) => {
      const k = UNITVIS.infK(), keep = UNITVIS.infK; if (unscaled) UNITVIS.infK = () => 1; cam = __ps.cam, res = { head: 0, body: 0, feet: 0, n: 0, misses: [] };
      const all = G.entities.filter((e) => e.alive && e.kind === 'unit');
      const mine = all.filter((e) => e.cls === 'inf' && e.team === G.me && !all.some((o) => o !== e && Math.hypot(o.x - e.x, o.y - e.y) < 26));
      const spot = (u) => { const [vx, vy] = toView(...liftPt(u.x, u.y, standLift(u.x, u.y))); return [(vx - cam.x) * cam.z, (vy - cam.y) * cam.z]; };
      const topRow = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; for (let y = 0; y < c.height; y++) for (let i = 0; i < c.width; i++) if (d[(y * c.width + i) * 4 + 3] > 128) return y; return 0; };
      for (const u of mine) {
        const [fx, fy] = spot(u); if (fx < 30 || fy < 60 || fx > innerWidth - 240 || fy > innerHeight - 10) continue;
        const s = infSprite(u, palFor(u.faction), u.moving ? 0 : 0), K = s.img._k || 1;
        const head = (s.oy + (topRow(s.img) + 1) / K) * k;   // (view px from the feet: negative, up)
        const tapAt = (dy) => { G.selection.length = 0; __ps.tap(fx, fy + dy * cam.z); return G.selection.includes(u); };
        const h = tapAt(head), bd = tapAt(head / 2), f = tapAt(-0.5);
        res.head += h; res.body += bd; res.feet += f; res.n++;
        if (!h && res.misses.length < 5) res.misses.push({ type: u.type, headPx: +(head * cam.z).toFixed(1) });
        if (res.n >= 30) break;
      }
      G.selection.length = 0; UNITVIS.infK = keep; return res;
    }, !!unscaled);
  }
  // 3. fog and cloaking: units' own pictures drawn per team, with the map seen, then all fog; and one enemy soldier made a
  // submerged submarine for a moment (camoHidden): it must not be drawn
  await mode('competitive'); await frames(3);
  R.fog = await p.evaluate(async () => {
    const tick = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const seen = GLR.ufxTeams ? GLR.ufxTeams.slice() : null;
    const enemy = G.entities.find((e) => e.alive && e.kind === 'unit' && e.cls === 'inf' && !alliedSides(e.team, G.me));
    const d0 = enemy.def; enemy.def = Object.assign({}, d0, { sub: true }); enemy.exposed = false; await tick();
    const cloaked = GLR.ufxTeams ? GLR.ufxTeams.slice() : null; enemy.def = d0; await tick();
    const back = GLR.ufxTeams ? GLR.ufxTeams.slice() : null;
    G.fog[G.me].fill(0); G.shroudDirty = true; await tick(); await tick();
    const fogged = GLR.ufxTeams ? GLR.ufxTeams.slice() : null;
    for (const f of G.fog) f.fill(1); G.shroudDirty = true; await tick();
    return { seen, cloaked, back, fogged, enemyTeam: enemy.team, me: G.me, allies: G.teams.map((t, i) => alliedSides(i, G.me)) };
  });
  // 4. an APC: soldiers board it, then it unloads them (pictures part way through each)
  R.apc = await p.evaluate(() => {
    const team = G.teams[G.me], fac = G.entities.find((e) => e.alive && e.kind === 'bld' && e.team === G.me && e.type === 'factory');
    if (!fac) return { skipped: 'no factory' };
    const apc = spawnUnit(team, 'apc', fac); if (!apc) return { skipped: 'no apc' };
    const inf = G.entities.filter((e) => e.alive && e.kind === 'unit' && e.cls === 'inf' && e.team === G.me && ['rifle', 'rocket', 'grenadier'].includes(e.type)).sort((a, c) => Math.hypot(a.x - apc.x, a.y - apc.y) - Math.hypot(c.x - apc.x, c.y - apc.y)).slice(0, 5);
    for (const u of inf) { u.x = apc.x + 40 + Math.random() * 20; u.y = apc.y + 30 + Math.random() * 20; }
    commandBoard(inf, apc); G.paused = false;
    window.__apc = apc; window.__inf = inf;
    const [X, Y] = toView(apc.x, apc.y); __ps.cam.x = X - (innerWidth - 200) / 2 / __ps.cam.z; __ps.cam.y = Y - innerHeight / 2 / __ps.cam.z;
    return { boarding: inf.length };
  });
  if (!R.apc.skipped) {
    await mode('enhanced');
    for (let i = 0; i < 40 && await p.evaluate(() => (__apc.cargo || []).length < __inf.length); i++) { await p.evaluate(() => { for (let j = 0; j < 15; j++) __ps.update(1 / 30); }); if (i === 2) { await frames(3); await p.screenshot({ path: `${out}/val-${tag}-boarding.png` }); } }
    R.apc.aboard = await p.evaluate(() => (__apc.cargo || []).length);
    await p.evaluate(() => { commandUnload([__apc]); for (let j = 0; j < 40; j++) __ps.update(1 / 30); });
    await frames(3); await p.screenshot({ path: `${out}/val-${tag}-unloading.png` });
    R.apc.afterUnload = await p.evaluate(() => ({ cargo: (__apc.cargo || []).length, outside: G.entities.filter((e) => e.alive && e.kind === 'unit' && e.cls === 'inf' && e.team === G.me && Math.hypot(e.x - __apc.x, e.y - __apc.y) < 80).length }));
    await p.evaluate(() => { G.paused = true; });
  }
  // 5. camera: a sweep with zoom changes, per kind: frame times, atlas pages and evictions, textures
  const mem = () => p.evaluate(() => { if (window.gc) window.gc(); const d = GLR.diag ? GLR.diag() : {}; return { heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, tex: d.texOf, texMB: d.texOfMB, pages: d.atlPages, emptied: d.atlEmptied, bitsAtlases: d.atlases, ellPics: ellPics.size, fxObjs: UNITVIS.fx.filter(Boolean).length }; });
  R.sweep = {};
  for (const m of ['classic', 'enhanced', 'competitive']) {
    await mode(m);
    R.sweep[m] = await p.evaluate(async (f) => {
      const ft = []; let last = performance.now(); const t0 = last, c = __ps.cam;
      while (performance.now() - t0 < 6000) {
        const k = (performance.now() - t0) / 6000, z = [2, 1.5, 1, 1.5, 2.5][Math.min(4, Math.floor(k * 5))];
        c.z = z; const [X, Y] = toView(f.x + Math.sin(k * 6.28) * 600, f.y + Math.cos(k * 6.28) * 400); c.x = X - (innerWidth - 200) / 2 / z; c.y = Y - innerHeight / 2 / z;
        await new Promise((r) => requestAnimationFrame(r)); const t = performance.now(); ft.push(t - last); last = t;
      }
      ft.sort((a, b) => a - b); const q = (x) => +ft[Math.min(ft.length - 1, Math.floor(ft.length * x))].toFixed(1);
      return { frames: ft.length, mean: +(ft.reduce((s, x) => s + x, 0) / ft.length).toFixed(1), p95: q(0.95), p99: q(0.99), max: +ft[ft.length - 1].toFixed(0), calls: GLR.calls, emptied: GLR.diag ? GLR.diag().atlEmptied : null };
    }, R.focus);
  }
  // 6. switching: 300 switches (two frames each), memory and caches before and after
  R.switching = { before: await mem() };
  await p.evaluate(async () => { const ms = ['classic', 'enhanced', 'competitive']; for (let i = 0; i < 300; i++) { UNITVIS.set(ms[i % 3]); if (i % 50 === 0) UNITVIS.P.ell = 0.7; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); } UNITVIS.set('classic'); });
  await frames(10);
  R.switching.after = await mem();
  R.lost = await p.evaluate(() => { const c = document.querySelector('canvas'); try { const g = c.getContext('webgl2'); return g ? g.isContextLost() : 'no webgl2 on this canvas'; } catch (e) { return 'n/a'; } });
  require('fs').writeFileSync(`${out}/val-${tag}.json`, JSON.stringify(R, null, 1));
  console.log(tag, JSON.stringify({ kinds: R.kinds, taps: R.taps, apc: R.apc, errs: errs.slice(0, 3) }));
  await b.close();
})();
