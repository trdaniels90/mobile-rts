// Lightweight checks of a pre-rendered vehicle in play: six Heavy Tanks and six Medium Tanks sent to one point each (how close
// the game packs them: their collision circles, data.js r, not their pictures), a screenshot of both groups, and the
// build-menu pictures (Soviet main and teammate colours, then the Allies'). Served over http.
//   node tools/blender/preview/overlap.js <out prefix>
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html');
  await p.waitForFunction(() => typeof RHVeh !== 'undefined' && RHVeh.ready('htank'), null, { timeout: 40000 });
  await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
  await p.evaluate(() => { document.querySelector('#maps [data-map="lakes"]').click(); document.querySelector('#maps [data-map-go]').click(); });
  await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 120000 });
  await p.evaluate(() => {
    const sp = document.getElementById('splash'); if (sp) sp.remove();
    newWorld('soviets', 'normal', 7, 0, false, 'lakes');
    const me = G.teams[G.me], base = G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld');
    window.__g = {};
    for (const [t, dx] of [['htank', -110], ['mtank', 110]]) {
      const us = []; for (let k = 0; k < 6; k++) us.push(addUnit(t, me, base.x + dx + (k % 3) * 40 - 40, base.y + 150 + Math.floor(k / 3) * 40));
      commandMove(us, base.x + dx, base.y + 120); window.__g[t] = us;
    }
    for (let i = 0; i < NCELLS; i++) G.seen[i] = 1;
    const c = __ps.cam, [vx, vy] = toView(base.x, base.y + 120); c.x = vx - innerWidth / c.z / 2; c.y = vy - innerHeight * 0.55 / c.z;
  });
  await p.waitForTimeout(14000);
  const r = await p.evaluate(() => {
    const o = {};
    for (const t of ['htank', 'mtank']) {
      const us = window.__g[t]; let mn = 1e9, sum = 0;
      for (const a of us) { let m = 1e9; for (const c of us) if (c !== a) m = Math.min(m, Math.hypot(a.x - c.x, a.y - c.y)); mn = Math.min(mn, m); sum += m; }
      o[t] = { closest: +mn.toFixed(1), meanNearest: +(sum / us.length).toFixed(1), r: us[0].def.r, moving: us.filter((u) => u.moving).length };
    }
    return o;
  });
  await p.screenshot({ path: process.argv[2] + '-groups.png' });
  const cams = await p.evaluate(() => ['soviets', 'allies'].map((f) => [0, 1].map((v) => RHVeh.cameo('htank', f, v) || cameoURL('htank', f, v))).flat());
  require('fs').writeFileSync(process.argv[2] + '-cameos.html', cams.map((u) => `<img src="${u}" style="width:256px;margin:4px">`).join(''));
  const cam = cams.map((u) => (u ? u.length : 0));
  console.log(JSON.stringify(r), 'cameo', cam, errs.length ? errs : 'no errors');
  await b.close();
})();
