// Lightweight checks of a pre-rendered vehicle in play: six Heavy Tanks and six Medium Tanks sent to one point each (how close
// the game packs them: their collision circles, data.js r, not their pictures), a screenshot of both groups, and the
// build-menu pictures (Soviet main and teammate colours, then the Allies'). Served over http.
//   node tools/blender/preview/overlap.js <out prefix> [--types htank,mtank] [--faction soviets] [--device 'iPhone 13 landscape']
// (the first type's group is selected, to show its selection markers and health bars; its build-menu pictures are shown)
const { chromium, devices } = require('playwright');
const args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const types = opt('--types', 'htank,mtank').split(','), faction = opt('--faction', 'soviets'), device = opt('--device', null);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
  const p = await (await b.newContext(device ? { ...devices[device] } : { viewport: { width: 1280, height: 720 } })).newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html');
  await p.waitForFunction((types) => typeof RHVeh !== 'undefined' && types.every((t) => RHVeh.ready(t)), types, { timeout: 40000 });
  await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
  await p.evaluate(() => { document.querySelector('#maps [data-map="lakes"]').click(); document.querySelector('#maps [data-map-go]').click(); });
  await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 120000 });
  await p.evaluate(([types, faction]) => {
    const sp = document.getElementById('splash'); if (sp) sp.remove();
    newWorld(faction, 'normal', 7, 0, false, 'lakes');
    const me = G.teams[G.me], base = G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld');
    window.__g = {};
    for (const [t, dx] of [[types[0], -110], [types[1], 110]]) {
      const us = []; for (let k = 0; k < 6; k++) us.push(addUnit(t, me, base.x + dx + (k % 3) * 40 - 40, base.y + 150 + Math.floor(k / 3) * 40));
      commandMove(us, base.x + dx, base.y + 120); window.__g[t] = us;
    }
    for (let i = 0; i < NCELLS; i++) G.seen[i] = 1;
    G.selection = window.__g[types[0]].slice();
    const c = __ps.cam, [vx, vy] = toView(base.x, base.y + 120); c.x = vx - innerWidth / c.z / 2; c.y = vy - innerHeight * 0.55 / c.z;
  }, [types, faction]);
  await p.waitForTimeout(14000);
  const r = await p.evaluate((types) => {
    const o = {};
    for (const t of types) {
      const us = window.__g[t]; let mn = 1e9, sum = 0;
      for (const a of us) { let m = 1e9; for (const c of us) if (c !== a) m = Math.min(m, Math.hypot(a.x - c.x, a.y - c.y)); mn = Math.min(mn, m); sum += m; }
      o[t] = { closest: +mn.toFixed(1), meanNearest: +(sum / us.length).toFixed(1), r: us[0].def.r, moving: us.filter((u) => u.moving).length };
    }
    o.selected = G.selection.length;
    return o;
  }, types);
  await p.evaluate(() => { const dp = document.getElementById('deploying'); if (dp) dp.style.display = 'none'; });   // (as fidelity.js and battle.js: a paused battle's Loading card can stay over the shot)
  await p.screenshot({ path: process.argv[2] + '-groups.png' });
  const cams = await p.evaluate((t0) => ['soviets', 'allies'].map((f) => [0, 1].map((v) => RHVeh.cameo(t0, f, v) || cameoURL(t0, f, v))).flat(), types[0]);
  require('fs').writeFileSync(process.argv[2] + '-cameos.html', cams.map((u) => `<img src="${u}" style="width:256px;margin:4px">`).join(''));
  const cam = cams.map((u) => (u ? u.length : 0));
  console.log(JSON.stringify(r), 'cameo', cam, errs.length ? errs : 'no errors');
  await b.close();
})();
