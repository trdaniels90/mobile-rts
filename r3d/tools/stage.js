// The 3D prototype's staged scene (r3d/README.md "Evidence"): Copper Bluffs, two tanks of yours drive off the west bluff
// down its ramp to the bridge, cross it and fight a computer tank and soldiers on the far bank; the camera follows them.
//   node r3d/tools/stage.js <out dir> [desktop|phone] [seconds] [video]   (serve the repo on 127.0.0.1:8765 first)
// STAGE_URL=http://127.0.0.1:8766 runs the same fight on another copy (an older commit: before-and-after footage).
// The page runs on Playwright's fake clock: every frame is drawn, and the battle sees 1/60 s between frames however long
// the frame took to draw (this machine draws WebGL in software, SwiftShader; the clock is paused so it does not also flow in real time), so shots and the video show the battle at
// its true speed. Frame timing from this tool is NOT a measure of real devices: see r3d/tools/bench.js.
const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const out = process.argv[2] || 'shots', mode = process.argv[3] || 'desktop', secs = +(process.argv[4] || 16), video = process.argv[5] === 'video';
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = mode === 'phone' ? await browser.newContext({ ...devices['iPhone 13'] }) : await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.clock.install();
  await page.goto((process.env.STAGE_URL || 'http://127.0.0.1:8765') + '/index.html?r3dstats', { waitUntil: 'load' });
  for (let i = 0; i < 200; i++) { await page.clock.runFor(50); if (await page.evaluate(() => !!(window.__ps && window.__ps.G))) break; }
  // stop the fake clock flowing with real time: from here only runFor moves it (each frame is 1/30 s of battle)
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 20));
  await page.evaluate(() => {
    const ps = window.__ps;
    ps.startGame(1234);
    const sp = document.getElementById('splash'); if (sp) sp.remove();
    document.getElementById('menu').hidden = true; G.paused = false;
    const me = G.teams[G.me], foe = G.teams[1 - G.me];
    // Heavy Tanks on both sides (the 3D view draws them from the Blender model, r3d/models/htank.js)
    window.__tank = addUnit('htank', me, 19 * CELL, 37.5 * CELL);
    window.__tank2 = addUnit('htank', me, 17 * CELL, 39.5 * CELL);
    window.__foe = addUnit('htank', foe, 53 * CELL, 37.5 * CELL);
    for (let i = 0; i < 4; i++) addUnit('rifle', foe, (51 + i * 1.1) * CELL, (41 + (i % 2)) * CELL);
    revealCircle(36, 39, 24, G.fog[G.me]); G.shroudDirty = true;
    ps.commandMove([window.__tank, window.__tank2], 50.5 * CELL, 38.5 * CELL);   // ends in range of the tank on the far bank
    ps.cam.z = innerWidth < 600 ? 1.9 : 2.2;
    // the camera follows the two tanks (eased), a little ahead of them
    let fx = null, fy = null;
    window.__follow = () => {
      const a = [__tank, __tank2].filter((u) => u.alive);
      if (!a.length) return;
      const x = a.reduce((s, u) => s + u.x, 0) / a.length + 70, y = a.reduce((s, u) => s + u.y, 0) / a.length;
      fx = fx === null ? x : fx + (x - fx) * 0.05; fy = fy === null ? y : fy + (y - fy) * 0.05;
      const [vx, vy] = toView(fx, fy), fw = innerWidth < 600 ? innerWidth : innerWidth - 200;
      ps.cam.x = vx - fw / ps.cam.z / 2; ps.cam.y = vy - (innerHeight - 40) / ps.cam.z / 2;
    };
    __follow();
  });
  const fps = 30, total = secs * fps;
  const shotsAt = new Set([2, Math.round(secs * 0.4), Math.round(secs * 0.7), secs].map((s) => s * fps));
  const vdir = path.join(out, 'frames-' + mode);
  if (video) fs.mkdirSync(vdir, { recursive: true });
  const real = [];
  for (let f = 1; f <= total; f++) {
    const t0 = Date.now();
    await page.clock.runFor(1000 / fps);
    await page.evaluate(() => __follow());
    real.push(Date.now() - t0);
    if (video) await page.screenshot({ path: path.join(vdir, `f${String(f).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 88 });
    if (shotsAt.has(f)) await page.screenshot({ path: path.join(out, `${mode}-${String(f / fps).padStart(2, '0')}s.png`) });
  }
  const info = await page.evaluate(() => ({ stats: R3D.stats, t: G.t, tank: { x: __tank.x | 0, y: __tank.y | 0, hp: __tank.hp, alive: __tank.alive, cell: [Math.floor(__tank.x / CELL), Math.floor(__tank.y / CELL)] },
    foe: { hp: __foe.hp, alive: __foe.alive }, units: G.entities.filter((e) => e.alive && e.kind === 'unit').length }));
  console.log(JSON.stringify(info));
  console.log('real ms per 1/30 s step (software GL, not a device measure): median', real.sort((a, b) => a - b)[real.length >> 1]);
  if (errs.length) console.log('ERRORS:\n' + [...new Set(errs)].slice(0, 20).join('\n'));
  await browser.close();
  if (video) {
    const mp4 = path.join(out, `stage-${mode}.mp4`);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(vdir, 'f%05d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', mp4]);
    fs.rmSync(vdir, { recursive: true, force: true });
    console.log('video', mp4);
  }
})();
