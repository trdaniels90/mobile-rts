// Replays and the Round 2 systems: a skirmish with a Smart Area Attack, stance changes, a Release to Auto Dispatch and two
// rounds of destruction is recorded as a player's copy records it (replay.js, one-minute chunks), then played in a second page:
//   seeking into the active engagement, the stances and the release as recorded, seeking back across the destruction many times
//   (what the deaths left behind must come to the same count each time: no duplicates, nothing piling up), seeking past the
//   time it fades (gone, and no smoke from wrecks that burnt out long before), changing speed, playing on; no page errors.
// Replays are whole-map snapshots (not orders), so "recording an order" means its effects are in the recording.
//   node tools/sim/replay-round2.js <repo>      PASS or FAIL. Chromium's software GL.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const [repo] = process.argv.slice(2);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const serve = (root) => async (route) => {
  const u = new URL(route.request().url()); const f = path.join(root, decodeURIComponent(u.pathname));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
  return route.fulfill({ body: fs.readFileSync(f), contentType: MIME[path.extname(f)] || 'application/octet-stream' });
};
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'BAD  ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = async (errs) => { const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); p.on('pageerror', (e) => errs.push(e.message)); await p.route(/supabase|fonts\.g/, (r) => r.abort()); await p.route(/^http:\/\/rh\.local\//, serve(path.resolve(repo))); await p.goto('http://rh.local/index.html'); await p.waitForFunction(() => window.__ps && __ps.startGame && typeof Replay !== 'undefined', null, { timeout: 60000 }); return p; };
  // 1 record
  const e1 = [], p1 = await page(e1);
  const CACHE = process.env.REC_CACHE;   // (developing this test: keep the recording between runs)
  const rec = CACHE && fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : await p1.evaluate(async () => {
    amSetLevel('standard');
    __ps.mapId = 'bridge';
    __ps.startGame(5, [{ faction: 'allies', ally: 0, ai: false }, { faction: 'soviets', ally: 1, ai: true, diff: 'normal' }]);
    document.getElementById('menu').hidden = true;
    for (const t of G.teams) { t.isAI = false; t.auto = false; }
    // (a battle starts with Mobile Construction Yards since 2026-12-13, the C&C-style start: deployed here, as each side would)
    for (const m of G.entities.filter((e) => e.alive && e.type === 'mcv')) deployFob(m);
    for (const e of G.entities) if (e.kind === 'bld') e.buildT = 1;
    for (const u of G.entities) if (u.kind === 'unit') u.alive = false; G.entities = G.entities.filter((e) => e.alive);
    Replay.start('skirmish');
    const cy0 = buildingsOf(0)[0], cy1 = buildingsOf(1)[0], mid = { x: (cy0.x + cy1.x) / 2, y: (cy0.y + cy1.y) / 2 };
    const at = (x, y) => cellCenter(nearestFreeCell(cellOfPos(x, y), 10));
    const mk = (type, side, n, x, y) => Array.from({ length: n }, (_, i) => { const p = at(x + (i % 5) * 30, y + Math.floor(i / 5) * 30), u = addUnit(type, G.teams[side], p.x, p.y); setGuard(u, u.x, u.y); return u; });
    const base = { x: cy0.x + (cy1.x - cy0.x) * 0.2, y: cy0.y + (cy1.y - cy0.y) * 0.2 };
    let mine = mk('mtank', 0, 10, base.x, base.y).concat(mk('rifle', 0, 5, base.x, base.y + 80)), foes = mk('htank', 1, 5, base.x + 200, base.y + 60).concat(mk('rifle', 1, 10, base.x + 200, base.y + 130));
    const log = [], T0 = G.t, note = () => log.push({ t: +(G.t - T0).toFixed(1), am: (G.aftermath || []).filter((a) => G.t < a.t0 + a.life).length, wrecks: (G.aftermath || []).filter((a) => a.k === 'wreck' && G.t < a.t0 + a.life).length, veh: (G.aftermath || []).filter((a) => (a.k === 'wreck' || a.k === 'debris') && G.t < a.t0 + a.life).length, area: unitsOf(0).filter((u) => u.order.area).length, hold: unitsOf(0).filter((u) => u.cstance === 'hold').length, manual: unitsOf(0).filter((u) => u.manual).length, u0: unitsOf(0).length, u1: unitsOf(1).length });
    const run = (s) => { for (let i = 0; i < s * 30; i++) { __ps.update(1 / 30); Replay.tick(); if (Math.round((G.t - T0) * 30) % 150 === 0) note(); } };
    run(3); commandAreaAttack(mine, foes); run(9);
    setStance(mine.filter((u) => u.alive).slice(0, 3), 'hold'); run(13);
    commandRelease(mine.filter((u) => u.alive)); run(35);
    // a second round of destruction two minutes later
    run(60); mine = unitsOf(0); foes = mk('mtank', 1, 6, base.x + 220, base.y + 40).concat(mk('rifle', 1, 8, base.x + 220, base.y + 120)); mk('mtank', 0, 6, base.x, base.y + 30); run(2); commandAreaAttack(unitsOf(0), foes); run(58);
    run(240);
    await Replay.finish();
    const K = Replay.kept, parts = [];
    for (const blob of K.parts) { const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); parts.push(btoa(s)); }
    return { parts, meta: K.meta, log, len: G.t - T0 };
  });
  if (CACHE && !fs.existsSync(CACHE)) fs.writeFileSync(CACHE, JSON.stringify(rec));
  const L = (t) => rec.log.reduce((a, r) => (Math.abs(r.t - t) < Math.abs(a.t - t) ? r : a));
  const peak = rec.log.reduce((a, r) => (r.am > a.am ? r : a));
  console.log(`     recorded ${Math.round(rec.len)} s in ${rec.parts.length} chunks; aftermath by time: ${rec.log.filter((r, i) => i % 4 === 0).map((r) => r.t + ':' + r.am).join(' ')}`);
  ok(rec.parts.length >= 6 && !e1.length && L(5).area >= 10 && L(15).hold === 3 && peak.am >= 10, `recorded: Smart Area Attack live at 5 s (${L(5).area} units on it), three on Hold Position at 15 s (${L(15).hold}), released at 25 s (${L(20).manual} manual before, ${L(30).manual} after), ${peak.am} things left by the dead at most (at ${peak.t} s)`);
  // 2 play
  const e2 = [], p2 = await page(e2);
  await p2.route(/^http:\/\/chunks\.local\//, (r) => { const k = +path.basename(new URL(r.request().url()).pathname, '.rhr'); r.fulfill({ body: Buffer.from(rec.parts[k], 'base64'), contentType: 'application/octet-stream' }); });
  const row = Object.assign({ id: 'round2', created_at: new Date().toISOString(), version: 'now', chunks: rec.parts.length, chunk_s: 60 }, rec.meta, { files: rec.parts.map((_, k) => `http://chunks.local/${k}.rhr`) });
  await p2.evaluate((row) => { amSetLevel('standard'); Replay.watch(row); }, row);
  await p2.waitForFunction(() => Replay.playing && !Replay.busy && Replay.index && Replay.index.ready, null, { timeout: 300000, polling: 300 });
  await p2.evaluate(() => { window.__st = Replay.step; Replay.step = () => {}; Replay.setPaused(true); });
  const seek = async (s) => { await p2.evaluate((s) => Replay.seek(s), s); await p2.waitForFunction(() => !Replay.busy, null, { timeout: 120000, polling: 50 }); await p2.evaluate(() => { __st(0.01); if (typeof amSweep === 'function') amSweep(); });
    return p2.evaluate(() => ({ clock: +(Replay.clock - Replay.index.t0).toFixed(1), am: (G.aftermath || []).filter((a) => G.t < a.t0 + a.life).length, raw: (G.aftermath || []).length, wrecks: (G.aftermath || []).filter((a) => a.k === 'wreck').length, veh: (G.aftermath || []).filter((a) => a.k === 'wreck' || a.k === 'debris').length, stale: (G.aftermath || []).filter((a) => G.t >= a.t0 + a.life).length,
      smoke: G.effects.filter((f) => f.type === 'smoulder').length, area: G.entities.filter((u) => u.alive && u.kind === 'unit' && u.team === 0 && u.order && u.order.area).length, hold: G.entities.filter((u) => u.alive && u.kind === 'unit' && u.team === 0 && u.cstance === 'hold').length, manual: G.entities.filter((u) => u.alive && u.kind === 'unit' && u.team === 0 && u.manual).length,
      u0: G.entities.filter((u) => u.alive && u.kind === 'unit' && u.team === 0).length, u1: G.entities.filter((u) => u.alive && u.kind === 'unit' && u.team === 1).length })); };
  if (process.env.DBG) { for (const t of [30, 100, 119, 121, 165]) { const r = await seek(t); console.log(t, JSON.stringify(r), await p2.evaluate(() => JSON.stringify({ marks: Replay.index.marks.length, am: Replay.index.marks.filter((m) => m.ev[1] === 'amSpawn').length, t0: Replay.index.t0, first: Replay.index.marks.filter((m) => m.ev[1] === 'amSpawn').slice(0, 2), Gt: G.t }))); } }
  let s = await seek(5);
  ok(Math.abs(s.clock - 5) < 1 && s.area >= 10 && s.u0 === L(5).u0 && s.u1 === L(5).u1, `seeking into the active engagement (5 s): ${s.area} units on the Smart Area Attack, ${s.u0} v ${s.u1} units as recorded (${L(5).u0} v ${L(5).u1})`);
  s = await seek(15); const s20 = await seek(20), s30 = await seek(30);
  ok(s.hold === 3 && s20.manual > 0 && s30.manual === 0, `the stance change and the release as recorded: ${s.hold} on Hold Position at 15 s; ${s20.manual} player-commanded at 20 s, ${s30.manual} at 30 s`);
  const tA = Math.round(peak.t), a1 = await seek(tA), live = L(tA);
  ok(a1.veh > 0 && Math.abs(a1.veh - live.veh) <= 2 && a1.am <= live.am + 2, `after the destruction (${tA} s): the wrecks and debris the battle relays are all there (${a1.veh} in the replay, ${live.veh} in the battle as played); ${a1.am} things in all against ${live.am} (soldiers' bodies and blood settle on each copy from its own effects, so a jump shows only those that fell after the point jumped to: fewer, never more)`);
  const counts = [];
  for (const t of [2, tA, 40, tA, 150, tA, 8, 200, 30, tA]) { const r = await seek(t); if (t === tA) counts.push(r.am + '/' + r.wrecks); }
  const nums = counts.map((c) => +c.split('/')[0]).concat(a1.am);
  ok(Math.max(...nums) - Math.min(...nums) <= 2 && nums[nums.length - 2] <= nums[0] + 1 && counts.every((c) => c.split('/')[1] === String(a1.wrecks)), `seeking back and forth across both rounds of destruction ten times: the count at ${tA} s each time ${counts.join(', ')} (first ${a1.am}/${a1.wrecks}; things/wrecks): the same wrecks, nothing piling up (each thing is put back at its own time, so the list fills and fades as in the battle whatever the route)`);
  const end = await seek(Math.floor(rec.len) - 5), liveEnd = L(rec.len - 5);
  ok(end.am <= liveEnd.am + 2 && Math.abs(end.veh - liveEnd.veh) <= 2 && end.stale === 0 && end.smoke === 0, `seeking to the end (${end.clock} s), past the time most of it fades: ${end.am} left (the battle had ${liveEnd.am}), wrecks and debris ${end.veh} (${liveEnd.veh}), none kept past its life (${end.stale}), no smoke from wrecks that burnt out before (${end.smoke})`);
  // speed: the bar's own button, then the replay's own step for 2 s of frames
  await seek(60);
  const sp = await p2.evaluate(() => { Replay.setPaused(false); const out = []; const btn = document.querySelector('[data-rb="speed"]'); for (let k = 0; k < 3; k++) { btn.click(); const c0 = Replay.clock; for (let i = 0; i < 40 && !Replay.busy; i++) __st(0.05); out.push([btn.textContent, +(Replay.clock - c0).toFixed(1)]); } Replay.setPaused(true); return out; });
  ok(sp.length === 3 && sp.every(([n, d]) => Math.abs(d - 2 * parseInt(n)) < 0.6 * parseInt(n) + 0.3), `changing speed while playing: ${sp.map(([n, d]) => n + ' moved the clock ' + d + ' s in 2 s').join('; ')}`);
  const after = await p2.evaluate(() => ({ am: (G.aftermath || []).length, clock: Replay.clock - Replay.index.t0 }));
  ok(after.am <= 1500 && !e2.length, `no page errors in the recording or the playing page (${e1.concat(e2).slice(0, 3).join(' | ') || 'none'}); ${after.am} items held at ${after.clock.toFixed(0)} s`);
  await b.close();
  console.log(fails ? 'FAIL' : 'PASS'); process.exitCode = fails ? 1 : 0;
})().catch((e) => { console.log('ERROR', e.message); process.exit(1); });
