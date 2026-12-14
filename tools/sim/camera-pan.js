// Keyboard camera panning, frame by frame on a clock the test controls (Round 3, section 15).
//   node tools/sim/camera-pan.js <repo> [another checkout to compare ...]
// The page's clock (performance.now) and its frames (requestAnimationFrame) are replaced before the game loads: time only
// moves when the test says so, and each frame is run by hand with the interval the test chooses. So the camera's speed is
// measured exactly, with no rendering speed, browser scheduling or test timing in it:
//   1  a 2 s pan (D, then W+A, at zoom 2 and 4) at 30, 60, 144 and 240 frames a second, at irregular intervals (4 to 120 ms,
//      seeded), and at 7 frames a second (this environment's software renderer): the distance must be 875 px/s x the time held;
//   2  frames longer than half a second: the pan step counts at most 0.5 s of any one frame (ui.js panStep, "a stall": so
//      that a hitch never throws the view across the map). This is the whole of the Round 2 "regression": see 3;
//   3  the real thing: the same 2 s W+A pan on the real clock, with every frame's length recorded. The distance the code
//      should have moved, given those frame lengths and the 0.5 s cap, is compared with the distance it did move.
// With more than one checkout the same measurements are printed for each, side by side.
const { chromium } = require('playwright');
const repos = process.argv.slice(2);
const CLOCK = () => {
  const real = performance.now.bind(performance), realRaf = window.requestAnimationFrame.bind(window);
  const V = window.__vc = { on: true, t: 5000, q: [], real, realRaf };
  performance.now = () => (V.on ? V.t : real());
  window.requestAnimationFrame = (f) => { if (!V.on) return realRaf(f); V.q.push(f); return V.q.length; };
  window.__frame = (dt) => { V.t += dt; const q = V.q; V.q = []; for (const f of q) { try { f(V.t); } catch (e) { V.err = String(e); } } };
  V.pump = setInterval(() => { if (V.auto !== false) window.__frame(16); }, 4);
};
async function measure(b, root) {
  // (a small window for the controlled runs: thousands of frames are drawn by hand and the speed is in screen pixels a
  // second whatever the window's size; the real-clock run at the end is at 1400 x 800, where Round 2 measured)
  const p = await b.newPage({ viewport: { width: 560, height: 360 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(CLOCK);
  await p.goto('file://' + root + '/index.html');
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 90000 });
  await p.evaluate(() => { __ps.startGame(7); document.getElementById('menu').hidden = true; for (const t of G.teams) { t.isAI = false; t.auto = false; } });
  await p.waitForTimeout(3000);
  await p.waitForFunction(() => G && !G.paused && G.t > 1, null, { timeout: 120000 });   // (the battle is running: a pan does nothing while it loads)
  const out = await p.evaluate(() => {
    const V = __vc; V.auto = false; clearInterval(V.pump);
    const cam = __ps.cam, c = document.getElementById('game');
    const rnd = (() => { let s = 12345; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
    const pan = (z, keys, next, total) => {
      cam.z = z; const [X, Y] = toView(WORLD / 2, WORLD / 2); cam.x = X - c.clientWidth / z / 2; cam.y = Y - c.clientHeight / z / 2;
      __frame(16); __frame(16);
      const x0 = cam.x, y0 = cam.y, t0 = V.t; let n = 0, capped = 0;
      for (const k of keys) window.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
      while (V.t - t0 < total - 0.001) { const dt = Math.min(next(), total - (V.t - t0)); __frame(dt); n++; capped += Math.max(0, dt - 500); }
      for (const k of keys) window.dispatchEvent(new KeyboardEvent('keyup', { key: k }));
      const held = (V.t - t0) / 1000; __frame(16);
      return { px: Math.hypot(cam.x - x0, cam.y - y0) * cam.z, held, n, capped: capped / 1000, ang: Math.round(Math.atan2(cam.y - y0, cam.x - x0) * 180 / Math.PI) };
    };
    const rows = [];
    const rates = [['30 fps', () => 1000 / 30], ['60 fps', () => 1000 / 60], ['144 fps', () => 1000 / 144], ['240 fps', () => 1000 / 240], ['7 fps', () => 1000 / 7], ['irregular 4-120 ms', () => 4 + rnd() * 116]];
    for (const [name, next] of rates) for (const z of [2, 4]) for (const keys of [['d'], ['w', 'a']]) { const r = pan(z, keys, next, 2000); rows.push({ name, z, keys: keys.join('+'), speed: r.px / r.held, n: r.n, ang: r.ang }); }
    // 2 stalls: frames of 300 ms (no cap), 700 ms and 1200 ms (capped at 500 ms each)
    const stalls = [300, 700, 1200].map((ms) => { const r = pan(2, ['w', 'a'], () => ms, ms * 4); return { ms, speed: r.px / r.held, expect: 875 * Math.min(ms, 500) / ms }; });
    V.err0 = V.err || null;
    return { rows, stalls, err: V.err || null };
  });
  await p.close();
  // 3 the real clock: a page of its own, nothing replaced, at the size Round 2 measured (1400 x 800), under a CPU slowed 1x and 6x.
  const q = await b.newPage({ viewport: { width: 1400, height: 800 } }); q.on('pageerror', (e) => errs.push(e.message));
  await q.goto('file://' + root + '/index.html');
  await q.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 90000 });
  await q.evaluate(() => { __ps.startGame(7); document.getElementById('menu').hidden = true; for (const t of G.teams) { t.isAI = false; t.auto = false; } });
  await q.waitForTimeout(4000);
  const cdp = await q.context().newCDPSession(q), real = [];
  for (const rate of [1, 6]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate }); await q.waitForTimeout(800);
    real.push(Object.assign({ rate }, await q.evaluate(async () => {
      const cam = __ps.cam, c = document.getElementById('game'); cam.z = 4; const [X, Y] = toView(WORLD / 2, WORLD / 2); cam.x = X - c.clientWidth / 4 / 2; cam.y = Y - c.clientHeight / 4 / 2;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const gaps = []; let last = performance.now(), run = true; const tick = () => { const now = performance.now(); gaps.push(now - last); last = now; if (run) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
      const x0 = cam.x, y0 = cam.y, t0 = performance.now();
      for (const k of ['d']) window.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
      await new Promise((r) => setTimeout(r, 1500));   // (short, and zoomed in: the camera stops at the map's edge, which a long pan from the middle reaches)
      for (const k of ['d']) window.dispatchEvent(new KeyboardEvent('keyup', { key: k }));
      const held = (performance.now() - t0) / 1000; run = false;
      const px = Math.hypot(cam.x - x0, cam.y - y0) * cam.z, lost = gaps.reduce((s, g) => s + Math.max(0, g - 500), 0) / 1000;
      return { px, held, frames: gaps.length, worst: Math.max(...gaps), over: gaps.filter((g) => g > 500).length, lost, measured: px / held, predicted: 875 * (held - lost) / held };
    })));
  }
  await q.close();
  return { ...out, real, errs };
}
(async () => {
  const b = await chromium.launch(); let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'BAD  ') + m); if (!c) fails++; };
  const res = [];
  for (const root of repos) res.push(await measure(b, root));
  await b.close();
  const head = require('child_process').execSync('git -C ' + repos[0] + ' rev-parse --short HEAD').toString().trim();
  const names = repos.map((r) => require('child_process').execSync('git -C ' + r + ' rev-parse --short HEAD').toString().trim());
  const r0 = res[0];
  const worst = Math.max(...r0.rows.map((r) => Math.abs(r.speed / 875 - 1)));
  ok(worst < 0.002 && !r0.err, `1 this code (${head}): a 2 s pan measures 875 px/s at every frame rate, zoom and direction tried (${r0.rows.length} runs: 30, 60, 144, 240 and 7 frames a second and irregular frames; D and W+A; zoom 2 and 4): the furthest from 875 is ${(worst * 100).toFixed(3)}%`);
  console.log('     ' + ['frames', 'zoom', 'keys', ...names.map((n) => n + ' px/s')].join(' | '));
  r0.rows.forEach((r, i) => console.log('     ' + [r.name, r.z, r.keys, ...res.map((x) => x.rows[i].speed.toFixed(1))].join(' | ')));
  ok(r0.stalls.every((s) => Math.abs(s.speed - s.expect) < 2), `2 stalls: with every frame 300 ms long the pan is still ${r0.stalls[0].speed.toFixed(0)} px/s; with frames of 700 ms it is ${r0.stalls[1].speed.toFixed(0)} (875 x 500/700 = ${r0.stalls[1].expect.toFixed(0)}), of 1200 ms ${r0.stalls[2].speed.toFixed(0)} (${r0.stalls[2].expect.toFixed(0)}): only the part of a frame past half a second is not counted, by design`);
  if (res.length > 1) {
    const same = res.slice(1).every((x) => x.rows.every((r, i) => Math.abs(r.speed - r0.rows[i].speed) < 0.5) && x.stalls.every((s, i) => Math.abs(s.speed - r0.stalls[i].speed) < 0.5));
    ok(same, `the other checkouts (${names.slice(1).join(', ')}) measure the same speeds on the controlled clock, run for run: the pan code did not change between them`);
  }
  res.forEach((x, i) => { for (const R of x.real) {
    ok(Math.abs(R.measured - R.predicted) < 875 * 0.04, `3 ${names[i]} on the real clock (software rendering, CPU ${R.rate}x): D held ${R.held.toFixed(2)} s over ${R.frames} frames (worst ${Math.round(R.worst)} ms; ${R.over} frames over half a second, ${R.lost.toFixed(2)} s past the cap): measured ${R.measured.toFixed(0)} px/s; the frame lengths predict ${R.predicted.toFixed(0)} px/s`);
  } });
  for (const x of res) if (x.errs.length) { console.log('     page errors: ' + x.errs.slice(0, 2).join(' | ')); fails++; }
  console.log(fails ? 'FAIL' : 'PASS'); process.exit(fails ? 1 : 0);
})();
