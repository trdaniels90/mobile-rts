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
const VTYPE = process.env.VTYPE || 'mtank';   // (another pre-rendered vehicle: VTYPE=htank; fidelity_check.py --type the same)
const UTYPE = { harv_sov: 'harv' }[VTYPE] || VTYPE;   // (a faction's own package, VTYPE=harv_sov: the Soviets' Ore Truck; its unit type)
const VLOAD = +(process.env.VLOAD || 0);   // (the Ore Truck loaded: VLOAD=1000, its ore overlay on; fidelity_check.py --load)
const PC1 = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, PC2 = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };
const DEV = { iphone: devices['iPhone 13'], pc1: PC1, pc2: PC2 };
const HDON = { 'rh-hd': '1' }, HDOFF = {};
// [id, device, query, zoom, present filter forced ('' = as the game does), local storage, options {night}]. "legacy": the
// 1x drawing (?hd=0: what a device with HD graphics off showed before 2026-11-29's change); "linear": HD with the single
// smooth tap of before (?vf=linear); "hybrid": the new default. mdpr3: the phone at its native 3x (?mdpr=3).
const N = { night: true };
// `regress` (2nd argument): the Medium Tank regression set (tools/blender/reference/mtank/: fidelity_check.py --check).
const REGRESS = [
  ['iphone-norm', 'iphone', '', 'norm', '', {}], ['iphone-max', 'iphone', '', 3.5, '', {}],
  ['pc1-norm', 'pc1', '', 'norm', '', {}], ['pc2-max', 'pc2', '', 3.5, '', {}], ['night-iphone-max', 'iphone', '', 3.5, '', {}, N],
];
const CONFIGS = process.argv[3] === 'regress' ? REGRESS : process.env.CONFIGS ? JSON.parse(process.env.CONFIGS) : [
  ['iphone-legacy-norm', 'iphone', 'hd=0', 'norm', '', {}], ['iphone-legacy-max', 'iphone', 'hd=0', 3.5, '', {}],
  ['iphone-linear-norm', 'iphone', 'vf=linear', 'norm', '', {}], ['iphone-linear-max', 'iphone', 'vf=linear', 3.5, '', {}],
  ['iphone-hybrid-norm', 'iphone', '', 'norm', '', {}],
  ['iphone-oldsettings-norm', 'iphone', '', 'norm', '', { 'rh-hd': '', 'rh-hd-ground': '0' }],   // (saved "off" settings: must not turn HD off)
  ['iphone-hybrid-max', 'iphone', '', 3.5, '', {}],
  ['iphone3x-linear-norm', 'iphone', 'mdpr=3&vf=linear', 'norm', '', {}], ['iphone3x-linear-max', 'iphone', 'mdpr=3&vf=linear', 3.5, '', {}],
  ['iphone3x-hybrid-norm', 'iphone', 'mdpr=3', 'norm', '', {}], ['iphone3x-hybrid-max', 'iphone', 'mdpr=3', 3.5, '', {}],
  ['pc1-legacy-norm', 'pc1', 'hd=0', 'norm', '', {}],
  ['pc1-linear-norm', 'pc1', 'vf=linear', 'norm', '', {}], ['pc1-linear-max', 'pc1', 'vf=linear', 3.5, '', {}],
  ['pc1-hybrid-norm', 'pc1', '', 'norm', '', {}], ['pc1-hybrid-max', 'pc1', '', 3.5, '', {}],
  ['pc2-linear-norm', 'pc2', 'vf=linear', 'norm', '', {}], ['pc2-linear-max', 'pc2', 'vf=linear', 3.5, '', {}],
  ['pc2-hybrid-norm', 'pc2', '', 'norm', '', {}], ['pc2-hybrid-max', 'pc2', '', 3.5, '', {}],
  // the adaptive frame study (?frs=auto: 2 px a game px while the screen shows 2 or fewer, else 4)
  ['iphone-auto-norm', 'iphone', 'frs=auto', 'norm', '', {}], ['iphone-auto-max', 'iphone', 'frs=auto', 3.5, '', {}],
  ['iphone3x-auto-norm', 'iphone', 'mdpr=3&frs=auto', 'norm', '', {}], ['pc1-auto-norm', 'pc1', 'frs=auto', 'norm', '', {}],
  // midnight
  ['night-iphone-legacy-norm', 'iphone', 'hd=0', 'norm', '', {}, N], ['night-iphone-linear-norm', 'iphone', 'vf=linear', 'norm', '', {}, N],
  ['night-iphone-hybrid-norm', 'iphone', '', 'norm', '', {}, N], ['night-iphone-hybrid-max', 'iphone', '', 3.5, '', {}, N],
  ['night-pc1-hybrid-norm', 'pc1', '', 'norm', '', {}, N],
  // the night study (developers' switches, not defaults): pictures at 60% of the ground's darkness; darkened by multiplying
  ['night-iphone-hybrid-norm-spr60', 'iphone', 'nightspr=0.6', 'norm', '', {}, N], ['night-iphone-hybrid-norm-mul', 'iphone', 'nightmul=1', 'norm', '', {}, N],
  ['night-iphone-hybrid-norm-mul-spr75', 'iphone', 'nightmul=1&nightspr=0.75', 'norm', '', {}, N],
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
    await p.waitForFunction((t) => typeof RHVeh !== 'undefined' && RHVeh.ready(t), VTYPE, { timeout: 30000 });
    await p.evaluate(([t, l, ut]) => { window.__vtype = t; window.__utype = ut; window.__vload = l; window.__vside = RHVeh.man(t).native || 'allies'; }, [VTYPE, VLOAD, UTYPE]);
    if (pf) await p.evaluate(() => { const o = GLR.present; GLR.present = function (...a) { window.__presenting = true; try { return o.apply(this, a); } finally { window.__presenting = false; } }; });
    await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
    await p.evaluate(() => { const m = document.querySelector('#maps [data-map="river"]'); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); });
    await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 120000 });
    const info = await p.evaluate(([zoom, opt]) => {
      const sp = document.getElementById('splash'); if (sp) sp.remove();
      // (the battle is paused below for the measurement, and ui.js only takes its Loading card down on a running frame: a card
      // up at this moment would stay over the picture; with more vehicle types building frames at the start it sometimes is)
      const dp = document.getElementById('deploying'); if (dp) dp.style.display = 'none';
      const startZ = __ps.cam.z;
      const native = Math.random; let s = 4242; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      if (opt.night) { MAPS.river.daynight = true; MAPS.river.clock = 0; }   // (midnight: dayNight().night 1)
      newWorld(window.__vside, 'normal', 4242, 0, false, 'river');   // (the vehicle's own side: its masters as they are)
      Math.random = native;
      const me = G.teams[G.me], base = G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld');
      const x = base.x + 10, y = base.y + 110;
      const t = addUnit(window.__utype, me, x, y); t.face = t.tface = 2.35; setGuard(t, t.x, t.y);
      if (t.def.harvester) { t.load = window.__vload; t.hs = 'wait'; t.htimer = 1e9; }   // (an Ore Truck: parked, empty or loaded)
      for (let i = 0; i < NCELLS; i++) { G.seen[i] = 1; }
      G.paused = true;
      const c = __ps.cam, z = zoom === 'norm' ? startZ : +zoom, [vx, vy] = toView(x, y); c.z = z;
      c.x = vx - innerWidth / z / 2; c.y = vy - innerHeight * 0.38 / z;
      window.__tank = t;
      return { z, startZ };
    }, [zoom, opt]);
    await p.waitForTimeout(3500);
    const m = await p.evaluate(async () => {
      const t = __tank, pal = palFor(window.__vside), h = hullSprite(t, pal), tu = turretSprite(t, pal), br = barrelSprite(t, pal);
      const c = __ps.cam, [vx, vy] = toView(t.x, t.y), lift = typeof gLift === 'function' ? gLift(t.x, t.y) : 0;
      // the made frames against the masters: every pixel of the hull frame at this facing (only when the level is 4)
      let same = null;
      if (h.img._k === 4) {
        const man = RHVeh.man(window.__vtype), f = man.frames.hull[Math.round(t.face / (Math.PI * 2) * 32) % 32];
        const bmp = await createImageBitmap(await (await fetch('vehicles/' + window.__vtype + '/color.webp?h=' + man.hash)).blob());
        const a = document.createElement('canvas'); a.width = f[2]; a.height = f[3]; const ga = a.getContext('2d'); ga.drawImage(bmp, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
        const A = ga.getImageData(0, 0, f[2], f[3]).data, B = h.img.getContext('2d').getImageData(0, 0, h.img.width, h.img.height).data;
        let mx = 0; for (let i = 0; i < A.length; i++) mx = Math.max(mx, Math.abs(A[i] - B[i]));
        same = { w: h.img.width, h: h.img.height, masterW: f[2], masterH: f[3], maxDiff: mx };
      }
      const cv = document.getElementById('game');
      return {
        night: nightLevel(), hd: HD.on, hdGround: HD.ground, hdPref: HD.pref, FK: HD.FK, frameRS: FRAME_RS, glLit: !!GLR.lit, glRS: GLR.rs,
        level: h.img._k, hullPx: [h.img.width, h.img.height], turretPx: tu ? [tu.img.width, tu.img.height] : null, barrelPx: br ? [br.img.width, br.img.height] : null,
        canvasDPR: cv.width / parseFloat(cv.style.width), deviceDPR: devicePixelRatio, z: c.z,
        screenPxPerGamePx: c.z * devicePixelRatio, canvasPxPerFramePx: c.z * (cv.width / parseFloat(cv.style.width)) / FRAME_RS,
        cssX: (vx - c.x) * c.z, cssY: (vy - lift - c.y) * c.z + parseFloat(getComputedStyle(cv).top || 0),
        same,
      };
    });
    const perf = await p.evaluate(() => new Promise((ok) => {
      const ft = []; let last = performance.now(); const t0 = last, light = [];
      const step = (t) => { ft.push(t - last); last = t; if (GLR.ms) light.push(GLR.ms.light + GLR.ms.rec); if (t - t0 < 3000) requestAnimationFrame(step); else done(); };
      const done = () => { const s = ft.slice(2).sort((a, c) => a - c), mean = s.reduce((a, c) => a + c, 0) / s.length, t = GLR.targets ? GLR.targets() : {};
        ok({ fps: +(1000 / mean).toFixed(1), meanMs: +mean.toFixed(1), p95Ms: +s[Math.floor(s.length * 0.95)].toFixed(1), cpuGlMs: +(light.reduce((a, c) => a + c, 0) / Math.max(1, light.length)).toFixed(2),
          calls: GLR.calls, quads: GLR.quads, targetsMB: +((t.total || 0) / 1048576).toFixed(1), frame: t.frame, tankFramesMB: +(RHVeh.memory().frames / 1048576).toFixed(2), filter: GLR.vf }); };
      requestAnimationFrame(step);
    }));
    Object.assign(m, perf);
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
