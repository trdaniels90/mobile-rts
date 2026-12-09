// A whole skirmish in the 3D view: Skirmish -> Start through the real menus (Copper Bluffs is the only map), then the
// computer plays your side too (G.teams[me].isAI) and the battle is fast-forwarded (update() in steps) while the 3D view
// keeps drawing between steps, until a side wins (the debrief opens) or `minutes` of battle pass. Shots every 3 minutes.
// Counts errors from every guarded part of the frame (Report.oops), so a renderer failure anywhere in a battle shows.
//   node r3d/tools/loop.js <out dir> [minutes]   (serve the repo on 127.0.0.1:8765 first)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const out = process.argv[2] || 'loop', minutes = +(process.argv[3] || 30);
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.clock.install();
  await page.goto('http://127.0.0.1:8765/index.html', { waitUntil: 'load' });
  for (let i = 0; i < 300; i++) { await page.clock.runFor(50); if (await page.evaluate(() => !!(window.__ps && window.__ps.G))) break; }
  await page.evaluate(() => { const sp = document.getElementById('splash'); if (sp) sp.remove(); window.__oops = []; const o = Report.oops; Report.oops = (w, e) => { window.__oops.push(w + ': ' + (e && e.stack || e)); return o.call(Report, w, e); }; });
  await page.click('#startBtn');
  await page.clock.runFor(500);
  await page.screenshot({ path: path.join(out, 'lobby.png') });
  await page.click('[data-map-go]');
  for (let i = 0; i < 400; i++) { await page.clock.runFor(100); if (await page.evaluate(() => __ps.mission && G && document.getElementById('menu').hidden)) break; }
  const start = await page.evaluate(() => ({ map: G.mapId, mission: __ps.mission, sides: G.teams.map((t) => t.faction + (t.isAI ? ' (computer)' : ' (you)')) }));
  console.log('started', JSON.stringify(start));
  await page.clock.runFor(3000);
  await page.screenshot({ path: path.join(out, 'start.png') });
  await page.evaluate(() => { const me = G.teams[G.me]; me.isAI = true; me.auto = true; if (!me.credits) me.credits = 10000; G.seen.fill(1); G.shroudDirty = true; });
  let lastShot = 0;
  for (let k = 0; k < minutes * 6; k++) {   // 10 s of battle a turn, then 2 drawn frames
    const st = await page.evaluate(() => { for (let i = 0; i < 300 && !G.over; i++) update(1 / 30); return { t: G.t, over: !!G.over, n: G.entities.filter((e) => e.alive).length,
      fight: (() => { const u = G.entities.find((e) => e.alive && e.kind === 'unit' && e.target && e.target.alive); return u ? [u.x, u.y] : null; })() }; });
    if (st.fight) await page.evaluate(([x, y]) => { const [vx, vy] = toView(x, y); __ps.cam.z = 1.6; __ps.cam.x = vx - 540 / 1.6; __ps.cam.y = vy - 340 / 1.6; }, st.fight);
    await page.clock.runFor(70);
    if (st.t - lastShot >= 180 || st.over) { lastShot = st.t; await page.screenshot({ path: path.join(out, `t${String(Math.round(st.t / 60)).padStart(2, '0')}m.png`) }); const rs = await page.evaluate(() => R3D.stats); console.log(`t ${(st.t / 60).toFixed(1)} min, ${st.n} alive, ${rs.calls} draw calls, ${(rs.tris / 1000).toFixed(0)}k triangles${st.over ? ', OVER' : ''}`); }
    if (st.over) break;
  }
  // no winner yet (computer against computer can stalemate): end it by force, so the win check and debrief run in 3D too
  const forced = await page.evaluate(() => { if (G.over) return false; for (const e of G.entities) if (e.alive && e.team !== G.me) kill(e); for (let i = 0; i < 90 && !G.over; i++) update(1 / 30); return true; });
  if (forced) console.log('no winner after ' + minutes + ' min: the other side destroyed by the test (forced end)');
  await page.clock.runFor(4000);
  const tri = await page.evaluate(() => R3D.stats);
  const end = await page.evaluate(() => ({ over: G.over && { winner: G.over.winner, how: G.over.how, t: Math.round(G.over.t) }, debrief: !!document.querySelector('.db-wrap:not([hidden]), #debrief:not([hidden])'), oops: window.__oops.filter((o) => !/^stuck/.test(o)).slice(0, 8) }));
  await page.screenshot({ path: path.join(out, 'end.png') });
  console.log(JSON.stringify(end, null, 1)); console.log('3D view at the end of the battle', JSON.stringify(tri));
  if (errs.length) console.log('PAGE ERRORS:\n' + errs.slice(0, 10).join('\n'));
  await browser.close();
})();
