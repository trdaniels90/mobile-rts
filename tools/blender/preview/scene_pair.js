// Approval preview (workflow step 5): a new vehicle's renders beside the in-game Medium Tank in a real battle, on the map's
// own terrain, PC and iPhone. The Medium Tanks are drawn by the game (their packed sheets, rhveh.js); the new vehicle's whole
// pictures (R 4, with their shadow layers) stand in for the unit `--as` (test harness only: hullSprite wrapped in the page).
//   node tools/blender/preview/scene_pair.js <http base of the repo> <render dir> <out prefix> [--as htank] [--dirs 0,1,3] [--map river] [--zoom-pc z] [--zoom-iphone z]
// <render dir>: dir<i>_<name>.png and _shadow.png for the listed directions (the vehicle script's concept or preview mode).
const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), [base, dir, out] = args, opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const zoomFor = (n) => opt('--zoom-' + n, null);
const as = opt('--as', 'htank'), dirs = opt('--dirs', '0,1,3').split(',').map(Number), map = opt('--map', 'river');
const names = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
const pics = dirs.map((i) => [i, ...['', '_shadow'].map((s) => 'data:image/png;base64,' + fs.readFileSync(path.join(dir, `dir${i}_${names[i]}${s}.png`)).toString('base64'))]);
(async () => {
  const b = await chromium.launch();
  for (const [name, ctxOpts] of [['pc', { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 }], ['iphone', { ...devices['iPhone 13 landscape'] }]]) {
    const ctx = await b.newContext(ctxOpts), p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto(base + '/index.html');
    await p.waitForFunction(() => typeof RHVeh !== 'undefined' && RHVeh.ready('mtank'), null, { timeout: 30000 });
    await p.evaluate(async ([pics, as]) => {
      const R = 4, load = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.src = src; });
      const set = {};
      for (const [i, a, s] of pics) {
        const img = await load(a), sh = await load(s), c = document.createElement('canvas'), d = document.createElement('canvas');
        c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
        d.width = sh.width; d.height = sh.height; d.getContext('2d').drawImage(sh, 0, 0);
        const o = -img.width / 2 / R, q = -img.height / 2 / R;
        c._ox = o; c._oy = q; c._k = R; d._ox = o; d._oy = q; d._k = R;
        set[i] = { img: c, ox: o, oy: q, sh: d, sox: o, soy: q };
      }
      const oh = hullSprite, ot = turretSprite, ob = barrelSprite, pick = (u) => set[((Math.round(u.face / (Math.PI / 4)) % 8) + 8) % 8];
      hullSprite = (u, pal) => (u.def.type === as && pick(u)) || oh(u, pal);
      turretSprite = (u, pal) => (u.def.type === as && pick(u) ? null : ot(u, pal));
      barrelSprite = (u, pal) => (u.def.type === as && pick(u) ? null : ob(u, pal));
    }, [pics, as]);
    await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
    await p.evaluate((map) => { const m = document.querySelector(`#maps [data-map="${map}"]`); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); }, map);
    await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 120000 });
    await p.evaluate(([as, dirs, map, zoom]) => {
      const sp = document.getElementById('splash'); if (sp) sp.remove();
      const native = Math.random; let s = 4242; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      MAPS[map].daynight = false;
      newWorld('allies', 'normal', 4242, 0, false, map);
      Math.random = native;
      const me = G.teams[G.me], base = G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld');
      const x0 = base.x - 40, y0 = base.y + 100;
      dirs.forEach((f, k) => {   // each direction: the Medium Tank, then the new vehicle beside it (one row each)
        [['mtank', 0], [as, 34]].forEach(([t, dx]) => {
          const u = addUnit(t, me, x0 + dx + k * 12, y0 + k * 34); u.face = u.tface = f * Math.PI / 4; setGuard(u, u.x, u.y);
        });
      });
      for (let k = 0; k < 4; k++) { const u = addUnit('rifle', me, x0 + 80 + k * 8, y0 + 10 + (k % 2) * 6); u.face = 1; setGuard(u, u.x, u.y); }
      for (let i = 0; i < NCELLS; i++) G.seen[i] = 1;
      G.paused = true;
      const c = __ps.cam, z = zoom ? +zoom : c.z, [vx, vy] = toView(x0 + 30, y0 + 30); c.z = z;
      c.x = vx - innerWidth / z / 2; c.y = vy - innerHeight * 0.5 / z;
    }, [as, dirs, map, zoomFor(name)]);
    await p.waitForTimeout(3500);
    await p.screenshot({ path: `${out}-${name}.png` });
    console.log(name, errs.length ? errs : 'no errors');
    await ctx.close();
  }
  await b.close();
})();
