const { chromium } = require('playwright');
// The Sniper online (Phase 2.12): the game server (server/server.js) runs in this process on a local port (TEST_PORT, default 18660;
// START_GRACE=0), two pages host and join through it; the host takes the Soviets so the guest, B, is the Allies. Everything B does is
// from its own page, the ordinary way (the page's spendPoint / startProduction, which a guest's copy sends to the server), and then
// as a modified client would (Net.test.raw). The server decides every time; checked on the server's state and on B's copy:
//   1 before the choice: B's Sniper order refused by the server (Not available), nothing queued;
//   2 the choice at rank 1 refused (Needs rank 3); at rank 3 bought for exactly one point, on the server and B's copy;
//   3 three Barracks on the server: B's Snipers come out of each in turn (primary switched from B's page); with 3 alive, B orders 4
//     more: the server queues 2 and refuses the rest (5 alive or queued), B's copy shows the same queue;
//   4 forged orders at the cap (raw startProduction, repeated, other side's team named): the server queue stays at 5 in all;
//   5 a Barracks lost, Snipers alive kept, the limit still 5 for the side; one Sniper lost: one more order accepted, then refused;
//   6 over the limit (7 alive, as an old save may hold): all kept, every order refused until fewer than 5 alive or queued;
//   7 the Soviet page orders a Sniper and buys the choice: refused (Allies only); no page errors.
// A session in which the server drops a page (silent 6 s, under heavy load) is void and run again (at most 3); see `drops` below.
// node tools/sim/sniper-online.js <repo>     Run it through the safeguard (NODE_OPTIONS=--require tools/sim/no-public.js).
(async () => {
  const [root] = process.argv.slice(2);
  const PORT = +process.env.TEST_PORT || 18660;
  process.env.PORT = String(PORT); process.env.WAIT_LIMIT = '60'; process.env.START_GRACE = '0';
  const { rooms } = require(root + '/server/server.js');
  // A page the server finds silent (SILENT 6 s; seen under heavy shared CPU load) is dropped and held for: an order sent meanwhile is
  // the reconnection's business (Phase 2.12 section 1), not the Sniper's. So the server's own log is watched: a check made after a drop
  // in this session is VOID (printed, not counted) and the whole scenario starts again in a new session, at most 3 in all. A check
  // that fails with no drop is a FAIL at once (no retry). Every session voided: SKIP (exit 3), never PASS.
  let drops = 0; const log0 = console.log; console.log = (...a) => { if (a.some((x) => typeof x === 'string' && /dropped/.test(x))) drops++; return log0(...a); };
  let code = null; const Room = () => rooms.get(code);
  const b = await chromium.launch();
  let ctxs = [];
  const open = async (tag) => {
    const c = await b.newContext({ viewport: { width: 1280, height: 720 } }); ctxs.push(c);
    const p = await c.newPage();
    p.errs = []; p.on('pageerror', (e) => p.errs.push(tag + ': ' + e.message));
    await p.route(/^(https?|wss?):/, (r) => (/^(https?|wss?):\/\/(127\.0\.0\.1|localhost):\d+/.test(r.request().url()) ? r.continue() : r.abort()));   // (only the local server)
    // (?gl=off: the 2D renderer. Under heavy shared CPU load the WebGL pages went silent over 30 s while loading the battle and the server
    // dropped them, server.js SILENT_START; what is tested here is the server's rule, which no renderer touches.)
    await p.goto('file://' + root + '/index.html?gl=off&server=' + encodeURIComponent('ws://127.0.0.1:' + PORT));
    await p.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); });
    await p.click('#onlineBtn');
    return p;
  };
  let bad = 0, d0 = 0; const VOID = new Error('void');
  const check = (ok, msg) => { if (drops !== d0) { console.log('void ' + msg + ' (a page dropped in this session)'); throw VOID; } console.log((ok ? 'ok   ' : 'BAD  ') + msg); if (!ok) bad++; };
  let done = false, n = 0;
  for (; n < 3 && !done && !bad; n++) {
    d0 = drops; ctxs = [];
    console.log(`-- session ${n + 1}`);
    try { await session(); done = true; } catch (e) { if (e !== VOID && drops === d0) throw e; if (e !== VOID) console.log('void session (a page dropped): ' + String(e.message).split('\n')[0]); }
    for (const c of ctxs) await c.close().catch(() => {});
  }
  await b.close();
  console.log(bad ? `FAIL (${bad})` : done ? 'PASS' : `SKIP (${n} sessions, a page dropped in each: not exercised)`);
  process.exit(bad ? 1 : done ? 0 : 3);
  async function session() {
  const A = await open('A'), B = await open('B');
  await A.evaluate(() => Net.host('soviets'));   // (the host Soviet, so the guest is the Allies)
  await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected, null, { timeout: 30000 });
  code = await A.evaluate(() => Net.lobby.code);
  await B.click(`[data-on=joinroom][data-v="${code}"]`, { timeout: 15000 });
  await A.waitForSelector('[data-on=start]', { timeout: 15000 });
  const lob = await startWhenReady(A, 60000);   // (a DOM click from a timer: a Playwright click waited on the busy page)
  console.log(`  lobby ready at Start: ${JSON.stringify(lob)}`);
  for (const P of [A, B]) for (let i = 0; ; i++) {   // (the battle loads; a page dropped meanwhile voids the session)
    if (await P.evaluate(() => Net.role === 'guest' && typeof G === 'object' && !!G && G.entities.length > 0)) break;
    if (drops !== d0) { console.log('void: a page dropped while the battle loaded'); throw VOID; }
    if (i > 150) throw new Error('the battle did not start in 300 s');
    await P.waitForTimeout(2000);
  }
  const sa = await A.evaluate(() => G.me), sb = await B.evaluate(() => G.me);
  const run = (s) => Room().run(s), wait = (ms = 700) => A.waitForTimeout(ms);
  const fa = run(`G.teams[${sa}].faction`), fb = run(`G.teams[${sb}].faction`);
  check(sa !== sb && fa === 'soviets' && fb === 'allies' && await A.evaluate(() => Net.lobby.via) === 'server', `a real session through the local game server: A side ${sa} ${fa}, B side ${sb} ${fb}`);
  // Server-side helpers (the scene only: what B does comes from its page).
  run(`var TB = G.teams[${sb}], TA = G.teams[${sa}]; TB.credits = TA.credits = 1e6;
    var yardOf = (t) => G.entities.find((e) => e.alive && e.team === t.id && e.type === 'cy');
    var placeFor = (t, type) => { const y = yardOf(t), cx = y.cx != null ? y.cx : cellX(cellOfPos(y.x, y.y)), cy = y.cy != null ? y.cy : cellY(cellOfPos(y.x, y.y));
      for (let d = 3; d < 30; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (canPlace(t, type, cx + dx, cy + dy, 0)) { const b = addBuilding(type, t, cx + dx, cy + dy); b.buildT = 1; return b; } return null; };
    for (const t of [TA, TB]) if (!buildingsOf(t.id).some((b) => b.type === 'cy')) { const m = mcvsOf(t.id)[0]; if (m) deployFob(m); }   // (the server's real start: an MCV)
    for (const t of [TA, TB]) { for (const k of ['power', 'power', 'power', 'barracks']) placeFor(t, k); } updatePower();
    var SN = () => ({ alive: unitsOf(${sb}).filter((u) => u.type === 'sniper').length, queued: (TB.queues.infantry || []).filter((i) => i.type === 'sniper').length });
    var fast = () => { for (const i of TB.queues.infantry || []) if (i.type === 'sniper' && i.progress < 0.97) { i.progress = 0.97; i.spent = 700 * 0.97; } };
    0`);
  await wait(1500);
  const bCopy = () => B.evaluate(() => ({ queued: (G.teams[G.me].queues.infantry || []).filter((i) => i.type === 'sniper').length, alive: G.entities.filter((e) => e.alive && e.team === G.me && e.type === 'sniper').length, has: genHas(G.teams[G.me], 'sniper') }));
  const sn = () => JSON.parse(run(`JSON.stringify(SN())`));
  // 1 Before the choice.
  const r1 = await B.evaluate(() => startProduction(G.teams[G.me], 'sniper'));
  await wait(1200);
  check(r1 === 'Not available' && sn().queued === 0 && !run(`genHas(TB, 'sniper')`), `1 before the choice: B's page answers ${r1}; the server queued nothing (${JSON.stringify(sn())})`);
  // 2 The choice: refused at rank 1, bought at rank 3 for one point.
  await B.evaluate(() => spendPoint(G.teams[G.me], 'sniper')); await wait(1200);
  const r2a = JSON.parse(run(`JSON.stringify({ has: genHas(TB, 'sniper'), rank: genOf(TB).rank })`));
  check(!r2a.has, `2 B buys Sniper Program at rank ${r2a.rank}: the server refuses (not held)`);
  run(`genXp(TB, 80 - genOf(TB).xp); 0`); await wait(800);
  const p0 = run(`genOf(TB).pts`);
  await B.evaluate(() => spendPoint(G.teams[G.me], 'sniper')); await wait(1500);
  const r2 = JSON.parse(run(`JSON.stringify({ has: genHas(TB, 'sniper'), rank: genOf(TB).rank, pts: genOf(TB).pts, av: available(TB, 'sniper') })`));
  const c2 = await bCopy();
  check(r2.has && r2.av && r2.rank === 3 && p0 - r2.pts === 1 && c2.has, `2 at rank ${r2.rank}: bought on the server for one point (${p0} -> ${r2.pts}), Snipers trainable; B's copy holds the choice (${c2.has})`);
  // 3 Three Barracks, Snipers from each, the shared limit.
  run(`placeFor(TB, 'barracks'); placeFor(TB, 'barracks'); updatePower(); 0`); await wait(1500);
  const bks = run(`buildingsOf(${sb}).filter((b) => b.type === 'barracks').map((b) => b.id)`);
  const from = [];
  // The producing Barracks recorded directly (Phase 2.13), in the server's game, test-only (no game change): world.js spawnOne picks the
  // building p and hands that same p to scatterSpot(team, p) to send the new unit off (or, with a rally point, rallySpot(p.rally)).
  // spawnOne and scatterSpot are wrapped for the duration of each call, so BY is the very p spawnOne used; FROM (primary at that moment)
  // and NEAR (distance from it) stay as two further witnesses.
  run(`var FROM = [], NEAR = [], BY = [];
    (() => { const one0 = spawnOne, sc0 = scatterSpot, rs0 = rallySpot; let cur = null;
      scatterSpot = function (team, near) { if (cur && cur.by === undefined && near && near.kind === 'bld') cur.by = near.id; return sc0.apply(this, arguments); };
      rallySpot = function () { if (cur && cur.by === undefined) cur.by = 'rally point'; return rs0.apply(this, arguments); };
      spawnOne = function (team, type, from) { const rec = { by: from ? from.id : undefined }, prev = cur; cur = rec; try { const u = one0.apply(this, arguments); if (u && type === 'sniper' && team.id === ${sb}) BY.push(rec.by === undefined ? null : rec.by); return u; } finally { cur = prev; } };
    })();
    var spawn0 = spawnUnit; spawnUnit = function (t, ty, fr) { const u = spawn0(t, ty, fr); if (u && ty === 'sniper' && t.id === ${sb}) { const bs = buildingsOf(${sb}).filter((b) => b.type === 'barracks'); const pr = bs.find((b) => b.primary); FROM.push(pr ? pr.id : null); NEAR.push(pr ? Math.round(Math.hypot(pr.x - u.x, pr.y - u.y)) : null); } return u; }; 0`);
  for (let k = 0; k < 3; k++) {
    await B.evaluate((id) => setPrimary(G.byId.get(id)), bks[k]); await wait(800);
    await B.evaluate(() => startProduction(G.teams[G.me], 'sniper'));
    for (let i = 0; i < 40 && sn().alive < k + 1; i++) { run('fast(); 0'); await wait(400); }
  }
  from.push(...run(`FROM.slice()`));
  const near = run(`NEAR.slice()`), by = run(`BY.slice()`), rallied = run(`buildingsOf(${sb}).filter((b) => b.type === 'barracks' && b.rally).length`);
  const before3 = sn();
  const r3 = [];
  for (let i = 0; i < 4; i++) { r3.push(await B.evaluate(() => startProduction(G.teams[G.me], 'sniper'))); await wait(250); }
  await wait(1500);
  const after3 = sn(), c3 = await bCopy();
  // Phase 2.12: each Sniper is credited to the Barracks that was primary when it appeared (the game's own rule, spawnOne) and must
  // appear beside it (within 60 px). Until 2026-12-21 it was credited to the nearest Barracks, which failed when a new Barracks was
  // placed beside the first (a Sniper 39 px from the primary and 38 px from its neighbour); the check itself is now stricter: in turn.
  // Phase 2.13: and the producing Barracks recorded directly (BY, the p spawnOne used) must be that same Barracks, each in turn.
  check(bks.length === 3 && by.length === 3 && by.every((id, k) => id === bks[k]) && from.length === 3 && from.every((id, k) => id === by[k]) && near.every((d) => d != null && d <= 60) && before3.alive === 3 && rallied === 0,
    `3 three Barracks on the server: B's Snipers came out of each in turn, producer recorded in spawnOne: ${by.join(', ')} of ${bks.join(', ')} (primary at the time: ${from.join(', ')}; ${near.join(', ')} px from it; no rally points), 3 alive`);
  check(after3.alive === 3 && after3.queued === 2 && c3.queued === 2, `3 B orders 4 more (its page: ${r3.join()}): the server queued 2, refused the rest (${JSON.stringify(after3)}); B's copy shows ${c3.queued} queued`);
  // 4 Forged orders at the cap.
  const raw = async (o) => { await B.evaluate((m) => Net.test.raw(m), o); await wait(150); };
  for (let i = 0; i < 5; i++) await raw({ k: 'c', f: 'startProduction', a: [{ $t: sb }, 'sniper'] });
  await raw({ k: 'c', f: 'startProduction', a: [{ $t: sa }, 'sniper'] });
  await raw({ k: 'c', f: 'startProduction', a: [sb, 'sniper'] });
  await raw({ k: 'c', f: 'startProduction', a: [{ $t: sb }, 'marksman'] });
  await wait(1500);
  const r4 = sn(), a4 = run(`(TA.queues.infantry || []).filter((i) => i.type === 'sniper' || i.type === 'marksman').length`);
  check(r4.alive + r4.queued === 5 && a4 === 0 && !run(`(TB.queues.infantry || []).some((i) => i.type === 'marksman')`), `4 forged orders (5 raw Sniper orders, one naming A's side, one with a bare side number, a Marksman): the server still has ${r4.alive} alive + ${r4.queued} queued; A's queue holds none (${a4})`);
  // 5 A Barracks lost; one Sniper lost. (From exactly 5 alive and an empty queue, so no queued one finishing in the meantime blurs the
  // count: the first run had 5 alive, a later one 4 alive + 1 queued, which then came out during the step.)
  run(`TB.queues.infantry.length = 0; (() => { const y = yardOf(TB); let n = SN().alive; for (; n < 5; n++) { const c = nearestFreeCell(cellOfPos(y.x + 60 + n * 18, y.y + 70), 10), p = cellCenter(c); const u = addUnit('sniper', TB, p.x, p.y); setGuard(u, u.x, u.y); } })(); 0`); await wait(1200);
  run(`(() => { const b = G.byId.get(${bks[0]}); b.hp = 0; kill(b, null, 'AP'); })(); 0`); await wait(800);
  const r5a = await B.evaluate(() => startProduction(G.teams[G.me], 'sniper')); await wait(1200);
  const s5a = sn();
  run(`(() => { const u = unitsOf(${sb}).find((u) => u.type === 'sniper'); u.hp = 0; kill(u, null, 'AP'); })(); 0`); await wait(1000);
  const r5b = await B.evaluate(() => startProduction(G.teams[G.me], 'sniper')); await wait(1200);
  const s5b = sn();
  const r5c = await B.evaluate(() => startProduction(G.teams[G.me], 'sniper')); await wait(1200);
  const s5c = sn();
  check(s5a.alive === 5 && s5a.queued === 0 && s5b.alive === 4 && s5b.queued === 1 && s5c.alive === 4 && s5c.queued === 1, `5 one Barracks lost: still 5 alive or queued, another order refused (${r5a}; ${JSON.stringify(s5a)}); one Sniper lost: one more queued (${r5b}; ${JSON.stringify(s5b)}), then refused again (${r5c}; ${JSON.stringify(s5c)})`);
  // 6 Over the limit (an old save's 7): kept, every order refused until below 5.
  run(`TB.queues.infantry.length = 0; (() => { const y = yardOf(TB); let n = SN().alive; for (; n < 7; n++) { const c = nearestFreeCell(cellOfPos(y.x + 60 + n * 18, y.y + 90), 10), p = cellCenter(c); const u = addUnit('sniper', TB, p.x, p.y); setGuard(u, u.x, u.y); } })(); 0`);
  await wait(1200);
  const o0 = sn(), ids0 = run(`unitsOf(${sb}).filter((u) => u.type === 'sniper').map((u) => u.id).join()`);
  const r6 = []; for (let i = 0; i < 2; i++) { r6.push(await B.evaluate(() => startProduction(G.teams[G.me], 'sniper'))); await wait(300); }
  await raw({ k: 'c', f: 'startProduction', a: [{ $t: sb }, 'sniper'] }); await wait(1500);
  const o1 = sn(), ids1 = run(`unitsOf(${sb}).filter((u) => u.type === 'sniper').map((u) => u.id).join()`);
  run(`(() => { const us = unitsOf(${sb}).filter((u) => u.type === 'sniper'); for (const u of us.slice(0, 2)) { u.hp = 0; kill(u, null, 'AP'); } })(); 0`); await wait(1000);
  const r6b = await B.evaluate(() => startProduction(G.teams[G.me], 'sniper')); await wait(1200); const o2 = sn();
  run(`(() => { const u = unitsOf(${sb}).find((u) => u.type === 'sniper'); u.hp = 0; kill(u, null, 'AP'); })(); 0`); await wait(1000);
  const r6c = await B.evaluate(() => startProduction(G.teams[G.me], 'sniper')); await wait(1200); const o3 = sn();
  check(o0.alive === 7 && o1.alive === 7 && o1.queued === 0 && ids0 === ids1, `6 over the limit: 7 alive kept (same ids), B's orders (${r6.join()}) and a forged one refused, nothing queued (${JSON.stringify(o1)})`);
  check(o2.alive === 5 && o2.queued === 0 && o3.alive === 4 && o3.queued === 1, `6 two lost (5 alive): still refused (${r6b}; ${JSON.stringify(o2)}); one more lost (4 alive): one queued (${r6c}; ${JSON.stringify(o3)})`);
  // 7 The Soviet side.
  run(`genXp(TA, 1e5); 0`);
  const r7 = await A.evaluate(() => [spendPoint(G.teams[G.me], 'sniper'), startProduction(G.teams[G.me], 'sniper')]); await raw({ k: 'c', f: 'spendPoint', a: [{ $t: sa }, 'sniper'] }); await wait(1500);
  const s7 = JSON.parse(run(`JSON.stringify({ has: genHas(TA, 'sniper'), q: (TA.queues.infantry || []).filter((i) => i.type === 'sniper').length, alive: unitsOf(${sa}).filter((u) => u.type === 'sniper').length })`));
  check(!s7.has && !s7.q && !s7.alive, `7 the Soviet page: the choice and a Sniper refused (page ${JSON.stringify(r7)}; server ${JSON.stringify(s7)})`);
  const errs = A.errs.concat(B.errs);
  check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
  }
})().catch((e) => { console.error(e); console.log('FAIL'); process.exit(1); });

