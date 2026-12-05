// Frame timing of the 3D view in real time (no fake clock): the staged bridge fight and a late-game battle, at a chosen
// quality, with a breakdown of the triangles each part of the scene submits. Every number is from this machine's browser:
// in a cloud container that is SwiftShader (software WebGL on the CPU), which shows what costs more and less, not what a
// phone's GPU does.
//   node r3d/tools/bench.js [url=http://127.0.0.1:8765] [desktop|phone] [bridge|late] [seconds=10] [query, e.g. r3dq=low]
const { chromium, devices } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:8765', mode = process.argv[3] || 'desktop', scene = process.argv[4] || 'bridge';
const secs = +(process.argv[5] || 10), q = process.argv[6] || '';
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = mode === 'phone' ? await browser.newContext({ ...devices['iPhone 13'] }) : await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(`${base}/index.html?r3dstats${q ? '&' + q : ''}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!(window.__ps && window.__ps.G), null, { timeout: 60000 });
  await page.evaluate((scene) => {
    const ps = window.__ps;
    ps.startGame(1234);
    const sp = document.getElementById('splash'); if (sp) sp.remove();
    document.getElementById('menu').hidden = true; G.paused = false;
    const me = G.teams[G.me], foe = G.teams[1 - G.me];
    if (scene === 'bridge') {
      window.__tank = addUnit('htank', me, 19 * CELL, 37.5 * CELL); window.__tank2 = addUnit('htank', me, 17 * CELL, 39.5 * CELL);
      window.__foe = addUnit('htank', foe, 53 * CELL, 37.5 * CELL);
      for (let i = 0; i < 4; i++) addUnit('rifle', foe, (51 + i * 1.1) * CELL, (41 + (i % 2)) * CELL);
      revealCircle(36, 39, 24, G.fog[G.me]); G.shroudDirty = true;
      ps.commandMove([__tank, __tank2], 50.5 * CELL, 38.5 * CELL);
      // jump ahead to the fight on the bridge
      for (let i = 0; i < 30 * 9; i++) update(1 / 30);
    } else {
      // both sides played by the computer, 12 minutes ahead
      me.isAI = true; me.auto = true;
      for (let i = 0; i < 30 * 60 * 12 && !G.over; i++) update(1 / 30);
      G.seen.fill(1); G.shroudDirty = true; me.isAI = false; me.auto = false;
    }
    window.__look = () => {
      let x, y;
      if (scene === 'bridge') { const a = [__tank, __tank2].filter((u) => u.alive); if (!a.length) return; x = a.reduce((s, u) => s + u.x, 0) / a.length + 40; y = a.reduce((s, u) => s + u.y, 0) / a.length; }
      else { const u = G.entities.find((e) => e.alive && e.kind === 'unit' && e.target && e.target.alive) || G.entities.find((e) => e.alive && e.kind === 'unit'); x = u.x; y = u.y; }
      const [vx, vy] = toView(x, y), z = innerWidth < 600 ? 1.9 : 2.2, fw = innerWidth < 600 ? innerWidth : innerWidth - 200;
      ps.cam.z = z; ps.cam.x = vx - fw / z / 2; ps.cam.y = vy - (innerHeight - 40) / z / 2;
    };
    __look();
    // every frame's interval, and what the 3D view drew
    window.__fr = []; let last = 0;
    const loop = (t) => { if (last) window.__fr.push([t - last, R3D.stats.calls, R3D.stats.tris, R3D.quality ? R3D.quality().level : -1]); last = t; if (scene === 'bridge') __look(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }, scene);
  await page.waitForTimeout(1500);   // settle: shaders compiled, first uploads done
  await page.evaluate(() => { window.__fr.length = 0; });
  await page.waitForTimeout(secs * 1000);
  const r = await page.evaluate(() => {
    const fr = window.__fr.slice(), iv = fr.map((f) => f[0]).sort((a, b) => a - b);
    const pc = (k) => iv[Math.min(iv.length - 1, Math.floor(iv.length * k))];
    const med = pc(0.5);
    const mid = fr[fr.length >> 1] || [];
    // what each part of the scene submits: draw once with each part hidden
    const world = R3D.world, parts = {};
    const R = R3D.renderer || null;
    if (world && R3D.countTris) Object.assign(parts, R3D.countTris());
    return { frames: fr.length, medianMs: +med.toFixed(1), p95Ms: +pc(0.95).toFixed(1), hitches: iv.filter((v) => v > 2 * med).length,
      calls: mid[1], tris: mid[2], level: mid[3], quality: R3D.quality ? R3D.quality() : null, units: R3D.stats.units, parts };
  });
  console.log(JSON.stringify({ base, mode, scene, q, ...r }));
  if (errs.length) console.log('ERRORS\n' + errs.slice(0, 10).join('\n'));
  await browser.close();
})();
