// Twin-gun check (lightweight regression, RA2 build): for each pre-rendered vehicle with two gun layers (the Heavy Tank and
// the Mammoth), every hull facing (32) with the turret at its own facing and turned 8 and 19 facings away, in the vehicle's
// native colours and another side's: the frame the game hands art.js for each gun (rhveh.js RHVeh.guns) must be that gun's
// own packed frame (manifest frames[layer][turret facing]: the offset exactly, the size at the frame's scale). Catches the
// frame-cache collision fixed on 2026-12-01 ('barrel' facing 20-29 and 'barrel2' facing 0-9 shared keys). Also writes, with
// an out prefix, a screenshot row of each vehicle at the eight directions in a battle (both guns visible, no overlap).
// Served over http (python3 -m http.server 8765 --bind 127.0.0.1, from the repo).
//   node tools/blender/preview/twin_guns.js [<out prefix>] [--types htank,mammoth]
const { chromium } = require('playwright');
const args = process.argv.slice(2), out = args[0] && !args[0].startsWith('--') ? args[0] : null;
const types = (args.includes('--types') ? args[args.indexOf('--types') + 1] : 'htank,mammoth').split(',');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html');
  await p.waitForFunction((ts) => typeof RHVeh !== 'undefined' && ts.every((t) => RHVeh.ready(t)), types, { timeout: 60000 });
  await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
  await p.evaluate(() => { const m = document.querySelector('#maps [data-map="lakes"]'); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); });
  await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 120000 });
  await p.evaluate(() => { const sp = document.getElementById('splash'); if (sp) sp.remove(); const dp = document.getElementById('deploying'); if (dp) dp.style.display = 'none'; G.paused = true; });
  let bad = 0;
  for (const type of types) {
    for (const palKey of ['soviets', 'allies']) {
      const want = async () => p.evaluate(([type, palKey]) => {   // ask for every frame once (the game makes a set on first use)
        const u = window.__u || (window.__u = addUnit(type, G.teams[G.me], 0, 0)); u.def = UNIT_DEFS[type]; u.type = type;
        const pal = G.teams.map((t) => t.pal).find((q) => q.key === palKey); for (let i = 0; i < 32; i++) { u.face = u.tface = i * Math.PI / 16; vehGuns(u, pal); }
      }, [type, palKey]);
      await want(); await p.waitForTimeout(3000); await want();
      const r = await p.evaluate(([type, palKey]) => {
        const u = window.__u, pal = G.teams.map((t) => t.pal).find((q) => q.key === palKey), man = RHVeh.man(type), res = { checked: 0, bad: [] };
        for (let i = 0; i < 32; i++) for (const dt of [0, 8, 19]) {
          const j = (i + dt) % 32; u.face = i * Math.PI / 16; u.tface = j * Math.PI / 16;
          const gs = vehGuns(u, pal);
          if (!gs || gs.length !== man.guns.length) { res.bad.push(`hull ${i} turret ${j}: ${gs ? gs.length : 'no'} gun frames`); continue; }
          gs.forEach((g, n) => {
            const f = man.frames[man.guns[n].layer][j], im = g.s.img, k = im.width / f[2];
            res.checked++;
            if (g.s.ox !== f[4] || g.s.oy !== f[5] || Math.abs(im.height / f[3] - k) > 0.05 || g.side !== man.guns[n].side)
              res.bad.push(`hull ${i} turret ${j} ${man.guns[n].layer}: frame ${im.width}x${im.height} at (${g.s.ox}, ${g.s.oy}), want ${f[2]}x${f[3]} at (${f[4]}, ${f[5]})`);
          });
        }
        window.__u.alive = false; G.entities = G.entities.filter((e) => e !== window.__u); window.__u = null;
        return res;
      }, [type, palKey]);
      bad += r.bad.length;
      console.log(`${type} (${palKey} colours): ${r.checked} gun frames checked, ${r.bad.length ? r.bad.length + ' wrong: ' + r.bad.slice(0, 6).join('; ') : 'all correct'}`);
    }
  }
  if (out) {   // the eight directions in a battle, each vehicle a row, cropped round each unit
    const pos = await p.evaluate((types) => {
      newWorld('soviets', 'normal', 4242, 0, false, 'lakes'); G.paused = true;
      const me = G.teams[G.me], base = G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld'), us = [];
      const x0 = base.x + 60, y0 = base.y + 260;   // (a screen row per vehicle: world (+d, -d) is across the screen)
      types.forEach((t, r) => { for (let k = 0; k < 8; k++) { const u = addUnit(t, me, x0 - 140 + k * 40 + r * 55, y0 + 140 - k * 40 + r * 55); u.face = u.tface = k * Math.PI / 4; us.push(u); } });
      for (let i = 0; i < NCELLS; i++) G.seen[i] = 1;
      const c = __ps.cam; c.z = 2; const [vx, vy] = toView(x0 + 27, y0 + 27); c.x = vx - innerWidth / c.z / 2; c.y = vy - innerHeight / c.z / 2; window.__cam = { x: c.x, y: c.y, z: c.z };
      return true;
    }, types);
    await p.waitForTimeout(4000);
    const shots = await p.evaluate(() => { Object.assign(__ps.cam, window.__cam); const c = __ps.cam, r = document.querySelector('canvas').getBoundingClientRect();
      return G.entities.filter((e) => e.alive && e.kind === 'unit' && e.def.size && e.def.size.twin).map((u) => { const [x, y] = toView(u.x, u.y); return { t: u.type, k: Math.round(u.face / (Math.PI / 4)), sx: r.left + (x - c.x) * c.z, sy: r.top + (y - c.y) * c.z }; }); });
    await p.waitForTimeout(500); await p.screenshot({ path: out + '-battle.png' });
    require('fs').writeFileSync(out + '-battle.json', JSON.stringify(shots));
  }
  console.log(bad ? `FAIL: ${bad} wrong gun frames` : 'twin guns: every gun frame correct', errs.length ? errs : 'no errors');
  await b.close(); process.exit(bad || errs.length ? 1 : 0);
})();
