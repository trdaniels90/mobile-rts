// Gate 4 checks of the pre-rendered Allied Ore Truck (harv) in the RA2 build, drawn by the game from vehicles/harv/ (the one
// hull sheet and the ore overlay; nothing substituted). Served over http (python3 -m http.server 8765 --bind 127.0.0.1, from
// the repo). Not part of the game.
//   node tools/blender/preview/harv_check.js <out dir> [lineup] [dock] [video] [wreck] [night]
// lineup  Allied trucks empty and loaded (facing down-right, left, up-right) beside the locked Ranger, btr and Medium Tank and a
//         Soviet truck (the voxel one, kept), on Village at noon, at normal zoom and furthest out: PC 1440 x 900 at 1x (3 and 2
//         px a game px) and an emulated iPhone 13 (1.5 and 0.75 CSS px a game px, steady frames). Which picture each truck
//         gets (rhveh.js: the overlay over 30% of capacity), the build-menu pictures, RHVeh.memory().
// dock    an Allied truck docked at an Allied Refinery (world.js unload: facing up-right), loaded then nearly empty, PC and
//         iPhone normal zoom and a close look (zoom 3.5: the masters' own pixels); a Soviet truck at a Soviet Refinery beside it.
// video   a loaded truck driving in, docking, unloading (the ore goes at 30%) and driving off to the ore, PC and iPhone: MP4s.
// wreck   Allied trucks (loaded, empty) and a Soviet truck destroyed, their wrecks close up beside a live Allied truck.
// night   the lineup at midnight on PC: the headlights at the model's lamps (art.js navLights).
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
  await p.waitForFunction(() => typeof RHVeh !== 'undefined' && ['harv', 'ranger', 'btr', 'mtank'].every((t) => RHVeh.ready(t)), null, { timeout: 60000 });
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
  newWorld('allies', 'normal', 4242, 0, false, map); Math.random = native;
  for (let i = 0; i < NCELLS; i++) G.seen[i] = 1;
  const base = G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld');
  window.__b = { me: G.teams[G.me], en: G.teams.find((t) => t !== G.teams[G.me]), x: base.x, y: base.y };
}, [map, clock]);
const look = (p, x, y, z, lift = 0) => p.evaluate(([x, y, z, lift]) => { const c = __ps.cam, [vx, vy] = toView(x, y); c.z = z; c.x = vx - innerWidth / z / 2; c.y = vy - lift - innerHeight / z / 2; window.__cam = { x: c.x, y: c.y, z }; }, [x, y, z, lift]);
const hold = (p) => p.evaluate(() => { const c = __ps.cam, k = window.__cam; c.x = k.x; c.y = k.y; c.z = k.z; });
// Which picture a truck is drawn with: 'hd+ore', 'hd' or 'voxel' (rhveh.js hull frames, by the frame's cache identity).
const pics = (p, list) => p.evaluate((list) => window[list].map((u) => {
  const pal = palFor(u.faction), s = hullSprite(u, pal), v = RHVeh.activeFor(u) && RHVeh.frame(u.def, 'hull+heap', ((Math.round(u.face / (Math.PI * 2) * 32) % 32) + 32) % 32, pal);
  return { faction: u.faction, load: u.load, face: +u.face.toFixed(2), pic: !RHVeh.activeFor(u) ? 'voxel' : s === v ? 'hd+ore' : 'hd' };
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
  const lineup = async (dev, opts, zs, clock, tag) => {
    const { ctx, p, errs } = await battle(b, opts, 'village', { steady: dev === 'iphone' });
    await setup(p, 'village', clock);
    const cen = await p.evaluate(() => {
      const B = window.__b, x0 = B.x + 10, y0 = B.y - 130; window.__h = [];
      [0, 3, 6].forEach((f, k) => [['ranger', 0], ['btr', 0], ['mtank', 0], ['harv', 0], ['harv', 1000], ['harv', 1000, 1]].forEach(([t, load, sov], i) => {
        const side = t === 'btr' || sov ? B.en : B.me, u = addUnit(t, side, x0 + i * 34 + k * 28, y0 + k * 28 - i * 34);
        u.face = u.tface = f * Math.PI / 4; if (t === 'harv') { u.load = load; u.hs = 'wait'; u.htimer = 1e9; window.__h.push(u); } setGuard(u, u.x, u.y);
      }));
      G.paused = true; return [x0 + 95, y0 - 25];
    });
    for (const z of zs) {
      await look(p, cen[0], cen[1], z, 46); await p.waitForTimeout(2500); await hold(p); await p.waitForTimeout(500);
      await p.screenshot({ path: `${out}/${tag}-${dev}-${z === zs[0] ? 'normal' : 'min'}.png` });
    }
    const r = { pictures: await pics(p, '__h'), memoryMB: await p.evaluate(() => Object.fromEntries(Object.entries(RHVeh.memory()).map(([k, v]) => [k, +(v / 1048576).toFixed(2)]))) };
    if (dev === 'pc' && tag === 'lineup') {
      const c = await p.evaluate(() => ({ allies: RHVeh.cameo('harv', 'allies', 0), soviets: RHVeh.cameo('harv', 'soviets', 0) }));
      if (c.allies) fs.writeFileSync(`${out}/cameo-allies.png`, Buffer.from(c.allies.split(',')[1], 'base64'));
      r.cameo = { allies: !!c.allies, soviets: c.soviets ? 'pre-rendered (wrong)' : 'voxel (kept)' };
    }
    r.errors = errs.length ? errs : 'no errors';
    await ctx.close(); return r;
  };
  if (want('lineup')) for (const [dev, opts, zs] of [['pc', PC, [3, 2]], ['iphone', IPH, [1.5, 0.75]]]) report['lineup-' + dev] = await lineup(dev, opts, zs, 0.5, 'lineup');
  if (want('night')) report['night-pc'] = await lineup('pc', PC, [3], 0, 'night');
  if (want('dock')) for (const [dev, opts, z] of [['pc', PC, 3], ['iphone', IPH, 1.5]]) {
    const { ctx, p, errs } = await battle(b, opts, 'village', { steady: dev === 'iphone' });
    await setup(p, 'village', 0.5);
    const c = await p.evaluate((REF) => {
      const B = window.__b, mk = eval(REF), A = mk(B.me, B.x + 150, B.y + 40), S = mk(B.en, B.x + 250, B.y + 40);
      window.__h = []; window.__refs = [A, S].map((r) => r && r.b.id);
      for (const [R, t] of [[A, B.me], [S, B.en]]) {
        if (!R) continue;
        const u = addUnit('harv', t, R.d.x, R.d.y); u.face = -Math.PI / 2; u.load = 1000; u.hs = 'unload'; u.ref = R.b; R.b.dockU = u; u.htimer = -1e9; window.__h.push(u);
      }
      G.paused = true; return A ? [(A.b.x + (S ? S.b.x : A.b.x)) / 2, A.b.y + 10] : [B.x, B.y];
    }, REF);
    for (const [st, load] of [['loaded', 1000], ['emptied', 200]]) {
      await p.evaluate((load) => { for (const u of window.__h) u.load = load; }, load);
      await look(p, c[0], c[1], z, 30); await p.waitForTimeout(2500); await hold(p); await p.waitForTimeout(400);
      await p.screenshot({ path: `${out}/dock-${dev}-${st}.png` });
      report[`dock-${dev}-${st}`] = await pics(p, '__h');
      if (dev === 'pc') {
        const h = await p.evaluate(() => [window.__h[0].x, window.__h[0].y]);
        await look(p, h[0], h[1] - 8, 3.5, 20); await p.waitForTimeout(1200); await hold(p); await p.waitForTimeout(300);
        await p.screenshot({ path: `${out}/dock-close-${st}.png` });
      }
    }
    report[`dock-${dev}`] = errs.length ? errs : 'no errors';
    await ctx.close();
  }
  if (want('video')) for (const [dev, opts, z, vs] of [['pc', PC, 3, { width: 1280, height: 800 }], ['iphone', IPH, 1.5, { width: 844, height: 390 }]]) {
    const vdir = `${out}/video-${dev}`; fs.rmSync(vdir, { recursive: true, force: true });
    const { ctx, p, errs } = await battle(b, { ...opts, recordVideo: { dir: vdir, size: vs } }, 'village');
    await setup(p, 'village', 0.5);
    const tStart = Date.now();
    const c = await p.evaluate((REF) => {
      const B = window.__b, A = eval(REF)(B.me, B.x + 150, B.y + 40);
      const u = addUnit('harv', B.me, A.d.x - 45, A.d.y + 40); u.face = -0.7; u.load = 1000; u.hs = 'return';
      window.__h = [u]; window.__seen = []; G.paused = false;
      window.__tick = setInterval(() => { const s = hullSprite(u, palFor(u.faction)); window.__seen.push([+G.t.toFixed(1), u.hs, Math.round(u.load), s && s.img ? s.img.width + 'x' + s.img.height : '?']); }, 250);
      return [A.d.x - 30, A.d.y];
    }, REF);
    await look(p, c[0], c[1], z, 25);
    const t0 = await p.evaluate(() => G.t);
    await p.waitForFunction((t0) => G.t > t0 + 9 || (window.__h[0].hs === 'seek' && G.t > t0 + 3), t0, { timeout: 400000, polling: 500 }).catch(() => {});
    await p.waitForTimeout(2500);
    report['video-' + dev] = { trace: await p.evaluate(() => { const s = window.__seen; return s.filter((v, i) => i === 0 || v[1] !== s[i - 1][1] || v[3] !== s[i - 1][3]); }), errors: errs.length ? errs : 'no errors' };
    await ctx.close();
    const webm = fs.readdirSync(vdir).find((f) => f.endsWith('.webm'));
    if (webm) { execSync(`ffmpeg -y -loglevel error -sseof -${Math.ceil((Date.now() - tStart) / 1000) + 1} -i ${path.join(vdir, webm)} -c:v libx264 -pix_fmt yuv420p -crf 23 -movflags +faststart ${out}/dock-${dev}.mp4`); fs.rmSync(vdir, { recursive: true, force: true }); }
  }
  if (want('wreck')) {
    const { ctx, p, errs } = await battle(b, PC, 'lakes');
    await setup(p, 'lakes', null);
    const c = await p.evaluate(() => {
      const B = window.__b, x = B.x - 20, y = B.y + 110, us = [];
      [[B.me, 1000, 0.6], [B.me, 0, 2.4], [B.en, 0, 0.6]].forEach(([t, load, f], i) => { const u = addUnit('harv', t, x + i * 40, y); u.face = f; u.load = load; u.hs = 'wait'; u.htimer = 1e9; us.push(u); });
      const keep = addUnit('harv', B.me, x + 20, y + 40); keep.face = 0.6; keep.hs = 'wait'; keep.htimer = 1e9;
      for (const u of us) kill(u, null, 'AP');
      G.paused = false; return [x + 40, y + 18];
    });
    const t0 = await p.evaluate(() => G.t); await p.waitForFunction((t0) => G.t > t0 + 14, t0, { timeout: 400000 });
    await look(p, c[0], c[1], 3.5); await p.waitForTimeout(800); await hold(p); await p.waitForTimeout(400);
    await p.screenshot({ path: `${out}/wreck.png` });
    report.wreck = { marks: await p.evaluate(() => G.marks.filter((m) => m[1] === 'bakeWreck').map((m) => ({ type: m[2][2] && m[2][2].type, faction: m[2][7] || null }))), errors: errs.length ? errs : 'no errors' };
    await ctx.close();
  }
  console.log(JSON.stringify(report, null, 1)); fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1));
  await b.close();
})();
