// Dynamic fog R3 (Phase 2.15, item 7): drawing, in a browser. SOFTWARE RENDERING (headless Chromium, SwiftShader): never a phone's or
// a GPU's frame time; compare trees run here with each other only.
//   node tools/sim/fog-r3-render.js <repo> [--map lakes] [--sides 6] [--minutes 5] [--seconds 15] [--size 1280x720] [--dpr 1] [--json out]
// One battle, all sides the computer, viewed as side 0 (its fog drawn: unexplored, explored and live), fast-forwarded off the clock,
// then drawn on the browser's own clock for --seconds with the camera over side 0's army. Per frame: the gap between frames, the
// game's work on the main thread in it (frameWork: from the frame's start to the end of the game's callback), the simulation steps
// done in it (update, wrapped) and the rest (drawAndRest = frameWork - update: the drawing, the fog's fade and texture, the HUD).
// mean, p50, p95, p99, worst. Network refused (file:// only).
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
(async () => {
  const root = path.resolve(process.argv[2] || '.');
  const MAP = arg('map', 'lakes'), NS = +arg('sides', 6), MIN = +arg('minutes', 5), SEC = +arg('seconds', 15), OUT = arg('json', null);
  const [W, H] = arg('size', '1280x720').split('x').map(Number), DPR = +arg('dpr', 1);
  const sides = NS === 6 ? [['allies', 0], ['soviets', 0], ['rebels', 0], ['soviets', 1], ['allies', 1], ['rebels', 1]]
    : NS === 4 ? [['allies', 0], ['soviets', 0], ['rebels', 1], ['allies', 1]] : [['allies', 0], ['soviets', 1]];
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
  const p = await ctx.newPage(); const errs = [], refused = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith('file://') || u.startsWith('data:') || u.startsWith('blob:')) return r.continue(); refused.push(u); return r.abort(); });
  await p.goto('file://' + root + '/index.html?server=off');
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 90000 });
  await p.evaluate(([MAP, sides]) => {
    __ps.mapId = MAP;
    __ps.startGame(20261221, sides.map(([faction, ally]) => ({ faction, ally, ai: true, diff: 'normal' })));
    document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove();
    for (const t of G.teams) { t.isAI = true; t.auto = true; }
  }, [MAP, sides]);
  await p.waitForTimeout(3000);
  await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden; }, null, { timeout: 240000, polling: 500 });
  for (let m = 0; m < MIN; m++) await p.evaluate(() => { if (typeof clockFix !== 'undefined') clockFix = 0; for (let i = 0; i < 30 * 60 && !G.over; i++) __ps.update(1 / 30); for (const t of G.teams) t.isAI = true; });
  const res = await p.evaluate((SEC) => new Promise((done) => {
    if (typeof clockFix !== 'undefined') clockFix = null;
    // the camera over side 0's army (the most of its units within 10 cells of one), else its base
    const mine = G.entities.filter((e) => e.alive && e.team === G.me && e.kind === 'unit' && !e.def.harvester);
    let best = null, bn = -1; for (const u of mine) { let n = 0; for (const v of mine) if (Math.abs(v.x - u.x) < 240 && Math.abs(v.y - u.y) < 240) n++; if (n > bn) { bn = n; best = u; } }
    const at = best || G.entities.find((e) => e.alive && e.team === G.me && e.kind === 'bld');
    if (at) __ps.centerOn(at.x, at.y);
    // (this callback runs after the game's own in each frame, so the time from the frame's start (now) to here is the game's frame
    // work on the main thread; the GPU side of WebGL is not in it)
    const U = window.update; let u = 0;
    window.update = function () { const t0 = performance.now(); try { return U.apply(this, arguments); } finally { u += performance.now() - t0; } };
    const gap = [], upd = [], drw = [], work = []; let last = 0; const end = performance.now() + SEC * 1000;
    const f = (now) => {
      const w = performance.now() - now;
      if (last) { gap.push(now - last); upd.push(u); work.push(w); drw.push(Math.max(0, w - u)); }
      u = 0; last = now;
      if (now < end) requestAnimationFrame(f);
      else {
        window.update = U;
        const st = (a) => { const b = a.slice().sort((x, y) => x - y), q = (k) => +b[Math.min(b.length - 1, Math.floor(k * b.length))].toFixed(2); return { n: a.length, mean: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2), p50: q(0.5), p95: q(0.95), p99: q(0.99), worst: +b[b.length - 1].toFixed(2) }; };
        let live = 0, expl = 0; const L = typeof liveSight === 'function' ? liveSight(G.me) : null; for (let i = 0; i < NCELLS; i++) { if (G.seen[i]) expl++; if (L && L[i]) live++; }
        done({ t: Math.round(G.t), units: G.entities.filter((e) => e.alive && e.kind === 'unit').length, gl: typeof GLR === 'object' && !!GLR,
          cells: { all: NCELLS, explored: expl, live }, frameGap: st(gap), frameWork: st(work), update: st(upd), drawAndRest: st(drw) });
      }
    };
    requestAnimationFrame(f);
  }), SEC);
  const out = { tree: root, map: MAP, sides: NS, minutes: MIN, seconds: SEC, size: [W, H], dpr: DPR, rendering: 'SOFTWARE (SwiftShader, headless Chromium): not a device or GPU result', ...res, errors: errs.slice(0, 5), refused: refused.length };
  console.log(JSON.stringify(out, null, 1));
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  await b.close();
})();
