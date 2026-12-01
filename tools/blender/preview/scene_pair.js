// Approval preview (workflow step 5): a new vehicle's renders beside the in-game Medium Tank in a real battle, on the map's
// own terrain, PC and iPhone. The Medium Tanks are drawn by the game (their packed sheets, rhveh.js); the new vehicle's whole
// pictures (R 4, with their shadow layers) stand in for the unit `--as` (test harness only: hullSprite wrapped in the page).
//   node tools/blender/preview/scene_pair.js <http base of the repo> <render dir[,dir...]> <out prefix> [--as htank] [--dirs 0,1,3]
//        [--map lakes] [--clock 0.74] [--zoom-pc z] [--zoom-iphone z] [--refs mtank] [--spacing 26] [--pc pc2|pc1]
// --refs: the game-drawn vehicles first in each row (their packed sheets; Soviet types on the Soviet side, in its own red);
// --spacing: game px between them along the row; --y0, --x0: the rows' place from the base (default 100 below, 40 left); --lift: game px the
// ground there is raised on screen (hills: the units are drawn that much higher than their ground position); --pc pc1: a 1440 x 900 screen at 1x (default pc2: 1280 x 720 at 2x).
// --steady: steady 60 fps frame times (the canvas at the device's normal resolution, not lowered by autoRes).
// Prints each device's measured scale: CSS px a game px (the camera's zoom), the canvas's px a CSS px and the device's.
// <render dir>: dir<i>_<name>.png and _shadow.png for the listed directions (the vehicle script's concept or preview mode);
// several (e.g. two revisions) stand in a row after the Medium Tank. --clock: a time of day (0.5 noon, 0.74 dusk; the map's
// day and night turned on); without it, no day and night. Writes <out>-pc.png and <out>-iphone.png, cropped to the tanks.
const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), [base, dir, out] = args, opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const zoomFor = (n) => opt('--zoom-' + n, null);
const as = opt('--as', 'htank'), dirs = opt('--dirs', '0,1,3').split(',').map(Number), map = opt('--map', 'lakes');
const names = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
const clock = opt('--clock', null);
const refs = opt('--refs', 'mtank').split(','), spacing = +opt('--spacing', 26), pcDev = opt('--pc', 'pc2');
const pics = dir.split(',').map((d) => dirs.map((i) => [i, ...['', '_shadow'].map((s) => 'data:image/png;base64,' + fs.readFileSync(path.join(d, `dir${i}_${names[i]}${s}.png`)).toString('base64'))]));
(async () => {
  const b = await chromium.launch();
  for (const [name, ctxOpts] of [['pc', pcDev === 'pc1' ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 }], ['iphone', { ...devices['iPhone 13 landscape'] }]]) {
    const ctx = await b.newContext(ctxOpts), p = await ctx.newPage(), errs = [];
    // --steady: frame times as a steady 60 fps (the emulator's slow software frames would make ui.js autoRes lower the
    // canvas to 1.5 px a CSS px, which a real iPhone 13 does not do at the start of a battle). Drawing only.
    if (args.includes('--steady')) await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); let t = performance.now(); window.requestAnimationFrame = (cb) => raf(() => { t += 16.7; cb(t); }); });
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto(base + '/index.html');
    await p.waitForFunction(() => typeof RHVeh !== 'undefined' && RHVeh.ready('mtank'), null, { timeout: 30000 });
    await p.evaluate(async ([pics, as]) => {
      const R = 4, load = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.src = src; });
      const sets = [];
      for (const ps of pics) for (const [i, a, s] of ps) {
        const set = sets[pics.indexOf(ps)] || (sets[pics.indexOf(ps)] = {});
        const img = await load(a), sh = await load(s), c = document.createElement('canvas'), d = document.createElement('canvas');
        c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
        d.width = sh.width; d.height = sh.height; d.getContext('2d').drawImage(sh, 0, 0);
        const o = -img.width / 2 / R, q = -img.height / 2 / R;
        c._ox = o; c._oy = q; c._k = R; d._ox = o; d._oy = q; d._k = R;
        set[i] = { img: c, ox: o, oy: q, sh: d, sox: o, soy: q };
      }
      const oh = hullSprite, ot = turretSprite, ob = barrelSprite, pick = (u) => u._set !== undefined && sets[u._set][((Math.round(u.face / (Math.PI / 4)) % 8) + 8) % 8];
      hullSprite = (u, pal) => (u.def.type === as && pick(u)) || oh(u, pal);
      turretSprite = (u, pal) => (u.def.type === as && pick(u) ? null : ot(u, pal));
      barrelSprite = (u, pal) => (u.def.type === as && pick(u) ? null : ob(u, pal));
    }, [pics, as]);
    await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
    await p.evaluate((map) => { const m = document.querySelector(`#maps [data-map="${map}"]`); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); }, map);
    await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 120000 });
    const clip = await p.evaluate(([as, dirs, map, zoom, clock, nsets, refs, spacing, y0off, x0off, lift]) => {
      const sp = document.getElementById('splash'); if (sp) sp.remove();
      const dp = document.getElementById('deploying'); if (dp) dp.style.display = 'none';   // (as fidelity.js: a paused battle never takes its Loading card down)
      const native = Math.random; let s = 4242; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      if (clock !== null) { MAPS[map].daynight = true; MAPS[map].clock = +clock; } else MAPS[map].daynight = false;
      newWorld('allies', 'normal', 4242, 0, false, map);
      Math.random = native;
      const me = G.teams[G.me], base = G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld');
      const x0 = base.x + x0off, y0 = base.y + y0off;
      const us = [];
      const foe = G.teams.find((t) => t.id !== G.me && t.faction === 'soviets'), sovT = (t) => UNIT_DEFS[t] && UNIT_DEFS[t].factions && UNIT_DEFS[t].factions[0] === 'soviets';
      dirs.forEach((f, k) => {   // each direction: the reference vehicles (default the Medium Tank), then each set of renders beside it (one row each)
        for (let j = -refs.length; j < nsets; j++) {
          const t = j < 0 ? refs[j + refs.length] : as, i = j + refs.length, d = spacing / 26 * 31;
          const u = addUnit(t, sovT(t) && foe ? foe : me, x0 + i * spacing + k * d, y0 + k * d - i * spacing); u.face = u.tface = f * Math.PI / 4; setGuard(u, u.x, u.y);
          if (j >= 0) u._set = j;
          us.push(u);
        }
      });
      for (let k = 0; k < 4; k++) { const u = addUnit('rifle', me, x0 - 30 + k * 6, y0 + 6 + k * 6); u.face = 1; setGuard(u, u.x, u.y); us.push(u); }
      for (let i = 0; i < NCELLS; i++) G.seen[i] = 1;
      G.paused = true;
      const c = __ps.cam, z = zoom ? +zoom : c.z, vs = us.map((u) => toView(u.x, u.y)); c.z = z;
      const vx = (Math.min(...vs.map((v) => v[0])) + Math.max(...vs.map((v) => v[0]))) / 2, vy = (Math.min(...vs.map((v) => v[1])) + Math.max(...vs.map((v) => v[1]))) / 2 + 2;
      c.x = vx - innerWidth / z / 2; c.y = vy - lift - innerHeight * 0.5 / z;
      window.__camSet = { x: c.x, y: c.y, z };   // (re-applied before the screenshot: the battle's start may re-centre the camera on the base)
      const sc = us.map((u) => { const [x, y] = toView(u.x, u.y); return [(x - c.x) * z, (y - lift - c.y) * z]; });
      const X0 = Math.min(...sc.map((q) => q[0])) - 18 * z, X1 = Math.max(...sc.map((q) => q[0])) + 18 * z;
      const Y0 = Math.min(...sc.map((q) => q[1])) - 16 * z, Y1 = Math.max(...sc.map((q) => q[1])) + 24 * z;
      const cv = document.querySelector('canvas'); window.__scale = { cssPerGamePx: z, canvasPerCss: cv ? cv.width / cv.clientWidth : null, devicePixelRatio, base: [Math.round(base.x), Math.round(base.y)], world: WORLD };
      return { x: Math.max(0, X0), y: Math.max(0, Y0), width: Math.min(innerWidth, X1) - Math.max(0, X0), height: Math.min(innerHeight, Y1) - Math.max(0, Y0) };
    }, [as, dirs, map, zoomFor(name), clock, pics.length, refs, spacing, +opt('--y0', 100), +opt('--x0', -40), +opt('--lift', 0)]);
    await p.waitForTimeout(3500);
    await p.evaluate(() => { const c = __ps.cam, k = window.__camSet; c.x = k.x; c.y = k.y; c.z = k.z; }); await p.waitForTimeout(600);
    await p.screenshot({ path: `${out}-${name}.png`, clip });
    console.log(name, errs.length ? errs : 'no errors', JSON.stringify(await p.evaluate(() => window.__scale)));
    await ctx.close();
  }
  await b.close();
})();
