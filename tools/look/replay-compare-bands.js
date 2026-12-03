// Compare's 30 s bands (docs/NOTES.md "Build-order panel for desktop replays"): every event sits in its own band before
// repeats are grouped, a row that gains an event is drawn again, and future events (Show full match) never join a past row.
// Each check compares Compare as drawn with the bands worked out here straight from the replay's event index. Serve the
// repo (python3 -m http.server 8765), then
//   node tools/look/replay-compare-bands.js <replay .rhr unzipped (.txt)> [side:type:t1:t2 across a band edge] [side:type:t1:t2 in one band]
const { chromium } = require('playwright'); const fs = require('fs');
const [file, crossArg, withinArg] = process.argv.slice(2);
const text = fs.readFileSync(file, 'utf8');
const pair = (a) => { if (!a) return null; const [s, ty, t1, t2] = a.split(':'); return { side: +s, type: ty, t1: +t1, t2: +t2 }; };
const cross = pair(crossArg), within = pair(withinArg);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/supabase/, (r) => r.abort());
  await p.goto('http://localhost:8765/index.html'); await p.waitForTimeout(4000);
  await p.evaluate((t) => Replay.openText(t), text);
  await p.waitForFunction(() => Replay.index && Replay.index.ready, null, { timeout: 300000, polling: 300 });
  await p.evaluate(() => { if (!Replay.paused) document.querySelector('[data-rb="play"]').click(); });
  await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelector('#rpBar .rp-compare').click());
  const settle = async () => { await p.waitForFunction(() => !(document.getElementById('deploying') && !document.getElementById('deploying').hidden), null, { timeout: 300000, polling: 300 }); await p.waitForTimeout(700); };
  // Compare as drawn against the bands from the index: shown events (placed, completed, unknown), in their band, a run of
  // one side's same item grouped only inside a band and only on one side of the clock.
  const check = (label) => p.evaluate(([label, cross, within]) => {
    const X = Replay.index, clock = Replay.clock, full = !!document.querySelector('#bpCompare .bp-full:checked'), B = 30;
    const exp = new Map(), last = {};
    for (const e of X.ev) {
      if (!(e.ev === 'placed' || e.ev === 'done' || e.ev === 'unknown')) continue;
      if (!full && e.t > clock + 1e-3) break;
      const band = Math.floor(e.t / B), later = e.t > clock + 1e-3, l = last[e.side];
      if (l && l.type === e.type && l.ev === e.ev && e.ev !== 'placed' && l.band === band && l.later === later) { l.n++; continue; }
      last[e.side] = { type: e.type, ev: e.ev, band, later, n: 1, k: e.side + ':' + e.type + ':' + e.t };
      if (!exp.has(band)) exp.set(band, []);
      exp.get(band).push(last[e.side]);
    }
    const drawn = BuildPanel.compareRows();
    const fmt = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    const bad = [];
    const want = new Set(), got = new Set();
    for (const [band, L] of exp) for (const r of L) want.add(fmt(band * B) + ' ' + r.k + ' x' + r.n + (r.later ? ' later' : ''));
    for (const d of drawn) for (const [k, n, later] of d.rows) got.add(d.t + ' ' + k + ' x' + n + (later ? ' later' : ''));
    for (const w of want) if (!got.has(w)) bad.push('missing ' + w);
    for (const g of got) if (!want.has(g)) bad.push('extra ' + g);
    const find = (c) => c && drawn.flatMap((d) => d.rows.filter(([k]) => k.startsWith(c.side + ':' + c.type + ':')).map(([k, n, lt]) => d.t + ' ' + k.split(':')[2] + ' x' + n + (lt ? ' later' : '')))
      .filter((s) => { const t = +s.split(' ')[1]; return t >= c.t1 - 31 && t <= c.t2 + 1; });
    return { label, clock: Math.round(clock * 100) / 100, full, bands: drawn.length, rows: got.size, ok: !bad.length, bad: bad.slice(0, 6), draws: BuildPanel.compareDraws,
      cross: find(cross), within: find(within) };
  }, [label, cross, within]);
  const out = [];
  // 1. normal playback from 0:00 with Compare open: stepped as the game loop would, checked as each pair's second event lands
  const marks = [...new Set([within && within.t1 + 0.3, within && within.t2 + 0.3, cross && cross.t1 + 0.3, cross && cross.t2 + 0.3, 720].filter(Boolean))].sort((a, c) => a - c);
  for (const m of marks) {
    const d0 = await p.evaluate(() => BuildPanel.compareDraws);
    await p.evaluate((T) => {
      const play = () => document.querySelector('[data-rb="play"]').click();
      if (Replay.paused) play();
      for (let i = 0; i < 4000 && Replay.clock < T; i++) Replay.step(0.25);
      play();
    }, m);
    await p.waitForTimeout(400); await p.evaluate(() => BuildPanel.tick());
    const r = await check('playback to ' + m); r.redrawnSincePrev = r.draws > d0; out.push(r);
  }
  // 2. scrubbed back from later, to the band edge and to 12:00
  for (const T of [cross ? cross.t2 + 0.3 : 300, 720]) {
    await p.evaluate(() => Replay.seek(1500 - Replay.index.t0)); await settle();
    await p.evaluate((T) => Replay.seek(T - Replay.index.t0), T); await settle(); await p.evaluate(() => BuildPanel.tick());
    out.push(await check('scrubbed back from 25:00 to ' + T));
  }
  // 3. Show full match at the band edge (the later events dimmed, in rows of their own)
  if (cross) { await p.evaluate((T) => Replay.seek(T - Replay.index.t0), (cross.t1 + cross.t2) / 2); await settle(); }
  await p.evaluate(() => { const c = document.querySelector('#bpCompare .bp-full'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); });
  await p.waitForTimeout(300);
  out.push(await check('Show full match, between the pair'));
  console.log(JSON.stringify({ file, cross: crossArg, within: withinArg, checks: out, allOk: out.every((r) => r.ok), errs: errs.slice(0, 3) }, null, 1));
  await b.close();
})();
