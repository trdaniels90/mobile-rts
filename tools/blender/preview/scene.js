// Gameplay preview of the Blender tank: the 8 rendered whole-tank pictures (R = 4 px a game pixel) drawn as the Medium
// Tank in a real battle (test harness only: hullSprite wrapped in the page; turret and gun come with the picture).
const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path');
const [root, dir, out] = process.argv.slice(2);
const names = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
const pics = names.map((n, i) => ['dir' + i + '_' + n, 'dir' + i + '_' + n + '_shadow'].map((f) => 'data:image/png;base64,' + fs.readFileSync(path.join(dir, f + '.png')).toString('base64')));
(async () => {
  const b = await chromium.launch();
  for (const [name, ctxOpts] of [['pc', { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 }], ['iphone', { ...devices['iPhone 13 landscape'] }]]) {
    const ctx = await b.newContext(ctxOpts), p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.goto('file://' + path.resolve(root) + '/index.html?hd=1&style=ra2&vox=ra2'); await p.waitForTimeout(800);
    await p.evaluate(async (pics) => {
      const R = 4, load = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.src = src; });
      const set = [];
      for (const [a, s] of pics) {
        const img = await load(a), sh = await load(s), c = document.createElement('canvas'), d = document.createElement('canvas');
        c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
        d.width = sh.width; d.height = sh.height; d.getContext('2d').drawImage(sh, 0, 0);
        const o = -img.width / 2 / R, q = -img.height / 2 / R;
        c._ox = o; c._oy = q; c._k = R; d._ox = o; d._oy = q; d._k = R;
        set.push({ img: c, ox: o, oy: q, sh: d, sox: o, soy: q });
      }
      const oh = hullSprite, ot = turretSprite;
      hullSprite = (u, pal) => (u.def.type === 'mtank' && pal.key === 'allies' ? set[((Math.round(u.face / (Math.PI / 4)) % 8) + 8) % 8] : oh(u, pal));
      turretSprite = (u, pal) => (u.def.type === 'mtank' && pal.key === 'allies' ? null : ot(u, pal));
    }, pics);
    await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
    await p.evaluate(() => { const m = document.querySelector('#maps [data-map="bridge"]'); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); });
    await p.waitForTimeout(1500);
    await p.evaluate(() => {
      const me = G.teams[G.me], m = G.entities.find((e) => e.alive && e.team === G.me), cx = Math.floor(m.x / CELL), cy = Math.floor(m.y / CELL);
      m.alive = false;
      const put = (t, dx, dy) => { const b = addBuilding(t, me, cx + dx, cy + dy); b.buildT = 1; b.hp = b.maxHp; return b; };
      put('factory', 1, -3); put('barracks', -4, -3); put('power', -4, 1);
      const T = [[0, 5, 0], [3, 5, 1], [6, 5, 2], [1, 8, 3], [4, 8, 4], [7, 8, 5], [2, 11, 6], [5, 11, 7]];
      for (const [dx, dy, f] of T) { const u = addUnit('mtank', me, (cx + dx) * CELL, (cy + dy) * CELL); u.face = u.tface = f * Math.PI / 4; setGuard(u, u.x, u.y); }
      for (let k = 0; k < 6; k++) { const u = addUnit('rifle', me, (cx - 2 + k * 0.7) * CELL, (cy + 6 + (k % 2) * 0.6) * CELL); u.face = 1; setGuard(u, u.x, u.y); }
      G.paused = false;
    });
    await p.waitForTimeout(3000);
    await p.screenshot({ path: `${out}-${name}.png` });
    console.log(name, errs.length ? errs : 'no errors');
    await ctx.close();
  }
  await b.close();
})();
