const { chromium } = require('playwright');
// The Tunnel Network online, part 2 (Phase 2.11): more of the network through a real session. The dedicated server runs in this
// process (server/server.js, local port only: TEST_PORT, default 18521); two pages host and join through it, the joining page (B)
// picks the Rebels, the host (A) the Allies. Each scenario builds its own tunnels on the server (finished, guns off) beside B's yard,
// gives B its units, and sends them through B's own page (commandRoute / commandTunnelOut, as the panel does). Scenarios:
//   1 disconnect: units underground when B's connection drops; B's reconnection is held off (WebSocket refused in the page) so the
//     server holds, A waits and the battle clock stops; then B comes back: its copy shows the same records and accounting, and it can
//     still call them out;
//   2 Expanded Network (tunnelx) on the server: 16 places, 20 soldiers sent, 4 wait; all called out;
//   3 mixed places (infantry 1, Skirmisher 2, Scrapjaw 3): never over 10, everyone who waits would not fit, health kept on the trip;
//   4 the last tunnel destroyed mid-transfer (10 underground on their way to the other tunnel, 4 queued at the entrance; both
//     tunnels destroyed, the survivors' escape roll forced): the 10 are lost (world.js "Tunnel Network" rules), the 4 stay above
//     ground; the tunnels' own survivors are new units (Militia or Technicians) apart from them;
//   5 a destination destroyed mid-transfer while another tunnel stands, survivors on: its queue goes back underground, none lost,
//     its survivors new units; they come out at the tunnel that stands;
//   6 tunnels captured mid-transfer: the destination (records go back underground) and the entrance (those waiting stop, they go into
//     no one's network); A's copy and A's network get nothing; A's own orders at its captured tunnels move nothing of B's; B calls
//     everyone out at its third tunnel;
//   7 a blocked exit: every cell within 2 of the exit taken, the call-out waits (EXIT OBSTRUCTED on the server and B's copy), then
//     the blockers go and they come out.
// At every sample of every stage: on the server, units above ground + underground (+ lost, scenario 4) = what was sent, no duplicate
// unit ids, no duplicate records, places used never over the capacity; on B's copy, above + underground never more than was sent,
// no duplicate ids, never over capacity; at the end of each stage both agree with what was sent.
// node tools/sim/tunnel-online2.js <repo>   (ends PASS or FAIL; about 4 to 5 minutes)
(async () => {
  const [root] = process.argv.slice(2);
  const PORT = process.env.TEST_PORT || '18521';
  process.env.PORT = PORT; process.env.WAIT_LIMIT = '60';
  process.env.START_GRACE = '0';   // (no start-of-battle grace, server.js `early`: a drop holds the battle at once, as tools/sim/server.js)
  const { rooms } = require(root + '/server/server.js');
  const Room = () => [...rooms.values()][0];
  const T0 = Date.now(), stamp = () => ((Date.now() - T0) / 1000).toFixed(1).padStart(6) + 's ';
  const b = await chromium.launch();
  const open = async (tag) => {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    p.errs = []; p.on('pageerror', (e) => p.errs.push(tag + ': ' + e.message));
    await p.route(/fonts|supabase\.co|fly\.dev/, (r) => r.abort());   // (never the public game server or Supabase)
    await p.goto('file://' + root + '/index.html?server=' + encodeURIComponent('ws://127.0.0.1:' + PORT));
    await p.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); });
    await p.click('#onlineBtn');
    return p;
  };
  let bad = 0, good = 0; const check = (ok, msg) => { console.log(stamp() + (ok ? 'ok   ' : 'BAD  ') + msg); if (ok) good++; else bad++; };
  const note = (msg) => console.log(stamp() + '     ' + msg);
  const A = await open('A'), B = await open('B');
  await A.click('[data-on=host]');
  await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected);
  const code = await A.evaluate(() => Net.lobby.code);
  await B.click(`[data-on=joinroom][data-v="${code}"]`, { timeout: 15000 });
  await A.waitForSelector('[data-on=start]', { timeout: 15000 });
  await B.waitForFunction(() => Net.lobby && Net.lobby.mine === 1, null, { timeout: 20000 });
  await B.selectOption('[data-on-sel=faction][data-slot="1"]', 'rebels');
  await A.waitForFunction(() => Net.lobby.slots[1].faction === 'rebels', null, { timeout: 15000 });
  if (await A.evaluate(() => Net.lobby.slots[0].faction) !== 'allies') {
    await A.selectOption('[data-on-sel=faction][data-slot="0"]', 'allies');
    await A.waitForFunction(() => Net.lobby.slots[0].faction === 'allies', null, { timeout: 15000 });
  }
  // (noWaitAfter: the page is busy loading the battle's art right after the click, and on a loaded machine Playwright's wait for a
  // possible navigation timed out after the click had been made, 2026-12-20; the wait below covers the start)
  await A.click('[data-on=start]', { noWaitAfter: true });
  // (held until both pages have loaded the battle's art, net.js boot / BOOT_LIMIT: wait up to 180 s on a busy machine; then each deploys its MCV)
  for (const P of [A, B]) await P.waitForFunction(() => Net.role === 'guest' && G.entities.length > 0 && G.t > 1, null, { timeout: 180000 });
  for (const P of [A, B]) await P.evaluate(() => { const m = G.entities.find((e) => e.alive && e.team === G.me && e.type === 'mcv'); if (m) deployFob(m); });
  for (const P of [A, B]) await P.waitForFunction(() => G.entities.some((e) => e.alive && e.team === G.me && e.type === 'cy'), null, { timeout: 30000 }).catch(() => {});
  const sa = await A.evaluate(() => G.me), sb = await B.evaluate(() => G.me);
  const run = (s) => Room().run(s), J = (s) => JSON.parse(run(`JSON.stringify(${s})`)), wait = (ms = 500) => A.waitForTimeout(ms);
  const fac = J(`G.teams.map((t) => t.faction)`);
  check(sa !== sb && await A.evaluate(() => Net.lobby.via) === 'server' && fac[sb] === 'rebels' && await B.evaluate(() => Net.role) === 'guest',
    `a real session through the local game server: A side ${sa} (${fac[sa]}), B side ${sb} (${fac[sb]}), B a guest of the server`);

  // Test helpers on the server (scaffolding only: placing things, reading state, forcing the survivors' roll).
  run(`globalThis.__T = (() => {
    const yard = (s) => { const e = G.entities.find((e) => e.alive && e.team === s && e.type === 'cy') || G.entities.find((e) => e.alive && e.team === s && e.type === 'mcv') || G.entities.find((e) => e.alive && e.team === s); return { cx: e.cx != null ? e.cx : cellX(cellOfPos(e.x, e.y)), cy: e.cy != null ? e.cy : cellY(cellOfPos(e.x, e.y)) }; };
    const occupied = () => { const o = new Set(); for (const e of G.entities) if (e.alive && e.kind === 'unit') o.add(cellOfPos(e.x, e.y)); return o; };
    const tun = (s, dx, dy) => { const y = yard(s), occ = occupied(); for (let d = 0; d < 14; d++) for (let k = -d; k <= d; k++) for (const [ax, ay] of [[k, -d], [k, d], [-d, k], [d, k]]) { const cx = y.cx + dx + ax, cy = y.cy + dy + ay;
      const room = () => { for (let i = -3; i < 6; i++) for (let j = -3; j < 6; j++) { const x = cx + i, z = cy + j; if (!inMap(x, z) || (i >= 0 && i < 3 && j >= 0 && j < 3 && (!freeCell(idx(x, z)) || occ.has(idx(x, z))))) return false; if (G.bld[idx(x, z)]) return false; } return true; };
      if (inMap(cx, cy) && inMap(cx + 2, cy + 2) && room()) { const b = addBuilding('route', G.teams[s], cx, cy); b.buildT = 1; b.def = Object.assign({}, b.def, { weapon: null }); return b; } } return null; };
    // Free unoccupied ground cells around a structure, ring by ring (r 1..maxR), as routeExitCell looks at them.
    const spots = (b, maxR, minR = 1) => { const occ = occupied(), out = []; for (let r = minR; r <= maxR; r++) for (let y = b.cy + b.h + r - 1; y >= b.cy - r; y--) for (let x = b.cx - r; x < b.cx + b.w + r; x++) {
      if (!inMap(x, y) || (x >= b.cx - r + 1 && x < b.cx + b.w + r - 1 && y >= b.cy - r + 1 && y < b.cy + b.h + r - 1)) continue;
      const c = idx(x, y); if (!occ.has(c) && freeCell(c) && G.terr[c] !== 4) out.push(c); } return out; };
    const mk = (types, s, b, minR = 1) => { const cs = spots(b, 6, minR), out = []; types.forEach((type, i) => { const c = cs[i]; if (c == null) return; const p = cellCenter(c); const u = addUnit(type, G.teams[s], p.x, p.y); setGuard(u, u.x, u.y); out.push(u.id); }); return out; };
    const acct = (s, types) => { const t = G.teams[s], R = t.route && t.route.net ? t.route : { net: [], blk: {} };
      const above = G.entities.filter((e) => e.alive && e.kind === 'unit' && e.team === s && types.includes(e.type)), under = R.net.filter((r) => types.includes(r.type));
      const ids = G.entities.filter((e) => e.alive).map((e) => e.id), ns = R.net.map((r) => r.n), by = {};
      for (const e of above) by[e.type] = (by[e.type] || 0) + 1;
      return { above: above.length, under: under.length, all: R.net.length, wait: above.filter((e) => e.order && e.order.type === 'route').length, used: tunnelUsed(t), cap: tunnelCap(t),
        dupIds: ids.length - new Set(ids).size, dupN: ns.length - new Set(ns).size, lost: t.stats.lost, by, go: R.net.map((r) => r.go || 0), blk: Object.keys(R.blk || {}).map(Number),
        rec: R.net.map((r) => [r.n, r.type, r.slots, r.go || 0]), t: G.t, hold: !!G.hold };
    };
    // Destroy a structure; survivors: true forces the escape roll to pass (their kind and health left to the game), false stops it.
    const destroy = (id, survivors) => { const b = G.byId.get(id), es0 = escapeSurvivors, nid = G.nextId;
      escapeSurvivors = survivors ? function (bb, sold) { const mr = Math.random; let first = true; Math.random = () => (first ? ((first = false), 0.1) : mr()); try { return es0(bb, sold); } finally { Math.random = mr; } } : function () {};
      try { if (b && b.alive) damage(b, 1e7, 'AP', null); } finally { escapeSurvivors = es0; }
      return G.entities.filter((e) => e.alive && e.kind === 'unit' && e.id >= nid).map((e) => ({ id: e.id, type: e.type, team: e.team })); };
    const clean = (s) => { const es0 = escapeSurvivors, cb0 = crewBailOut; escapeSurvivors = function () {}; crewBailOut = function () {};
      try { for (const e of G.entities.slice()) if (e.alive && e.team === s && e.kind === 'unit' && !['mcv', 'harv', 'fob'].includes(e.type)) damage(e, 1e7, 'AP', null);
        for (const e of G.entities.slice()) if (e.alive && e.kind === 'bld' && e.def.route) damage(e, 1e7, 'AP', null); } finally { escapeSurvivors = es0; crewBailOut = cb0; } };
    for (const s of [${sa}, ${sb}]) for (let c = 0; c < G.fog[s].length; c++) G.fog[s][c] = 1;
    return { tun, spots, mk, acct, destroy, clean };
  })(); 0`);
  const acctB = (types) => B.evaluate((types) => {
    const R = G.teams[G.me].route, net = R && R.net ? R.net : [];
    const above = G.entities.filter((e) => e.alive && e.kind === 'unit' && e.team === G.me && types.includes(e.type)), ids = G.entities.filter((e) => e.alive).map((e) => e.id), ns = net.map((r) => r.n);
    return { above: above.length, under: net.filter((r) => types.includes(r.type)).length, all: net.length, used: net.reduce((s, r) => s + (r.free ? 0 : r.slots), 0), cap: R ? R.cap : 0,
      view: !!(R && R.view), dupIds: ids.length - new Set(ids).size, dupN: ns.length - new Set(ns).size, go: net.map((r) => r.go || 0), blk: R && R.blk ? Object.keys(R.blk).map(Number) : [],
      rec: net.map((r) => [r.n, r.type, r.slots, r.go || 0]), waiting: !!Net.waiting, connected: !!(Net.lobby && Net.lobby.connected) };
  }, types);
  // Watch a stage: sample the server and B's copy until done(s, g) or maxMs; every sample is checked against the accounting rules.
  const watch = async (label, types, sent, done, maxMs = 20000, o = {}) => {
    const viol = [], t0 = Date.now(); let s, g, n = 0, peak = 0, gpeak = 0, gmax = 0;
    for (;;) {
      s = J(`__T.acct(${sb}, ${JSON.stringify(types)})`); g = await acctB(types); n++;
      const lost = o.lost0 != null ? s.lost - o.lost0 : 0;
      peak = Math.max(peak, s.used); gpeak = Math.max(gpeak, g.used); gmax = Math.max(gmax, g.above + g.under);
      if (s.above + s.under + lost !== sent) viol.push(`server ${s.above}+${s.under}+lost ${lost} != ${sent} at ${s.t.toFixed(1)}`);
      if (s.used > s.cap) viol.push(`server used ${s.used} > cap ${s.cap}`);
      if (s.dupIds || s.dupN) viol.push(`server duplicates ids ${s.dupIds} records ${s.dupN}`);
      if (g.above + g.under > sent) viol.push(`B's copy ${g.above}+${g.under} > ${sent}`);
      if (g.used > (g.cap || 0) && g.view) viol.push(`B's copy used ${g.used} > cap ${g.cap}`);
      if (g.dupIds || g.dupN) viol.push(`B's copy duplicates ids ${g.dupIds} records ${g.dupN}`);
      if (done(s, g) || Date.now() - t0 > maxMs) break;
      await wait(o.every || 250);
    }
    const end = done(s, g);
    note(`${label}: ${n} samples in ${((Date.now() - t0) / 1000).toFixed(1)} s, ${end ? 'reached' : 'NOT reached'}; server ${s.above} above (${s.wait} waiting) + ${s.under} under, used ${s.used}/${s.cap} (peak ${peak}); B ${g.above} + ${g.under}, used ${g.used}/${g.cap} (peak ${gpeak}); violations ${viol.length}`);
    if (viol.length) note('  ' + [...new Set(viol)].slice(0, 6).join(' | '));
    return { s, g, end, viol, peak, gpeak, gmax };
  };
  const byIdsOnB = (ids) => B.waitForFunction((ids) => ids.every((id) => G.byId.get(id) && G.byId.get(id).alive), ids, { timeout: 15000 }).then(() => true, () => false);
  // (no destination: the argument left out, as ui.js does; netcore's contract takes an optional tunnel id, and 0 is not one)
  const send = (ids, post, to) => B.evaluate(([ids, post, to]) => { const us = ids.map((id) => G.byId.get(id)).filter(Boolean); if (to) commandRoute(us, G.byId.get(post), to); else commandRoute(us, G.byId.get(post)); }, [ids, post, to || null]);
  const callOut = (post, which = 'all') => B.evaluate(([post, which]) => { commandTunnelOut(G.teams[G.me], post, which); }, [post, which]);
  const cleanup = async () => { const n = J(`(G.teams[${sb}].route && G.teams[${sb}].route.net || []).length`); run(`__T.clean(${sb}); 0`); await wait(1500); return n; };
  const tunnels = (list) => J(`[${list.map(([dx, dy]) => `(__T.tun(${sb}, ${dx}, ${dy}) || {}).id`).join(',')}]`);
  const PLACES = [[6, 6], [-10, 8], [8, -9]];

  // ---- 1 Disconnect and reconnect with units underground ----
  {
    const [T1, T2] = tunnels(PLACES.slice(0, 2)), types = ['rcrew', 'skirm'];
    const ids = J(`__T.mk(['rcrew', 'rcrew', 'rcrew', 'rcrew', 'rcrew', 'rcrew', 'skirm'], ${sb}, G.byId.get(${T1}), 2)`);
    check(T1 && T2 && ids.length === 7 && await byIdsOnB(ids), `1 disconnect: two tunnels and 6 Rocket Crews + a Skirmisher of B's reached B's copy`);
    await send(ids, T1);
    let w = await watch('1 in', types, 7, (s, g) => s.under === 7 && g.under === 7 && g.above === 0);
    check(w.end && !w.viol.length && w.s.used === 8 && w.g.used === 8 && w.g.cap === 10, `1 all 7 underground through B's order, 8 of 10 places, on the server and B's copy (${JSON.stringify(w.s.rec)})`);
    const before = w.s;
    // Drop B with reconnection held off: the page's WebSocket refuses (net.js rejoinServer keeps retrying every 2 s).
    await B.evaluate(() => { window.__WS = window.WebSocket; window.WebSocket = function () { throw new Error('test: reconnection held off'); }; Net.test.drop(); });
    const hold = { srv: 0, aWait: 0, bWait: 0, n: 0, t: [], netSame: true, roomHeld: 0 };
    for (const t0 = Date.now(); Date.now() - t0 < 5000;) {
      const s = J(`__T.acct(${sb}, ${JSON.stringify(types)})`); hold.n++;
      if (s.hold) { hold.srv++; hold.t.push(s.t); }
      if (Room().held) hold.roomHeld++;
      if (JSON.stringify(s.rec) !== JSON.stringify(before.rec) || s.above !== 0) hold.netSame = false;
      if (await A.evaluate(() => Net.waiting)) hold.aWait++;
      if (await B.evaluate(() => Net.waiting && !Net.lobby.connected)) hold.bWait++;
      await wait(200);
    }
    const frozen = hold.t.length > 3 && hold.t.slice(3).every((t) => t === hold.t[3]);
    note(`1 hold: ${hold.n} samples, server hold ${hold.srv}, room held ${hold.roomHeld}, A waiting ${hold.aWait}, B waiting ${hold.bWait}, server clock ${hold.t.length ? hold.t[0].toFixed(2) + '..' + hold.t[hold.t.length - 1].toFixed(2) : '-'}`);
    check(hold.srv >= hold.n - 3 && hold.roomHeld >= hold.n - 3 && hold.aWait >= hold.n - 4 && hold.bWait >= hold.n - 2, `1 B dropped, reconnection held off 5 s: the server holds, A waits, B waits (${hold.srv}/${hold.aWait}/${hold.bWait} of ${hold.n})`);
    check(frozen && hold.netSame, `1 while held the server's clock stands (${hold.t.length ? hold.t[hold.t.length - 1].toFixed(2) : '-'}) and its network is unchanged`);
    const bHeld = await acctB(types);
    check(bHeld.all === 7 && bHeld.used === 8, `1 B's copy keeps its view while away (${bHeld.all} records, ${bHeld.used} places)`);
    await B.evaluate(() => { window.WebSocket = window.__WS; });
    const back = await B.waitForFunction(() => !Net.waiting && Net.lobby.connected, null, { timeout: 20000 }).then(() => true, () => false);
    await wait(1500);
    const sNow = J(`__T.acct(${sb}, ${JSON.stringify(types)})`), resync = await B.evaluate(() => Net.test.resyncs);
    check(back && !sNow.hold && !Room().held && sNow.t > hold.t[hold.t.length - 1] && !(await A.evaluate(() => Net.waiting)), `1 B comes back: nobody waits, the server runs again (clock ${sNow.t.toFixed(2)}), B resynced ${resync} time(s)`);
    w = await watch('1 after', types, 7, (s, g) => JSON.stringify(g.rec) === JSON.stringify(s.rec), 8000);
    check(w.end && !w.viol.length && JSON.stringify(w.s.rec) === JSON.stringify(before.rec) && w.g.used === 8 && w.g.cap === 10,
      `1 after the reconnection B's copy shows the same records (number, kind, places, exit) and accounting as the server before the drop (${JSON.stringify(w.g.rec)}, ${w.g.used}/${w.g.cap})`);
    await callOut(T2);
    w = await watch('1 out', types, 7, (s, g) => s.above === 7 && s.under === 0 && g.above === 7 && g.under === 0, 20000);
    const nearT2 = J(`G.entities.filter((e) => e.alive && e.team === ${sb} && ['rcrew', 'skirm'].includes(e.type) && Math.hypot(e.x - G.byId.get(${T2}).x, e.y - G.byId.get(${T2}).y) < CELL * 5).length`);
    check(w.end && !w.viol.length && nearT2 === 7 && w.s.by.rcrew === 6 && w.s.by.skirm === 1, `1 B calls them out after the reconnection: all 7 out at the other tunnel, once (${JSON.stringify(w.s.by)}), B's copy the same`);
    await cleanup();
  }

  // ---- 2 Expanded Network: 16 places on the server ----
  {
    const [T1, T2] = tunnels(PLACES.slice(0, 2)), types = ['rcrew'];
    run(`G.teams[${sb}].upgrades = Object.assign(G.teams[${sb}].upgrades || {}, { tunnelx: true }); 0`);   // (the research staged as done)
    const ids = J(`__T.mk(Array(20).fill('rcrew'), ${sb}, G.byId.get(${T1}), 1)`);
    check(ids.length === 20 && await byIdsOnB(ids), `2 Expanded Network: 20 Rocket Crews by B's tunnel`);
    await send(ids, T1);
    let w = await watch('2 in', types, 20, (s, g) => s.under === 16 && g.under === 16 && s.wait === 4, 25000);
    await wait(3000);
    let w2 = await watch('2 settled', types, 20, () => true);
    check(w.end && !w.viol.length && !w2.viol.length && w.peak === 16 && w2.s.under === 16 && w2.s.wait === 4 && w2.s.cap === 16 && w2.g.cap === 16 && w2.g.used === 16,
      `2 16 of 20 in on the server (peak ${Math.max(w.peak, w2.peak)}, cap ${w2.s.cap}), 4 waiting by the tunnel; B's copy 16/${w2.g.cap}`);
    // Call out all: the 16 come out; the 4 who waited go in as places free, with no exit chosen (they went in after the call), so they
    // stay underground (as tunnel-online.js check 3) until B calls again.
    await callOut(T2);
    w = await watch('2 out', types, 20, (s, g) => s.above === 16 && s.under === 4 && s.wait === 0 && s.go.every((x) => !x) && g.above === 16 && g.under === 4, 40000);
    check(w.end && !w.viol.length && w.peak <= 16 && w.gpeak <= 16, `2 called out at the other tunnel: the 16 come out, the 4 who waited go in (no exit chosen), never over 16 (server peak ${w.peak}, B ${w.gpeak})`);
    await callOut(T2);
    w = await watch('2 out again', types, 20, (s, g) => s.above === 20 && s.under === 0 && g.above === 20 && g.under === 0, 20000);
    check(w.end && !w.viol.length, `2 called out again: all 20 above ground, once`);
    run(`delete G.teams[${sb}].upgrades.tunnelx; 0`);
    await cleanup();
  }

  // ---- 3 Mixed places: infantry 1, Skirmisher 2, Scrapjaw 3 ----
  {
    const [T1, T2] = tunnels(PLACES.slice(0, 2)), types = ['rcrew', 'skirm', 'scrapjaw'];
    const ids = J(`__T.mk(['scrapjaw', 'skirm', 'rcrew', 'scrapjaw', 'skirm', 'rcrew', 'rcrew'], ${sb}, G.byId.get(${T1}), 1)`);   // 3+2+1+3+2+1+1 = 13 places
    const hp = J(`(${JSON.stringify(ids)}).map((id) => { const u = G.byId.get(id); u.hp = Math.round(u.maxHp * 0.7); return [u.type, u.hp]; })`);
    check(ids.length === 7 && await byIdsOnB(ids), `3 mixed: 2 Scrapjaws, 2 Skirmishers, 3 Rocket Crews (13 places) by B's tunnel, health set to 70%`);
    await send(ids, T1);
    await wait(6000);
    let w = await watch('3 in', types, 7, () => true);
    const slots = J(`G.teams[${sb}].route.net.map((r) => [r.type, r.slots])`);
    const kindOk = slots.every(([t, n]) => n === ({ rcrew: 1, skirm: 2, scrapjaw: 3 })[t]);
    const left = J(`G.entities.filter((e) => e.alive && e.team === ${sb} && e.order && e.order.type === 'route').map((e) => [e.type, routeSlots(e)])`);
    const fitNone = left.every(([, n]) => w.s.used + n > w.s.cap);
    const gSlots = await B.evaluate(() => G.teams[G.me].route.net.map((r) => [r.type, r.slots]));
    check(!w.viol.length && kindOk && w.s.used <= 10 && w.s.used === slots.reduce((a, [, n]) => a + n, 0) && left.length && fitNone && JSON.stringify(gSlots) === JSON.stringify(slots),
      `3 on the server: places by kind 1/2/3 (${JSON.stringify(slots)}), ${w.s.used}/10 used; waiting ${JSON.stringify(left)}, none of whom would fit; B's copy the same places`);
    await callOut(T2);   // (as in 2: those who waited go in after the call, with no exit, and are called out again)
    w = await watch('3 out', types, 7, (s, g) => s.wait === 0 && s.under === left.length && s.go.every((x) => !x) && g.under === left.length, 40000);
    check(w.end && !w.viol.length && w.peak <= 10, `3 called out: the ${7 - left.length} come out, the ${left.length} who waited go in, never over 10 (peak ${w.peak})`);
    const peak3 = w.peak;
    await callOut(T2);
    w = await watch('3 out again', types, 7, (s, g) => s.above === 7 && s.under === 0 && s.wait === 0 && g.above === 7 && g.under === 0, 20000);
    w.peak = Math.max(w.peak, peak3);
    const hpOut = J(`G.entities.filter((e) => e.alive && e.team === ${sb} && ${JSON.stringify(types)}.includes(e.type)).map((e) => [e.type, Math.round(e.hp)]).sort()`);
    check(w.end && !w.viol.length && w.peak <= 10 && w.s.by.scrapjaw === 2 && w.s.by.skirm === 2 && w.s.by.rcrew === 3 && JSON.stringify(hpOut) === JSON.stringify(hp.map(([t, h]) => [t, h]).sort()),
      `3 all 7 out at the other tunnel, never over 10 (peak ${w.peak}), kinds and health kept (${JSON.stringify(hpOut)})`);
    await cleanup();
  }

  // ---- 4 The last tunnel destroyed mid-transfer, survivors on ----
  {
    const [T1, T2] = tunnels(PLACES.slice(0, 2)), types = ['rcrew'];
    const ids = J(`__T.mk(Array(14).fill('rcrew'), ${sb}, G.byId.get(${T1}), 1)`);
    check(ids.length === 14 && await byIdsOnB(ids), `4 last tunnel: 14 Rocket Crews by B's tunnel`);
    const lost0 = J(`G.teams[${sb}].stats.lost`);
    await send(ids, T1, T2);
    // As soon as the network is full (10 on their way to T2, travel not over) and 4 wait at the entrance: both tunnels destroyed.
    let w = await watch('4 in', types, 14, (s) => s.under === 10 && s.wait === 4, 15000, { every: 80, lost0 });
    const mid = J(`(() => { const R = G.teams[${sb}].route; return { n: R.net.length, inTrip: R.net.filter((r) => r.go === ${T2} && r.at > G.t).length, wait: G.entities.filter((e) => e.alive && e.team === ${sb} && e.order && e.order.type === 'route').length }; })()`);
    const sv2 = J(`__T.destroy(${T2}, true)`), sv1 = J(`__T.destroy(${T1}, true)`), surv = sv1.concat(sv2).filter((u) => u.team === sb);
    note(`4 at the blow: ${JSON.stringify(mid)}; survivors ${JSON.stringify(surv)}`);
    check(w.end && !w.viol.length && mid.n === 10 && mid.inTrip >= 1 && mid.wait === 4, `4 mid-transfer: ${mid.n} underground (${mid.inTrip} still on their trip to the other tunnel), ${mid.wait} queued at the entrance`);
    await wait(1500);
    w = await watch('4 after', types, 14, (s, g) => s.all === 0 && g.all === 0 && g.above === 4, 10000, { lost0 });
    const lost = J(`G.teams[${sb}].stats.lost`) - lost0;
    const nowAbove = J(`G.entities.filter((e) => e.alive && e.team === ${sb} && e.type === 'rcrew').map((e) => [e.id, e.order.type])`);
    check(w.end && !w.viol.length && lost === 10 && nowAbove.length === 4 && nowAbove.every(([id, o]) => ids.includes(id) && o !== 'route'),
      `4 the rule (world.js Tunnel Network: the last tunnel gone, everyone underground is lost): 10 lost, the 4 who waited stay above ground with no tunnel order (${JSON.stringify(nowAbove)})`);
    const sIds = surv.map((u) => u.id), gSurv = await B.evaluate((ids) => ids.map((id) => { const e = G.byId.get(id); return e && e.alive ? e.type : null; }), sIds);
    check(surv.length >= 1 && surv.every((u) => ['militia', 'technician'].includes(u.type) && !ids.includes(u.id)) && gSurv.every(Boolean),
      `4 the tunnels' own survivors (escape roll forced) are new Rebel units apart from the tunnel's (${surv.map((u) => u.type).join(', ')}), and B's copy has each`);
    await cleanup();
  }

  // ---- 5 A destination destroyed mid-transfer while another tunnel stands, survivors on ----
  {
    const [T1, T2] = tunnels(PLACES.slice(0, 2)), types = ['rcrew'];
    const ids = J(`__T.mk(Array(8).fill('rcrew'), ${sb}, G.byId.get(${T1}), 1)`);
    check(ids.length === 8 && await byIdsOnB(ids), `5 destination lost: 8 Rocket Crews by B's tunnel`);
    await send(ids, T1, T2);
    let w = await watch('5 in', types, 8, (s) => s.under === 8, 15000, { every: 80 });
    const mid = J(`(() => { const R = G.teams[${sb}].route; return { n: R.net.length, inTrip: R.net.filter((r) => r.go === ${T2} && r.at > G.t).length }; })()`);
    const lost0 = J(`G.teams[${sb}].stats.lost`);
    const surv = J(`__T.destroy(${T2}, true)`).filter((u) => u.team === sb);
    check(w.end && !w.viol.length && mid.n === 8 && mid.inTrip >= 1, `5 mid-transfer: 8 underground on their way to the other tunnel (${mid.inTrip} still travelling) when it is destroyed`);
    await wait(800);
    w = await watch('5 back', types, 8, (s, g) => s.under === 8 && s.go.every((x) => !x) && g.under === 8 && g.go.every((x) => !x), 8000);
    check(w.end && !w.viol.length && J(`G.teams[${sb}].stats.lost`) === lost0, `5 its queue goes back underground (no exit chosen), none lost, on the server and B's copy`);
    const gSurv = await B.evaluate((ids) => ids.map((id) => { const e = G.byId.get(id); return e && e.alive ? e.type : null; }), surv.map((u) => u.id));
    check(surv.length >= 1 && surv.every((u) => ['militia', 'technician'].includes(u.type)) && gSurv.every(Boolean), `5 its survivors are new units of their own (${surv.map((u) => u.type).join(', ')}), on B's copy too`);
    await callOut(T1);
    w = await watch('5 out', types, 8, (s, g) => s.above === 8 && s.under === 0 && g.above === 8 && g.under === 0, 20000);
    const nearT1 = J(`G.entities.filter((e) => e.alive && e.team === ${sb} && e.type === 'rcrew' && Math.hypot(e.x - G.byId.get(${T1}).x, e.y - G.byId.get(${T1}).y) < CELL * 5).length`);
    check(w.end && !w.viol.length && nearT1 === 8, `5 B calls them out at the tunnel that stands: all 8, once`);
    await cleanup();
  }

  // ---- 6 Tunnels captured mid-transfer ----
  {
    const [T1, T2, T3] = tunnels(PLACES), types = ['rcrew'];
    const ids = J(`__T.mk(Array(13).fill('rcrew'), ${sb}, G.byId.get(${T1}), 1)`);
    check(T3 && ids.length === 13 && await byIdsOnB(ids), `6 captured: three tunnels of B's, 13 Rocket Crews by the first`);
    await send(ids, T1, T2);
    let w = await watch('6 in', types, 13, (s) => s.under === 10 && s.wait === 3, 15000, { every: 80 });
    const mid = J(`(() => { const R = G.teams[${sb}].route; captureBuilding(G.byId.get(${T2}), G.teams[${sa}]); return { n: R.net.length, inTrip: R.net.filter((r) => r.go === ${T2} && r.at > G.t).length }; })()`);
    check(w.end && !w.viol.length && mid.n === 10 && mid.inTrip >= 1, `6 the destination captured by A mid-transfer (${mid.n} underground, ${mid.inTrip} still travelling to it, 3 waiting at the entrance)`);
    await wait(800);
    w = await watch('6 dest', types, 13, (s, g) => s.under === 10 && s.go.every((x) => !x) && g.under === 10 && g.go.every((x) => !x), 8000);
    const aNet = J(`(G.teams[${sa}].route && G.teams[${sa}].route.net || []).length`);
    check(w.end && !w.viol.length && aNet === 0, `6 its queue goes back underground on the server and B's copy; nothing in A's network (${aNet})`);
    run(`captureBuilding(G.byId.get(${T1}), G.teams[${sa}]); 0`);
    await wait(2500);
    w = await watch('6 entrance', types, 13, (s, g) => s.wait === 0 && g.above === 3, 8000);
    const owners = J(`[${T1}, ${T2}, ${T3}].map((id) => G.byId.get(id).team)`);
    check(w.end && !w.viol.length && w.s.under === 10 && w.s.above === 3 && owners[0] === sa && owners[1] === sa && owners[2] === sb,
      `6 the entrance captured too: the 3 waiting stop (no tunnel order), the 10 stay underground while B's third tunnel stands (owners ${owners})`);
    const aView = await A.evaluate((sb) => { const t = G.teams[sb], m = G.teams[G.me]; return { b: t && t.route ? 1 : 0, mine: m.route && m.route.net ? m.route.net.length : 0 }; }, sb);
    check(!aView.b && !aView.mine, `6 A's copy holds nothing of B's network and A's own network is empty (${JSON.stringify(aView)})`);
    // A, owning the captured tunnels, calls out at them: B's units are not A's to call.
    const s0 = JSON.stringify(J(`__T.acct(${sb}, ['rcrew']).rec`));
    await A.evaluate(([t1, t2]) => { commandTunnelOut(G.teams[G.me], t1, 'all'); commandTunnelOut(G.teams[G.me], t2, 'all'); }, [T1, T2]);
    await wait(2500);
    check(JSON.stringify(J(`__T.acct(${sb}, ['rcrew']).rec`)) === s0 && J(`(G.teams[${sa}].route && G.teams[${sa}].route.net || []).length`) === 0, `6 A calling out at its captured tunnels moves nothing of B's`);
    await callOut(T3);
    w = await watch('6 out', types, 13, (s, g) => s.above === 13 && s.under === 0 && g.above === 13 && g.under === 0, 25000);
    const nearT3 = J(`G.entities.filter((e) => e.alive && e.team === ${sb} && e.type === 'rcrew' && Math.hypot(e.x - G.byId.get(${T3}).x, e.y - G.byId.get(${T3}).y) < CELL * 5).length`);
    check(w.end && !w.viol.length && nearT3 === 10, `6 B calls the 10 out at its third tunnel: all out there, once (${nearT3}); 13 above ground in all`);
    // (the captured tunnels are A's now: cleanup destroys every tunnel on the map)
    await cleanup();
  }

  // ---- 7 A blocked exit reopening ----
  {
    const [T1, T2] = tunnels(PLACES.slice(0, 2)), types = ['rcrew'];
    const ids = J(`__T.mk(Array(5).fill('rcrew'), ${sb}, G.byId.get(${T1}), 1)`);
    check(ids.length === 5 && await byIdsOnB(ids), `7 blocked exit: 5 Rocket Crews by B's tunnel`);
    await send(ids, T1);
    let w = await watch('7 in', types, 5, (s, g) => s.under === 5 && g.under === 5, 15000);
    const blockers = J(`(() => { const cs = __T.spots(G.byId.get(${T2}), 2), out = []; for (const c of cs) { const p = cellCenter(c); const u = addUnit('militia', G.teams[${sb}], p.x, p.y); setGuard(u, u.x, u.y); u.order.hold = true; out.push(u.id); } return out; })()`);
    await wait(1500);
    const free0 = J(`__T.spots(G.byId.get(${T2}), 2).length`);
    await callOut(T2);
    await wait(5500);
    w = await watch('7 blocked', types, 5, (s, g) => g.blk.includes(T2), 5000);
    const free1 = J(`__T.spots(G.byId.get(${T2}), 2).length`);
    check(blockers.length > 0 && !free0 && !free1 && w.end && !w.viol.length && w.s.blk.includes(T2) && w.s.under === 5 && w.s.go.every((x) => x === T2) && w.g.under === 5,
      `7 every cell within 2 of the exit taken (${blockers.length} blockers): the call-out waits underground, EXIT OBSTRUCTED on the server and B's copy`);
    run(`for (const id of ${JSON.stringify(blockers)}) { const u = G.byId.get(id); if (u && u.alive) damage(u, 1e7, 'AP', null); } 0`);
    w = await watch('7 out', types, 5, (s, g) => s.above === 5 && s.under === 0 && g.above === 5 && g.under === 0 && !s.blk.length && !g.blk.length, 20000);
    check(w.end && !w.viol.length, `7 the blockers gone: all 5 come out, once; the obstruction cleared on the server and B's copy`);
    await cleanup();
  }

  const live = run(`G.t`) > 0 && !run(`G.over`);
  check(live, 'the server keeps running, the battle not over');
  const errs = A.errs.concat(B.errs);
  check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
  await b.close();
  console.log(`${good} passed, ${bad} failed (${((Date.now() - T0) / 1000).toFixed(0)} s)`);
  console.log(bad ? `FAIL (${bad})` : 'PASS');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); console.log('FAIL'); process.exit(1); });
