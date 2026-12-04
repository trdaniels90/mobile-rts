// V13 HD quality recovery (2026-12-04): the rendering-quality modes (gl.js R.rq) switched live in ONE battle, on an emulated
// iPhone 13 (landscape, 3x): the same seeded Copper Bluffs scene, camera (zoom 2.5), noon light, paused. For each mode a full
// screenshot at the device's own pixels (no resizing) and its numbers, in res_audit.js's rows.json form, so
// res_audit_sheets.py makes the crops, the Medium Tank's chain and the detail kept. Also the mean frame time while it draws
// (software WebGL: only the differences between modes mean anything) and the GPU memory estimate. Not part of the game.
//   node tools/blender/preview/rq_capture.js <out dir> [ids]      (the repo's files are handed to the page by Playwright itself,
//   no server; RA_URL for a served copy instead)
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path');
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const ROOT = path.resolve(__dirname, '../../..'), URL0 = process.env.RA_URL || 'http://rh.test/index.html';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.bin': 'application/octet-stream' };
const serve = (r) => {   // (rh.test: files from the repo)
  const u = new URL(r.request().url()), f = path.join(ROOT, decodeURIComponent(u.pathname));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
  return r.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' } });
};
const ZOOM = +(process.env.RA_ZOOM || 2.5);
// [id, label, mode, parts, canvas DPR override (null: the mode's own), emergency step-downs, extra]
const C = [
  ['prod', 'production, normal (canvas 2x)', 'prod', {}, null, 0],
  ['prod-emerg-c1', 'production, emergency, canvas 1x (the Phase 3 pictures)', 'prod', {}, 1, 1],
  ['prod-emerg', 'production, emergency (canvas 2x)', 'prod', {}, null, 1],
  ['f1', 'forced 1x', 'f1', {}, null, 0],
  ['f2', 'forced 2x', 'f2', {}, null, 0],
  ['n3', 'native 3x', 'n3', {}, null, 0],
  ['emerg-smooth', 'emergency + smooth only', 'prod', { smooth: 1 }, null, 1],
  ['emerg-lvl', 'emergency + vehicle level only', 'prod', { lvl: 1 }, null, 1],
  ['emerg-smooth-lvl', 'emergency + smooth + vehicle level', 'prod', { smooth: 1, lvl: 1 }, null, 1],
  ['emerg-steps1', 'emergency, steps only: stage 1 (x0.75)', 'prod', { steps: 1 }, null, 1],
  ['emerg-steps2', 'emergency, steps only: stage 2 (x0.5)', 'prod', { steps: 1 }, null, 2],
  ['emerg-steps3', 'emergency, steps only: stage 3 (x0.35)', 'prod', { steps: 1 }, null, 3],
  ['cand-emerg3', 'candidate, deepest stage (x0.35), smooth + level', 'cand', {}, null, 3],
  ['cand-top3', 'candidate with top3, normal (canvas 3x)', 'cand', { top3: 1 }, null, 0],
  ['n3-recon', 'native 3x + Catmull-Rom (clamped)', 'n3', { recon: 1 }, null, 0],
  ['f2-recon', 'forced 2x + Catmull-Rom (clamped)', 'f2', { recon: 1 }, null, 0],
  ['n3-lite', 'native 3x, lighter light (as a phone at 30 fps today)', 'n3', {}, null, 0, 'lite'],
  ['n3-night', 'native 3x, midnight, full light', 'n3', {}, null, 0, 'night'],
  ['n3-night-lite', 'native 3x, midnight, lighter light (as a phone at 30 fps today)', 'n3', {}, null, 0, 'nightlite'],
];
const pick = process.argv[3] ? process.argv[3].split(',') : null;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ ...devices['iPhone 13 landscape'], serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { delete Navigator.prototype.deviceMemory; } catch (e) {} let s = 4242; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts|supabase\.co|fly\.dev|googleapis/, (r) => r.abort());
  if (!process.env.RA_URL) await p.route(/^http:\/\/rh\.test\//, serve);
  await p.goto(URL0 + '?diag=1&rq=f2&gl=full'); await p.waitForTimeout(2500);
  await p.$eval('#startBtn', (e) => e.click());
  await p.$eval('#maps [data-map="bluffs"]', (e) => e.click()); await p.$eval('#maps [data-map-go]', (e) => e.click());
  await p.waitForFunction(() => typeof GLR !== 'undefined' && GLR.loadInfo && G && G.t > 0.5, null, { timeout: 1200000, polling: 250 });
  await p.addStyleTag({ content: 'body > :not(#game):not(#gl) { visibility: hidden !important; } #deploying, #splash { display: none !important; }' });
  await p.evaluate((zoom) => {
    for (const f of G.fog) f.fill(1);
    const A = G.teams.find((t) => t.faction === 'allies'), st = A.start, cx = (st.cx + 6) * CELL, cy = (st.cy + 8) * CELL;
    const put = (type, x, y, face) => { const u = addUnit(type, A, x, y); u.face = u.tface = face; setGuard(u, u.x, u.y); return u; };
    window.__tank = put('mtank', cx, cy, 2.35); put('mtank', cx + 46, cy - 6, 0.6); put('ranger', cx - 40, cy + 18, 3.9);
    for (let i = 0; i < 4; i++) put('rifle', cx + 10 + i * 9, cy + 34 + (i % 2) * 6, 2.35);
    window.__at = [cx + 10, cy + 6];
    const MP = MAPS[validMap(G.mapId)]; MP.daynight = true; MP.clock = 0.5;
    window.__view = () => { const r = document.getElementById('game').getBoundingClientRect(), c = __ps.cam, [X, Y] = toView(__at[0], __at[1]); c.z = zoom; c.x = X - r.width / 2 / zoom; c.y = Y - r.height / 2 / zoom; };
    window.__hold = setInterval(window.__view, 100); window.__view();
    G.paused = true;
  }, ZOOM);
  await p.waitForTimeout(4000);
  const rows = [];
  for (const [id, label, mode, parts, cdpr, downs, extra] of C) {
    if (pick && !pick.includes(id)) continue;
    try {
      await p.evaluate(([mode, parts, cdpr, downs, extra]) => {
        GLR.rqSet(mode, parts);
        if (cdpr) { window.RH_DPR = cdpr; window.__rhResReset(); }
        for (let i = 0; i < downs; i++) GLR.forceDown();
        GLR.lite = extra === 'lite' || extra === 'nightlite';
        MAPS[validMap(G.mapId)].clock = /night/.test(extra || '') ? 0 : 0.5;   // (held: ?gl=full stops the automatic lighter light, which software frames would turn on by themselves; the step-downs are made by forceDown)
      }, [mode, parts, cdpr, downs, extra || null]);
      await p.waitForTimeout(3500);
      // (mean frame interval over 3 s while it draws)
      const ms = await p.evaluate((lite) => new Promise((res) => { let n = 0, t0 = 0; const f = (t) => { if (!t0) t0 = t; n++; if (t - t0 < 3000) requestAnimationFrame(f); else res(+((t - t0) / Math.max(1, n - 1)).toFixed(1)); }; requestAnimationFrame(f); }), extra === 'lite');
      const info = await p.evaluate(() => {
        const d = GLR.diag(), cv = document.getElementById('game'), t = __tank, pal = palFor('allies'), h = hullSprite(t, pal);
        const c = __ps.cam, [vx, vy] = toView(t.x, t.y), lift = typeof gLift === 'function' ? gLift(t.x, t.y) : 0, rect = cv.getBoundingClientRect();
        return {
          cssViewport: [innerWidth, innerHeight], devicePixelRatio, canvasCss: [rect.width, rect.height], canvasPx: [cv.width, cv.height], dprUsed: d.frame.dpr, zoom: c.z,
          screenPxPerGamePx: +(c.z * devicePixelRatio).toFixed(3), canvasPxPerGamePx: +(c.z * cv.width / rect.width).toFixed(3), frame: d.frame, frameRS: FRAME_RS, lvlRS: FRAME_LVL_RS,
          rq: d.rq.name, rsK: d.rsK, rsDown: GLR.rsDown, lite: !!GLR.lite, vehicleLevel: h && h.img ? h.img._k : null, gpuMB: d.gpuMB, atlasMB: d.mem.atlas, atlasPages: d.mem.atlasPages, fbMB: d.mem.framebuffers,
          vehK: unitVisK(t), tankCss: [rect.left + (vx - c.x) * c.z, rect.top + (vy - lift - c.y) * c.z], gameT: +G.t.toFixed(1),
        };
      });
      await p.screenshot({ path: path.join(out, id + '.png'), timeout: 300000 });
      rows.push({ id, label, dev: 'iphone', mode, parts, frameMs: ms, ...info, errs: errs.splice(0) });
      console.log(id, ms + ' ms', JSON.stringify({ c: info.canvasPx, f: [info.frame.w, info.frame.h, info.frame.rs], lvl: info.vehicleLevel, rq: info.rq, gpu: info.gpuMB, atlas: info.atlasMB, lite: info.lite }));
      fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify(rows, null, 1));
    } catch (e) { console.log(id, 'FAILED', e.message.split('\n')[0]); }
  }
  // live switching in a running battle: every mode in turn, unpaused, 6 s each, then the log the panel keeps
  await p.evaluate(() => { G.paused = false; });
  for (const m of ['prod', 'f1', 'f2', 'n3', 'cand']) { await p.evaluate((m) => GLR.rqSet(m), m); await p.waitForTimeout(6000); }
  const log = await p.evaluate(() => { GLR.rqSet('prod'); return GLR.rqLog; });
  fs.writeFileSync(path.join(out, 'live-log.json'), JSON.stringify({ log, errs }, null, 1));
  console.log('live log', log.length, 'entries; errors', errs.length, errs.slice(0, 3));
  await b.close();
})();
