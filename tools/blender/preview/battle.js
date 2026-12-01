// Gameplay check of the pre-rendered Heavy Tank against the Medium Tank (workflow step 11-12): Allied Medium Tanks and
// Soviet Heavy Tanks drive at each other, turn their hulls and turrets and fight, on PC and iPhone, by day or at night,
// with screenshots (normal zoom, then a close look) and an MP4 of each. Served over http (python3 -m http.server 8765).
//   node tools/blender/preview/battle.js <out prefix> [--night] [--map lakes] [--query hd=1] [--mine mtank] [--theirs htank]
// --mine / --theirs: the Allied and the enemy (Soviet) side's four vehicles, a type or a comma list cycled over the four
// (e.g. --mine ltank --theirs htank; --mine mtank --theirs ltank shows a Light Tank in the enemy's colours).
// Prints, per device: shots fired by each type (and by each Heavy Tank gun: src.barrel -1 / +1), units alive, errors.
const { chromium, devices } = require('playwright');
const { execSync } = require('child_process'); const fs = require('fs'), path = require('path');
const args = process.argv.slice(2), out = args[0], opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const night = args.includes('--night'), map = opt('--map', 'lakes'), query = opt('--query', '');
const mineT = opt('--mine', 'mtank').split(','), theirT = opt('--theirs', 'htank').split(','), types = [...new Set([...mineT, ...theirT])];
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
    await p.waitForFunction((types) => typeof RHVeh !== 'undefined' && types.every((t) => RHVeh.ready(t)), types, { timeout: 40000 }).catch(() => errs.push('sheets not loaded'));
    await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
    await p.evaluate((map) => { const m = document.querySelector(`#maps [data-map="${map}"]`); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); }, map);
    await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 120000 }).catch(() => errs.push('battle did not start'));
    const t0 = Date.now();
    const info = await p.evaluate(([map, night, mineT, theirT]) => {
      const sp = document.getElementById('splash'); if (sp) sp.remove();
      const dp = document.getElementById('deploying'); if (dp) dp.style.display = 'none';   // (as fidelity.js: a card still up at this moment can stay over the shots)
      if (night) { MAPS[map].daynight = true; MAPS[map].clock = 0; }   // (midnight; otherwise the map's own time: a battle starts by day)
      const native = Math.random; let s = 4242; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      newWorld('allies', 'normal', 4242, 0, false, map);
      Math.random = native;
      const me = G.teams[G.me], en = G.teams.find((t) => t !== me), base = G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld');
      const x0 = base.x - 40, y0 = base.y + 90;
      const mine = [], theirs = [];
      for (let k = 0; k < 4; k++) { const u = addUnit(mineT[k % mineT.length], me, x0 + (k % 2) * 26, y0 + Math.floor(k / 2) * 26); u.face = u.tface = -0.6; setGuard(u, u.x, u.y); mine.push(u); }
      for (let k = 0; k < 4; k++) { const u = addUnit(theirT[k % theirT.length], en, x0 + 170 + (k % 2) * 26, y0 - 70 + Math.floor(k / 2) * 28); u.face = u.tface = Math.PI - 0.6; setGuard(u, u.x, u.y); theirs.push(u); }
      for (const u of [...mine, ...theirs]) { u.hp = u.maxHp = u.maxHp * 3; revealCircle(u.x / CELL, u.y / CELL, 9); }
      for (let i = 0; i < NCELLS; i++) G.seen[i] = 1;   // (the whole map known: no shroud)   // (tougher: the fight lasts the recording)
      window.__go = () => { commandMove(mine, x0 + 50, y0 - 10); commandMove(theirs, x0 + 140, y0 - 60); G.paused = false; };   // both drive in to range: hulls turn, turrets track
      G.paused = true;   // (until the new battle's ground has loaded: the Loading card)
      const c = __ps.cam, [vx, vy] = toView(x0 + 95, y0 - 35); c.x = vx - innerWidth / c.z / 2; c.y = vy - innerHeight * 0.5 / c.z;
      window.__fight = { mine, theirs, x: x0 + 95, y: y0 - 35 };
      window.__guns = { '-1': 0, '1': 0 };
      const seen = new Set();
      setInterval(() => { for (const u of theirs) if (u.shotAt != null && !seen.has(u.id + ':' + u.shotAt)) { seen.add(u.id + ':' + u.shotAt); window.__guns[String(u.barrel)]++; } }, 16);
      return { mine: mine.length, theirs: theirs.length, enemyPal: palFor(en.faction).key, night: nightLevel() };
    }, [map, night, mineT, theirT]);
    await p.waitForTimeout(7000); await p.evaluate(() => window.__go());
    const shots = [];
    for (let k = 0; k < 4; k++) {
      await p.waitForTimeout(k === 0 ? 1800 : 2600);
      const f = `${out}-${name}-${k}.png`; await p.screenshot({ path: f }); shots.push(f);
    }
    await p.evaluate(() => { const f = window.__fight; for (const [v, by] of [[f.theirs[3], f.mine[0]], [f.mine[3], f.theirs[0]]]) if (v.alive) kill(v, by, 'AP'); });   // (a wreck of each, for the close look)   // (one wreck, for the close look)
    // A close look (zoomed in: the frame at 4 px a game px, the masters' own pixels), the fight still going.
    await p.evaluate(() => { const c = __ps.cam, f = window.__fight, z = 3.5, [vx, vy] = toView(f.x, f.y); c.z = z; c.x = vx - innerWidth / z / 2; c.y = vy - innerHeight * 0.5 / z; });
    await p.waitForTimeout(2200); await p.screenshot({ path: `${out}-${name}-close.png` });
    // The wrecks (a Heavy and a Medium Tank), once their fires have died down: charred from the same pictures (rhveh.js BURNT,
    // turret and guns together) and painted into the ground (art.js bakeWreck).
    await p.evaluate(() => { const c = __ps.cam, f = window.__fight, a = f.theirs[3], b = f.mine[3], [vx, vy] = toView((a.x + b.x) / 2, (a.y + b.y) / 2); c.x = vx - innerWidth / c.z / 2; c.y = vy - innerHeight * 0.5 / c.z; });
    await p.waitForTimeout(7000); await p.screenshot({ path: `${out}-${name}-wreck.png` });
    const stats = await p.evaluate((types) => {
      const f = window.__fight, by = (us) => Object.fromEntries([...new Set(us.map((u) => u.type))].map((t) => [t, us.filter((u) => u.type === t && u.shotAt != null).length]));
      return { firedMine: by(f.mine), firedTheirs: by(f.theirs), theirShotsByGun: window.__guns,
        alive: G.entities.filter((e) => e.alive && types.includes(e.type)).length, wrecks: [...f.mine, ...f.theirs].filter((e) => !e.alive).map((e) => e.type),
        frames: RHVeh.R.frames, rs: FRAME_RS, z: __ps.cam.z };
    }, types);
    console.log(name, JSON.stringify({ ...info, ...stats, secs: Math.round((Date.now() - t0) / 1000) }), errs.length ? errs.slice(0, 6) : 'no errors');
    await ctx.close();
    const webm = fs.readdirSync(vdir).find((f) => f.endsWith('.webm'));
    if (webm) execSync(`ffmpeg -y -loglevel error -i "${path.join(vdir, webm)}" -c:v libx264 -pix_fmt yuv420p -movflags +faststart "${out}-${name}.mp4"`);
    fs.rmSync(vdir, { recursive: true, force: true });
  }
  await b.close();
})();
