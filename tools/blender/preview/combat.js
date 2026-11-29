// Gameplay check of pre-rendered vehicles: Medium Tanks moving, turning their hulls and turrets, firing and fighting an
// enemy group (Heavy Tanks drawn by the voxel renderer, and enemy Medium Tanks: the sprites in the other side's colours),
// on PC and iPhone, with screenshots and an MP4 of each. Served over http (see ingame.js).
//   node tools/blender/preview/combat.js <out prefix> [query]
const { chromium, devices } = require('playwright');
const { execSync } = require('child_process'); const fs = require('fs'), path = require('path');
const [out, query = 'hd=1'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  for (const [name, ctxOpts, vs] of [['pc', { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }, { width: 1280, height: 720 }],
    ['iphone', { ...devices['iPhone 13 landscape'] }, { width: 750, height: 342 }]]) {
    const vdir = out + '-video-' + name;
    const ctx = await b.newContext({ ...ctxOpts, recordVideo: { dir: vdir, size: vs } });
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    p.on('console', (m) => { if ((m.type() === 'error') && !/GL Driver Message/.test(m.text())) errs.push('console: ' + m.text()); });
    await p.goto('http://127.0.0.1:8765/index.html?' + query);
    await p.waitForFunction(() => typeof RHVeh !== 'undefined' && RHVeh.ready('mtank'), null, { timeout: 30000 }).catch(() => errs.push('sheets not loaded'));
    await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
    await p.evaluate(() => { const m = document.querySelector('#maps [data-map="river"]'); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); });
    await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 120000 }).catch(() => errs.push('battle did not start'));
    const t0 = Date.now();
    const info = await p.evaluate(() => {
      const sp = document.getElementById('splash'); if (sp) sp.remove();
      const me = G.teams[G.me], en = G.teams.find((t) => t !== me), base = G.entities.find((e) => e.alive && e.team === G.me);
      const x0 = base.x - 60, y0 = base.y + 70;
      const mine = [], theirs = [];
      for (let k = 0; k < 6; k++) { const u = addUnit('mtank', me, x0 + (k % 3) * 26, y0 + Math.floor(k / 3) * 26); u.face = u.tface = -0.6; setGuard(u, u.x, u.y); mine.push(u); }
      for (let k = 0; k < 4; k++) { const u = addUnit('htank', en, x0 + 200 + (k % 2) * 26, y0 - 60 + Math.floor(k / 2) * 30); u.face = u.tface = Math.PI - 0.6; setGuard(u, u.x, u.y); theirs.push(u); }
      for (let k = 0; k < 2; k++) { const u = addUnit('mtank', en, x0 + 250, y0 - 10 + k * 30); u.face = u.tface = Math.PI; setGuard(u, u.x, u.y); theirs.push(u); }   // (the sprites in the enemy's colours)
      for (const u of [...mine, ...theirs]) revealCircle(u.x / CELL, u.y / CELL, 8);
      commandMove(mine, x0 + 120, y0 - 20);   // drive toward them: the hulls turn and move, the turrets track and fire
      G.paused = false;
      return { mine: mine.length, theirs: theirs.length, enemyPal: palFor(en.faction).key };
    });
    const shots = [];
    for (let k = 0; k < 4; k++) { await p.waitForTimeout(2500); const f = `${out}-${name}-${k}.png`; await p.screenshot({ path: f }); shots.push(f); }
    const stats = await p.evaluate(() => ({ fired: G.entities.filter((e) => e.type === 'mtank' && e.shotAt != null).length, alive: G.entities.filter((e) => e.alive && (e.type === 'mtank' || e.type === 'htank')).length, frames: RHVeh.R.frames, rs: FRAME_RS }));
    console.log(name, JSON.stringify({ ...info, ...stats, secs: Math.round((Date.now() - t0) / 1000) }), errs.length ? errs.slice(0, 6) : 'no errors');
    await ctx.close();
    const webm = fs.readdirSync(vdir).find((f) => f.endsWith('.webm'));
    if (webm) execSync(`ffmpeg -y -loglevel error -i "${path.join(vdir, webm)}" -c:v libx264 -pix_fmt yuv420p -movflags +faststart "${out}-${name}.mp4"`);
  }
  await b.close();
})();
