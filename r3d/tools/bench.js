// Frame timing of the 3D view, the same each run: the staged bridge fight, or a busy late-game battle loaded from a fixed
// save (r3d/tools/fixtures/late-12m.sav), with Math.random seeded, the battle stepped once per frame (1/30 s, so frame k shows
// the same battle every run) and the camera on a path fixed by the frame's number. Only the time each frame takes is real.
//   node r3d/tools/bench.js [url=http://127.0.0.1:8765] [desktop|phone] [bridge|late] [frames=300] [query, e.g. r3dq=low]
//   node r3d/tools/bench.js <url> make-save     (writes the late-game save: 12 minutes of the computer on both sides)
// Out (JSON): frame intervals over the measured frames (median, p95, the share over 33.3 ms, hitches over twice the median),
// draw calls and triangles (median over the frames; shadow pass included), the governor's tier, units and structures, and
// the triangles each kind of unit or structure submits (R3D.trisByType: main pass and shadow pass).
// Every number is from this machine's browser: in a cloud container that is SwiftShader (software WebGL on the CPU), which
// shows what costs more and less, not what a phone's GPU does.
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const base = process.argv[2] || 'http://127.0.0.1:8765', mode = process.argv[3] || 'desktop', scene = process.argv[4] || 'bridge';
const frames = +(process.argv[5] || 300), q = process.argv[6] || '';
const SAVE = path.join(__dirname, 'fixtures', 'late-12m.sav');
const WARM = 60;
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = mode === 'phone' ? await browser.newContext({ ...devices['iPhone 13'] }) : await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  // Math.random seeded (mulberry32) from the first script on, and seeded again before the battle: the same battle every run
  await ctx.addInitScript(() => {
    let s = 1;
    window.__seed = (n) => { s = n >>> 0; };
    Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(`${base}/index.html?r3dstats${q ? '&' + q : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!(window.__ps && window.__ps.G), null, { timeout: 60000 });
  if (mode === 'make-save') {
    const text = await page.evaluate(() => {
      __seed(12); const ps = window.__ps;
      ps.startGame(1234);
      const sp = document.getElementById('splash'); if (sp) sp.remove();
      document.getElementById('menu').hidden = true;
      const real = update; window.update = () => {};   // (the game's own loop steps nothing meanwhile)
      const me = G.teams[G.me]; me.isAI = true; me.auto = true;
      for (let i = 0; i < 30 * 60 * 12 && !G.over; i++) real(1 / 30);
      me.isAI = false; me.auto = false;
      return SaveGame.freeze(G);
    });
    fs.mkdirSync(path.dirname(SAVE), { recursive: true });
    fs.writeFileSync(SAVE, zlib.gzipSync(text, { level: 9 }));
    console.log('wrote', SAVE, fs.statSync(SAVE).size, 'bytes');
    await browser.close(); return;
  }
  const save = scene === 'late' ? zlib.gunzipSync(fs.readFileSync(SAVE)).toString() : null;
  await page.evaluate(([scene, save]) => {
    __seed(7); const ps = window.__ps;
    ps.startGame(1234);
    const sp = document.getElementById('splash'); if (sp) sp.remove();
    document.getElementById('menu').hidden = true; G.paused = false;
    window.__real = update; window.update = () => {};   // the battle advances only with the frames, below
    if (scene === 'bridge') {
      const me = G.teams[G.me], foe = G.teams[1 - G.me];
      window.__tank = addUnit('htank', me, 19 * CELL, 37.5 * CELL); window.__tank2 = addUnit('htank', me, 17 * CELL, 39.5 * CELL);
      window.__foe = addUnit('htank', foe, 53 * CELL, 37.5 * CELL);
      for (let i = 0; i < 4; i++) addUnit('rifle', foe, (51 + i * 1.1) * CELL, (41 + (i % 2)) * CELL);
      revealCircle(36, 39, 24, G.fog[G.me]); G.shroudDirty = true;
      ps.commandMove([__tank, __tank2], 50.5 * CELL, 38.5 * CELL);
      for (let i = 0; i < 30 * 9; i++) __real(1 / 30);   // to the fight on the bridge
    } else {
      SaveGame.adopt(save, 80);
      G.seen.fill(1); G.shroudDirty = true; G.paused = false;
    }
    __seed(99);
    const z = innerWidth < 600 ? 1.9 : 2.2, fw = innerWidth < 600 ? innerWidth : innerWidth - 200;
    // the camera at frame k: over the tanks on the bridge; in the late game, a slow pan over the busiest base (the east one: its structures, defences and troops) and back
    window.__look = (k) => {
      let x, y;
      if (scene === 'bridge') { const a = [__tank, __tank2].filter((u) => u.alive); if (!a.length) return; x = a.reduce((s, u) => s + u.x, 0) / a.length + 40; y = a.reduce((s, u) => s + u.y, 0) / a.length; }
      else { const f = 0.5 - 0.5 * Math.cos(k / 400 * Math.PI * 2); x = (58 + 14 * f) * CELL; y = (34 + 10 * f) * CELL; }
      const [vx, vy] = toView(x, y);
      ps.cam.z = z; ps.cam.x = vx - fw / z / 2; ps.cam.y = vy - (innerHeight - 40) / z / 2;
    };
    window.__fr = []; window.__k = 0; let last = 0;
    const loop = (t) => {
      if (last) window.__fr.push([t - last, R3D.stats.calls, R3D.stats.tris, R3D.quality().level]);
      last = t; __k++;
      __real(1 / 30); __look(__k);
      requestAnimationFrame(loop);
    };
    __look(0);
    requestAnimationFrame(loop);
  }, [scene, save]);
  await page.waitForFunction((n) => window.__fr.length >= n, WARM, { timeout: 600000 });
  await page.evaluate(() => { window.__fr.length = 0; });
  await page.waitForFunction((n) => window.__fr.length >= n, frames, { timeout: 1800000 });
  const r = await page.evaluate((n) => {
    const fr = window.__fr.slice(0, n), iv = fr.map((f) => f[0]).sort((a, b) => a - b);
    const pc = (a, k) => a[Math.min(a.length - 1, Math.floor(a.length * k))];
    const med = pc(iv, 0.5), calls = fr.map((f) => f[1]).sort((a, b) => a - b), tris = fr.map((f) => f[2]).sort((a, b) => a - b);
    const units = G.entities.filter((e) => e.alive && (e.kind === 'unit' || e.kind === 'bld')).length;
    return { frames: fr.length, medianMs: +med.toFixed(1), p95Ms: +pc(iv, 0.95).toFixed(1), over33: +(iv.filter((v) => v > 33.4).length / iv.length).toFixed(3),
      hitches: iv.filter((v) => v > 2 * med).length, calls: pc(calls, 0.5), tris: pc(tris, 0.5), tier: fr[fr.length - 1][3], quality: R3D.quality(),
      units, gameT: +G.t.toFixed(1), parts: R3D.countTris ? R3D.countTris() : null, byType: R3D.trisByType ? R3D.trisByType() : null };
  }, frames);
  console.log(JSON.stringify({ base, mode, scene, q, ...r }));
  if (errs.length) console.log('ERRORS\n' + errs.slice(0, 10).join('\n'));
  await browser.close();
})();
