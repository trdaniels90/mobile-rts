// Camera zoom comparison (owner's list 2026-12-15, item 10): a Hard AI 2 v 2 on A Bridge Too Far (Rebels + Allies against Soviets + Allies),
// fast-forwarded, then the same base and army scenes at the PC's widest zoom today (z 2) and 15/25/35% farther; cells and units on screen,
// on-screen sizes and frame times (software rendering: compare zooms with each other only). Screenshots and <tag>.json in <out>.
// node tools/sim/zoom-compare.js <repo> <out> <W> <H> <dpr> <tag> [minutes]   (the owner's 4K at 150%: 2560 1440 1.5)
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
(async () => {
  const [root0, out, W, H, dpr, tag, mins] = process.argv.slice(2); const root = path.resolve(root0); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +dpr });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts|supabase\.co|fly\.dev/, (r) => r.abort());
  await p.goto('file://' + root + '/index.html');
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  await p.evaluate(() => {
    __ps.mapId = 'bridge';
    __ps.startGame(4242, [{ faction: 'rebels', ally: 0, ai: true, diff: 'hard' }, { faction: 'soviets', ally: 1, ai: true, diff: 'hard' }, { faction: 'allies', ally: 0, ai: true, diff: 'hard' }, { faction: 'allies', ally: 1, ai: true, diff: 'hard' }]);
    document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove();
  });
  await p.waitForTimeout(3000);
  await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden; }, null, { timeout: 240000, polling: 500 });
  const t0 = Date.now();
  for (let m = 0; m < +(mins || 9); m++) await p.evaluate(() => { clockFix = 0; for (let i = 0; i < 30 * 60; i++) __ps.update(1 / 30); });
  console.log('fast-forward', Math.round((Date.now() - t0) / 1000), 's');
  const info = await p.evaluate(() => {
    for (const f of G.fog) f.fill(1); G.seen = G.fog[G.me]; G.shroudDirty = true;
    G.paused = true;
    const units = G.entities.filter((e) => e.alive && e.kind === 'unit' && !e.def.harvester && e.cls !== 'air');
    // the densest spot: the unit with the most others within 10 cells
    let best = null, bn = -1;
    for (const u of units) { let n = 0; for (const v of units) if (Math.abs(v.x - u.x) < 240 && Math.abs(v.y - u.y) < 240) n++; if (n > bn) { bn = n; best = u; } }
    const cy = G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld' && (e.type === 'cy' || e.type === 'hq')) || G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld');
    window.__Z = { base: { x: cy.x + 40, y: cy.y - 30 }, army: { x: best.x, y: best.y } };
    return { t: Math.round(G.t), units: units.length, armyN: bn, z: __ps.cam.z, inf: units.filter((u) => u.cls === 'inf').length };
  });
  console.log(tag, JSON.stringify(info));
  const Z0 = 2, zs = [['current', Z0], ['15', Z0 / 1.15], ['25', Z0 / 1.25], ['35', Z0 / 1.35]], rows = [];
  for (const scene of ['base', 'army']) for (const [k, z] of zs) {
    const m = await p.evaluate(([scene, z]) => {
      const cam = __ps.cam, c = document.getElementById('game'), Wc = c.clientWidth, Hc = c.clientHeight;
      cam.z = z; const [X, Y] = toView(__Z[scene].x, __Z[scene].y); cam.x = X - Wc / cam.z / 2; cam.y = Y - Hc / cam.z / 2;
      // cells on screen, and how big things are on screen (CSS px)
      let cells = 0; for (let y = 0; y < MAP; y++) for (let x = 0; x < MAP; x++) { const [vx, vy] = toView((x + 0.5) * CELL, (y + 0.5) * CELL); if (vx > cam.x && vx < cam.x + Wc / z && vy > cam.y && vy < cam.y + Hc / z) cells++; }
      const vis = G.entities.filter((e) => { if (!e.alive || e.kind !== 'unit') return false; const [vx, vy] = toView(e.x, e.y); return vx > cam.x && vx < cam.x + Wc / z && vy > cam.y && vy < cam.y + Hc / z; });
      return { z: cam.z, cells, units: vis.length, inf: vis.filter((e) => e.cls === 'inf').length, infTapR: +(UNIT_DEFS.rifle.r * z).toFixed(1), tankLen: Math.round(UNIT_DEFS.mtank.size.len * z), cellPx: +(CELL * z).toFixed(1), screenW: Wc };
    }, [scene, z]);
    await p.waitForTimeout(400);
    // frame time over 2 s (software rendering: compare between zooms only)
    const ft = await p.evaluate(() => new Promise((res) => { const ts = []; let last = performance.now(); const f = (n) => { ts.push(n - last); last = n; if (ts.length < 40) requestAnimationFrame(f); else { ts.sort((a, b) => a - b); res({ med: +ts[20].toFixed(1), p95: +ts[37].toFixed(1) }); } }; requestAnimationFrame(f); }));
    const fn = `${tag}-${scene}-${k}.png`; await p.screenshot({ path: path.join(out, fn) });
    rows.push({ scene, k, ...m, ...ft });
  }
  console.log(JSON.stringify(rows));
  fs.writeFileSync(path.join(out, tag + '.json'), JSON.stringify({ info, rows }, null, 1));
  console.log('errors', errs.length ? errs.slice(0, 3) : 'none');
  await b.close();
})();
