const { chromium } = require('playwright');
// Unit visibility, round 2 (2026-12-01; docs/NOTES.md "Unit visibility"): full-resolution captures at the game's own zoom on
// a phone screen (844 x 390 CSS px at 2x, as an iPhone's frame) and a computer's (1280 x 720 at 2x), one paused frame per
// scene with every variant of a set, frame-time percentiles per variant, and the atlas probe.
//   node tools/look/unit-vis2.js <url of the game> <out dir> <scene> <set: F | TC | probe | perf> [hd]
const SCENES = {
  army: { map: 'lakes', min: 10, mode: '3v3' },        // big mixed armies, six team colours, by day
  night: { map: 'marsh', min: 9, mode: '2v2' },        // Heron Fen, the night map: four colours
  snow: { map: 'snowbound', min: 10, mode: '3v3' },    // bright ground, six colours
  base: { map: 'bridge', min: 4, base: true },         // soldiers among buildings and trees
};
const EN = 'enhanced';
const SETS = {
  F: {
    A: { P: 'classic' },
    F1: { P: EN },
    F2: { P: EN, inf: 1.1 },
    F3: { P: EN, inf: 1.15 },
    F4: { P: EN, inf: 1.2 },
    F5: { P: { lum: 1.25, sat: 0.45, tlum: 0.15, night: 0.5, edge: 0, ell: 0 }, inf: 1.15 },
    F6: { P: EN, inf: 1.15, ell: 0.7 },
  },
  TC: {   // team colour strength on Enhanced (D): as now, stronger, strongest
    TC0: { P: EN },
    TC1: { P: EN, sat: 0.75, tlum: 0.25 },
    TC2: { P: EN, sat: 1.05, tlum: 0.35 },
  },
};
SETS.perf = Object.assign({}, SETS.F, { Comp: { P: 'competitive' }, CompF3: { P: 'competitive', inf: 1.15 } });
const setVar = (p, V) => p.evaluate((V) => {
  const base = typeof V.P === 'string' ? UNITVIS.PRESETS[V.P] : V.P;
  UNITVIS.P = Object.assign({}, base, { inf: V.inf || 1 }, V.sat !== undefined ? { sat: V.sat, tlum: V.tlum } : {}, V.ell ? { ell: V.ell } : {});
}, V);
const frames = (p, n) => p.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
(async () => {
  const [url, out, scene, set, hd] = process.argv.slice(2), S = SCENES[scene], tag = `${scene}-${hd ? 'hd' : 'sd'}`;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript((hd) => { let s = 11; Math.random = () => ((s = Math.imul(s, 1103515245) + 12345 >>> 0) / 4294967296); try { localStorage.setItem('rh-hd', hd ? '1' : ''); } catch (_) {} }, !!hd);
  await p.route(/fonts|supabase/, (r) => r.abort());
  await p.goto(url + (set === 'probe' ? '?unitvis=1&gl=ringprobe&look=off' + (process.env.PROBED ? '&probed=' + process.env.PROBED : '') : '?unitvis=1')); await p.waitForTimeout(1500);
  await p.click('#startBtn');
  const go = () => p.waitForFunction(() => !/Loading/.test(document.querySelector('#maps [data-map-go]').textContent), null, { timeout: 240000 });
  await go();
  if (S.mode) { await p.click(`[data-mode="${S.mode}"]`); await go(); }
  await p.click(`#maps [data-map="${S.map}"]`); await go();
  await p.click('#maps [data-map-go]');
  await p.waitForFunction(() => typeof G !== 'undefined' && G && G.entities && G.entities.length && !(document.querySelector('.rl-fill') && document.querySelector('.rl-fill').offsetParent), null, { timeout: 300000, polling: 500 });
  await p.waitForTimeout(2500);
  const focus = await p.evaluate((S) => {
    for (const t of G.teams) { t.isAI = true; t.auto = true; }
    for (let i = 0; i < S.min * 60 * 30; i++) __ps.update(1 / 30);
    G.paused = true; for (const f of G.fog) f.fill(1); G.shroudDirty = true; LOOK.fog = false;
    const us = G.entities.filter((e) => e.alive && e.kind === 'unit' && e.cls !== 'air');
    let bb = null;
    for (const u of us) {   // the most soldiers near, with other teams' units and vehicles among them (and buildings for 'base')
      if (u.cls !== 'inf') continue;
      let inf = 0, foe = 0, veh = 0; const teams = new Set();
      for (const w of us) if (Math.hypot(w.x - u.x, w.y - u.y) < 200) { if (w.cls === 'inf') inf++; else veh++; if (w.team !== u.team) foe++; teams.add(w.team); }
      const nb = S.base ? G.entities.some((e) => e.kind === 'bld' && e.alive && Math.hypot(e.x - u.x, e.y - u.y) < 140) : true;
      const sc = inf + Math.min(foe, 10) * 2 + Math.min(veh, 6) * 2 + teams.size * 3;
      if (nb && (!bb || sc > bb.sc)) bb = { sc, x: u.x, y: u.y, inf, foe, veh, teams: teams.size };
    }
    if (S.stage !== false && bb) {   // opposing armies: each other team's soldiers (10) and tanks (2) set down facing the group,
      // on open ground round it (passableAt), so every team colour is in one view. Drawing only: the battle stays paused.
      const me = us.find((u) => u.cls === 'inf' && u.x === bb.x && u.y === bb.y), others = G.teams.map((t, i) => i).filter((i) => !me || i !== me.team);
      const near = (x, y) => { for (let r = 0; r < 60; r += 4) for (let a = 0; a < 6.28; a += 0.5) { const X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; if (passableAt(X, Y)) return [X, Y]; } return null; };
      others.forEach((ti, k) => {
        const ang = k / others.length * Math.PI * 2 + 0.4, cx = bb.x + Math.cos(ang) * 125, cy = bb.y + Math.sin(ang) * 95;
        const own = us.filter((u) => u.team === ti), inf = own.filter((u) => u.cls === 'inf').slice(0, 10), veh = own.filter((u) => u.cls !== 'inf').slice(0, 2);
        inf.concat(veh).forEach((u, j) => {
          const P = j < inf.length ? near(cx + ((j % 4) - 1.5) * 12, cy + (Math.floor(j / 4) - 1) * 10) : near(cx + (j - inf.length - 0.5) * 34, cy + 30);
          if (!P) return;
          u.x = P[0]; u.y = P[1]; u.face = u.tface = Math.atan2(bb.y - u.y, bb.x - u.x); u.moving = false; u.path = null;
        });
      });
      bb.staged = others.length;
    }
    return bb;
  }, S);
  const res = { scene, hd: !!hd, focus, zoom: {}, perf: {} };
  const view = async (w, h) => {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(800);
    // the game's own zoom for this screen (ui.js: as a new battle sets it), centred on the fight
    return p.evaluate((f) => { const W = __ps.cam.vw || innerWidth; const z = Math.max(1, Math.min(2.5, Math.round((innerWidth / (CELL * 18)) * 4) / 4)); __ps.cam.z = z; const [X, Y] = toView(f.x, f.y); __ps.cam.x = X - (innerWidth - 200) / 2 / z; __ps.cam.y = Y - innerHeight / 2 / z; return z; }, focus);
  };
  if (set === 'probe') {   // the outline and sharp sampling never read past the clear ring, at any zoom or sub-pixel offset:
    // units are drawn black and unlit (?look=off), red where a texel read was the magenta stand-in; red pixels with the
    // stand-in on, less those with it off (red lights, the UI), are reads past the ring
    const fs = require('fs'); const rows = [];
    await view(844, 390); await p.waitForTimeout(8000);
    const V = [['D', { P: EN }], ['Comp', { P: 'competitive' }], ['F3', { P: EN, inf: 1.15 }], ['CompF4', { P: 'competitive', inf: 1.2 }]];
    for (const z of (process.env.ZS || '1,1.25,1.5,1.75,2,2.5,3.3').split(',').map(Number)) for (const off of [0, 0.37]) for (const [vk, v] of V) {
      await setVar(p, v);
      await p.evaluate(([z, off, f]) => { __ps.cam.z = z; const [X, Y] = toView(f.x, f.y); __ps.cam.x = X - (innerWidth - 200) / 2 / z + off; __ps.cam.y = Y - innerHeight / 2 / z + off; }, [z, off, focus]);
      const shots = [];
      for (const on of [false, true]) { await p.evaluate((on) => GLR.probeSet(on), on); await frames(p, 4); shots.push(await p.screenshot()); }
      const name = `${out}/probe-${tag}-${vk}-z${z}-o${off}`;
      shots.forEach((s, i) => fs.writeFileSync(`${name}-${['off', 'on'][i]}.png`, s));
      rows.push(name);
    }
    fs.writeFileSync(`${out}/probe-${tag}.txt`, rows.join('\n'));
  } else if (set === 'perf') {
    await view(844, 390); await p.waitForTimeout(8000);
    const list = Object.keys(SETS.perf);
    const acc = {};
    for (let round = 0; round < 4; round++) for (const vk of list) {
      await setVar(p, SETS.perf[vk]); await p.waitForTimeout(300);
      const m = await p.evaluate(async () => { const ft = []; let last = performance.now(); const a = last; while (performance.now() - a < 2500) { await new Promise((r) => requestAnimationFrame(r)); const t = performance.now(); ft.push(t - last); last = t; } return { ft, calls: GLR.calls, quads: GLR.quads, pages: GLR.diag().atlPages, emptied: GLR.diag().atlEmptied, heap: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null }; });
      const A = acc[vk] || (acc[vk] = { ft: [], calls: m.calls, quads: m.quads, pages: m.pages, emptied: m.emptied, heap: [] });
      A.ft.push(...m.ft); A.heap.push(m.heap); A.pages = m.pages; A.emptied = m.emptied;
    }
    for (const [k, A] of Object.entries(acc)) { const f = A.ft.slice().sort((a, b) => a - b), q = (x) => +f[Math.min(f.length - 1, Math.floor(f.length * x))].toFixed(1); res.perf[k] = { frames: f.length, mean: +(f.reduce((s, x) => s + x, 0) / f.length).toFixed(1), p50: q(0.5), p95: q(0.95), p99: q(0.99), max: +f[f.length - 1].toFixed(0), over1p5xMedian: f.filter((x) => x > q(0.5) * 1.5).length, calls: A.calls, quads: A.quads, atlasPages: A.pages, atlasEmptied: A.emptied }; }
    res.lost = await p.evaluate(() => { const c = document.querySelector('canvas'); const g = c && (c.getContext('webgl2') || null); return g ? g.isContextLost() : null; });
  } else {
    for (const [zk, [w, h]] of Object.entries({ phone: [844, 390], desk: [1280, 720] })) {
      res.zoom[zk] = await view(w, h); await p.waitForTimeout(zk === 'phone' ? 9000 : 4000);
      for (const [vk, V] of Object.entries(SETS[set])) { await setVar(p, V); await frames(p, 4); await p.screenshot({ path: `${out}/${set}-${tag}-${zk}-${vk}.png` }); }
    }
  }
  res.errs = errs.slice(0, 5);
  require('fs').writeFileSync(`${out}/${set}-${tag}.json`, JSON.stringify(res, null, 1));
  console.log(set, tag, JSON.stringify(focus), JSON.stringify(res.zoom), errs.slice(0, 2));
  await b.close();
})();
