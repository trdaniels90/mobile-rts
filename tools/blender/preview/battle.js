// Gameplay check of the pre-rendered Heavy Tank against the Medium Tank (workflow step 11-12): Allied Medium Tanks and
// Soviet Heavy Tanks drive at each other, turn their hulls and turrets and fight, on PC and iPhone, by day or at night,
// with screenshots (normal zoom, then a close look) and an MP4 of each. Served over http (python3 -m http.server 8765).
//   node tools/blender/preview/battle.js <out prefix> [--night] [--map lakes] [--query hd=1]
// Prints, per device: shots fired by each type (and by each Heavy Tank gun: src.barrel -1 / +1), units alive, errors.
const { chromium, devices } = require('playwright');
const { execSync } = require('child_process'); const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), out = args[0], opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const night = args.includes('--night'), map = opt('--map', 'lakes'), query = opt('--query', '');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  for (const [name, ctxOpts, vs] of [['pc', { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }, { width: 1280, height: 720 }],
    ['iphone', { ...devices['iPhone 13 landscape'] }, { width: 750, height: 342 }]]) {
    const vdir = out + '-video-' + name;
    const ctx = await b.newContext({ ...ctxOpts, recordVideo: { dir: vdir, size: vs } });
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    p.on('console', (m) => { if ((m.type() === 'error') && !/GL Driver Message/.test(m.text())) errs.push('console: ' + m.text()); });
    await p.goto('http://127.0.0.1:8765/index.html' + (query ? '?' + query : ''));
    await p.waitForFunction(() => typeof RHVeh !== 'undefined' && RHVeh.ready('mtank') && RHVeh.ready('htank'), null, { timeout: 40000 }).catch(() => errs.push('sheets not loaded'));
    await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
    await p.evaluate((map) => { const m = document.querySelector(`#maps [data-map="${map}"]`); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); }, map);
    await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 120000 }).catch(() => errs.push('battle did not start'));
    const t0 = Date.now();
    const info = await p.evaluate(([map, night]) => {
      const sp = document.getElementById('splash'); if (sp) sp.remove();
      if (night) { MAPS[map].daynight = true; MAPS[map].clock = 0; } else MAPS[map].daynight = false;   // (midnight; or no day and night)
      const native = Math.random; let s = 4242; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      newWorld('allies', 'normal', 4242, 0, false, map);
      Math.random = native;
      const me = G.teams[G.me], en = G.teams.find((t) => t !== me), base = G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld');
      const x0 = base.x - 40, y0 = base.y + 90;
      const mine = [], theirs = [];
      for (let k = 0; k < 4; k++) { const u = addUnit('mtank', me, x0 + (k % 2) * 26, y0 + Math.floor(k / 2) * 26); u.face = u.tface = -0.6; setGuard(u, u.x, u.y); mine.push(u); }
      for (let k = 0; k < 4; k++) { const u = addUnit('htank', en, x0 + 170 + (k % 2) * 26, y0 - 70 + Math.floor(k / 2) * 28); u.face = u.tface = Math.PI - 0.6; setGuard(u, u.x, u.y); theirs.push(u); }
      for (const u of [...mine, ...theirs]) { u.hp = u.maxHp = u.maxHp * 3; revealCircle(u.x / CELL, u.y / CELL, 9); }   // (tougher: the fight lasts the recording)
      commandMove(mine, x0 + 90, y0 - 30); commandMove(theirs, x0 + 80, y0 - 40);   // both drive in: hulls turn, turrets track
      G.paused = false;
      const c = __ps.cam, [vx, vy] = toView(x0 + 85, y0 - 20); c.x = vx - innerWidth / c.z / 2; c.y = vy - innerHeight * 0.5 / c.z;
      window.__fight = { mine, theirs, x: x0 + 85, y: y0 - 20 };
      window.__guns = { '-1': 0, '1': 0 };
      const seen = new Set();
      setInterval(() => { for (const u of theirs) if (u.shotAt != null && !seen.has(u.id + ':' + u.shotAt)) { seen.add(u.id + ':' + u.shotAt); window.__guns[String(u.barrel)]++; } }, 16);
      return { mine: mine.length, theirs: theirs.length, enemyPal: palFor(en.faction).key, night: nightLevel() };
    }, [map, night]);
    const shots = [];
    for (let k = 0; k < 4; k++) {
      await p.waitForTimeout(k === 0 ? 1800 : 2600);
      const f = `${out}-${name}-${k}.png`; await p.screenshot({ path: f }); shots.push(f);
    }
    await p.evaluate(() => { const h = window.__fight.theirs[3]; if (h.alive) kill(h, window.__fight.mine[0], 'AP'); });   // (one wreck, for the close look)
    // A close look (zoomed in: the frame at 4 px a game px, the masters' own pixels), the fight still going.
    await p.evaluate(() => { const c = __ps.cam, f = window.__fight, z = 3.5, [vx, vy] = toView(f.x, f.y); c.z = z; c.x = vx - innerWidth / z / 2; c.y = vy - innerHeight * 0.5 / z; });
    await p.waitForTimeout(2200); await p.screenshot({ path: `${out}-${name}-close.png` });
    const stats = await p.evaluate(() => ({
      mtankShots: G.entities.filter((e) => e.type === 'mtank' && e.shotAt != null).length, htankShotsByGun: window.__guns,
      alive: G.entities.filter((e) => e.alive && (e.type === 'mtank' || e.type === 'htank')).length, wrecks: G.entities.filter((e) => !e.alive && e.type === 'htank').length,
      frames: RHVeh.R.frames, rs: FRAME_RS, z: __ps.cam.z }));
    console.log(name, JSON.stringify({ ...info, ...stats, secs: Math.round((Date.now() - t0) / 1000) }), errs.length ? errs.slice(0, 6) : 'no errors');
    await ctx.close();
    const webm = fs.readdirSync(vdir).find((f) => f.endsWith('.webm'));
    if (webm) execSync(`ffmpeg -y -loglevel error -i "${path.join(vdir, webm)}" -c:v libx264 -pix_fmt yuv420p -movflags +faststart "${out}-${name}.mp4"`);
    fs.rmSync(vdir, { recursive: true, force: true });
  }
  await b.close();
})();
