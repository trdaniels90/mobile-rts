// What playing a chunked replay costs: open it, jump to FROM, play SECONDS at 1x across chunk boundaries, then jump far
// back and forward. Reports the time to the first picture and for each jump, frames a second, slow frames (over 50 ms),
// the replay's own work a frame (its step, apart from drawing: the frame rate here is the container's software GL), times the
// clock waited for a chunk, and the player's memory (chunks unpacked, gzipped bytes kept, JS heap).
// phone: an iPhone 13's screen and touch, the CPU slowed 4x (Chromium's emulation: a guide, not a measurement on a phone).
// Serve the repo (python3 -m http.server 8765), then
//   node tools/look/replay-play-cost.js <chunk dir> [desktop|phone] [from s] [seconds]
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path');
const [dir, kind = 'phone', FROM = '50', SECS = '30'] = process.argv.slice(2);
const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info'] });
  const ctx = await b.newContext(kind === 'phone' ? devices['iPhone 13'] : { viewport: { width: 1920, height: 1080 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/supabase|fonts/, (r) => r.abort());
  await p.route(/^http:\/\/chunks\.local\//, (r) => r.fulfill({ body: fs.readFileSync(path.join(dir, path.basename(r.request().url()))), contentType: 'application/octet-stream' }));
  await p.goto('http://localhost:8765/index.html'); await p.waitForTimeout(4000);
  if (kind === 'phone') { const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
  const row = Object.assign({}, meta, { files: Array.from({ length: meta.chunks }, (_, k) => `http://chunks.local/${k}.rhr`) });
  const t0 = Date.now();
  await p.evaluate((row) => Replay.watch(row), row);
  await p.waitForFunction(() => Replay.playing && !Replay.busy, null, { timeout: 600000, polling: 100 });
  const openS = (Date.now() - t0) / 1000;
  const jump = async (t) => { const a = Date.now(); await p.evaluate((t) => Replay.seek(t - Replay.index.t0), t); await p.waitForFunction(() => !Replay.busy, null, { timeout: 600000, polling: 50 }); return +((Date.now() - a) / 1000).toFixed(2); };
  await p.evaluate(() => Replay.setPaused(true));
  const T0 = await p.evaluate(() => Replay.index.t0);
  const firstJump = await jump(T0 + +FROM);
  // play at 1x; every frame's length, and the memory each second
  const play = await p.evaluate(async (secs) => {
    // the replay's own work each frame (its step: snapshots applied, sounds queued, chunks swapped), apart from drawing
    const steps = [], st = Replay.step; Replay.step = function (...a) { const t = performance.now(); const r = st.apply(this, a); steps.push(performance.now() - t); return r; };
    const frames = [], mem = []; let last = performance.now(), on = true, w0 = Replay.mem.waits, c0 = Replay.clock;
    (function f(now) { frames.push(now - last); last = now; if (on) requestAnimationFrame(f); })(last);
    Replay.setPaused(false);
    for (let s = 0; s < secs; s++) { await new Promise((r) => setTimeout(r, 1000)); mem.push(Object.assign({ heap: performance.memory ? performance.memory.usedJSHeapSize : null }, Replay.mem)); }
    on = false; Replay.setPaused(true); Replay.step = st;
    const ss = steps.slice().sort((a, b) => a - b), pct = (q) => +ss[Math.min(ss.length - 1, Math.floor(q * ss.length))].toFixed(2);
    const f = frames.slice(2);
    return { stepMsMedian: pct(0.5), stepMsP99: pct(0.99), stepMsMax: +ss[ss.length - 1].toFixed(1), clockAdvanced: +(Replay.clock - c0).toFixed(2), fps: +(f.length / secs).toFixed(1), slowFrames: f.filter((x) => x > 50).length, worstFrameMs: Math.round(Math.max(...f)),
      waits: Replay.mem.waits - w0, heldMaxMB: +(Math.max(...mem.map((m) => m.held)) / 1e6).toFixed(1), chunksUnpackedMax: Math.max(...mem.map((m) => m.unpacked)),
      gzKeptMB: +(mem[mem.length - 1].gz / 1e6).toFixed(1), heapMaxMB: mem[0].heap ? +(Math.max(...mem.map((m) => m.heap)) / 1e6).toFixed(1) : null };
  }, +SECS);
  const back = await jump(T0 + 5), fwd = await jump(T0 + Math.max(60, (meta.duration_s || 600) - 30));
  const memEnd = await p.evaluate(() => Object.assign({ heap: performance.memory ? +(performance.memory.usedJSHeapSize / 1e6).toFixed(1) : null }, Replay.mem));
  const res = { kind, chunks: meta.chunks, sizeMB: +((meta.size_bytes || 0) / 1e6).toFixed(2), openS, firstJumpS: firstJump, play, jumpBackToStartS: back, jumpToEndS: fwd,
    memAfterJumps: { chunksUnpacked: memEnd.unpacked, heldMB: +(memEnd.held / 1e6).toFixed(1), gzKeptMB: +(memEnd.gz / 1e6).toFixed(1), heapMB: memEnd.heap }, errs: errs.slice(0, 3) };
  console.log(JSON.stringify(res, null, 1));
  await b.close();
})();
