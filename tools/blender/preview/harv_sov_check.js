// Gate 4 checks of the pre-rendered Soviet tracked Ore Truck (harv for the Soviets, vehicles/harv_sov/) beside the locked Allied
// truck (vehicles/harv/), in the RA2 build: rhveh.js picks the package by faction. Served over http (python3 -m http.server 8765
// --bind 127.0.0.1, from the repo). Not part of the game.
//   node tools/blender/preview/harv_sov_check.js <out dir> [lineup] [dock] [cycle]
// lineup  the btr, Allied trucks empty and loaded and Soviet trucks empty and loaded, facing down-right, left and up-right, on
//         Village at noon, PC 1440 x 900 (3 and 2 px a game px) and an emulated iPhone 13 (1.5 and 0.75 CSS px a game px);
//         which picture each gets, both build-menu pictures, RHVeh.memory().
// dock    an Allied and a Soviet truck docked at their Refineries (world.js unload: up-right), loaded, at 301 and 300 (the 30%
//         threshold) and nearly empty, PC and iPhone normal zoom, and the Soviet truck close (zoom 3.5).
// cycle   a full Soviet harvest and unload cycle (the device the Soviets): from a new Refinery to the nearest ore, mining, back,
//         docking, unloading, off again; the camera follows; trace every 100 ms with the overlay checked against load > 300; MP4s.
const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path'); const { execSync } = require('child_process');
const out = process.argv[2], what = process.argv.slice(3); fs.mkdirSync(out, { recursive: true });
const want = (k) => !what.length || what.includes(k);
const PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, IPH = { ...devices['iPhone 13 landscape'] };
const steady = () => { const raf = window.requestAnimationFrame.bind(window); let t = performance.now(); window.requestAnimationFrame = (cb) => raf(() => { t += 16.7; cb(t); }); };
async function battle(b, ctxOpts, map, opts = {}) {
  const ctx = await b.newContext(ctxOpts), p = await ctx.newPage(), errs = [];
  if (opts.steady) await p.addInitScript(steady);
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error' && !/GL Driver Message/.test(m.text())) errs.push('console: ' + m.text()); });
  await p.goto('http://127.0.0.1:8765/index.html');
  await p.waitForFunction(() => typeof RHVeh !== 'undefined' && ['harv', 'harv_sov', 'btr'].every((t) => RHVeh.ready(t)), null, { timeout: 60000 });
  await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
  await p.evaluate((map) => { const m = document.querySelector(`#maps [data-map="${map}"]`); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); }, map);
  await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 120000 });
  return { ctx, p, errs };
}
const setup = (p, map, clock) => p.evaluate(([map, clock]) => {
  const sp = document.getElementById('splash'); if (sp) sp.remove();
  const dp = document.getElementById('deploying'); if (dp) dp.style.display = 'none';
  if (clock !== null) { MAPS[map].daynight = true; MAPS[map].clock = clock; }
  const native = Math.random; let s = 4242; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  newWorld(window.__side || 'allies', 'normal', 4242, 0, false, map); Math.random = native;
  for (let i = 0; i < NCELLS; i++) G.seen[i] = 1;
  const base = G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld');
  window.__b = { me: G.teams[G.me], en: G.teams.find((t) => t !== G.teams[G.me]), x: base.x, y: base.y };
}, [map, clock]);
const look = (p, x, y, z, lift = 0) => p.evaluate(([x, y, z, lift]) => { const c = __ps.cam, [vx, vy] = toView(x, y); c.z = z; c.x = vx - innerWidth / z / 2; c.y = vy - lift - innerHeight / z / 2; window.__cam = { x: c.x, y: c.y, z }; }, [x, y, z, lift]);
const hold = (p) => p.evaluate(() => { const c = __ps.cam, k = window.__cam; c.x = k.x; c.y = k.y; c.z = k.z; });
// Which picture a truck is drawn with: 'hd+ore', 'hd' or 'voxel' (rhveh.js hull frames, by the frame's cache identity).
const pics = (p, list) => p.evaluate((list) => window[list].map((u) => {
  const pal = palFor(u.faction), s = hullSprite(u, pal), v = RHVeh.activeFor(u) && RHVeh.frame(RHVeh.pack(u), 'hull+heap', ((Math.round(u.face / (Math.PI * 2) * 32) % 32) + 32) % 32, pal);
  return { faction: u.faction, pack: RHVeh.pack(u), load: u.load, face: +u.face.toFixed(2), pic: !RHVeh.activeFor(u) ? 'voxel' : s === v ? 'hd+ore' : 'hd' };
}), list);
// A Refinery for a side on clear ground near (x, y), and its dock (world.js dockPoint: the cell below it).
const REF = `(function (team, x, y) {
  const ok = (cx, cy) => { for (let yy = cy - 1; yy < cy + 5; yy++) for (let xx = cx - 1; xx < cx + 4; xx++) { const c = idx(xx, yy); if (G.block[c] || G.bld[c] || G.ore[c] > 0 || G.resv[c] || G.wall[c] || G.terr[c] >= 4) return false; } return true; };
  for (let r = 0; r < 14; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const cx = Math.floor(x / CELL) + dx, cy = Math.floor(y / CELL) + dy;
    if (!ok(cx, cy)) continue;
    const b = addBuilding('refinery', team, cx, cy); b.buildT = 1; return { b, d: dockPoint(b) };
  }
  return null;
})`;

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const report = {};
  if (want('lineup')) for (const [dev, opts, zs] of [['pc', PC, [3, 2]], ['iphone', IPH, [1.5, 0.75]]]) {
    const { ctx, p, errs } = await battle(b, opts, 'village', { steady: dev === 'iphone' });
    await setup(p, 'village', 0.5);
    const cen = await p.evaluate(() => {
      const B = window.__b, x0 = B.x + 10, y0 = B.y - 130; window.__h = [];
      [0, 3, 6].forEach((f, k) => [['btr', 0, 1], ['harv', 0, 0], ['harv', 1000, 0], ['harv', 0, 1], ['harv', 1000, 1]].forEach(([t, load, sov], i) => {
        const u = addUnit(t, sov ? B.en : B.me, x0 + i * 38 + k * 30, y0 + k * 30 - i * 38);
        u.face = u.tface = f * Math.PI / 4; if (t === 'harv') { u.load = load; u.hs = 'wait'; u.htimer = 1e9; window.__h.push(u); } setGuard(u, u.x, u.y);
      }));
      G.paused = true; return [x0 + 95, y0 - 20];
    });
    for (const z of zs) {
      await look(p, cen[0], cen[1], z, 46); await p.waitForTimeout(2500); await hold(p); await p.waitForTimeout(500);
      await p.screenshot({ path: `${out}/lineup-${dev}-${z === zs[0] ? 'normal' : 'min'}.png` });
    }
    const r = { pictures: await pics(p, '__h'), memoryMB: await p.evaluate(() => Object.fromEntries(Object.entries(RHVeh.memory()).map(([k, v]) => [k, +(v / 1048576).toFixed(2)]))) };
    if (dev === 'pc') {
      const c = await p.evaluate(() => ({ allies: RHVeh.cameo('harv', 'allies', 0), soviets: RHVeh.cameo('harv', 'soviets', 0) }));
      for (const k of ['allies', 'soviets']) if (c[k]) fs.writeFileSync(`${out}/cameo-${k}.png`, Buffer.from(c[k].split(',')[1], 'base64'));
      r.cameo = { allies: !!c.allies, soviets: !!c.soviets };
    }
    r.errors = errs.length ? errs : 'no errors'; report['lineup-' + dev] = r; await ctx.close();
  }
  if (want('dock')) for (const [dev, opts, z] of [['pc', PC, 3], ['iphone', IPH, 1.5]]) {
    const { ctx, p, errs } = await battle(b, opts, 'village', { steady: dev === 'iphone' });
    await setup(p, 'village', 0.5);
    const c = await p.evaluate((REF) => {
      const B = window.__b, mk = eval(REF), A = mk(B.me, B.x + 150, B.y + 40), S = mk(B.en, B.x + 250, B.y + 40);
      window.__h = [];
      for (const [R, t] of [[A, B.me], [S, B.en]]) {
        if (!R) continue;
        const u = addUnit('harv', t, R.d.x, R.d.y); u.face = -Math.PI / 2; u.load = 1000; u.hs = 'unload'; u.ref = R.b; R.b.dockU = u; u.htimer = -1e9; window.__h.push(u);
      }
      G.paused = true; return A ? [(A.b.x + (S ? S.b.x : A.b.x)) / 2, A.b.y + 10] : [B.x, B.y];
    }, REF);
    for (const [st, load] of [['loaded', 1000], ['at301', 301], ['at300', 300], ['emptied', 200]]) {
      await p.evaluate((load) => { for (const u of window.__h) u.load = load; }, load);
      await look(p, c[0], c[1], z, 30); await p.waitForTimeout(st.startsWith('at') ? 800 : 2500); await hold(p); await p.waitForTimeout(400);
      if (!st.startsWith('at')) await p.screenshot({ path: `${out}/dock-${dev}-${st}.png` });
      report[`dock-${dev}-${st}`] = await pics(p, '__h');
      if (dev === 'pc' && !st.startsWith('at')) {
        const h = await p.evaluate(() => [window.__h[1].x, window.__h[1].y]);
        await look(p, h[0], h[1] - 8, 3.5, 20); await p.waitForTimeout(1200); await hold(p); await p.waitForTimeout(300);
        await p.screenshot({ path: `${out}/dock-close-${st}.png` });
      }
    }
    report[`dock-${dev}`] = errs.length ? errs : 'no errors';
    await ctx.close();
  }
  // cycle: a Soviet truck (this device the Soviets) from its new Refinery out to the nearest ore, mining, back, docking, unloading
  // and off again; the camera follows it; trace of its state, load and picture every 250 ms; MP4.
  if (want('cycle')) for (const [dev, opts, z, vs] of [['pc', PC, 3, { width: 1280, height: 800 }], ['iphone', IPH, 1.5, { width: 844, height: 390 }]]) {
    const vdir = `${out}/video-${dev}`; fs.rmSync(vdir, { recursive: true, force: true });
    const { ctx, p, errs } = await battle(b, { ...opts, recordVideo: { dir: vdir, size: vs } }, 'village');
    await p.evaluate(() => { window.__side = 'soviets'; });
    await setup(p, 'village', 0.5);
    const tStart = Date.now();
    const ok = await p.evaluate(([REF, ZOOM]) => {
      const B = window.__b; let best = -1, bd = 1e18;
      for (let c = 0; c < NCELLS; c++) if (G.ore[c] > 200) { const x = (c % MAP + 0.5) * CELL, y = (Math.floor(c / MAP) + 0.5) * CELL, d = (x - B.x) ** 2 + (y - B.y) ** 2; if (d < bd) { bd = d; best = c; } }
      if (best < 0) return null;
      const ox = (best % MAP + 0.5) * CELL, oy = (Math.floor(best / MAP) + 0.5) * CELL, k = 5 * CELL / Math.sqrt(bd);
      const R = eval(REF)(B.me, ox + (B.x - ox) * k, oy + (B.y - oy) * k); if (!R) return null;
      for (const e of G.entities) if (e.alive && e.def && e.def.harvester && e !== window.__u) { e.hs = 'wait'; e.htimer = 1e9; }
      const u = addUnit('harv', B.me, R.d.x, R.d.y + 10); u.face = Math.PI / 2; u.home = R.b;
      window.__u = u; window.__seen = []; window.__z = ZOOM; G.paused = false;
      const pic = () => { const pal = palFor(u.faction), s = hullSprite(u, pal), v = RHVeh.frame(RHVeh.pack(u), 'hull+heap', ((Math.round(u.face / (Math.PI * 2) * 32) % 32) + 32) % 32, pal); return !RHVeh.activeFor(u) ? 'voxel' : s === v ? 'hd+ore' : 'hd'; };
      window.__tick = setInterval(() => {
        window.__seen.push([+G.t.toFixed(1), u.hs, Math.round(u.load), pic()]);
        const c = __ps.cam, [vx, vy] = toView(u.x, u.y); c.z = window.__z; c.x = vx - innerWidth / c.z / 2; c.y = vy - 25 - innerHeight / c.z / 2;
      }, 100);
      return { ore: [ox, oy], ref: [R.b.x, R.b.y], pack: RHVeh.pack(u) };
    }, [REF, z]);
    report['cycle-' + dev + '-setup'] = ok;
    // done: it has mined, gone back, unloaded to empty and set off again
    await p.waitForFunction(() => { const s = window.__seen; const i = s.findIndex((v) => v[1] === 'unload'); return i >= 0 && s.slice(i).some((v) => v[1] !== 'unload' && v[1] !== 'return') && s[s.length - 1][0] > s[i][0] + 3; }, null, { timeout: 600000, polling: 500 }).catch(() => errs.push('cycle not finished'));
    const tr = await p.evaluate(() => { clearInterval(window.__tick); const s = window.__seen; return s.filter((v, i) => i === 0 || v[1] !== s[i - 1][1] || v[3] !== s[i - 1][3]); });
    const all = await p.evaluate(() => window.__seen);
    // the overlay must be on exactly while load > 300 (capacity 1000 x 0.3)
    const wrong = all.filter((v) => (v[3] === 'hd+ore') !== (v[2] > 300) && v[3] !== 'voxel');
    report['cycle-' + dev] = { trace: tr, samples: all.length, overlayMismatches: wrong.length, mismatchSamples: wrong.slice(0, 6), errors: errs.length ? errs : 'no errors' };
    await ctx.close();
    const webm = fs.readdirSync(vdir).find((f) => f.endsWith('.webm'));
    if (webm) { execSync(`ffmpeg -y -loglevel error -sseof -${Math.ceil((Date.now() - tStart) / 1000) + 1} -i ${path.join(vdir, webm)} -c:v libx264 -pix_fmt yuv420p -crf 23 -movflags +faststart ${out}/cycle-${dev}.mp4`); fs.rmSync(vdir, { recursive: true, force: true }); }
  }
  console.log(JSON.stringify(report, null, 1));
  const prev = fs.existsSync(`${out}/report.json`) ? JSON.parse(fs.readFileSync(`${out}/report.json`, 'utf8')) : {};   // (runs of single checks add to it)
  fs.writeFileSync(`${out}/report.json`, JSON.stringify({ ...prev, ...report }, null, 1));
  await b.close();
})();
