const { chromium } = require('playwright');
// A dropped connection on the dedicated server, made deterministic (Phase 2.11). server.js's drop check came back too fast to see
// (a dropped page rejoins at once, net.js rejoinServer), so here the test itself holds the dropped page off the network: every
// page's WebSocket to the local game server goes through a Playwright route (routeWebSocket + connectToServer), and the test
// can cut it two ways:
//   close:  the connection closes at both ends (the server sees it go at once: server.js drop);
//   silent: nothing more passes either way and nothing closes (the server and the page each find it silent after SILENT, 6 s).
// While the gate is shut every reconnection the page tries (net.js rejoinServer, every 2 s) is refused at once, so the hold
// lasts as long as the test says; then the gate opens and the page's own next try gets back in. No game code is changed.
// Each iteration is a fresh battle (two pages host and join through the in-process server, the MCVs deployed); the dropped
// page alternates (lobby host A, joiner B) and so does the way it drops (close, silent). Checked each time:
//   hold     the server holds (G.hold, R.held) and the remaining page shows its waiting card (Net.waiting, #netWait, G.hold);
//            the dropped page shows "Reconnecting" and its reconnection attempts were refused while the gate was shut;
//   frozen   simulation time stops: the server's G.t and every entity, credit and queue the same from the hold's first tick
//            to its last; the remaining page's G.t the same through the hold;
//   back     the gate opens: the dropped page rejoins by itself, resyncs (a full snapshot), nobody waits, the server runs;
//            the dropped page's copy matches the server (time, its own units' ids, types and health, credits);
//   nothing lost: every unit of both sides alive before the drop is alive after; each side's credits plus what its queues have
//            spent the same across the drop (no money lost or made);
//   once     a unit queued just before the drop is built exactly once (counted on the server and the copy), its cost paid
//            once; a move given just before the drop reached the server once and nothing was sent again after (every command
//            the server carried out is logged);
//   goes on  after the return the battle runs on both pages, and a new order from the dropped page is carried out once.
// node tools/sim/server-drop.js <repo> [--repeat N] [--mode close|silent|both] [--hold s]   (TEST_PORT, default 18501)
(async () => {
  const argv = process.argv.slice(2), root = argv[0];
  const arg = (k, d) => { const i = argv.indexOf(k); return i > 0 ? argv[i + 1] : d; };
  const REPEAT = +arg('--repeat', 1), MODE = arg('--mode', 'both'), HOLD = +arg('--hold', 8);
  const PORT = process.env.TEST_PORT || '18501';
  process.env.PORT = PORT; process.env.WAIT_LIMIT = '120';   // (long enough that the server never hands a seat to the computer here)
  if (process.env.START_GRACE === undefined) process.env.START_GRACE = '0';   // (no start-of-battle grace: a drop holds at once)
  const { rooms } = require(root + '/server/server.js');
  const b = await chromium.launch();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const results = [];
  const URLRE = new RegExp('^ws://(localhost|127\\.0\\.0\\.1):' + PORT);

  // A page whose WebSocket to the game server the test can cut.
  async function open(tag) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
    const gate = { shut: false, refused: 0, opened: 0, cur: null };
    await ctx.routeWebSocket(URLRE, (ws) => {
      if (gate.shut) { gate.refused++; ws.close({ code: 1001, reason: 'test: network down' }).catch(() => {}); return; }
      gate.opened++; gate.openAt = Date.now();
      const srv = ws.connectToServer(), link = { ws, srv, cut: false };
      ws.onMessage((m) => { if (!link.cut) srv.send(m); });
      srv.onMessage((m) => { if (!link.cut) ws.send(m); });
      gate.cur = link;
    });
    const p = await ctx.newPage();
    p.gate = gate; p.tag = tag; p.ctx = ctx;
    p.errs = []; p.on('pageerror', (e) => p.errs.push(tag + ': ' + e.message));
    await p.route(/fonts|supabase\.co/, (r) => r.abort());
    await p.goto('file://' + root + '/index.html?server=' + encodeURIComponent('ws://localhost:' + PORT));
    await p.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); });
    await p.click('#onlineBtn');
    return p;
  }
  function cut(p, mode) {
    const g = p.gate, L = g.cur;
    g.shut = true;
    if (!L) return;
    if (mode === 'silent') L.cut = true;
    else { L.cut = true; L.srv.close({ code: 1001, reason: 'test: network down' }).catch(() => {}); L.ws.close({ code: 1001, reason: 'test: network down' }).catch(() => {}); }
  }

  // State, read straight from the server's world (this process) and from a page's copy.
  const srvSide = (G, s) => {
    const T = G.teams[s], q = [];
    for (const k in T.queues) { const v = T.queues[k]; if (Array.isArray(v)) for (const x of v) q.push(k + ':' + x.type + ':' + (+x.progress).toFixed(4) + ':' + Math.round(x.spent || 0)); else if (v) q.push(k + ':' + v.type + ':' + (+v.progress).toFixed(4) + ':' + Math.round(v.spent || 0)); }
    let spent = 0; for (const k in T.queues) { const v = T.queues[k]; for (const x of Array.isArray(v) ? v : v ? [v] : []) spent += x.spent || 0; }
    for (const k in T.labs || {}) spent += T.labs[k].spent || 0;
    const units = G.entities.filter((e) => e.alive && e.team === s).map((e) => [e.id, e.type, Math.round(e.hp), Math.round(e.x), Math.round(e.y), e.order && e.order.type]).sort((a, c) => a[0] - c[0]);
    return { credits: +T.credits.toFixed(3), wealth: Math.round((T.credits + spent) * 1000) / 1000, q, units };
  };
  const srvState = (R) => ({ t: R.G.t, hold: !!R.G.hold, held: !!R.held, sides: [0, 1].map((s) => srvSide(R.G, s)) });
  const pageState = (p) => p.evaluate(() => ({ t: G.t, hold: !!G.hold, me: G.me, waiting: Net.waiting, connected: !!(Net.lobby && Net.lobby.connected), resyncs: Net.test.resyncs,
    card: (() => { const w = document.getElementById('netWait'); return w && !w.hidden ? w.querySelector('.nw-title').textContent : null; })(),
    credits: Math.round(G.teams[G.me].credits * 1000) / 1000,
    units: G.entities.filter((e) => e.alive && e.team === G.me).map((e) => [e.id, e.type, Math.round(e.hp)]).sort((a, c) => a[0] - c[0]) }));

  async function iteration(i) {
    const drop = i % 2 ? 'A' : 'B';
    const mode = MODE === 'both' ? (Math.floor(i / 2) % 2 ? 'silent' : 'close') : MODE;
    const r = { i: i + 1, drop, mode, ok: false, bad: [], times: {} };
    let bad = 0; const check = (ok, msg) => { console.log(`  ${ok ? 'ok ' : 'BAD'} [${i + 1}] ${msg}`); if (!ok) { bad++; r.bad.push(msg.slice(0, 120)); } };
    const T0 = Date.now();
    const A = await open('A'), B = await open('B');
    let R = null;
    try {
      await A.click('[data-on=host]');
      await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected, null, { timeout: 20000 });
      const code = await A.evaluate(() => Net.lobby.code);
      R = rooms.get(code) || [...rooms.values()].find((x) => x.code === code);
      await B.click(`[data-on=joinroom][data-v="${code}"]`, { timeout: 20000 });
      await A.waitForSelector('[data-on=start]', { timeout: 20000 });
      await A.click('[data-on=start]');
      // (The battle is held until both pages have loaded its art, BOOT_LIMIT 60 s: allow 90 s.)
      for (const P of [A, B]) await P.waitForFunction(() => Net.role === 'guest' && G.entities.length > 0 && !Net.waiting, null, { timeout: 90000 });
      for (const P of [A, B]) await P.evaluate(() => { const m = G.entities.find((e) => e.alive && e.team === G.me && e.type === 'mcv'); if (m) deployFob(m); });
      for (const P of [A, B]) await P.waitForFunction(() => G.entities.some((e) => e.alive && e.team === G.me && e.type === 'cy'), null, { timeout: 30000 });
      r.times.start = Math.round((Date.now() - T0) / 1000);
      const D = drop === 'A' ? A : B, K = drop === 'A' ? B : A;
      const sd = await D.evaluate(() => G.me), sk = await K.evaluate(() => G.me);
      const run = (s) => R.run(s);
      // Every command the server carries out, logged.
      const cmds = [];
      { const N = R.NetCore, orig = N.applyCommand; N.applyCommand = function (side, m) { cmds.push({ t: +R.G.t.toFixed(2), side, f: m && m.f, a: JSON.stringify(m && m.a).slice(0, 200) }); return orig.apply(this, arguments); }; }
      // The scene, on the server: a finished Barracks beside the dropping side's yard.
      const inf = run(`(() => { const t = G.teams[${sd}], y = G.entities.find((e) => e.alive && e.team === ${sd} && e.type === 'cy');
        for (let d = 3; d < 14; d++) for (let k = -d; k <= d; k++) for (const [ax, ay] of [[k, -d], [k, d], [-d, k], [d, k]]) { const cx = y.cx + ax, cy = y.cy + ay;
          if (canPlace(t, 'barracks', cx, cy, 0)) { const bb = addBuilding('barracks', t, cx, cy); bb.buildT = 1; return ['rifle', 'militia', 'engineer'].find((ty) => available(t, ty)); } }
        return null; })()`);
      check(!!inf, `the scene: a Barracks for side ${sd} (${drop}), infantry type ${inf}`);
      if (!inf) throw new Error('no barracks');
      await sleep(1200);
      const cost = run(`UNIT_DEFS['${inf}'].cost`);
      const nInf = () => R.G.entities.filter((e) => e.alive && e.team === sd && e.type === inf).length;
      const n0 = nInf();
      // A unit of D's to move: an escort soldier or vehicle (not the yard, not a harvester).
      const mover = run(`(() => { const u = G.entities.find((e) => e.alive && e.team === ${sd} && e.kind === 'unit' && !e.def.harvester && e.type !== 'mcv'); return u ? { id: u.id, x: Math.round(u.x), y: Math.round(u.y) } : null; })()`);
      check(!!mover, `a unit to move (${mover && mover.id})`);
      const mx = mover.x + 37, my = mover.y + 23;   // (an odd spot, to find the order in the log)
      // Just before the drop: queue one soldier (the server has it in production) and give the move (the server has carried it out).
      await D.evaluate((ty) => startProduction(G.teams[G.me], ty), inf);
      for (let k = 0; k < 100 && !(R.G.teams[sd].queues.infantry || []).some((x) => x.type === inf && x.progress > 0); k++) await sleep(50);
      await D.evaluate(([id, x, y]) => commandMove([G.byId.get(id)], x, y), [mover.id, mx, my]);
      for (let k = 0; k < 100 && !cmds.some((c) => c.f === 'commandMove' && c.a.includes(`,${mx},${my}`)); k++) await sleep(20);
      const qPre = (R.G.teams[sd].queues.infantry || []).find((x) => x.type === inf);
      const pre = srvState(R), preK = await pageState(K);
      check(qPre && qPre.progress > 0 && qPre.progress < 1 && cmds.filter((c) => c.f === 'commandMove' && c.a.includes(`,${mx},${my}`)).length === 1,
        `before the drop: ${inf} in production on the server (${qPre ? Math.round(qPre.progress * 100) : '-'}%), the move carried out once`);
      // The drop.
      const resyncs0 = await D.evaluate(() => Net.test.resyncs);
      const tCut = Date.now();
      cut(D, mode);
      let first = null; const poll = setInterval(() => { if (!first && R.G.hold) first = { at: Date.now(), s: srvState(R) }; }, 2);
      for (let k = 0; k < 1500 && !first; k++) await sleep(10);   // (silent: the server finds it after SILENT, 6 s)
      r.times.holdAfterMs = first ? first.at - tCut : null; r.times.cutRun = first ? +(first.s.t - pre.t).toFixed(2) : null;
      check(!!first, `the server holds the battle ${first ? first.at - tCut + ' ms after the cut' : 'NEVER'} (${mode})`);
      if (!first) throw new Error('no hold');
      // Hold for HOLD s, watching both pages and the server from the hold's first step. The remaining page takes in what was on
      // its way when the server held (its last snapshots, then the server's 'away', in that order on one connection) when it gets
      // to it: a busy page can be a second or two behind. From its first reading that waits, it must wait to the end, held, its
      // battle time not moving.
      const kR = []; let srvHeld = true;
      const holdEnd = first.at + HOLD * 1000;
      while (Date.now() < holdEnd) {
        const k = await pageState(K); kR.push({ dt: Date.now() - first.at, t: k.t, waiting: k.waiting, hold: k.hold, card: k.card });
        if (!R.G.hold || !R.held) srvHeld = false;
        await sleep(200);
      }
      const dHold = await pageState(D).catch(() => null), dCard = dHold && dHold.card;
      const last = srvState(R); clearInterval(poll);
      const kFirst = kR.findIndex((k) => k.waiting), kOn = kFirst < 0 ? [] : kR.slice(kFirst), kCard = kOn.length ? kOn[0].card : null;
      r.times.kWaitMs = kFirst < 0 ? null : kR[kFirst].dt;
      check(srvHeld && last.hold && last.held, `server hold state through the ${HOLD} s: G.hold and R.held the whole time`);
      check(kFirst >= 0 && kR[kFirst].dt < 4000 && kOn.every((k) => k.waiting && k.hold) && /left the game for a moment|Waiting/.test(kCard || '') && kOn.length >= 5,
        `the remaining page (${drop === 'A' ? 'B' : 'A'}) waits: from ${kFirst < 0 ? 'NEVER' : kR[kFirst].dt + ' ms'} after the server held to the end (${kOn.length} of ${kR.length} readings), Net.waiting and G.hold, card "${kCard}"`);
      check(dHold && dHold.waiting && !dHold.connected && /Reconnecting/.test(dCard || '') && D.gate.refused >= 1, `the dropped page waits too ("${dCard}"), ${D.gate.refused} reconnection attempt(s) refused while the network was down`);
      const sameSrv = JSON.stringify(first.s.sides) === JSON.stringify(last.sides) && first.s.t === last.t;
      check(sameSrv, `simulation time stops on the server: G.t ${first.s.t.toFixed(2)} at the hold's start and ${last.t.toFixed(2)} at its end; every entity, credit and queue unchanged`);
      // (a copy's clock is its last snapshot's time, then runs on by itself between snapshots, net.js guestStep, until it is held
      // by the server's 'away': so it stops a little before or after the server's last step, about one snapshot interval, 0.13 s,
      // more on a busy page or when the server skips a page with a backlog, server.js broadcastSnaps; less than a second either way)
      const kT = kOn.map((k) => k.t);
      const kFrozen = kT.length >= 5 && kT.every((t) => t === kT[0]) && Math.abs(last.t - kT[0]) < 1;
      check(kFrozen, `and on the remaining page: G.t ${kT.length ? kT[0].toFixed(2) : '-'} through its ${kT.length} waiting readings (the server's ${last.t.toFixed(2)})`);
      // Credits plus what the queues have spent, plus the cost of any soldier finished (a silent drop goes unnoticed for SILENT, 6 s,
      // and the soldier may be finished then): the same on both sides from before the drop to the hold's end.
      const built = (st) => st.units.filter((u) => u[1] === inf).length;
      const worth = (st, s) => st.wealth + (s === sd ? cost * (built(st) - built(pre.sides[sd])) : 0);
      check([0, 1].every((s) => pre.sides[s].units.every((u) => last.sides[s].units.some((v) => v[0] === u[0]))) && [0, 1].every((s) => Math.abs(worth(pre.sides[s], s) - worth(last.sides[s], s)) < 0.01),
        `nothing lost into the hold: every unit of both sides still there; credits plus spent plus soldiers finished the same (${worth(pre.sides[sd], sd)} / ${worth(last.sides[sd], sd)}; ${built(last.sides[sd]) - built(pre.sides[sd])} finished before the hold)`);
      // Back: the network returns; the page's own next try gets in.
      // The server's state of each side at every step from here, to compare a page's copy with the server at the copy's own time
      // (a copy shows the battle as of its last snapshot; a busy page can be a second or more behind).
      const hist = []; let unheld = null;
      const rec = () => { const t = R.G.t; if (!hist.length || hist[hist.length - 1].t !== t) hist.push({ t, s: [srvSide(R.G, 0), srvSide(R.G, 1)] }); if (!unheld && !R.G.hold && !R.held) unheld = Date.now(); };
      const recT = setInterval(rec, 3);
      const tOpen = Date.now();
      D.gate.shut = false;
      await D.waitForFunction(() => !Net.waiting && Net.lobby && Net.lobby.connected, null, { timeout: 30000 }).catch(() => {});
      r.times.backMs = Date.now() - tOpen; r.times.connMs = D.gate.openAt - tOpen; r.times.resumeMs = unheld ? unheld - tOpen : null;
      await sleep(1500);
      const dBack = await pageState(D), kBack = await pageState(K);
      clearInterval(recT);
      const at = (t) => { let best = null; for (const h of hist) if (!best || Math.abs(h.t - t) < Math.abs(best.t - t)) best = h; return best && Math.abs(best.t - t) < 0.02 ? best : null; };
      const hD = at(dBack.t), hK = at(kBack.t);
      check(!dBack.waiting && dBack.connected && !kBack.waiting && !R.G.hold && !R.held && dBack.resyncs > resyncs0 && D.gate.opened >= 2,
        `back: reconnected ${r.times.connMs} ms after the network returned (its next try), the server resumed at ${r.times.resumeMs} ms, the page stopped waiting at ${r.times.backMs} ms; resynced (${resyncs0} -> ${dBack.resyncs} full snapshots), nobody waiting (G.hold ${!!R.G.hold})`);
      const key = (L) => L.map((u) => u[0] + ':' + u[1] + ':' + u[2]).join();
      const S = hD && hD.s[sd], Sk = hK && hK.s[sk];
      // (credits: a copy is sent whole credits, the server counts fractions while it builds)
      check(!!S && key(S.units) === key(dBack.units) && Math.abs(S.credits - dBack.credits) < 1, `the dropped page's copy matches the server at the copy's time (${dBack.t.toFixed(2)} s; the server at ${R.G.t.toFixed(2)}): ${dBack.units.length} units (ids, types, health ${S && key(S.units) === key(dBack.units) ? 'identical' : 'DIFFER: ' + (S ? key(S.units).slice(0, 80) : 'no server step at that time') + ' / ' + key(dBack.units).slice(0, 80)}), credits ${dBack.credits} / ${S && S.credits}`);
      check(!!Sk && key(Sk.units) === key(kBack.units) && Math.abs(Sk.credits - kBack.credits) < 1, `and the remaining page's copy too (${kBack.units.length} units, credits ${kBack.credits} / ${Sk && Sk.credits}, at ${kBack.t.toFixed(2)} s)`);
      // The soldier: built once.
      for (let k = 0; k < 200 && (R.G.teams[sd].queues.infantry || []).length; k++) await sleep(100);
      await sleep(3000);
      const n1 = nInf(), nD = await D.evaluate((ty) => G.entities.filter((e) => e.alive && e.team === G.me && e.type === ty).length, inf);
      const post = srvSide(R.G, sd), postK = srvSide(R.G, sk);
      check(n1 === n0 + 1 && nD === n1 && !(R.G.teams[sd].queues.infantry || []).length, `the ${inf} queued before the drop was built once: ${n0} -> ${n1} on the server, ${nD} on the dropped page's copy`);
      check(Math.abs(post.wealth - (pre.sides[sd].wealth - cost)) < 0.01 && Math.abs(postK.wealth - pre.sides[sk].wealth) < 0.01,
        `its cost paid once: credits plus spent ${pre.sides[sd].wealth} -> ${post.wealth} (cost ${cost}); the other side ${pre.sides[sk].wealth} -> ${postK.wealth}`);
      check([0, 1].every((s) => pre.sides[s].units.every((u) => R.G.entities.some((e) => e.alive && e.id === u[0]))), `no unit of either side lost across the drop (${pre.sides[0].units.length} + ${pre.sides[1].units.length})`);
      // Orders: the move once, nothing sent again after the return.
      const moves = cmds.filter((c) => c.f === 'commandMove' && c.a.includes(`,${mx},${my}`)), prods = cmds.filter((c) => c.f === 'startProduction' && c.side === sd);
      const mu = R.G.byId.get(mover.id);
      check(moves.length === 1 && prods.length === 1 && mu && mu.alive && Math.hypot(mu.x - mx, mu.y - my) < 40, `commands: the move carried out ${moves.length} time(s), the production order ${prods.length} time(s); the unit went there (${mu ? Math.round(Math.hypot(mu.x - mx, mu.y - my)) : '-'} px)`);
      // Goes on: time on the server and both pages, a new order from the dropped page.
      const t0s = R.G.t, t0d = (await pageState(D)).t, t0k = (await pageState(K)).t;
      const nx = mover.x - 29, ny = mover.y + 41;
      await D.evaluate(([id, x, y]) => commandMove([G.byId.get(id)], x, y), [mover.id, nx, ny]);
      await sleep(3000);
      const t1d = (await pageState(D)).t, t1k = (await pageState(K)).t, again = cmds.filter((c) => c.f === 'commandMove' && c.a.includes(`,${nx},${ny}`)).length;
      check(R.G.t > t0s + 2 && t1d > t0d + 2 && t1k > t0k + 2 && again === 1, `the battle goes on: server ${t0s.toFixed(1)} -> ${R.G.t.toFixed(1)} s, dropped page ${t0d.toFixed(1)} -> ${t1d.toFixed(1)}, other page ${t0k.toFixed(1)} -> ${t1k.toFixed(1)}; a new order carried out ${again} time(s)`);
      const errs = A.errs.concat(B.errs);
      check(!errs.length && !(R.errors && R.errors.length), `no page or server errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
      r.times.gameHeld = +(last.t - pre.t).toFixed(2);
    } catch (e) {
      check(false, 'iteration stopped: ' + (e && e.message ? e.message.split('\n')[0] : e));
    }
    // End this battle (side B's production buildings go: the server ends it) and close the pages, so rooms do not pile up.
    try { if (R && R.G && !R.G.over) R.run(`for (const e of G.entities) if (e.alive && (PRODUCTION.includes(e.type) || e.def.deploys === 'cy' || e.type === 'cy' || e.type === 'mcv')) damage(e, 1e7, 'HE', null);`); } catch (_) {}
    await sleep(1500);
    await A.ctx.close().catch(() => {}); await B.ctx.close().catch(() => {});
    r.ok = !bad; r.secs = Math.round((Date.now() - T0) / 1000);
    console.log(`ITER ${r.i} ${r.ok ? 'PASS' : 'FAIL'} drop=${r.drop} mode=${r.mode} holdAfter=${r.times.holdAfterMs}ms reconnect=${r.times.connMs}ms resume=${r.times.resumeMs}ms back=${r.times.backMs}ms gameHeld=${r.times.gameHeld}s start=${r.times.start}s total=${r.secs}s${r.bad.length ? ' bad: ' + r.bad.join(' / ') : ''}`);
    results.push(r);
  }

  for (let i = 0; i < REPEAT; i++) { console.log(`--- iteration ${i + 1} of ${REPEAT}`); await iteration(i); await sleep(1000); }
  await b.close();
  console.log('\n| # | dropped | way | server held after the cut | battle time run after the cut | other page waiting after the hold | reconnected after the network returned | server resumed | page stopped waiting | iteration | result |\n|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of results) console.log(`| ${r.i} | ${r.drop} | ${r.mode} | ${r.times.holdAfterMs} ms | ${r.times.cutRun} s | ${r.times.kWaitMs} ms | ${r.times.connMs} ms | ${r.times.resumeMs} ms | ${r.times.backMs} ms | ${r.secs} s | ${r.ok ? 'PASS' : 'FAIL: ' + r.bad.join('; ')} |`);
  const pass = results.filter((r) => r.ok).length;
  console.log(`${pass} passed, ${results.length - pass} failed`);
  console.log(pass === results.length ? 'PASS' : 'FAIL');
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.log('ERROR', e && e.stack); console.log('FAIL'); process.exit(1); });
