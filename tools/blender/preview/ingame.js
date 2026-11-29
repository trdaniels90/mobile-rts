// In-game check of pre-rendered vehicles (src/rhveh.js), served over http (sheets are fetched): a skirmish with Medium
// Tanks at every facing beside the Allied buildings and riflemen, then a fight (an enemy group attacking), screenshots
// on PC and iPhone, and page errors. Not part of the game.
//   python3 -m http.server 8765 --bind 127.0.0.1 &   (from the repo)
//   node tools/blender/preview/ingame.js <out prefix> [query, e.g. hd=1] [--video]
const { chromium, devices } = require('playwright');
const [out, query = 'hd=1', ...rest] = process.argv.slice(2);
const video = rest.includes('--video');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  for (const [name, ctxOpts] of [['pc', { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 }], ['iphone', { ...devices['iPhone 13 landscape'] }]]) {
    const ctx = await b.newContext({ ...ctxOpts, ...(video ? { recordVideo: { dir: out + '-video-' + name, size: { width: 1280, height: 720 } } } : {}) });
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    p.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message/.test(m.text())) errs.push('console: ' + m.text()); });
    await p.goto('http://127.0.0.1:8765/index.html?' + query);
    await p.waitForFunction(() => typeof RHVeh !== 'undefined' && RHVeh.ready('mtank'), null, { timeout: 20000 }).catch(() => errs.push('sheets not loaded'));
    await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
    await p.evaluate(() => { const m = document.querySelector('#maps [data-map="bridge"]'); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); });
    await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1.5, null, { timeout: 120000 }).catch(() => errs.push('battle did not start'));
    const info = await p.evaluate(() => {
      const sp = document.getElementById('splash'); if (sp) sp.remove();   // (it waits for 20 quick frames: the test browser draws on the CPU)
      const me = G.teams[G.me], m = G.entities.find((e) => e.alive && e.team === G.me), cx = Math.floor(m.x / CELL), cy = Math.floor(m.y / CELL);
      m.alive = false;
      const put = (t, dx, dy) => { const b2 = addBuilding(t, me, cx + dx, cy + dy); b2.buildT = 1; b2.hp = b2.maxHp; return b2; };
      put('factory', 1, -3); put('barracks', -4, -3); put('power', -4, 1);
      const T = [[0, 5, 0], [3, 5, 1], [6, 5, 2], [1, 8, 3], [4, 8, 4], [7, 8, 5], [2, 11, 6], [5, 11, 7]];
      for (const [dx, dy, f] of T) { const u = addUnit('mtank', me, (cx + dx) * CELL, (cy + dy) * CELL); u.face = u.tface = f * Math.PI / 4; setGuard(u, u.x, u.y); }
      for (let k = 0; k < 6; k++) { const u = addUnit('rifle', me, (cx - 2 + k * 0.7) * CELL, (cy + 6 + (k % 2) * 0.6) * CELL); u.face = 1; setGuard(u, u.x, u.y); }
      G.paused = false;
      return { sprite: hullSprite(G.entities.find((e) => e.type === 'mtank' && e.alive), palFor('allies')).img._k, rs: FRAME_RS };
    });
    await p.waitForTimeout(2500);
    await p.screenshot({ path: `${out}-${name}-base.png` });
    // A fight: enemy tanks come at the group (theirs drawn by the voxel renderer: the Soviets have no Medium Tank).
    await p.evaluate(() => {
      const me = G.teams[G.me], en = G.teams.find((t) => t !== me), mine = G.entities.filter((e) => e.alive && e.type === 'mtank' && e.team === me);
      const c = mine.reduce((a, u) => [a[0] + u.x / mine.length, a[1] + u.y / mine.length], [0, 0]);
      for (let k = 0; k < 5; k++) { const u = addUnit('htank', en, c[0] + 150 + k * 18, c[1] + 40); u.face = u.tface = Math.PI; }
      for (const u of mine) { u.order = null; }
    });
    await p.waitForTimeout(4000);
    await p.screenshot({ path: `${out}-${name}-fight.png` });
    console.log(name, JSON.stringify(info), errs.length ? errs.slice(0, 8) : 'no errors');
    await ctx.close();
  }
  await b.close();
})();
