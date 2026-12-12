// A replay recorded by an older build (before research and General Rank), played by this one: through a seek and on to the end.
//   node tools/look/old-replay.js <repo> <old checkout> [minutes=4] [seek s=120]
// 1. In the old checkout (served from disk through Playwright, no server): an Allies v Soviets skirmish, both sides computers, stepped
//    for <minutes> as fast as it goes while replay.js records it as a player's copy does (one-minute chunks); the chunks are kept.
// 2. In this checkout: the replay opened (Replay.watch), jumped to <seek> s, the picture checked, then played from there to the end
//    (the replay's own step), the end reached (paused at the last snapshot), the General Rank button hidden, no page errors.
// PASS or FAIL. Chromium's software GL, as the other replay tests.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const [repo, old, minutes = '4', seekS = '120'] = process.argv.slice(2);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const serve = (root, host) => async (route) => {
  const u = new URL(route.request().url()); const f = path.join(root, decodeURIComponent(u.pathname));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
  return route.fulfill({ body: fs.readFileSync(f), contentType: MIME[path.extname(f)] || 'application/octet-stream' });
};
let fails = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  // 1 record in the old build
  const p1 = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const e1 = []; p1.on('pageerror', (e) => e1.push(e.message));
  await p1.route(/supabase|fonts\.g/, (r) => r.abort());
  await p1.route(/^http:\/\/old\.local\//, serve(path.resolve(old), 'old'));
  await p1.goto('http://old.local/index.html'); await p1.waitForFunction(() => window.__ps && __ps.startGame && typeof Replay !== 'undefined', null, { timeout: 60000 });
  const hadGen = await p1.evaluate(() => typeof genOf === 'function' || typeof GEN_TREE !== 'undefined');
  await p1.evaluate(() => {
    __ps.mapId = 'bridge';
    __ps.startGame(5, [{ faction: 'allies', ally: 0, ai: true, diff: 'normal' }, { faction: 'soviets', ally: 1, ai: true, diff: 'normal' }]);
    document.getElementById('menu').hidden = true;
    for (const t of G.teams) { t.isAI = true; t.auto = true; }
    Replay.start('skirmish');
  });
  for (let m = 0; m < +minutes; m++) await p1.evaluate(() => { for (let i = 0; i < 60 * 30 && !G.over; i++) { __ps.update(1 / 30); Replay.tick(); } });
  const rec = await p1.evaluate(async () => {
    const research = G.teams.map((t) => t.research && t.research.id);
    await Replay.finish();
    const K = Replay.kept, parts = [];
    for (const blob of K.parts) { const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); parts.push(btoa(s)); }
    return { parts, meta: K.meta, t: G.t, research, upgrades: G.teams.map((t) => Object.keys(t.upgrades || {})) };
  });
  console.log(`  recorded in the old build: ${rec.parts.length} chunks, ${Math.round(rec.t)} s; research then: ${JSON.stringify(rec.research)} done: ${JSON.stringify(rec.upgrades)}`);
  ok(!hadGen && rec.parts.length >= 2 && !e1.length, `the old build (no General Rank) recorded ${minutes} min with no page errors${e1.length ? ': ' + e1.slice(0, 2).join(' | ') : ''}`);
  // 2 play in this build
  const p2 = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const e2 = []; p2.on('pageerror', (e) => e2.push(e.message));
  await p2.route(/supabase|fonts\.g/, (r) => r.abort());
  await p2.route(/^http:\/\/new\.local\//, serve(path.resolve(repo), 'new'));
  await p2.route(/^http:\/\/chunks\.local\//, (r) => { const k = +path.basename(new URL(r.request().url()).pathname, '.rhr'); r.fulfill({ body: Buffer.from(rec.parts[k], 'base64'), contentType: 'application/octet-stream' }); });
  await p2.goto('http://new.local/index.html'); await p2.waitForFunction(() => window.__ps && typeof Replay !== 'undefined' && typeof genOf === 'function', null, { timeout: 60000 });
  const row = Object.assign({ id: 'old-build', created_at: new Date().toISOString(), version: 'old', chunks: rec.parts.length, chunk_s: 60 }, rec.meta, { files: rec.parts.map((_, k) => `http://chunks.local/${k}.rhr`) });
  await p2.evaluate((row) => Replay.watch(row), row);
  await p2.waitForFunction(() => Replay.playing && !Replay.busy && Replay.index && Replay.index.ready, null, { timeout: 300000, polling: 300 });
  await p2.evaluate(() => { if (!window.__st) { window.__st = Replay.step; Replay.step = () => {}; } Replay.setPaused(true); });
  const opened = await p2.evaluate(() => ({ t0: Replay.index.t0, units: G.entities.filter((e) => e.alive && e.kind === 'unit').length, gen: G.teams.map((t) => t.gen ? t.gen.rank : null) }));
  ok(true, `opened in this build: ${JSON.stringify(opened)}`);
  await p2.evaluate((s) => Replay.seek(s), +seekS);
  await p2.waitForFunction(() => !Replay.busy, null, { timeout: 120000, polling: 100 });
  await p2.waitForTimeout(800);
  const at = await p2.evaluate(() => ({ clock: Replay.clock - Replay.index.t0, units: G.entities.filter((e) => e.alive && e.kind === 'unit').length, blds: G.entities.filter((e) => e.alive && e.kind === 'bld').length,
    genBtn: !document.getElementById('genBtn') || document.getElementById('genBtn').hidden || getComputedStyle(document.getElementById('genBtn')).visibility === 'hidden', canvas: !!document.querySelector('canvas') }));
  ok(Math.abs(at.clock - +seekS) < 1.5 && at.blds > 4 && at.units > 0, `seek to ${seekS} s: clock ${at.clock.toFixed(1)} s, ${at.blds} structures and ${at.units} units on the map`);
  ok(at.genBtn, 'the General Rank button stays hidden in a replay');
  await p2.screenshot({ path: path.join(process.env.SHOTS || '/tmp', 'old-replay-seek.png') }).catch(() => {});
  // on to the end with the replay's own step
  await p2.evaluate(() => Replay.setPaused(false));
  let last = -1, still = 0;
  for (let k = 0; k < 4000; k++) {
    const c = await p2.evaluate(() => { for (let i = 0; i < 200 && !Replay.paused; i++) __st(0.05); return { clock: Replay.clock, paused: Replay.paused, busy: Replay.busy }; });
    if (c.paused && !c.busy) break;
    if (c.clock === last) { still++; await p2.waitForTimeout(50); if (still > 400) break; } else still = 0;
    last = c.clock;
  }
  const end = await p2.evaluate(() => ({ clock: Replay.clock - Replay.index.t0, paused: Replay.paused, playing: Replay.playing }));
  ok(end.playing && end.paused && end.clock >= +minutes * 60 - 3, `played on to the end: stopped at ${end.clock.toFixed(1)} s of ${+minutes * 60} s`);
  await p2.screenshot({ path: path.join(process.env.SHOTS || '/tmp', 'old-replay-end.png') }).catch(() => {});
  ok(!e2.length, `no page errors in this build${e2.length ? ': ' + e2.slice(0, 3).join(' | ') : ''}`);
  await b.close();
  console.log(fails ? `FAIL (${fails})` : 'PASS');
  process.exitCode = fails ? 1 : 0;
})();
