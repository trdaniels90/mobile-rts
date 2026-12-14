// Round 3 review pictures: the real game in the browser (1366 x 768, the game's own default zoom for that window), on Copper
// Bluffs. Every picture is the implemented game. Software-rendered: right to look at, says nothing about speed.
//   node tools/sim/round3-shots.js <repo> <out dir>
//  01-03  the same shelled crossing just after ten minutes of fire, 2.5 and 5 minutes later (weapon scars age, dug craters stay)
//  04-06  one battle's aftermath at Low, Standard and High
//  07-08  changing High to Low in mid-battle: at the change and 12 s later
//  09     Stop: a column stopped on the bridge with Auto Dispatch on, three minutes later
//  10-11  the Auto Dispatch button off and on (PC)
//  12     the diagnostics readout of the private PC test app (RH_BUILD.private and diag set for this page only)
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
(async () => {
  const [root0, out] = process.argv.slice(2); const root = path.resolve(root0); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  const open = async (init) => {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
    if (init) await ctx.addInitScript(init);
    const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
    await p.route(/fonts|supabase\.co|fly\.dev/, (r) => r.abort());
    await p.goto('file://' + root + '/index.html');
    await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    await p.evaluate(() => { amSetLevel('standard'); __ps.mapId = 'bluffs'; __ps.startGame(11); document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove(); });
    await p.waitForTimeout(3000);
    await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden; }, null, { timeout: 240000, polling: 500 });
    await p.evaluate(() => {
      clockFix = 0;
      for (const t of G.teams) { t.isAI = false; t.auto = false; } for (const f of G.fog) f.fill(1); G.seen = G.fog[G.me]; G.shroudDirty = true;
      for (const e of G.entities) if (e.kind === 'bld') e.hp = e.maxHp = 1e9;
      for (const e of G.entities) if (e.kind === 'unit') e.alive = false;
      const br = G.bridges[0], ux = br.b.x - br.a.x, uy = br.b.y - br.a.y, L = Math.hypot(ux, uy), dx = ux / L, dy = uy / L;
      window.S = { br, dx, dy, open: { x: br.b.x + dx * 330, y: br.b.y + dy * 330 } };
      S.near = (x, y) => cellCenter(nearestFreeCell(cellOfPos(Math.max(40, Math.min(WORLD - 40, x)), Math.max(40, Math.min(WORLD - 40, y))), 12));
      S.mk = (type, side, n, x, y, gap) => { const o = [], g = gap || 18; for (let i = 0; i < n; i++) { const q = S.near(x + (i % 5) * g, y + Math.floor(i / 5) * g), u = addUnit(type, G.teams[side], q.x, q.y); setGuard(u, u.x, u.y); u.staged = false; o.push(u); } return o; };
      S.ff = (s) => { for (let i = 0; i < Math.round(s * 30); i++) __ps.update(1 / 30); };
      S.clear = () => { for (const e of G.entities) if (e.kind === 'unit') e.alive = false; S.ff(0.2); };
      S.look = (x, y) => { const c = document.getElementById('game'), cam = __ps.cam, [X, Y] = toView(x, y); cam.x = X - c.clientWidth / cam.z / 2; cam.y = Y - c.clientHeight / cam.z / 2; };
      S.fight = (seed) => { let s = seed; const r = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; const o = S.open;
        const a = S.mk('mtank', 0, 8, o.x - 150, o.y - 40).concat(S.mk('rifle', 0, 12, o.x - 170, o.y + 40), S.mk('rocket', 0, 5, o.x - 190, o.y + 90));
        const e = S.mk('htank', 1, 6, o.x + 120, o.y - 40).concat(S.mk('rifle', 1, 14, o.x + 130, o.y + 40), S.mk('arty', 1, 3, o.x + 220, o.y));
        commandAttackMove(a, o.x + 150, o.y); commandAttackMove(e, o.x - 150, o.y); S.look(o.x, o.y); return r; };
    });
    return p;
  };
  const shot = async (p, name) => { await p.waitForTimeout(900); await p.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  let p = await open();
  // 01-03 a shelled crossing, then the fighting stops
  await p.evaluate(() => { const o = S.open; S.look(o.x, o.y); let s = 7; const r = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    for (let i = 0; i < 600 * 3; i++) { __ps.update(1 / 3 / 10); G.t += 1 / 3 - 1 / 30; amTick(1 / 3); const x = o.x + (r() - 0.5) * 520, y = o.y + (r() - 0.5) * 300, big = i % 40 === 0;
      if (big) craterAt(x, y, 9); else { scorch(G.tctx, x, y, 5 + r() * 5, (r() * 1e6) | 0); if (i % 2) crater(G.tctx, x + 3, y, 2 + r() * 2.5, (r() * 1e6) | 0, 0); } } });
  const cnt = () => p.evaluate(() => { const k = {}; for (const a of G.aftermath) if (G.t < a.t0 + a.life) k[a.k] = (k[a.k] || 0) + 1; return { items: k, marks: G.marks.length }; });
  console.log('after ten minutes of shelling', JSON.stringify(await cnt())); await shot(p, '01-shelled-crossing-at-once');
  await p.evaluate(() => { for (let i = 0; i < 300; i++) { G.t += 0.5; amTick(0.5); } }); console.log('2.5 min later', JSON.stringify(await cnt())); await shot(p, '02-shelled-crossing-2min30-later');
  await p.evaluate(() => { for (let i = 0; i < 300; i++) { G.t += 0.5; amTick(0.5); } }); console.log('5 min later', JSON.stringify(await cnt())); await shot(p, '03-shelled-crossing-5min-later-dug-craters-stay');
  await p.close();
  // 04-06 the same battle at each setting
  for (const [n, lv] of [['04', 'low'], ['05', 'standard'], ['06', 'high']]) {
    p = await open(); await p.evaluate((lv) => { amSetLevel(lv); S.fight(3); S.ff(55); S.clear(); S.ff(1); }, lv);
    console.log(lv, JSON.stringify(await cnt())); await shot(p, `${n}-aftermath-${lv}`); await p.close();
  }
  // 07-08 High to Low in the middle of a battle
  p = await open(); await p.evaluate(() => { amSetLevel('high'); S.fight(5); S.ff(40); S.mk('rifle', 0, 15, S.open.x - 150, S.open.y); S.mk('rifle', 1, 15, S.open.x + 150, S.open.y); S.ff(25); amSetLevel('low'); S.ff(0.6); });
  console.log('High to Low, at the change', JSON.stringify(await cnt())); await shot(p, '07-high-to-low-at-the-change');
  await p.evaluate(() => S.ff(12)); console.log('12 s later', JSON.stringify(await cnt())); await shot(p, '08-high-to-low-12s-later'); await p.close();
  // 09 Stop on the bridge with Auto Dispatch on; 10-11 the button
  p = await open();
  await shot(p, '10-auto-dispatch-off');
  const moved = await p.evaluate(() => { const br = S.br, me = G.teams[G.me]; const us = S.mk('mtank', G.me, 6, br.a.x - S.dx * 200, br.a.y - S.dy * 200); S.mk('mtank', G.me, 10, buildingsOf(G.me)[0].x + 80, buildingsOf(G.me)[0].y + 120).forEach((u) => { u.staged = true; u.manual = false; });
    commandMove(us, br.b.x + S.dx * 300, br.b.y + S.dy * 300); S.ff(7); commandStop(us); const at = us.map((u) => [u.x, u.y]); setAuto(me, true, null); S.ff(180);
    G.selection = us.slice(); S.look((br.a.x + br.b.x) / 2, (br.a.y + br.b.y) / 2); return { worst: Math.max(...us.map((u, i) => Math.hypot(u.x - at[i][0], u.y - at[i][1]) / CELL)), states: us.map(unitControl).join() }; });
  console.log('stopped column after 180 s with Auto Dispatch on: moved at most', moved.worst.toFixed(2), 'cells;', moved.states); await shot(p, '09-stopped-on-the-bridge-3min-auto-dispatch-on');
  await p.evaluate(() => { G.selection = []; }); await shot(p, '11-auto-dispatch-on'); await p.close();
  // 12 the private PC test app's readout
  p = await open('window.RH_BUILD = { private: "combat-r3", version: "", commit: "' + (process.env.COMMIT || '') + '", diag: true, pctest: true };');
  await p.evaluate(() => { S.fight(9); const us = G.entities.filter((u) => u.alive && u.kind === 'unit' && u.team === 0), es = G.entities.filter((u) => u.alive && u.kind === 'unit' && u.team === 1); commandAreaAttack(us, es); });
  await p.waitForTimeout(9000); await shot(p, '12-private-pc-app-diagnostics-readout'); console.log('page errors', JSON.stringify(p.errs)); await p.close();
  await b.close();
})();
