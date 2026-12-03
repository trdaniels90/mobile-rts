// The build-order panel's seek consistency (docs/NOTES.md "Build-order panel for desktop replays"): one replay's history at
// time T reached three ways (watched from 0:00 with the replay's own step, jumped straight to T, scrubbed back from LATER)
// must be the same rows, and include items whose units died before T. Serve the repo (python3 -m http.server 8765), then
//   node tools/look/replay-buildorder.js <replay .rhr unzipped (.txt)> <T s> <LATER s> [width height]
// A width under 1280 tests the old observer cards instead (oldCards: each side's build-order count on each path).
const { chromium } = require('playwright'); const fs = require('fs');
const [file, T, LATER, W = '1920', H = '1080'] = process.argv.slice(2);
const text = fs.readFileSync(file, 'utf8');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: +W, height: +H } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/supabase/, (r) => r.abort());
  await p.goto('http://localhost:8765/index.html'); await p.waitForTimeout(4000);
  const open = async () => { await p.evaluate((t) => Replay.openText(t), text); await p.waitForFunction(() => Replay.index && Replay.index.ready, null, { timeout: 300000, polling: 300 }); };
  const settle = async () => { await p.evaluate(() => { if (!Replay.paused) document.querySelector('[data-rb="play"]').click(); }); await p.waitForFunction(() => !(document.getElementById('deploying') && !document.getElementById('deploying').hidden), null, { timeout: 300000, polling: 300 }); await p.waitForTimeout(1500); };
  const grab = (label) => p.evaluate((label) => {
    const t0 = Replay.index.t0, clock = Replay.clock;
    const ev = Replay.index.ev.filter((e) => e.t <= clock + 1e-3 && (e.ev === 'placed' || e.ev === 'done' || e.ev === 'unknown'));
    const dead = ev.filter((e) => e.id != null && !(G.byId.get(e.id) && G.byId.get(e.id).alive)).length;
    const old = [...document.querySelectorAll('#obsPanel .ob-card')].map((c) => { const m = c.textContent.match(/Build order \((\d+)\)/); return m ? +m[1] : c.querySelectorAll('.ob-order li').length; });
    return { label, clock: Math.round(clock * 100) / 100, wide: BuildPanel.on, rows: BuildPanel.rowsText(), events: BuildPanel.eventsAt(), nEvents: ev.length, deadIncluded: dead, oldCards: old };
  }, label);
  const res = [];
  // 1. watched from 0:00 (the replay's own step, 0.5 s at a time, as the game loop would)
  await open();
  await p.evaluate(() => { if (Replay.paused) document.querySelector('[data-rb="play"]').click(); });
  for (;;) {
    const c = await p.evaluate((T) => { const st = Replay.step; for (let i = 0; i < 60 && Replay.clock < T - 0.5; i++) st(0.5); return Replay.clock; }, +T);
    if (c >= +T - 0.5) break;
  }
  await p.evaluate((T) => Replay.step(T - Replay.clock), +T);
  await settle(); res.push(await grab('watched from 0:00'));
  // 2. jumped straight to T (a fresh open)
  await open(); await p.evaluate((T) => Replay.seek(T - Replay.index.t0), +T); await settle(); res.push(await grab('jumped straight'));
  // 3. scrubbed back from later
  await p.evaluate((L) => Replay.seek(L - Replay.index.t0), +LATER); await p.waitForTimeout(800);
  await p.evaluate((T) => Replay.seek(T - Replay.index.t0), +T); await settle(); res.push(await grab('scrubbed back from ' + LATER));
  const same = (k) => res.every((r) => JSON.stringify(r[k]) === JSON.stringify(res[0][k]));
  console.log(JSON.stringify({ file, T: +T, viewport: W + 'x' + H, paths: res.map(({ label, clock, wide, nEvents, deadIncluded, oldCards, rows }) => ({ label, clock, wide, nEvents, deadIncluded, rowsShown: rows.length, oldCards })),
    identicalRows: same('rows'), identicalEvents: same('events'), errs: errs.slice(0, 3) }, null, 1));

  await b.close();
})();
