const { chromium } = require('playwright');
const fs = require('fs');
// Remaster prototype A/B (docs/NOTES.md "Remaster prototype"): one staged, paused scene on A Bridge Too Far drawn by each
// variant (an address query), same camera, zoom, viewport, faction and light, plus load and frame times and asset bytes.
//   node tools/look/remaster-ab.js <url of the game, http> <out dir> name=query [name=query ...]
//   e.g. base= terrain=remaster=terrain all=remaster=1 base2d=gl=off all2d=remaster=1&gl=off
// The scene: our Allied Construction Yard with a Power Plant, Ore Refinery, Barracks and War Factory set down beside it
// (addBuilding, finished), four Medium Tanks and eight Riflemen in front, on the road hub where grass meets the dirt.
// Nothing is simulated (the battle is paused at once), so every variant draws exactly the same world.
// Shots per variant: desk (1600 x 900, 1x, the game's own zoom), close (desk at 2x zoom), phone (the same page at 844 x 390, 1x, its own zoom),
// side (the sidebar, desk). Writes <out>/<name>-<shot>.png and <out>/<name>.json.
// VIEW=phone (844 x 390 at 3x, touch) or VIEW=portrait (390 x 844 at 3x, touch): the phone layouts instead, shots <name>-<view>.png
// (whole screen) only.
const [url, out, ...vars] = process.argv.slice(2), VIEW = process.env.VIEW || 'desk';
const VP = { desk: [1600, 900, 1, false], phone: [844, 390, 3, true], portrait: [390, 844, 3, true] }[VIEW];
const frames = (p, n) => p.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
  for (const v of vars) {
    const [name, q = ''] = v.split(/=(.*)/s);
    const ctx = await b.newContext({ viewport: { width: VP[0], height: VP[1] }, deviceScaleFactor: VP[2], hasTouch: VP[3], isMobile: VP[3] });
    const p = await ctx.newPage();
    const errs = [], bytes = {};
    p.on('pageerror', (e) => errs.push(e.message));
    p.on('console', (m) => m.type() === 'error' && !/ERR_FAILED|fonts|supabase/i.test(m.text()) && errs.push(m.text()));
    p.on('response', async (r) => { try { const u = new URL(r.url()), dir = u.pathname.split('/').filter(Boolean)[0] || '/'; if (!/^(sprites|sprites-hd|sprites-rm|normals|normals-hd|normals-rm|grounds|cliffs|cliffs-hd)$/.test(dir)) return; const n = (await r.body()).length; bytes[dir] = (bytes[dir] || 0) + n; } catch (_) {} });
    await p.addInitScript(() => { let s = 7; Math.random = () => ((s = Math.imul(s, 1103515245) + 12345 >>> 0) / 4294967296); try { localStorage.clear(); } catch (_) {} });
    await p.route(/fonts|supabase/, (r) => r.abort());
    await p.goto(url + (q ? '?' + q : '')); await p.waitForTimeout(1200);
    const t0 = Date.now();
    await p.click('#startBtn');
    const go = () => p.waitForFunction(() => !/Loading/.test(document.querySelector('#maps [data-map-go]').textContent), null, { timeout: 240000 });
    await go(); await p.click('#maps [data-map="bridge"]'); await go();
    await p.click('#maps [data-map-go]');
    await p.waitForFunction(() => typeof G !== 'undefined' && G && G.entities && G.entities.length && G.t !== undefined && !(document.querySelector('.rl-fill') && document.querySelector('.rl-fill').offsetParent), null, { timeout: 300000, polling: 50 });
    const loadMs = Date.now() - t0;
    await p.waitForTimeout(1500);
    const scene = await p.evaluate(() => {
      G.paused = true;
      const T = G.teams[0], st = T.start, cy0 = G.entities.find((e) => e.kind === 'bld' && e.team === 0 && e.type === 'cy');
      for (const f of G.fog) f.fill(1); G.shroudDirty = true;
      // Fixed spots round the yard (cells), tried in order; the first that fits each structure is used.
      const put = (type, spots) => { for (const [dx, dy] of spots) { const cx = cy0.cx + dx, cy = cy0.cy + dy; if (canPlace(T, type, cx, cy, 0)) { const s = addBuilding(type, T, cx, cy); s.buildT = 1; return s; } } return null; };
      const B = [put('power', [[-4, -1], [-4, 1], [4, 0], [0, -4]]), put('refinery', [[4, -1], [4, 2], [-5, 3], [0, 4]]), put('barracks', [[-3, 3], [-3, -4], [3, -4], [3, 4]]), put('factory', [[1, -5], [-5, -5], [5, -5], [1, 4]])];
      const pass = (x, y) => passableAt(x, y) && !G.bld[idx(Math.floor(x / CELL), Math.floor(y / CELL))];
      const near = (x, y) => { for (let r = 0; r < 120; r += 6) for (let a = 0; a < 6.28; a += 0.4) { const X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; if (pass(X, Y)) return [X, Y]; } return [x, y]; };
      const U = [];
      const ox = cy0.x + 70, oy = cy0.y + 80;
      for (let i = 0; i < 4; i++) { const [x, y] = near(ox + i * 30, oy - i * 8); const u = addUnit('mtank', T, x, y); u.face = u.tface = -0.8 + i * 0.7; U.push(u); }
      for (let i = 0; i < 8; i++) { const [x, y] = near(ox - 50 + (i % 4) * 12, oy + 20 + Math.floor(i / 4) * 12); const u = addUnit('rifle', T, x, y); u.face = u.tface = -0.8 + i * 0.4; U.push(u); }
      // The sidebar's states: a Power Plant ready to place, a Medium Tank 62% built, two Riflemen queued (the first 30%)
      T.queues[catOf('power')] = { type: 'power', progress: 1, spent: 300, ready: true };
      startProduction(T, 'mtank'); startProduction(T, 'rifle'); startProduction(T, 'rifle');
      T.queues[catOf('mtank')][0].progress = 0.62; T.queues[catOf('rifle')][0].progress = 0.3;
      return { cy: [cy0.cx, cy0.cy], placed: B.map((s) => s && s.type + '@' + s.cx + ',' + s.cy), focus: [cy0.x + 40, cy0.y + 40], units: U.length };
    });
    const res = { name, q, loadMs, scene, shots: {}, perf: {}, bytes, errs };
    const aim = (f, zMul = 1) => p.evaluate(([f, zMul]) => {
      const W = innerWidth, z = Math.max(1, Math.min(2.5, Math.round((W / (CELL * 18)) * 4) / 4)) * zMul;   // ui.js: a new battle's zoom
      __ps.cam.z = z; const [X, Y] = toView(f[0], f[1]); __ps.cam.x = X - (W - 200) / 2 / z; __ps.cam.y = Y - innerHeight / 2 / z; return z;
    }, [f, zMul]);
    const settle = async (ms) => { await p.waitForTimeout(ms); await frames(p, 6); };
    if (VIEW !== 'desk') {
      res.shots[VIEW] = await aim(scene.focus); await settle(6000);
      await p.screenshot({ path: `${out}/${name}-${VIEW}.png` });
      res.rm = await p.evaluate(() => (typeof RM !== 'undefined' ? RM.stats() : null));
      fs.writeFileSync(`${out}/${name}-${VIEW}.json`, JSON.stringify(res, null, 1));
      console.log(name, VIEW, 'load', loadMs, 'ms', JSON.stringify(bytes), errs.slice(0, 3));
      await ctx.close(); continue;
    }
    res.shots.desk = await aim(scene.focus); await settle(6000);
    await p.screenshot({ path: `${out}/${name}-desk.png` });
    // the sidebar (right-hand 200 px or so) on its own
    await p.screenshot({ path: `${out}/${name}-side.png`, clip: { x: 1600 - 260, y: 0, width: 260, height: 900 } });
    res.shots.close = await aim(scene.focus, 2); await settle(2500);
    await p.screenshot({ path: `${out}/${name}-close.png` });
    if (process.env.PAN) {   // PAN=n: n frames of a slow pan along the base at the game's zoom, then n at 2x, to <out>/pan-<name>/
      const dir = `${out}/pan-${name}`, n = +process.env.PAN; fs.mkdirSync(dir, { recursive: true });
      for (let i = 0; i < 2 * n; i++) {
        const close = i >= n, t = (close ? i - n : i) / n;
        await aim([scene.focus[0] - 140 + t * 280, scene.focus[1] + (close ? 40 : 0) - 60 + t * 120], close ? 2 : 1);
        await frames(p, i === 0 || i === n ? 30 : 3);
        await p.screenshot({ path: `${dir}/${String(i).padStart(4, '0')}.png`, clip: { x: 0, y: 0, width: 1400, height: 900 } });
      }
    }
    // frame times with the battle paused (drawing only), at the game's zoom
    await aim(scene.focus); await settle(800);
    res.perf.desk = await p.evaluate(async () => { const ft = []; let last = performance.now(); const a = last; while (performance.now() - a < 3000) { await new Promise((r) => requestAnimationFrame(r)); const t = performance.now(); ft.push(t - last); last = t; } ft.sort((x, y) => x - y); const q = (x) => +ft[Math.min(ft.length - 1, Math.floor(ft.length * x))].toFixed(1); return { n: ft.length, p50: q(0.5), p95: q(0.95), max: +ft[ft.length - 1].toFixed(1), heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(0) : null, calls: typeof GLR !== 'undefined' && GLR.on ? GLR.calls : null, quads: typeof GLR !== 'undefined' && GLR.on ? GLR.quads : null }; });
    res.rm = await p.evaluate(() => (typeof RM !== 'undefined' ? RM.stats() : null));
    await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(500);
    res.shots.phone = await aim(scene.focus); await settle(2500);
    await p.screenshot({ path: `${out}/${name}-phone.png` });
    fs.writeFileSync(`${out}/${name}.json`, JSON.stringify(res, null, 1));
    console.log(name, q, 'load', loadMs, 'ms', JSON.stringify(res.perf.desk), JSON.stringify(bytes), JSON.stringify(scene.placed), errs.slice(0, 3));
    await ctx.close();
  }
  await b.close();
})();
