// Records a skirmish replay in the browser as a player's copy does (replay.js: one-minute chunks, 10 snapshots a second on a
// computer, 5 on a phone), every side a computer, the battle stepped as fast as it goes, and writes the chunks to <out dir>
// (0.rhr, 1.rhr, ... and meta.json: the replay's row, with the recorder's cost). Serve the repo (python3 -m http.server 8765):
//   node tools/look/replay-record.js <out dir> [map] [players] [minutes] [desktop|phone] [seed]
// phone: an iPhone 13's screen, touch and coarse pointer (5 a second), the page's CPU slowed 4x (Chromium's emulation: a guide
// to a phone's cost, not a measurement on one).
const { chromium, devices } = require('playwright'); const fs = require('fs'); const path = require('path');
const [out, map = 'village', players = '4', minutes = '14', kind = 'desktop', seed = '11'] = process.argv.slice(2);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext(kind === 'phone' ? devices['iPhone 13'] : { viewport: { width: 1920, height: 1080 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/supabase|fonts/, (r) => r.abort());
  await p.goto('http://localhost:8765/index.html'); await p.waitForTimeout(4000);
  if (kind === 'phone') { const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
  const rate = await p.evaluate(([map, n, seed]) => {
    __ps.mapId = map;
    __ps.startGame(+seed, Array.from({ length: +n }, (_, i) => ({ faction: i % 2 ? 'soviets' : 'allies', ally: i % 2, ai: true, diff: 'normal' })));
    for (const t of G.teams) { t.isAI = true; t.auto = true; }
    Replay.start('skirmish');
    return Replay.rec && Replay.rec.rate;
  }, [map, players, seed]);
  const per = [];
  for (let m = 0; m < +minutes; m++) {
    const r = await p.evaluate(() => {
      const a = performance.now(), r0 = Replay.rec;
      const s0 = { ms: r0.ms, snaps: r0.snaps };
      for (let i = 0; i < 60 * 30 && !G.over; i++) { __ps.update(1 / 30); Replay.tick(); }
      const r1 = Replay.rec;
      return { wall: performance.now() - a, recMs: r1 ? r1.ms - s0.ms : 0, snaps: r1 ? r1.snaps - s0.snaps : 0, units: G.entities.filter((e) => e.alive && e.kind === 'unit').length,
        heap: performance.memory ? performance.memory.usedJSHeapSize : null, over: !!G.over };
    });
    per.push(r);
    process.stderr.write(`min ${m + 1}: ${Math.round(r.wall)} ms, recorder ${Math.round(r.recMs)} ms for ${r.snaps} snapshots, ${r.units} units\n`);
    if (r.over) break;
  }
  const res = await p.evaluate(async () => {
    const a = performance.now();
    await Replay.finish();
    const K = Replay.kept;
    const parts = [];
    for (const blob of K.parts) { const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); parts.push(btoa(s)); }
    return { finishMs: performance.now() - a, parts, meta: K.meta, stats: K.stats, bytes: K.bytes, heap: performance.memory ? performance.memory.usedJSHeapSize : null };
  });
  res.parts.forEach((b64, k) => fs.writeFileSync(path.join(out, k + '.rhr'), Buffer.from(b64, 'base64')));
  const sizes = res.parts.map((b64) => Math.round(b64.length * 0.75));
  const meta = Object.assign({ id: 'local-' + path.basename(out), created_at: new Date().toISOString(), version: 'prototype', chunks: res.parts.length, chunk_s: 60, size_bytes: res.bytes }, res.meta);
  const rec = { kind, rate, minutes: per.length, chunks: res.parts.length, savedMB: +(res.bytes / 1e6).toFixed(2), biggestChunkMB: +(Math.max(...sizes) / 1e6).toFixed(2),
    unpackedMB: +(res.stats.textBytes / 1e6).toFixed(1), snapshots: res.stats.snaps, recorderMsPerSnapshot: +(res.stats.ms / res.stats.snaps).toFixed(2),
    recorderMsPerMinuteLate: Math.round(per.slice(-3).reduce((a, r) => a + r.recMs, 0) / Math.max(1, per.slice(-3).length)),
    finishMs: Math.round(res.finishMs), heapMB: res.heap ? +(res.heap / 1e6).toFixed(1) : null, errs: errs.slice(0, 3) };
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(Object.assign(meta, { rec }), null, 1));
  console.log(JSON.stringify(rec, null, 1));
  await b.close();
})();
