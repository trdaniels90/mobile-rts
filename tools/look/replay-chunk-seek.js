// A chunked replay (replay.js "Recording, in chunks") reached three ways at each time T: watched from 0:00 with the replay's own
// step, jumped straight to T (a fresh open), and scrubbed back to T from LATER. All three must give the same build-order
// history (panel rows and index events), the same Compare view, and the same battle: every entity's id, type, side and hp
// (positions differ only by the glide between snapshots). Times on both sides of a chunk boundary test the crossing. Also
// reports the player's memory (chunks held unpacked, gzipped bytes kept). Serve the repo (python3 -m http.server 8765), then
//   node tools/look/replay-chunk-seek.js <chunk dir from replay-record.js> <LATER s> <T s> [T s ...]
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const [dir, LATER, ...TS] = process.argv.slice(2);
const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/supabase|fonts/, (r) => r.abort());
  await p.route(/^http:\/\/chunks\.local\//, (r) => r.fulfill({ body: fs.readFileSync(path.join(dir, path.basename(r.request().url()))), contentType: 'application/octet-stream' }));
  await p.goto('http://localhost:8765/index.html'); await p.waitForTimeout(4000);
  const row = Object.assign({}, meta, { files: Array.from({ length: meta.chunks }, (_, k) => `http://chunks.local/${k}.rhr`) });
  const open = async () => {
    await p.evaluate((row) => Replay.watch(row), row);
    await p.waitForFunction(() => Replay.playing && !Replay.busy && Replay.index && Replay.index.ready, null, { timeout: 600000, polling: 300 });
    await p.evaluate(() => Replay.setPaused(true));
  };
  const settle = async () => { await p.waitForFunction(() => !Replay.busy, null, { timeout: 300000, polling: 100 }); await p.evaluate(() => { Replay.setPaused(true); BuildPanel.tick(); }); await p.waitForTimeout(600); await p.evaluate(() => BuildPanel.tick()); };
  const grab = (label) => p.evaluate((label) => {
    if (!document.getElementById('bpCompare')) BuildPanel.compare();
    BuildPanel.tick();
    const world = G.entities.filter((e) => e.alive).map((e) => [e.id, e.type, e.team, Math.round(e.hp)].join(':')).sort();
    return { label, clock: Math.round(Replay.clock * 100) / 100, rows: BuildPanel.rowsText(), events: BuildPanel.eventsAt(), compare: JSON.stringify(BuildPanel.compareRows()), world, mem: Replay.mem };
  }, label);
  const res = [];
  for (const T of TS.map(Number)) {
    const paths = [];
    // 1. watched from 0:00, the replay's own step (0.05 s at a time)
    // (the game's own frame loop is kept from stepping the replay meanwhile: only this test moves its clock; when the next chunk
    // is not unpacked yet the clock stands still, and the test lets the page load it, as frames would)
    await open();
    await p.evaluate(() => { if (!window.__st) { window.__st = Replay.step; Replay.step = () => {}; } Replay.setPaused(false); });
    for (;;) {
      const c = await p.evaluate((T) => { for (let i = 0; i < 400 && Replay.clock < T - 1e-6; i++) { const c0 = Replay.clock; __st(Math.min(0.05, T - Replay.clock)); if (Replay.clock === c0) break; } return Replay.clock; }, T);
      if (c >= T - 1e-6) break;
      await p.waitForTimeout(30);
    }
    await settle(); paths.push(await grab('watched from 0:00'));
    // 2. jumped straight to T (a fresh open)
    await open(); await p.evaluate((T) => Replay.seek(T - Replay.index.t0), T); await settle(); paths.push(await grab('jumped straight'));
    // 3. scrubbed back from LATER
    await p.evaluate((L) => Replay.seek(L - Replay.index.t0), +LATER); await settle();
    await p.evaluate((T) => Replay.seek(T - Replay.index.t0), T); await settle(); paths.push(await grab('scrubbed back from ' + LATER));
    const same = (k) => paths.every((r) => JSON.stringify(r[k]) === JSON.stringify(paths[0][k]));
    const diff = (k) => { const a = new Set(paths[0][k]); return paths.slice(1).map((r) => r[k].filter((x) => !a.has(x)).slice(0, 4)); };
    res.push({ T, clocks: paths.map((r) => r.clock), rows: paths[0].rows.length, entities: paths[0].world.length,
      identicalRows: same('rows'), identicalEvents: same('events'), identicalCompare: same('compare'), identicalWorld: same('world'),
      worldDiff: same('world') ? undefined : diff('world'), mem: paths.map((r) => r.mem) });
  }
  console.log(JSON.stringify({ dir, chunks: meta.chunks, results: res, allOk: res.every((r) => r.identicalRows && r.identicalEvents && r.identicalCompare && r.identicalWorld), errs: errs.slice(0, 3) }, null, 1));
  await b.close();
})();
