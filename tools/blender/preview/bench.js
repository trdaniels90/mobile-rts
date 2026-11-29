// Benchmark: pre-rendered Medium Tanks (src/rhveh.js) against the voxel renderer (?veh=voxel), 100 / 250 / 500 tanks on
// screen, HD graphics on (WebGL). For each: frame times over a few seconds (mean, 95th percentile, worst, fps), the units'
// share of the drawing (art.js drawParts.units), WebGL draw calls and quads a frame (gl.js), the vehicle pictures' bytes,
// the script heap, and the time to load (sheets) or to make the first pictures (voxels). Served over http (see ingame.js).
//   node tools/blender/preview/bench.js [counts, e.g. 100,250,500] [seconds]
// This container draws WebGL on the CPU (SwiftShader): absolute numbers are far below a real GPU's; compare the two ways.
const { chromium } = require('playwright');
const counts = (process.argv[2] || '100,250,500').split(',').map(Number), secs = +(process.argv[3] || 5);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
  const rows = [];
  for (const mode of ['sprite', 'voxel']) for (const n of counts) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }), p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    const t0 = Date.now();
    await p.goto('http://127.0.0.1:8765/index.html?hd=1&veh=' + mode);
    if (mode === 'sprite') await p.waitForFunction(() => RHVeh.ready('mtank'), null, { timeout: 30000 });
    const loadMs = mode === 'sprite' ? await p.evaluate(() => RHVeh.R.loads.mtank) : null;
    await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForTimeout(300);
    await p.evaluate(() => { const m = document.querySelector('#maps [data-map="bridge"]'); if (m) m.click(); document.querySelector('#maps [data-map-go]').click(); });
    await p.waitForFunction(() => typeof G !== 'undefined' && G && G.t > 1, null, { timeout: 120000 });
    // n tanks in a block on screen (the camera starts on the base), half the turrets turning, some firing
    await p.evaluate((n) => {
      const sp = document.getElementById('splash'); if (sp) sp.remove();
      const me = G.teams[G.me], m = G.entities.find((e) => e.alive && e.team === G.me), cx = m.x, cy = m.y;
      const side = Math.ceil(Math.sqrt(n)), gap = Math.min(22, 560 / side);
      for (let i = 0; i < n; i++) {
        const u = addUnit('mtank', me, cx - side * gap / 2 + (i % side) * gap, cy - side * gap / 3 + Math.floor(i / side) * gap * 0.7);
        u.face = u.tface = (i * 0.37) % (Math.PI * 2); setGuard(u, u.x, u.y); u._spin = i % 2;
      }
      window.__spin = setInterval(() => { for (const u of G.entities) if (u._spin && u.alive) { u.tface += 0.05; if (Math.random() < 0.01) u.shotAt = G.t; } }, 16);
    }, n);
    const first = await p.evaluate(() => new Promise((ok) => { const t = performance.now(); requestAnimationFrame(() => requestAnimationFrame(() => ok(performance.now() - t))); }));
    await p.waitForTimeout(1500);   // (settle: pictures made, atlases filled)
    const r = await p.evaluate((secs) => new Promise((ok) => {
      const ft = [], calls = [], quads = [], units = [], gpu = []; let last = performance.now();
      const step = (t) => {
        ft.push(t - last); last = t;
        if (typeof GLR !== 'undefined' && GLR) { calls.push(GLR.calls || 0); quads.push(GLR.quads || 0); }
        if (typeof drawParts !== 'undefined') { units.push(drawParts.unit || 0); gpu.push(drawParts.gpu || 0); }
        if (ft.length < 4000 && t - ft[0] < secs * 1000 + 1e6 && performance.now() - start < secs * 1000) requestAnimationFrame(step); else done();
      };
      const start = performance.now();
      const done = () => {
        const s = ft.slice(1).sort((a, c) => a - c), mean = s.reduce((a, c) => a + c, 0) / s.length, avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
        let vb = 0;
        if (typeof spriteCache2 !== 'undefined') for (const [k, v] of spriteCache2) if (/mtank/.test(k) && v && v.img) { vb += v.img.width * v.img.height * 4; if (v.sh) vb += v.sh.width * v.sh.height * 4; }
        ok({ frames: s.length, mean, p95: s[Math.floor(s.length * 0.95)], worst: s[s.length - 1], fps: 1000 / mean, calls: avg(calls), quads: avg(quads), unitsMs: avg(units), gpuMs: avg(gpu),
          picBytes: typeof RHVeh !== 'undefined' && RHVeh.active({ type: 'mtank' }) ? RHVeh.R.bytes : vb,
          heap: performance.memory ? performance.memory.usedJSHeapSize : null, onSprites: RHVeh.active({ type: 'mtank' }) });
      };
      requestAnimationFrame(step);
    }), secs);
    rows.push({ mode, n, loadMs, firstFrameMs: Math.round(first), ...r, errs: errs.length });
    console.log(JSON.stringify(rows[rows.length - 1]));
    await ctx.close();
  }
  await b.close();
  const f = (v, d = 1) => (v === null || v === undefined ? '-' : (+v).toFixed(d));
  console.log('\nmode     tanks  fps    mean ms  p95 ms  worst ms  units ms  gpu ms  calls  quads   pictures MB  heap MB  load/first ms');
  for (const r of rows) console.log(`${r.mode.padEnd(8)} ${String(r.n).padStart(5)}  ${f(r.fps).padStart(5)}  ${f(r.mean).padStart(7)}  ${f(r.p95).padStart(6)}  ${f(r.worst).padStart(8)}  ${f(r.unitsMs).padStart(8)}  ${f(r.gpuMs).padStart(6)}  ${f(r.calls, 0).padStart(5)}  ${f(r.quads, 0).padStart(5)}  ${f(r.picBytes / 2 ** 20).padStart(11)}  ${f(r.heap / 2 ** 20).padStart(7)}  ${r.loadMs !== null ? r.loadMs : '-'} / ${r.firstFrameMs}`);
})();
