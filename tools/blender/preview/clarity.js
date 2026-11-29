// Clarity comparison of the pre-rendered Medium Tank in play, on an iPhone 13 (portrait) with the owner's settings (HD
// graphics and HD ground on, Red Alert 2 colours and voxels): one seeded scene (the tank beside a voxel Light Tank, riflemen
// and a Power Plant, for scale), the same camera and zoom, in each configuration; a screenshot, a crop of the tank and its
// neighbours enlarged, frames a second and memory. Served over http (see ingame.js).
//   node tools/blender/preview/clarity.js <out prefix> [zoom]
const { chromium, devices } = require('playwright'); const fs = require('fs');
const [out, zoom = '2'] = process.argv.slice(2);
const CONFIGS = process.env.CONFIGS ? JSON.parse(process.env.CONFIGS) : [
  ['A', 'the HD frame at 2 px a game px, the masters shrunk by the canvas (as first shipped)', 'hdk=2&vehfilter=smooth'],
  ['B', 'nearest-neighbour: every 2nd pixel of the masters', 'hdk=2&vehfilter=nearest'],
  ['C', 'the HD frame at 4 px a game px (the default since 2026-11-29), the 4x masters as they are', ''],
  ['D', 'the HD frame at 2, the packer\'s 2x frames (Lanczos and light sharpening, made once offline)', 'hdk=2&vehfilter=sheet'],
  ['V', 'voxel Medium Tank, for reference (frame at 4)', 'veh=voxel'],
];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
  const rows = [];
  for (const [id, label, query] of CONFIGS) {
    const ctx = await b.newContext({ ...devices['iPhone 13'] }), p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    await p.addInitScript(() => { localStorage.setItem('rh-hd', '1'); localStorage.setItem('rh-hd-ground', '1'); localStorage.setItem('rh-style', 'ra2'); localStorage.setItem('rh-vox', 'ra2'); });
    await p.goto('http://127.0.0.1:8765/index.html?' + query);
    if (!/veh=voxel/.test(query)) await p.waitForFunction(() => RHVeh.ready('mtank'), null, { timeout: 30000 });
    await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
    await p.evaluate(() => { const m = document.querySelector('#maps [data-map="river"]'); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); });
    await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 120000 });
    await p.evaluate((zoom) => {
      const sp = document.getElementById('splash'); if (sp) sp.remove();
      const native = Math.random; let s = 4242; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      newWorld('allies', 'normal', 4242, 0, false, 'river');
      Math.random = native;
      const me = G.teams[G.me], base = G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld');
      const x = base.x + 10, y = base.y + 90;
      const t = addUnit('mtank', me, x, y); t.face = t.tface = 2.35; setGuard(t, t.x, t.y);
      const l = addUnit('ltank', me, x + 34, y + 10); l.face = l.tface = 2.35; setGuard(l, l.x, l.y);
      for (let k = 0; k < 3; k++) { const r = addUnit('rifle', me, x - 30 + k * 7, y + 18); r.face = 1; setGuard(r, r.x, r.y); }
      const pp = addBuilding('power', me, Math.floor(x / CELL) - 3, Math.floor(y / CELL) - 3); pp.buildT = 1; pp.hp = pp.maxHp;
      G.paused = true;
      const c = __ps.cam, [vx, vy] = toView(x, y); c.z = +zoom;
      c.x = vx - innerWidth / c.z / 2; c.y = vy - innerHeight * 0.38 / c.z;
      window.__tank = t;
    }, zoom);
    await p.waitForTimeout(4000);
    // frames a second and memory, the scene still
    const m = await p.evaluate(() => new Promise((ok) => {
      const ft = []; let last = performance.now(), t0 = last;
      const step = (t) => { ft.push(t - last); last = t; if (t - t0 < 4000) requestAnimationFrame(step); else done(); };
      const done = () => { const s = ft.slice(2).sort((a, c) => a - c), mean = s.reduce((a, c) => a + c, 0) / s.length;
        const rm = typeof RHVeh !== 'undefined' ? RHVeh.memory() : {};
        ok({ fps: 1000 / mean, mean, p95: s[Math.floor(s.length * 0.95)], heap: performance.memory ? performance.memory.usedJSHeapSize : 0,
          tankFrames: rm.frames || 0, rs: FRAME_RS, k: hullSprite(__tank, palFor('allies')).img._k, frameMB: innerWidth * innerHeight * FRAME_RS * FRAME_RS * 4 / 1048576 }); };
      requestAnimationFrame(step);
    }));
    const shot = `${out}-${id}.png`; await p.screenshot({ path: shot });
    rows.push({ id, label, ...m, errs: errs.length });
    console.log(id, JSON.stringify({ fps: m.fps.toFixed(1), meanMs: m.mean.toFixed(1), p95: m.p95.toFixed(1), heapMB: (m.heap / 1048576).toFixed(1), tankFramesMB: (m.tankFrames / 1048576).toFixed(2), frameRS: m.rs, spriteK: m.k, frameBufferMB: m.frameMB.toFixed(1) }), errs.slice(0, 2));
    await ctx.close();
  }
  fs.writeFileSync(out + '-rows.json', JSON.stringify(rows));
  await b.close();
})();
