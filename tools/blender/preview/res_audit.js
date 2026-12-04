// HD rendering-resolution audit (V13 HD quality investigation, 2026-12-04): one seeded Copper Bluffs scene, identical camera,
// units, lighting and zoom, drawn at forced resolutions and the adaptive one, on an emulated iPhone 13 (landscape, 3x) and a
// desktop. For each: a full screenshot at the device's own pixels (no resizing) and every number between the source pictures
// and the screen (CSS viewport, devicePixelRatio, the canvas's px a CSS px, the frame's size and px a game px, whether the
// automatic resolution or the battle-long step-down acted, the vehicle level drawn, the ground's and vegetation's px a game
// px, sampling). Not part of the game.
// Served over http from the repo (python3 -m http.server <port>, RA_URL to change the address).
//   node tools/blender/preview/res_audit.js <out dir> [mode ids, comma separated]
// Modes: [id, device, query, RH_DPR (forced canvas px a CSS px; null = the game's own choice), adaptive (run the battle 40 s
// first, as play does, so the automatic resolution and the step-down can act)].
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path');
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const URL0 = process.env.RA_URL || 'http://127.0.0.1:8770/index.html';
const IPH = devices['iPhone 13 landscape'];
const DESK3 = { viewport: { width: 1440, height: 810 }, deviceScaleFactor: 3 }, DESK1 = { viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 };
const DEV = { iphone: IPH, desk3: DESK3, desk1: DESK1 };
const ZOOM = +(process.env.RA_ZOOM || 2.5);
const MODES = [
  ['iphone-forced1', 'iphone', 'fixres=1', 1, false], ['iphone-forced2', 'iphone', 'fixres=1', 2, false],
  ['iphone-forced3-native', 'iphone', 'fixres=1', 3, false], ['iphone-adaptive', 'iphone', '', null, true],
  ['desk3-forced1', 'desk3', 'fixres=1', 1, false], ['desk3-forced2', 'desk3', 'fixres=1', 2, false],
  ['desk3-forced3-native', 'desk3', 'fixres=1', 3, false], ['desk3-adaptive', 'desk3', '', null, true],
  ['desk1-native', 'desk1', 'fixres=1', null, false], ['desk1-adaptive', 'desk1', '', null, true],
  // (isolating the renderer's own loss at 1:1: the lighting pass's normal-map shading off; ?gl=flatlight)
  ['iphone-forced3-flatlight', 'iphone', 'fixres=1&gl=flatlight', 3, false],
];
const pick = process.argv[3] ? process.argv[3].split(',') : null;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const rows = [];
  for (const [id, dev, query, dpr, adaptive] of MODES) {
    if (pick && !pick.includes(id)) continue;
    try {
    const ctx = await b.newContext({ ...DEV[dev], serviceWorkers: 'block' });
    if (dev === 'iphone') await ctx.addInitScript(() => { try { delete Navigator.prototype.deviceMemory; } catch (e) {} });
    await ctx.addInitScript((d) => { let s = 4242; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; if (d) window.RH_DPR = d; }, dpr);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.route(/fonts|supabase\.co|fly\.dev|googleapis/, (r) => r.abort());
    await p.goto(URL0 + '?diag=1' + (query ? '&' + query : '')); await p.waitForTimeout(2500);
    await p.$eval('#startBtn', (e) => e.click());
    await p.$eval('#maps [data-map="bluffs"]', (e) => e.click()); await p.$eval('#maps [data-map-go]', (e) => e.click());
    await p.waitForFunction(() => typeof GLR !== 'undefined' && GLR.loadInfo && G && G.t > 0.5, null, { timeout: 1200000, polling: 250 });   // (a 3x desktop frame in software WebGL loads slowly)
    await p.addStyleTag({ content: 'body > :not(#game):not(#gl) { visibility: hidden !important; } #deploying, #splash { display: none !important; }' });
    await p.evaluate((zoom) => {
      for (const f of G.fog) f.fill(1);
      const A = G.teams.find((t) => t.faction === 'allies'), st = A.start, cx = (st.cx + 6) * CELL, cy = (st.cy + 8) * CELL;
      const put = (type, x, y, face) => { const u = addUnit(type, A, x, y); u.face = u.tface = face; setGuard(u, u.x, u.y); return u; };
      window.__tank = put('mtank', cx, cy, 2.35); put('mtank', cx + 46, cy - 6, 0.6); put('ranger', cx - 40, cy + 18, 3.9);
      for (let i = 0; i < 4; i++) put('rifle', cx + 10 + i * 9, cy + 34 + (i % 2) * 6, 2.35);
      window.__at = [cx + 10, cy + 6];
      const MP = MAPS[validMap(G.mapId)]; MP.daynight = true; MP.clock = 0.5;   // (noon, every mode)
      const r = document.getElementById('game').getBoundingClientRect();
      window.__view = () => { const c = __ps.cam, [X, Y] = toView(__at[0], __at[1]); c.z = zoom; c.x = X - r.width / 2 / zoom; c.y = Y - r.height / 2 / zoom; };
      window.__hold = setInterval(window.__view, 100); window.__view();
    }, ZOOM);
    if (adaptive) { for (let i = 0; i < 120; i++) { await p.waitForTimeout(1000); if (await p.evaluate(() => G.t > 40)) break; } }
    await p.evaluate(() => { G.paused = true; });   // (frozen: the same units, places and light in every mode; WebGL still draws)
    await p.waitForTimeout(6000);
    const info = await p.evaluate(() => {
      const d = GLR.diag(), cv = document.getElementById('game'), gc = document.getElementById('gl'), t = __tank, pal = palFor('allies');
      const h = hullSprite(t, pal), gd = G.ground.diag ? G.ground.diag() : {};
      const c = __ps.cam, [vx, vy] = toView(t.x, t.y), lift = typeof gLift === 'function' ? gLift(t.x, t.y) : 0, rect = cv.getBoundingClientRect();
      return {
        cssViewport: [innerWidth, innerHeight], devicePixelRatio, canvasCss: [rect.width, rect.height], canvasPx: [cv.width, cv.height], glCanvasPx: gc ? [gc.width, gc.height] : null,
        dprUsed: d.frame.dpr, dprMode: d.dprMode, zoom: c.z, screenPxPerGamePx: +(c.z * devicePixelRatio).toFixed(3), canvasPxPerGamePx: +(c.z * cv.width / rect.width).toFixed(3),
        frame: d.frame, frameRS: FRAME_RS, rsDown: GLR.rsDown, lite: !!GLR.lite, resChanges: GLR.resChanges || 0, renderer: d.renderer,
        vehicleLevel: h && h.img ? h.img._k : null, hullFramePx: h && h.img ? [h.img.width, h.img.height] : null,
        groundK: gd.K, groundBakedHD: gd.bakedHD, groundResident: d.mem.residentState, residentK: d.mem.residentK, spriteSheetsHD: SpriteSheets.hd, hdFK: HD.FK, hdK: HD.K,
        tankCss: [rect.left + (vx - c.x) * c.z, rect.top + (vy - lift - c.y) * c.z], canvasRect: [rect.left, rect.top, rect.width, rect.height], gameT: +G.t.toFixed(1),
      };
    });
    await p.screenshot({ path: path.join(out, id + '.png'), timeout: 300000 });
    rows.push({ id, dev, query, dpr, adaptive, ...info, errs });
    console.log(id, JSON.stringify(info), errs.slice(0, 2));
    await ctx.close();
    fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify(rows, null, 1));   // (after each mode: a later failure keeps these)
    } catch (e) { console.log(id, 'FAILED', e.message.split('\n')[0]); }
  }
  await b.close();
})();
