// Gate 4 checks of the pre-rendered Soviet Wheeled APC (btr) in the RA2 build (drawn by the game from vehicles/btr/, nothing
// substituted). A copy of apc_check.js (the APC's tool is kept as it was accepted); the btrs stand on the Soviet side, in their own red. Served over http
// (python3 -m http.server 8765 --bind 127.0.0.1, from the repo). Not part of the game.
//   node tools/blender/preview/btr_check.js <out dir> [lineup] [fire] [wreck] [perf]
// lineup  btrs beside the locked Allied APC, the Heavy Tank and the Medium Tank (facing down-right, left, up-right), on Village at noon, at
//         normal zoom and furthest out: PC 1440 x 900 at 1x (3 and 2 px a game px) and an emulated iPhone 13 (1.5 and 0.75 CSS
//         px a game px; steady 60 fps frames so its canvas stays at its normal resolution). Simulated, not a physical phone.
// fire    eight btrs, one in each direction, firing at a rifleman each (their guns turned to them), close up (zoom 3.5: the
//         frame at the masters' own pixels); for every tracer drawn, its start against the gun's drawn end from the manifest
//         (rhveh.js vehTracerFrom) and the gun's kick (art.js recoil, 0.6 game px).
// wreck   two btrs destroyed and their wrecks close up, beside a destroyed Heavy Tank and a live btr.
// perf    twelve btrs driving and firing (PC, then the emulated iPhone): frame times over 6 s, with the pre-rendered btr and
//         again with ?veh=voxel (the voxel btr), and RHVeh.memory().
const { chromium, devices } = require('playwright'); const fs = require('fs');
const out = process.argv[2], what = process.argv.slice(3); fs.mkdirSync(out, { recursive: true });
const want = (k) => !what.length || what.includes(k);
const PC = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, IPH = { ...devices['iPhone 13 landscape'] };
const steady = () => { const raf = window.requestAnimationFrame.bind(window); let t = performance.now(); window.requestAnimationFrame = (cb) => raf(() => { t += 16.7; cb(t); }); };
async function battle(b, ctxOpts, map, query = '', opts = {}) {
  const ctx = await b.newContext(ctxOpts), p = await ctx.newPage(), errs = [];
  if (opts.steady) await p.addInitScript(steady);
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html' + query);
  if (!query.includes('veh=voxel')) await p.waitForFunction(() => typeof RHVeh !== 'undefined' && ['btr', 'apc', 'htank', 'mtank'].every((t) => RHVeh.ready(t)), null, { timeout: 60000 });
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
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const report = {};
  if (want('lineup')) for (const [dev, opts, zs] of [['pc', PC, [3, 2]], ['iphone', IPH, [1.5, 0.75]]]) {
    const { ctx, p, errs } = await battle(b, opts, 'village', '', { steady: dev === 'iphone' });
    await setup(p, 'village', 0.5);
    const cen = await p.evaluate(() => {
      const B = window.__b, x0 = B.x + 10, y0 = B.y - 120, us = [];
      [0, 3, 6].forEach((f, k) => ['apc', 'htank', 'mtank', 'btr'].forEach((t, i) => {
        const u = addUnit(t, UNIT_DEFS[t].factions[0] === 'soviets' ? B.en : B.me, x0 + i * 34 + k * 28, y0 + k * 28 - i * 34); u.face = u.tface = f * Math.PI / 4; setGuard(u, u.x, u.y); us.push(u);
      }));
      G.paused = true; return [x0 + 65, y0 - 5];
    });
    for (const z of zs) {
      await look(p, cen[0], cen[1], z, 46); await p.waitForTimeout(2500); await hold(p); await p.waitForTimeout(500);
      await p.screenshot({ path: `${out}/lineup-${dev}-${z === zs[0] ? 'normal' : 'min'}.png` });
    }
    report['lineup-' + dev] = errs.length ? errs : 'no errors';
    await ctx.close();
  }
  if (want('fire')) {
    const { ctx, p, errs } = await battle(b, PC, 'lakes');
    await setup(p, 'lakes', null);
    await p.evaluate(() => {
      const B = window.__b, x0 = B.x - 40, y0 = B.y + 110; window.__rg = [];
      for (let k = 0; k < 8; k++) {
        const x = x0 + (k % 4) * 60, y = y0 + Math.floor(k / 4) * 66, a = k * Math.PI / 4;
        const u = addUnit('btr', B.en, x, y); u.face = 0.3; u.tface = a; setGuard(u, u.x, u.y);
        const r = addUnit('rifle', B.me, x + Math.cos(a) * 60, y + Math.sin(a) * 60); r.hp = r.maxHp = 1e6; setGuard(r, r.x, r.y);
        window.__rg.push(u);
      }
      window.__tr = []; G.paused = false;
      // every tracer the game draws (art.js asks vehTracerFrom for each): its start against the shooter's gun tip from the manifest
      const orig = vehTracerFrom, m = RHVeh.man('btr');
      vehTracerFrom = function (f) {
        const first = f._vt === undefined, v = orig(f);
        if (first) {
          const u = window.__rg.find((r) => { const s = muzzle(r); return Math.abs(s.x - f.x) < 1.5 && Math.abs(s.y - f.y) < 1.5 && Math.abs((s.h || 0) - (f.h0 || 0)) < 0.5; });   // (height too, as vehTracerFrom: a target rifleman can stand beside another btr's gun)
          if (!u) window.__tr.push({ other: true });   // (another shooter's tracer, e.g. a target rifleman's: not a btr's)
          else if (!v) { window.__tr.push(null); (window.__miss = window.__miss || []).push({ fx: [f.x, f.y, f.h0, f.kind, f.t], mz: muzzle(u), alive: u.alive, active: RHVeh.active(u.def), t: G.t }); }
          else window.__tr.push({ d: Math.hypot(v[0] - (u.x + Math.cos(u.face) * m.turret.off + Math.cos(u.tface) * m.muzzle.len), v[1] - (u.y + Math.sin(u.face) * m.turret.off + Math.sin(u.tface) * m.muzzle.len)), h: v[2] });
        }
        return v;
      };
    });
    await look(p, ...(await p.evaluate(() => [window.__rg[0].x + 78, window.__rg[0].y + 30])), 3.5);
    await p.waitForTimeout(4000); await hold(p);
    for (let k = 0; k < 3; k++) { await p.waitForTimeout(450); await p.screenshot({ path: `${out}/fire-${k}.png` }); }
    report.fire = await p.evaluate(() => {
      const t = window.__tr.filter((v) => !(v && v.other)), ok = t.filter(Boolean), m = RHVeh.man('btr');
      return { gameSecs: G.t, btrTracers: t.length, otherTracers: window.__tr.length - t.length, fromGun: ok.length, maxOffFromTip: Math.max(...ok.map((v) => v.d)), heightPx: ok[0] && ok[0].h, expectedHeight: (m.turret.zc + m.muzzle.lift) * VK,
        misses: window.__miss || [], muzzle: m.muzzle, turret: m.turret, kickAtShot: 0.6 * recoil({ shotAt: G.t }), firedBy: window.__rg.map((u) => u.shots || 0) };
    });
    report.fire.errors = errs.length ? errs : 'no errors';
    await ctx.close();
  }
  if (want('wreck')) {
    const { ctx, p, errs } = await battle(b, PC, 'lakes');
    await setup(p, 'lakes', null);
    const c = await p.evaluate(() => {
      const B = window.__b, x = B.x - 20, y = B.y + 110, us = [];
      [['btr', 0.6], ['btr', 2.4], ['htank', 0.6]].forEach(([t, f], i) => { const u = addUnit(t, B.en, x + i * 40, y); u.face = u.tface = f; us.push(u); });
      const keep = addUnit('btr', B.en, x + 20, y + 40); keep.face = keep.tface = 0.6;
      for (const u of us) kill(u, null, 'AP');
      G.paused = false; return [x + 30, y + 18];
    });
    const t0 = await p.evaluate(() => G.t); await p.waitForFunction((t0) => G.t > t0 + 14, t0, { timeout: 400000 });   // (the fires out: game time, slow in emulation)
    await look(p, c[0], c[1], 3.5); await p.waitForTimeout(800); await hold(p); await p.waitForTimeout(400);
    await p.screenshot({ path: `${out}/wreck.png` });
    report.wreck = errs.length ? errs : 'no errors';
    await ctx.close();
  }
  if (want('perf')) for (const [dev, opts] of [['pc', PC], ['iphone', IPH]]) for (const q of ['', '?veh=voxel']) {
    const { ctx, p, errs } = await battle(b, opts, 'lakes', q);
    await setup(p, 'lakes', null);
    await p.evaluate(() => {
      const B = window.__b, x0 = B.x - 60, y0 = B.y + 100, us = [];
      for (let k = 0; k < 12; k++) { const u = addUnit('btr', B.en, x0 + (k % 4) * 28, y0 + Math.floor(k / 4) * 28); u.face = u.tface = -0.6; us.push(u); }
      for (let k = 0; k < 6; k++) { const r = addUnit('rifle', B.me, x0 + 150 + (k % 3) * 14, y0 - 60 + Math.floor(k / 3) * 14); r.hp = r.maxHp = 1e6; setGuard(r, r.x, r.y); }
      window.__us = us; G.paused = false; commandMove(us, x0 + 90, y0 - 20);
    });
    await look(p, ...(await p.evaluate(() => [window.__us[0].x + 70, window.__us[0].y - 20])), dev === 'pc' ? 3 : 1.5);
    await p.waitForTimeout(3000);
    const r = await p.evaluate(() => new Promise((ok) => {
      const ts = []; let last = performance.now(); const t0 = last;
      const f = (t) => { ts.push(t - last); last = t; if (t - t0 < 6000) requestAnimationFrame(f); else { ts.sort((a, c) => a - c); const mem = typeof RHVeh !== 'undefined' ? RHVeh.memory() : null;
        ok({ frames: ts.length, meanMs: +(ts.reduce((a, c) => a + c, 0) / ts.length).toFixed(1), p95Ms: +ts[Math.floor(ts.length * 0.95)].toFixed(1), shots: window.__us.reduce((a, u) => a + (u.shots || 0), 0),
          memoryMB: mem && Object.fromEntries(Object.entries(mem).map(([k, v]) => [k, +(v / 1048576).toFixed(2)])) }); } };
      requestAnimationFrame(f);
    }));
    await p.screenshot({ path: `${out}/perf-${dev}${q ? '-voxel' : ''}.png` });
    report[`perf-${dev}${q ? '-voxel' : ''}`] = { ...r, errors: errs.length ? errs : 'no errors' };
    await ctx.close();
  }
  console.log(JSON.stringify(report, null, 1)); fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1));
  await b.close();
})();
