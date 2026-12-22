// The per-phase profiler (diag.js DiagProf, ?diagprof=1; Phase 2.13): OFF costs nothing, ON records. Playwright, headless
// (software rendering: only that it runs and what it counts are checked, never its times).
//   node tools/sim/diag-prof.js <repo>      (TEST_PORT, default 18741: the repository served on 127.0.0.1 by a small Node server)
// 1 a player's copy (diagnostics off), ?diagprof=1 in the address: DIAG off, no profiler, nothing wrapped;
// 2 diagnostics on (?debug=1), profiler OFF: DIAG.prof undefined, DiagProf null, the game's functions, WebGL's draw calls and
//   HTMLImageElement.decode not wrapped, DIAG.frame not the profiler's; a benchmark window (DiagHud's frames(), which the quick and
//   extended benchmarks use) returns exactly the keys it returned before (no .prof);
// 3 diagnostics on, ?diagprof=1: the same window carries .prof with frames, the main thread by phase, the simulation, drawing by
//   part and units by class and faction, WebGL draw calls and uploads, the GPU timer (or 'unavailable', never a number made up),
//   pacing, long frames, the internal resolution and the HUD; DiagProf.text gives the report lines; the panel shows the switch.
// Ends PASS or FAIL. About 3 minutes. Run it through tools/sim/run-suite.js (the private-test safeguard).
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || '.'), PORT = +(process.env.TEST_PORT || 18741);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
const srv = http.createServer((q, r) => {
  const p = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
});
const KEYS = ['n', 'fps', 'low1', 'p50', 'p95', 'p99', 'max', 'o33', 'o50', 'stalls', 'heap'];   // (DiagHud frames(): what it returned before 2.13)
(async () => {
  await new Promise((res) => srv.listen(PORT, '127.0.0.1', res));
  const base = `http://127.0.0.1:${PORT}/index.html`;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
  const open = async (q) => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }), page = await ctx.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(String(e && e.message)));
    await page.goto(base + q);
    await page.waitForFunction(() => window.__ps && !(document.getElementById('splash') && !document.getElementById('splash').classList.contains('gone')), null, { timeout: 180000 });
    return { ctx, page, errs };
  };
  const nativeChecks = () => {
    const nat = (f) => typeof f === 'function' && /\[native code\]/.test(Function.prototype.toString.call(f));
    const P = WebGL2RenderingContext.prototype;
    return { drawArrays: nat(P.drawArrays), drawElements: nat(P.drawElements), drawArraysInstanced: nat(P.drawArraysInstanced), bufferSubData: nat(P.bufferSubData), decode: nat(HTMLImageElement.prototype.decode),
      drawUnit: !(window.drawUnit && window.drawUnit.__prof), findPath: !(window.findPath && window.findPath.__prof), revealAround: !(window.revealAround && window.revealAround.__prof), drawStructure: !(window.drawStructure && window.drawStructure.__prof),
      frameHook: !/tick\(t, upd/.test(String(DIAG.frame)), prof: DIAG.prof === undefined, DiagProf: typeof DiagProf === 'undefined' ? 'undefined' : DiagProf };
  };
  const battleWindow = (secs) => (async (secs) => { await DiagHud.lib.battle('rebels', 20261221); await DiagHud.lib.wait(500); return DiagHud.lib.frames(secs); })(secs);
  // 1 a player's copy
  {
    const { ctx, page, errs } = await open('?diagprof=1&server=off');
    const r = await page.evaluate(() => ({ on: DIAG.on, prof: DIAG.prof === undefined, dp: typeof DiagProf === 'undefined' ? 'undefined' : DiagProf, nat: /\[native code\]/.test(Function.prototype.toString.call(WebGL2RenderingContext.prototype.drawArrays)) }));
    ok(r.on === false && r.prof && r.dp === null && r.nat, `player's copy with ?diagprof=1: diagnostics off, no profiler, WebGL untouched (${JSON.stringify(r)})`);
    ok(!errs.length, `no page errors (${errs.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // 2 diagnostics on, profiler off
  {
    const { ctx, page, errs } = await open('?debug=1&server=off');
    const n0 = await page.evaluate(nativeChecks);
    ok(n0.prof && n0.DiagProf === null, 'diagnostics on, no diagprof: DIAG.prof undefined and DiagProf null');
    const w = await page.evaluate(battleWindow, 3);
    const n1 = await page.evaluate(nativeChecks);
    for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'bufferSubData', 'decode']) ok(n1[k], `profiler off: ${k} is the browser's own`);
    for (const k of ['drawUnit', 'findPath', 'revealAround', 'drawStructure', 'frameHook']) ok(n1[k], `profiler off, during a battle: ${k} not wrapped`);
    ok(JSON.stringify(Object.keys(w)) === JSON.stringify(KEYS), `profiler off: a benchmark window has exactly the keys it had before (${Object.keys(w).join(',')})`);
    ok(w.n > 0 && !('prof' in w), `profiler off: frames measured (${w.n}), no .prof`);
    await page.click('text=DIAG'); const txt = await page.evaluate(() => document.body.innerText);
    ok(/Per-phase profiler off/.test(txt) && /Turn profiler on/.test(txt), 'DIAG panel: the profiler shown off, with its switch');
    ok(!errs.length, `no page errors (${errs.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  // 3 profiler on
  {
    const { ctx, page, errs } = await open('?debug=1&diagprof=1&server=off');
    ok(await page.evaluate(() => !!(DIAG.prof && DiagProf === DIAG.prof)), 'diagprof=1: the profiler is on');
    const w = await page.evaluate(battleWindow, 4);
    const p = w.prof || {};
    console.log('     ' + JSON.stringify({ frames: p.frames, main: p.main, gl: p.gl && { calls: p.gl.drawCalls, up: p.gl.texUploads }, gpu: p.gpu, res: p.resolution && p.resolution.internal }).slice(0, 600));
    ok(KEYS.every((k) => k in w) && p.frames > 0 && p.frame && p.frame.avgMs > 0, `the window carries .prof (${p.frames} frames)`);
    ok(p.main && p.main.jsAvg > 0 && p.main.draw > 0 && p.main.sim >= 0 && typeof p.main.styleLayout === 'number', 'main thread by phase: sim, draw, hud/rest, style/layout');
    ok(p.sim && p.sim.steps > 0 && p.sim.perFrame.units > 0 && typeof p.sim.wrapped.findPath === 'number' && typeof p.sim.wrapped.fog === 'number', 'simulation by part, with findPath and the fog timed');
    ok(p.drawParts && p.drawParts.gnd > 0 && p.drawParts.unit > 0, 'drawing by part (art.js drawParts)');
    ok(p.draw && p.draw.units.inf && p.draw.units.veh && p.draw.units.inf.drawn > 0 && p.draw.byFaction.rebels && p.draw.byFaction.allies, `units drawn by class and faction (${JSON.stringify(p.draw && p.draw.units)})`);
    ok(p.gl && p.gl.drawCalls > 0 && typeof p.gl.texUploads === 'number' && Array.isArray(p.gl.uploadsBySize), 'WebGL draw calls and uploads counted');
    ok(p.gpu && (typeof p.gpu.avgMs === 'number' ? p.gpu.samples > 0 : /unavailable/.test(p.gpu.timer)), `GPU timer reported or named unavailable (${p.gpu && (p.gpu.avgMs != null ? p.gpu.avgMs + ' ms' : p.gpu.timer)})`);
    ok(p.bound && typeof p.bound.mainThreadPct === 'number' && (p.gpu.avgMs == null ? p.bound.gpuPct === null : true), 'CPU against GPU: no GPU share claimed without a timer');
    ok(p.pacing && p.longFrames && 'loaf' in p.longFrames && 'gcFalls' in p.longFrames, 'pacing and long frames recorded');
    { const S = p.state || {}; ok(!!S.framebuffer && /^\d+x\d+$/.test(S.framebuffer.glDrawingBuffer || '') && S.gpuTiming && typeof S.gpuTiming.available === 'boolean' && S.autoRes && typeof S.autoRes.lowered === 'boolean' && S.lighting && 'refreshHz' in S,
      `the run's conditions recorded (Phase 2.14): refresh, framebuffer, GPU timing availability, auto-resolution, lighting ${JSON.stringify(S).slice(0, 260)}`); }
    ok(p.resolution && p.resolution.internal.length && /game DPR/.test(p.resolution.internal[0]) && p.resolution.hud && p.resolution.hud.hud === 'r4' && p.resolution.devicePixelRatio === 1, `internal resolution and HUD apart from CSS and DPR (${p.resolution && p.resolution.internal[0]})`);
    ok(p.overhead && p.overhead.usPerCall > 0, `overhead estimated (${p.overhead && p.overhead.estMsPerFrame} ms a frame here)`);
    const txt = await page.evaluate((o) => DiagProf.text(o, '  '), p);
    ok(/profile: frame/.test(txt) && /gl: /.test(txt) && /resolution: /.test(txt), 'DiagProf.text gives the report lines');
    console.log(txt.split('\n').map((l) => '     ' + l.slice(0, 220)).join('\n'));
    const live = await page.evaluate(() => DiagProf.live(1.5));
    ok(live && live.frames > 0, `live profile (${live && live.frames} frames)`);
    await page.click('text=DIAG'); const ptxt = await page.evaluate(() => document.body.innerText);
    ok(/Per-phase profiler ON/.test(ptxt) && /Profile the battle 10 s/.test(ptxt), 'DIAG panel: the profiler shown on');
    ok(!errs.length, `no page errors (${errs.slice(0, 2).join(' | ')})`);
    await ctx.close();
  }
  await b.close(); srv.close();
  console.log(fails ? `FAIL (${fails})` : 'PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); console.log('FAIL (exception)'); process.exit(1); });
