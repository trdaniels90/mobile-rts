// Medium Tank fidelity audit (RA2 build): where the pre-rendered tank's detail goes between the 4x master sheets and the
// screen. One seeded daylight scene (River Crossing, the tank alone on open ground, facing 2.35 rad), on an iPhone 13
// (portrait, 3x) and a PC (1440 x 900, 1x and 2x), in each configuration; for each, a crop of the tank exactly as the
// screen shows it, the numbers behind it (HD, frame px a game px, the frame's level of tank pictures and their size, the
// canvas's px a CSS px, zoom, screen px a game px) and a check that the frames the game made are the masters' own pixels.
// Served over http (python3 -m http.server 8765 --bind 127.0.0.1, from the repo). Not part of the game.
//   node tools/blender/preview/fidelity.js <out dir>
// Configurations (CONFIGS env, JSON, to change): [id, device, query, zoom ('norm' = the game's own start zoom, or a number),
// present filter ('' as the game does, 'nearest' or 'linear': the last stretch of the frame onto the screen, forced through
// WebGL's sampler for that one comparison), local storage].
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path');
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const PC1 = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, PC2 = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const DEV = { iphone: devices['iPhone 13'], pc1: PC1, pc2: PC2 };
const HDON = { 'rh-hd': '1' }, HDOFF = {};
const CONFIGS = process.env.CONFIGS ? JSON.parse(process.env.CONFIGS) : [
  // the owner's case: a fresh device (HD graphics off: the default), normal and maximum zoom
  ['iphone-hdoff-norm', 'iphone', '', 'norm', '', HDOFF],
  ['iphone-hdoff-max', 'iphone', '', 3.5, '', HDOFF],
  ['iphone-hdoff-max-linear', 'iphone', '', 3.5, 'linear', HDOFF],
  // HD graphics on (the RA2 build's frame at 4 px a game px)
  ['iphone-hd4-norm', 'iphone', '', 'norm', '', HDON],
  ['iphone-hd4-max', 'iphone', '', 3.5, '', HDON],
  ['iphone-hd4-max-nearest', 'iphone', '', 3.5, 'nearest', HDON],
  ['iphone-hd2-max', 'iphone', 'hdk=2', 3.5, '', HDON],
  ['pc1-hdoff-norm', 'pc1', '', 'norm', '', HDOFF],
  ['pc1-hd4-norm', 'pc1', '', 'norm', '', HDON],
  ['pc1-hd4-max', 'pc1', '', 3.5, '', HDON],
  ['pc2-hd4-norm', 'pc2', '', 'norm', '', HDON],
  ['pc2-hd4-max', 'pc2', '', 3.5, '', HDON],
  // the post-processing: the same as iphone-hd4-max without the look's light and with flat normals (gl=flatlight)
  ['iphone-hd4-max-nolight', 'iphone', 'lookoff=light&gl=flatlight', 3.5, '', HDON],
  // 1:1: the frame (4 px a game px) put on a 2x PC canvas at zoom 2, so screen px = frame px (the atlas and frame checked)
  ['pc2-hd4-1to1-nolight', 'pc2', 'lookoff=light&gl=flatlight', 2, '', HDON],
  // night (River Crossing lit as midnight, as a day-and-night map would be): how much the night's shade takes away
  ['iphone-hd4-max-night', 'iphone', '', 3.5, '', HDON, { night: true }],
];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const rows = [];
  for (const [id, dev, query, zoom, pf, ls, opt = {}] of CONFIGS) {
    const ctx = await b.newContext({ ...DEV[dev] }), p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.addInitScript(([ls, pf]) => {
      localStorage.setItem('rh-style', 'ra2'); localStorage.setItem('rh-vox', 'ra2');
      for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v);
      if (pf) {   // the last stretch's filter, forced: every sampler on unit 0 while the frame goes onto the screen
        const P = WebGL2RenderingContext.prototype, bs = P.bindSampler, vp = P.viewport; let mine = null;
        P.bindSampler = function (u, s) {
          if (u === 0 && window.__presenting) {
            if (!mine) { mine = this.createSampler(); const f = pf === 'linear' ? this.LINEAR : this.NEAREST; this.samplerParameteri(mine, this.TEXTURE_MIN_FILTER, f); this.samplerParameteri(mine, this.TEXTURE_MAG_FILTER, f); this.samplerParameteri(mine, this.TEXTURE_WRAP_S, this.CLAMP_TO_EDGE); this.samplerParameteri(mine, this.TEXTURE_WRAP_T, this.CLAMP_TO_EDGE); }
            return bs.call(this, u, s ? mine : mine);
          }
          return bs.call(this, u, s);
        };
        void vp;
      }
    }, [ls, pf]);
    await p.goto('http://127.0.0.1:8765/index.html' + (query ? '?' + query : ''));
    await p.waitForFunction(() => typeof RHVeh !== 'undefined' && RHVeh.ready('mtank'), null, { timeout: 30000 });
    if (pf) await p.evaluate(() => { const o = GLR.present; GLR.present = function (...a) { window.__presenting = true; try { return o.apply(this, a); } finally { window.__presenting = false; } }; });
    await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
    await p.evaluate(() => { const m = document.querySelector('#maps [data-map="river"]'); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); });
    await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 120000 });
    const info = await p.evaluate(([zoom, opt]) => {
      const sp = document.getElementById('splash'); if (sp) sp.remove();
      const startZ = __ps.cam.z;
      const native = Math.random; let s = 4242; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      if (opt.night) { MAPS.river.daynight = true; MAPS.river.clock = 0; }   // (midnight: dayNight().night 1)
      newWorld('allies', 'normal', 4242, 0, false, 'river');
      Math.random = native;
      const me = G.teams[G.me], base = G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld');
      const x = base.x + 10, y = base.y + 110;
      const t = addUnit('mtank', me, x, y); t.face = t.tface = 2.35; setGuard(t, t.x, t.y);
      for (let i = 0; i < NCELLS; i++) { G.seen[i] = 1; }
      G.paused = true;
      const c = __ps.cam, z = zoom === 'norm' ? startZ : +zoom, [vx, vy] = toView(x, y); c.z = z;
      c.x = vx - innerWidth / z / 2; c.y = vy - innerHeight * 0.38 / z;
      window.__tank = t;
      return { z, startZ };
    }, [zoom, opt]);
    await p.waitForTimeout(3500);
    const m = await p.evaluate(async () => {
      const t = __tank, pal = palFor('allies'), h = hullSprite(t, pal), tu = turretSprite(t, pal), br = barrelSprite(t, pal);
      const c = __ps.cam, [vx, vy] = toView(t.x, t.y), lift = typeof gLift === 'function' ? gLift(t.x, t.y) : 0;
      // the made frames against the masters: every pixel of the hull frame at this facing (only when the level is 4)
      let same = null;
      if (h.img._k === 4) {
        const man = RHVeh.man('mtank'), f = man.frames.hull[Math.round(t.face / (Math.PI * 2) * 32) % 32];
        const bmp = await createImageBitmap(await (await fetch('vehicles/mtank/color.webp?h=' + man.hash)).blob());
        const a = document.createElement('canvas'); a.width = f[2]; a.height = f[3]; const ga = a.getContext('2d'); ga.drawImage(bmp, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
        const A = ga.getImageData(0, 0, f[2], f[3]).data, B = h.img.getContext('2d').getImageData(0, 0, h.img.width, h.img.height).data;
        let mx = 0; for (let i = 0; i < A.length; i++) mx = Math.max(mx, Math.abs(A[i] - B[i]));
        same = { w: h.img.width, h: h.img.height, masterW: f[2], masterH: f[3], maxDiff: mx };
      }
      const cv = document.getElementById('game');
      return {
        night: nightLevel(), hd: HD.on, hdPref: HD.pref, FK: HD.FK, frameRS: FRAME_RS, glLit: !!GLR.lit, glRS: GLR.rs,
        level: h.img._k, hullPx: [h.img.width, h.img.height], turretPx: [tu.img.width, tu.img.height], barrelPx: br ? [br.img.width, br.img.height] : null,
        canvasDPR: cv.width / parseFloat(cv.style.width), deviceDPR: devicePixelRatio, z: c.z,
        screenPxPerGamePx: c.z * devicePixelRatio, canvasPxPerFramePx: c.z * (cv.width / parseFloat(cv.style.width)) / FRAME_RS,
        cssX: (vx - c.x) * c.z, cssY: (vy - lift - c.y) * c.z + parseFloat(getComputedStyle(cv).top || 0),
        same,
      };
    });
    const R = 26 * m.z;   // a box 52 game px across around the tank, in CSS px
    const clip = { x: Math.round(m.cssX - R), y: Math.round(m.cssY - R * 0.85), width: Math.round(2 * R), height: Math.round(1.5 * R) };
    await p.screenshot({ path: path.join(out, id + '.png'), clip });
    rows.push({ id, dev, query, pf, ...m, clip, errs: errs.length });
    console.log(id, JSON.stringify(m), errs.slice(0, 2));
    await ctx.close();
  }
  fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify(rows, null, 1));
  await b.close();
})();
