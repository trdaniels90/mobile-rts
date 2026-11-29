// Checks of the pre-rendered vehicles in the page (src/rhveh.js), served over http (see ingame.js):
//  memory  what is held after loading (frames, the sheets as files, decoded sheets: should be none) and after a battle
//          that needs another side's colours (decoded for a moment, then closed again; sets made once)
//  context WebGL's context lost mid-battle: the game carries on the 2D way, the tanks still drawn from their frames
//          (made at 1 px a game px when loading: nothing decoded again)
//  muzzle  a Medium Tank's shot drawn at the gun's drawn end when it leaves, against the simulation's start point
//  overlay the performance overlay on, a screenshot
//   node tools/blender/preview/checks.js <out prefix>
const { chromium } = require('playwright');
const out = process.argv[2];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto('http://127.0.0.1:8765/index.html?hd=1&perf=1');
  await p.waitForFunction(() => RHVeh.ready('mtank'), null, { timeout: 30000 });
  const afterLoad = await p.evaluate(() => ({ ...RHVeh.memory(), decodes: RHVeh.R.decodes, releases: RHVeh.R.releases }));
  console.log('memory after loading:', JSON.stringify(afterLoad));
  await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
  await p.evaluate(() => { const m = document.querySelector('#maps [data-map="river"]'); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); });
  await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 120000 });
  await p.evaluate(() => {
    const sp = document.getElementById('splash'); if (sp) sp.remove();
    const me = G.teams[G.me], en = G.teams.find((t) => t !== me), base = G.entities.find((e) => e.alive && e.team === G.me);
    window.__mine = []; window.__theirs = [];
    for (let k = 0; k < 4; k++) { const u = addUnit('mtank', me, base.x - 60 + k * 26, base.y + 70); u.face = u.tface = -0.6; setGuard(u, u.x, u.y); __mine.push(u); }
    for (let k = 0; k < 3; k++) { const u = addUnit('mtank', en, base.x + 150, base.y + 20 + k * 26); u.face = u.tface = Math.PI; setGuard(u, u.x, u.y); __theirs.push(u); revealCircle(u.x / CELL, u.y / CELL, 6); }
  });
  await p.waitForTimeout(4000);
  const afterBattle = await p.evaluate(() => ({ ...RHVeh.memory(), decodes: RHVeh.R.decodes, releases: RHVeh.R.releases, enemySprite: !!RHVeh.hull(__theirs[0], palFor(__theirs[0].faction)) }));
  console.log('memory after a battle with Soviet Medium Tanks:', JSON.stringify(afterBattle));
  // muzzle: a shot made as world.js makes it, its drawn start (ui.js drawShot with vehShotFix) against the gun's drawn end
  const mz = await p.evaluate(() => {
    const u = __mine[0], m = muzzle(u), man = RHVeh.man('mtank'), res = [];
    for (const tf of [0, 1, 2, 3, 4, 5]) {
      u.tface = tf; const mm = muzzle(u);
      const shot = { kind: 'shell', from: u, x: mm.x, y: mm.y, x0: mm.x, y0: mm.y, h0: mm.h };
      const h = mm.h, gx = mm.x, gy = mm.y + h, f = vehShotFix(shot, gx, gy) || [0, 0, 0];
      const drawn = liftPt(gx + f[0], gy + f[1], h + f[2]), sim = liftPt(gx, gy, h);
      // the gun's drawn end, as art.js places the turret and the flash
      const tx0 = u.x + Math.cos(u.face) * man.turret.off, ty0 = u.y + Math.sin(u.face) * man.turret.off;
      const end = liftPt(tx0 + Math.cos(tf) * man.muzzle.len, ty0 + Math.sin(tf) * man.muzzle.len, (man.turret.zc + man.muzzle.lift) * VK);
      res.push({ tface: tf, simOff: Math.hypot(sim[0] - end[0], sim[1] - end[1]).toFixed(2), drawnOff: Math.hypot(drawn[0] - end[0], drawn[1] - end[1]).toFixed(2) });
    }
    return res;
  });
  console.log('muzzle (world px from the drawn gun end): simulation start / drawn start', JSON.stringify(mz));
  await p.screenshot({ path: out + '-overlay.png' });
  // WebGL context lost
  const lost = await p.evaluate(async () => {
    const cv = [...document.querySelectorAll('canvas')].find((c) => { try { return !!c.getContext('webgl2'); } catch (_) { return false; } });
    const gl = cv && cv.getContext('webgl2'), ext = gl && gl.getExtension('WEBGL_lose_context');
    if (!ext) return 'no extension';
    const d0 = RHVeh.R.decodes; ext.loseContext();
    await new Promise((r) => setTimeout(r, 2500));
    return { decodedAgain: RHVeh.R.decodes - d0, frameRS: FRAME_RS, open: RHVeh.memory().masters, drawn: !!RHVeh.hull(__mine[0], palFor('allies')) };
  });
  console.log('after the WebGL context was lost:', JSON.stringify(lost));
  await p.screenshot({ path: out + '-contextlost.png' });
  console.log(errs.length ? errs.slice(0, 5) : 'no page errors');
  await b.close();
})();