// Start, pressed only when the lobby is ready (Phase 2.15 A2, as rollback-rehearsal.js in 2.14 A1): the readiness check and the click
// happen in one task on the page (a timer, so a busy page never blocks the test), and what the lobby held at that moment is returned.
// Server lobby: connected, the server's ready (both players seated) and Start enabled. Phone to phone: connected with a guest.
async function startWhenReady(P, ms, p2p) {
  await P.evaluate((p2p) => {
    window.__rhStart = null; const t0 = performance.now();
    const tick = () => {
      const L = typeof Net !== 'undefined' && Net.lobby, b = document.querySelector('[data-on=start]:not([disabled])'), any = document.querySelector('[data-on=start]');
      const ready = !!L && (p2p ? !!(L.connected && L.guest) : !!(L.via === 'server' && L.connected && L.ready));
      if (!(ready && b)) { window.__rhStartLast = { via: L && L.via, connected: !!(L && L.connected), ready: !!(L && L.ready), guest: !!(L && L.guest), start: any ? (any.disabled ? 'disabled' : 'enabled') : 'none' }; setTimeout(tick, 50); return; }
      const st = { via: L.via, ready: !!L.ready, players: L.players, slots: (L.slots || []).map((x) => (x.ai ? 'ai' : x.name ? 'player' : 'open') + ':' + x.faction).join(', '), waitedMs: Math.round(performance.now() - t0) };
      b.click(); window.__rhStart = st;
    };
    setTimeout(tick, 0);
  }, !!p2p);
  try { await P.waitForFunction(() => window.__rhStart, null, { timeout: ms }); }
  catch (e) { throw new Error(`Start: the lobby never became ready in ${ms} ms; last seen ${JSON.stringify(await P.evaluate(() => window.__rhStartLast).catch(() => null))}`); }
  return P.evaluate(() => window.__rhStart);
}
