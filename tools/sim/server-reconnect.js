const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const NT = require('./net-trace.js');
// Immediate automatic reconnection on the dedicated server (Phase 2.12). server-drop.js holds a dropped page off the network for
// 8 s; here nothing holds it off and nothing delays it: the page notices the loss its own way and net.js rejoinServer reconnects
// at once, as on a phone. Everything is read from an authoritative event trace (tools/sim/net-trace.js: accessors on the
// server's live state and wrappers on its functions in this process, and on each page's WebSocket and G.hold), not by polling.
// Pages go straight to the in-process server: no Playwright route in the path (only the private-test safeguard's, which every
// test has).
// Ways a page loses its connection (--modes, default close,silent,srvclose):
//   close     the page's own socket closes cleanly (Net.test.drop: net.js lost(), what tools/sim/server.js does) and it
//             rejoins at once; an order given in the same instant, while it has no connection, is dropped by net.js send;
//   silent    the connection goes dead both ways with nothing closed (in this process: nothing the server sends that seat
//             reaches the page, nothing the page sends is taken in, its close is not seen): the server finds it silent after
//             SILENT (6 s), the page after its own SILENT (6 s, checked every second), then it rejoins at once; an order given
//             2 s into the silence goes out on the dead connection and is lost;
//   srvclose  the server's end closes the socket cleanly (1001); the page sees the close and rejoins at once; an order given
//             at once may still reach the server before its close (then it is carried out once) or be dropped.
// Each trial, in a running battle (a fresh battle every --per trials; the dropped page alternates between the lobby host A
// and the joiner B): a soldier queued and in production on the server and a move carried out just before the drop; the drop;
// then, from the trace: the loss seen by the server (how, when); the hold (R.held on to off: 'away' to the other page, then
// 'resume'; G.hold on every server tick in between, counted: a hold shorter than one server tick has none); no simulation
// step while the seat is missing (G.t the same at the loss and at the return); the other page waits (its G.hold on, then
// off); reconnection attempts and acceptance; the resync (full snapshot) sent and applied, and the dropped page's copy equal
// to the server's state at that same step (its units' ids, types and health, credits, queues); the other page's copy equal to
// the server at its own time; no unit or credit lost; the soldier built once and paid once; the move carried out once; the
// order given during the cut never carried out (close, silent) and never sent again; a new order carried out once after.
// With --poll (default on for close and srvclose), the original server.js watcher runs beside it, unchanged: for 2.5 s it reads
// the server's G.hold, then asks the other page Net.waiting, then waits 20 ms; every read is timed, to set against the trace.
// Writes one JSON-lines trace per trial (--out dir) and a table; ends PASS or FAIL.
// node tools/sim/server-reconnect.js <repo> [--trials N per scenario] [--modes close,silent,srvclose] [--per 8] [--out dir]
//   [--no-poll] [--from n: start at trial n of the plan (to finish a run a loaded machine stopped)] [--setup-tries 6] [--cut-prod: with the move during the cut, a second soldier ordered too (production is shown at once on the copy)]   (TEST_PORT, default 18601)
(async () => {
  const argv = process.argv.slice(2), root = argv[0];
  const arg = (k, d) => { const i = argv.indexOf(k); return i > 0 ? argv[i + 1] : d; };
  const TRIALS = +arg('--trials', 2), MODES = arg('--modes', 'close,silent,srvclose').split(','), PER = +arg('--per', 8);
  const OUT = arg('--out', null), POLL = !argv.includes('--no-poll'), CUTPROD = argv.includes('--cut-prod'), FROM = +arg('--from', 1), SETUP_TRIES = +arg('--setup-tries', 6);
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const PORT = process.env.TEST_PORT || '18601';
  process.env.PORT = PORT; process.env.WAIT_LIMIT = '120';
  if (process.env.START_GRACE === undefined) process.env.START_GRACE = '0';
  const { rooms } = require(root + '/server/server.js');
  const b = await chromium.launch();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const now = NT.now;
  // The plan: every scenario (mode x dropped page) TRIALS times, interleaved.
  const plan = [];
  for (let i = 0; i < TRIALS; i++) for (const mode of MODES) for (const drop of ['A', 'B']) plan.push({ mode, drop });
  const results = [];

  async function open(tag) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
    ctx.setDefaultTimeout(90000);
    const p = await ctx.newPage();
    p.tag = tag; p.ctx = ctx; p.errs = [];
    p.on('pageerror', (e) => p.errs.push(tag + ': ' + e.message));
    await p.route(/fonts|supabase\.co/, (r) => r.abort());
    await p.goto('file://' + root + '/index.html?server=' + encodeURIComponent('ws://localhost:' + PORT));
    await p.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); });
    await NT.pageInstall(p);
    await p.click('#onlineBtn');
    return p;
  }

  async function battle(bi) {
    const A = await open('A'), B = await open('B');
    try { return await battle2(bi, A, B); } catch (e) { await A.ctx.close().catch(() => {}); await B.ctx.close().catch(() => {}); throw e; }
  }
  async function battle2(bi, A, B) {
    await A.click('[data-on=host]');
    await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected, null, { timeout: 90000 });
    const code = await A.evaluate(() => Net.lobby.code);
    const R = rooms.get(code) || [...rooms.values()].find((x) => x.code === code);
    await B.click(`[data-on=joinroom][data-v="${code}"]`, { timeout: 90000 });
    await A.waitForSelector('[data-on=start]', { timeout: 90000 });
    // (Start begins loading the battle on the page; on a loaded machine that can keep the page busy longer than a click waits for
    // its input to be handled, so the button is pressed from a timer and the test goes on.)
    const lob = await startWhenReady(A, 90000);
    console.log(`  lobby ready at Start: ${JSON.stringify(lob)}`);
    for (const P of [A, B]) await P.waitForFunction(() => Net.role === 'guest' && G.entities.length > 0 && !Net.waiting, null, { timeout: 120000 });
    for (const P of [A, B]) await P.evaluate(() => { const m = G.entities.find((e) => e.alive && e.team === G.me && e.type === 'mcv'); if (m) deployFob(m); });
    for (const P of [A, B]) await P.waitForFunction(() => G.entities.some((e) => e.alive && e.team === G.me && e.type === 'cy'), null, { timeout: 90000 });
    const T = NT.traceRoom(R);
    for (const P of [A, B]) { await NT.pageBattle(P); P.side = await P.evaluate(() => G.me); }
    // The scene, on the server: a finished Barracks beside each yard, and credits.
    const inf = {};
    for (const P of [A, B]) {
      const sd = P.side;
      inf[sd] = R.run(`(() => { const t = G.teams[${sd}], y = G.entities.find((e) => e.alive && e.team === ${sd} && e.type === 'cy');
        for (let d = 3; d < 14; d++) for (let k = -d; k <= d; k++) for (const [ax, ay] of [[k, -d], [k, d], [-d, k], [d, k]]) { const cx = y.cx + ax, cy = y.cy + ay;
          if (canPlace(t, 'barracks', cx, cy, 0)) { const bb = addBuilding('barracks', t, cx, cy); bb.buildT = 1; return ['rifle', 'militia', 'engineer'].find((ty) => available(t, ty)); } }
        return null; })()`);
    }
    await sleep(1500);
    return { A, B, R, T, inf, bi };
  }
  async function endBattle(S) {
    try { if (S.R && S.R.G && !S.R.G.over) S.R.run(`for (const e of G.entities) if (e.alive && (PRODUCTION.includes(e.type) || e.def.deploys === 'cy' || e.type === 'cy' || e.type === 'mcv')) damage(e, 1e7, 'HE', null);`); } catch (_) {}
    await sleep(1500);
    await S.A.ctx.close().catch(() => {}); await S.B.ctx.close().catch(() => {});
  }

  const settled = async (S) => {
    for (let k = 0; k < 300; k++) {
      const ok = !S.R.G.hold && !S.R.held && S.R.seats.every((s) => s.ws && !s.away);
      if (ok && (await S.A.evaluate(() => !Net.waiting && Net.lobby.connected)) && (await S.B.evaluate(() => !Net.waiting && Net.lobby.connected))) return true;
      await sleep(100);
    }
    return false;
  };

  async function trial(S, n, sc) {
    const { R, T } = S, D = sc.drop === 'A' ? S.A : S.B, K = sc.drop === 'A' ? S.B : S.A, sd = D.side, sk = K.side, inf = S.inf[sd];
    const r = { n, mode: sc.mode, drop: sc.drop, side: sd, battle: S.bi, bad: [], notes: [], m: {} };
    const check = (ok, msg) => { console.log(`  ${ok ? 'ok ' : 'BAD'} [${n}] ${msg}`); if (!ok) r.bad.push(msg.slice(0, 160)); return ok; };
    const ser = [], e0 = [D.errs.length, K.errs.length];
    try {
      check(await settled(S), 'settled before the trial: nobody waiting, no hold, every seat connected');
      if (R.G.teams[sd].credits < 1500) R.run(`G.teams[${sd}].credits += 2000; 0`);
      await NT.pageDrain(D); await NT.pageDrain(K);
      const i0 = T.ev.length, c0 = T.cmds.length;
      const nInf = () => R.G.entities.filter((e) => e.alive && e.team === sd && e.type === inf).length;
      const n0 = nInf();
      const cost = R.run(`UNIT_DEFS['${inf}'].cost`);
      const mover = R.run(`(() => { const u = G.entities.filter((e) => e.alive && e.team === ${sd} && e.kind === 'unit' && !e.def.harvester && e.type !== 'mcv' && e.type !== '${inf}')[${n} % 2] || G.entities.find((e) => e.alive && e.team === ${sd} && e.kind === 'unit' && !e.def.harvester && e.type !== 'mcv'); return u ? { id: u.id, x: Math.round(u.x), y: Math.round(u.y) } : null; })()`);
      if (!check(!!mover && !!inf, `the scene: side ${sd} (${sc.drop}) has a unit to move (${mover && mover.id}) and infantry (${inf})`)) throw new Error('scene');
      const spot = (k) => [mover.x + [37, -29, 23, -41, 31][k] + (n % 7), mover.y + [23, 41, -35, -19, 27][k] - (n % 5)];
      const [mx, my] = spot(0), [cx, cy] = spot(1), [nx, ny] = spot(2);
      const is = (c, x, y) => c.f === 'commandMove' && c.a.includes(`,${x},${y}`);
      // Just before the drop: queue one soldier (in production on the server) and give a move (carried out on the server).
      await D.evaluate((ty) => startProduction(G.teams[G.me], ty), inf);
      for (let k = 0; k < 200 && !(R.G.teams[sd].queues.infantry || []).some((x) => x.type === inf && x.progress > 0); k++) await sleep(25);
      await D.evaluate(([id, x, y]) => commandMove([G.byId.get(id)], x, y), [mover.id, mx, my]);
      for (let k = 0; k < 200 && !T.cmds.slice(c0).some((c) => is(c, mx, my)); k++) await sleep(10);
      const qPre = (R.G.teams[sd].queues.infantry || []).find((x) => x.type === inf);
      // (where the game sent the unit: commandMove gives each unit a spot of world.js formationSpots, and the unit stops in the nearest free place)
      const ord = (() => { const u = R.G.byId.get(mover.id); return u && u.order && u.order.type === 'move' ? { x: u.order.x, y: u.order.y } : { x: mx, y: my }; })();
      r.m.moveTo = [Math.round(ord.x), Math.round(ord.y)]; r.m.tMove = R.G.t;
      const pre = T.state();
      check(qPre && qPre.progress > 0 && qPre.progress < 1 && T.cmds.slice(c0).filter((c) => is(c, mx, my)).length === 1,
        `before the drop: ${inf} in production on the server (${qPre ? Math.round(qPre.progress * 100) : '-'}%), the move carried out once`);
      T.histOn(true);
      // The drop. The order given during the cut: close: in the same instant (no connection at all); silent: 2 s into the
      // silence (the page still thinks it is connected); srvclose: at once.
      const tCut = now(); r.m.cutAt = tCut;
      let cutOrderAt = null;
      T.push('trial-cut', { n, mode: sc.mode, side: sd });
      const pollReads = [];
      const poll = async () => {   // tools/sim/server.js's watcher, unchanged but timed
        const S0 = R.G;
        for (const t0 = Date.now(); Date.now() - t0 < 2500;) {
          const at = now(), h = !!S0.hold;
          const w = await K.evaluate(() => Net.waiting);
          pollReads.push({ at, hold: h, kWaitingAt: now(), kWaiting: w });
          await K.waitForTimeout(20);
        }
      };
      let pollP = null;
      if (sc.mode === 'close') {
        const [dropAt, orderAt, q] = await D.evaluate(([id, x, y, ty, prod]) => { const t0 = +(performance.timeOrigin + performance.now()).toFixed(2); Net.test.drop(); const at = +(performance.timeOrigin + performance.now()).toFixed(2); commandMove([G.byId.get(id)], x, y);
          if (prod) startProduction(G.teams[G.me], ty); return [t0, at, (G.teams[G.me].queues.infantry || []).filter((e) => e.type === ty).length]; }, [mover.id, cx, cy, inf, CUTPROD]);
        r.m.cutProdLocal = CUTPROD ? q : null;
        cutOrderAt = orderAt; r.m.dropAt = dropAt;
        if (POLL) pollP = poll();
      } else if (sc.mode === 'srvclose') {
        const seat = T.seat(sd); seat.ws.close(1001, 'test: server end closed');
        if (POLL) pollP = poll();
        [cutOrderAt, r.m.cutProdLocal] = await D.evaluate(([id, x, y, ty, prod]) => { const at = +(performance.timeOrigin + performance.now()).toFixed(2); commandMove([G.byId.get(id)], x, y);
          if (prod) startProduction(G.teams[G.me], ty); return [at, prod ? (G.teams[G.me].queues.infantry || []).filter((e) => e.type === ty).length : null]; }, [mover.id, cx, cy, inf, CUTPROD]);
      } else {
        T.silence(sd);
        await sleep(2000);
        [cutOrderAt, r.m.cutProdLocal] = await D.evaluate(([id, x, y, ty, prod]) => { const at = +(performance.timeOrigin + performance.now()).toFixed(2); commandMove([G.byId.get(id)], x, y);
          if (prod) startProduction(G.teams[G.me], ty); return [at, prod ? (G.teams[G.me].queues.infantry || []).filter((e) => e.type === ty).length : null]; }, [mover.id, cx, cy, inf, CUTPROD]);
      }
      r.m.cutOrderAt = cutOrderAt;
      const tRef = sc.mode === 'close' ? r.m.dropAt : tCut;   // (close: the page's own instant of the drop)
      r.m.cutAt = tRef;
      // Back by itself: wait for it (nothing here touches the connection).
      // (the server's trace says when the seat is back: a reattach, or a takeover when the page rejoined before the server saw it go)
      for (let k = 0; k < 600 && !T.ev.some((e) => (e.ev === 'reattach' || e.ev === 'takeover') && e.side === sd && e.at >= tCut); k++) await sleep(50);
      const backOk = await D.waitForFunction(() => !Net.waiting && Net.lobby && Net.lobby.connected, null, { timeout: 30000 }).then(() => true, () => false);
      if (pollP) await pollP;
      for (let k = 0; k < 100 && (R.G.hold || R.held); k++) await sleep(50);
      await sleep(1200);
      check(backOk, 'the dropped page is back by itself, not waiting, connected');
      // The soldier finishes; the move arrives.
      for (let k = 0; k < 300 && (R.G.teams[sd].queues.infantry || []).length; k++) await sleep(100);
      const mu = () => R.G.byId.get(mover.id);
      for (let k = 0; k < 150 && mu() && Math.hypot(mu().x - ord.x, mu().y - ord.y) > 40 && mu().order && mu().order.type === 'move'; k++) await sleep(100);
      await sleep(1500);
      // The arrival is read HERE, before the follow-on order below sends the unit on (Phase 2.13). Until 2.13 the check further down
      // read the live unit after that order and 2.5 s of it, so a follow-on spot that needed a detour (the rock north of one start on
      // Bridge) left the unit still on its new move order about 50 px from the first spot: the 3 of 120 failures of the Phase 2.12
      // final run (trials 71, 87, 104) and 4 of 120 in development, all "order now move; 47-55 px". Reproduced without a browser and
      // without any disconnect (p213 arrival REPORT.md); the criterion itself is unchanged.
      const arrival = mu() ? { x: mu().x, y: mu().y, d: Math.hypot(mu().x - ord.x, mu().y - ord.y), order: mu().order ? mu().order.type : '-', t: R.G.t } : null;
      const kNow = await NT.pageState(K), dNow = await NT.pageState(D);
      const hist = T.hist.slice(); T.histOn(false);
      const n1 = nInf(), nD = dNow.units.filter((u) => u[1] === inf).length;
      const post = T.state();
      // A new order after the return.
      const c1 = T.cmds.length, t0s = R.G.t, t0d = dNow.t, t0k = kNow.t;
      await D.evaluate(([id, x, y]) => commandMove([G.byId.get(id)], x, y), [mover.id, nx, ny]);
      await sleep(2500);
      const t1d = (await NT.pageState(D)).t, t1k = (await NT.pageState(K)).t;
      // (where the follow-on order has taken the unit 2.5 s later, measured from the first spot: information only)
      if (mu()) r.m.followOn = { d: Math.round(Math.hypot(mu().x - ord.x, mu().y - ord.y)), order: mu().order ? mu().order.type : '-' };
      const pD = await NT.pageDrain(D), pK = await NT.pageDrain(K);
      const sEv = T.since(i0);
      for (const e of pD) e.page = sc.drop;
      for (const e of pK) e.page = sc.drop === 'A' ? 'B' : 'A';
      const all = sEv.concat(pD, pK).sort((a, c) => a.at - c.at);
      ser.push(...all);

      // ---- The trace, read. ----
      const after = (e) => e.at >= tCut;
      const fs1 = (ev, f) => sEv.find((e) => e.ev === ev && after(e) && (!f || f(e)));
      const loss = fs1('loss', (e) => e.side === sd) || null, take = fs1('takeover', (e) => e.side === sd) || null;
      const reat = loss ? sEv.find((e) => e.ev === 'reattach' && e.side === sd && e.at >= loss.at) : null;
      const heldOn = loss ? sEv.find((e) => e.ev === 'held-on' && e.at >= loss.at - 0.01) : null;
      const heldOff = heldOn ? sEv.find((e) => e.ev === 'held-off' && e.at > heldOn.at) : null;
      const hStart = loss ? sEv.find((e) => e.ev === 'hold-start' && e.at >= loss.at) : null;
      const hEnd = hStart ? sEv.find((e) => e.ev === 'hold-end' && e.at > hStart.at) : null;
      const hTicks = sEv.filter((e) => e.ev === 'hold-tick' && after(e));
      const updHeld = sEv.filter((e) => e.ev === 'update-held' && after(e));
      const back = reat || take;
      const rsSent = back ? sEv.find((e) => e.ev === 'resync-sent' && e.side === sd && e.at >= back.at) : null;
      const rsApplied = pD.find((e) => e.ev === 'resync-applied' && e.at >= tCut);
      const attempts = pD.filter((e) => e.ev === 'ws-new' && e.at >= tCut);
      const accepted = pD.find((e) => e.ev === 'recv' && e.k === 'room' && e.at >= tCut);
      const kHoldOn = pK.find((e) => e.ev === 'hold' && e.v && after(e)), kHoldOff = kHoldOn ? pK.find((e) => e.ev === 'hold' && !e.v && e.at > kHoldOn.at) : null;
      const dHoldOn = pD.find((e) => e.ev === 'hold' && e.v && after(e)), dHoldOff = dHoldOn ? pD.find((e) => e.ev === 'hold' && !e.v && e.at > dHoldOn.at) : null;
      const cmdsT = T.cmds.slice(c0);
      const extra = CUTPROD && sc.mode === 'srvclose' ? cmdsT.filter((c) => c.f === 'startProduction' && c.side === sd).length - 1 : 0;   // (a second soldier that reached the server before its close)
      const sentCut = pD.filter((e) => e.ev === 'send-c' && e.f === 'commandMove' && e.a.includes(`,${cx},${cy}`));
      const recvCut = sEv.filter((e) => e.ev === 'cmd-recv' && e.f === 'commandMove' && e.a.includes(`,${cx},${cy}`));
      Object.assign(r.m, {
        lossCause: loss ? loss.cause : take ? 'takeover' : null, lossMs: loss ? +(loss.at - tRef).toFixed(1) : take ? +(take.at - tRef).toFixed(1) : null,
        heardAgo: loss ? loss.heardAgo : null,
        heldMs: heldOn && heldOff ? +(heldOff.at - heldOn.at).toFixed(1) : null, heldBy: heldOn ? heldOn.by : null,
        holdTicks: hTicks.length, gHoldMs: hStart && hEnd ? +(hEnd.at - hStart.at).toFixed(1) : null,
        gapMs: loss && reat ? +(reat.at - loss.at).toFixed(1) : null, tLoss: loss ? loss.t : null, tBack: back ? back.t : null,
        attempts: attempts.length, acceptMs: accepted ? +(accepted.at - tRef).toFixed(1) : null,
        rsSentMs: rsSent ? +(rsSent.at - tRef).toFixed(1) : null, rsAppliedMs: rsApplied ? +(rsApplied.at - tRef).toFixed(1) : null,
        kWaitMs: kHoldOn && kHoldOff ? +(kHoldOff.at - kHoldOn.at).toFixed(1) : null, kWaitFromLossMs: kHoldOn && loss ? +(kHoldOn.at - loss.at).toFixed(1) : null,
        updatesHeld: updHeld.length, cutSent: sentCut.length, cutRecv: recvCut.length, cutRecvAccepted: recvCut.filter((e) => e.accepted).length,
      });
      // The loss and the hold.
      if (sc.mode === 'silent' && !loss && take) {
        r.notes.push('rejoined before the server found the silence: no loss seen, no hold (the server never knew)');
        check(true, `silent: the page found the silence first and rejoined (${r.m.lossMs} ms after the cut): the server took the new connection over, no hold`);
      } else {
        check(!!loss && loss.cause === (sc.mode === 'silent' ? 'silent' : 'close'), `the server saw the loss: ${loss ? loss.cause + ', ' + r.m.lossMs + ' ms after the cut (last heard ' + loss.heardAgo + ' ms before)' : 'NEVER'}`);
        check(!!heldOn && !!heldOff && heldOn.by === 'drop', `the server held the battle: R.held on (by ${heldOn && heldOn.by}) at the loss, off ${r.m.heldMs} ms later; G.hold on ${hTicks.length} server tick(s)${hStart ? ' (' + r.m.gHoldMs + ' ms)' : ''}`);
        check(!!reat && loss.t === reat.t && (!hStart || hStart.t === loss.t), `no simulation while the seat was missing: G.t ${loss && loss.t} at the loss, ${reat && reat.t} at the return (${r.m.gapMs} ms later)`);
        check(!!kHoldOn && !!kHoldOff && kHoldOn.at >= loss.at - 50, `the other page waited: its G.hold on ${r.m.kWaitFromLossMs} ms after the loss, off ${r.m.kWaitMs} ms later`);
      }
      check(!updHeld.length, `no simulation step while held or a seat was missing (${updHeld.length})`);
      check(!!dHoldOn && !!dHoldOff && attempts.length >= 1 && !!accepted, `the dropped page waited (its G.hold, connected ${dHoldOn && dHoldOn.connected}) and reconnected by itself: ${attempts.length} attempt(s), accepted ${r.m.acceptMs} ms after the cut`);
      // The resync, time-aligned: the server's state of that side at the step the full snapshot was made, against the copy right
      // after it applied it (the same G.t).
      const key = (L) => L.map((u) => u.join(':')).join(',');
      const qk = (q) => q.map((x) => x[0] + ':' + x[1]).join(',');
      const S0 = rsSent && rsSent.state, P0 = rsApplied && rsApplied.state;
      const same = S0 && P0 && Math.abs(P0.t - rsSent.snapT) < 0.001 && key(S0.units) === key(P0.units) && Math.abs(S0.credits - P0.credits) < 1 && qk(S0.q) === qk(P0.q) && S0.q.every((x, j) => Math.abs(x[2] - P0.q[j][2]) < 0.02);
      check(!!rsSent && !!rsApplied && same, `resync: full snapshot sent ${r.m.rsSentMs} ms after the cut (G.t ${rsSent && rsSent.snapT}), applied ${r.m.rsAppliedMs} ms; the copy at that step equals the server's (${P0 ? P0.units.length : '-'} units: ids, types, health ${S0 && P0 && key(S0.units) === key(P0.units) ? 'identical' : 'DIFFER'}; credits ${P0 && P0.credits} / ${S0 && S0.credits}; queues ${P0 && qk(P0.q)} / ${S0 && qk(S0.q)})`);
      // The other page's copy at its own time.
      const at = (t) => { let best = null; for (const h of hist) if (!best || Math.abs(h.t - t) < Math.abs(best.t - t)) best = h; return best && Math.abs(best.t - t) < 0.02 ? best : null; };
      const hk = at(kNow.t), hd = at(dNow.t);
      check(!!hk && key(hk.s[sk].units) === key(kNow.units) && Math.abs(hk.s[sk].credits - kNow.credits) < 1 && !!hd && key(hd.s[sd].units) === key(dNow.units) && Math.abs(hd.s[sd].credits - dNow.credits) < 1,
        `after: both copies equal the server at their own time (other page ${kNow.units.length} units at ${kNow.t.toFixed(2)} s, dropped page ${dNow.units.length} at ${dNow.t.toFixed(2)} s)`);
      // Nothing lost, nothing twice.
      check([0, 1].every((s) => pre.sides[s].units.every((u) => post.sides[s].units.some((v) => v[0] === u[0]))), `no unit of either side lost (${pre.sides[0].units.length} + ${pre.sides[1].units.length})`);
      check(n1 === n0 + 1 + extra && nD === n1 && !(R.G.teams[sd].queues.infantry || []).length, `the ${inf} queued before the drop built once: ${n0} -> ${n1} on the server, ${nD} on the copy`);
      check(Math.abs(post.sides[sd].wealth - (pre.sides[sd].wealth - cost * (1 + extra))) < 0.01 && Math.abs(post.sides[sk].wealth - pre.sides[sk].wealth) < 0.01,
        `credits: the dropping side paid it once (credits plus spent ${pre.sides[sd].wealth} -> ${post.sides[sd].wealth}, cost ${cost}); the other side unchanged (${pre.sides[sk].wealth} -> ${post.sides[sk].wealth})`);
      const moves = cmdsT.filter((c) => is(c, mx, my)), prods = cmdsT.filter((c) => c.f === 'startProduction' && c.side === sd);
      if (arrival) r.m.arrival = { d: Math.round(arrival.d), order: arrival.order, simAfterMove: +(arrival.t - r.m.tMove).toFixed(2) };
      check(moves.length === 1 && prods.length === 1 + extra && !!arrival && (arrival.d < 40 || (arrival.order !== 'move' && arrival.d < 100)), `commands before the drop carried out exactly once: the move ${moves.length}, the production order ${prods.length}; the unit went there and stopped (at the arrival check, before the follow-on order: order ${arrival ? arrival.order : '-'}; ${arrival ? Math.round(arrival.d) : '-'} px from it, ${r.m.arrival ? r.m.arrival.simAfterMove : '-'} s of simulation after the move; ${Math.round(Math.hypot(ord.x - mx, ord.y - my))} px from the point ordered)${r.m.followOn ? ` [info: 2.5 s after the follow-on order, ${r.m.followOn.d} px from it, order ${r.m.followOn.order}]` : ''}`);
      const cutExec = cmdsT.filter((c) => is(c, cx, cy)).length;
      if (sc.mode === 'srvclose') check(cutExec <= 1 && cutExec === r.m.cutRecvAccepted && sentCut.length <= 1, `the order given as the server closed: sent ${sentCut.length}, received ${recvCut.length}, carried out ${cutExec} (at most once, never sent again)`);
      else if (sc.mode === 'close') check(cutExec === 0 && sentCut.length === 0, `the order given while disconnected: not sent (net.js send drops it), never carried out (${cutExec}), not sent after the return`);
      else check(cutExec === 0 && sentCut.length === 1 && recvCut.length === 0, `the order given 2 s into the silence: sent once on the dead connection (${sentCut.length}), lost (received ${recvCut.length}, carried out ${cutExec}), not sent again after the return`);
      r.m.cutExec = cutExec;
      if (CUTPROD) {
        const cutProds = cmdsT.filter((c) => c.f === 'startProduction' && c.side === sd).length - 1;
        r.m.cutProdExec = cutProds;
        if (sc.mode === 'srvclose') check(cutProds <= 1, `a second soldier ordered as the server closed: shown at once on the copy (${r.m.cutProdLocal} queued there), carried out on the server ${cutProds} time(s) (at most once)`);
        else check(cutProds === 0 && r.m.cutProdLocal >= 1, `a second soldier ordered during the cut: shown at once on the copy (${r.m.cutProdLocal} queued there, net.js order: production is applied to the copy too), never carried out on the server (${cutProds}); the resync took it off the copy, nothing paid (checked above: one soldier built, its cost paid once)`);
      }
      const again = T.cmds.slice(c1).filter((c) => is(c, nx, ny)).length;
      check(R.G.t > t0s + 1.5 && t1d > t0d + 1.5 && t1k > t0k + 1.5 && again === 1, `the battle goes on: a new order carried out ${again} time(s); time runs on the server and both pages`);
      // The original server.js watcher, against the trace.
      if (pollReads.length) {
        const seen = pollReads.some((p) => p.hold), seenK = pollReads.some((p) => p.kWaiting);
        const inHold = hStart ? pollReads.filter((p) => p.at >= hStart.at && (!hEnd || p.at < hEnd.at)).length : 0;
        const gaps = pollReads.slice(1).map((p, j) => p.at - pollReads[j].at);
        Object.assign(r.m, { pollReads: pollReads.length, pollSawHold: seen, pollSawWait: seenK, pollReadsInHold: inHold, pollGapMs: gaps.length ? [Math.round(Math.min(...gaps)), Math.round(gaps.reduce((a, c) => a + c, 0) / gaps.length), Math.round(Math.max(...gaps))] : null,
          firstReadAfterLossMs: loss ? (() => { const p = pollReads.find((x) => x.at >= loss.at); return p ? +(p.at - loss.at).toFixed(1) : null; })() : null });
        r.poll = pollReads;
      }
      const err = D.errs.slice(e0[0]).concat(K.errs.slice(e0[1]));
      check(!err.length && !(R.battle && R.battle.errors.length), `no page or server errors${err.length ? ": " + err.slice(0, 2).join(" | ") : ""}${R.battle && R.battle.errors.length ? " server: " + JSON.stringify(R.battle.errors).slice(0, 200) : ""}`);
    } catch (e) {
      check(false, 'trial stopped: ' + (e && e.message ? e.message.split('\n')[0] : e));
      try { T.histOn(false); ser.push(...T.since(0).slice(-200)); } catch (_) {}
    }
    r.ok = !r.bad.length;
    if (OUT) {
      const f = path.join(OUT, `trial-${String(n).padStart(3, '0')}-${sc.mode}-${sc.drop}.jsonl`);
      fs.writeFileSync(f, [JSON.stringify({ trial: n, mode: sc.mode, drop: sc.drop, side: sd, battle: S.bi, ok: r.ok, bad: r.bad, notes: r.notes, m: r.m, poll: r.poll || null })].concat(ser.map((e) => JSON.stringify(e))).join('\n') + '\n');
      r.file = f;
    }
    const m = r.m;
    console.log(`TRIAL ${n} ${r.ok ? 'PASS' : 'FAIL'} mode=${sc.mode} drop=${sc.drop} loss=${m.lossCause}@${m.lossMs}ms held=${m.heldMs}ms holdTicks=${m.holdTicks} gap=${m.gapMs}ms attempts=${m.attempts} accepted=${m.acceptMs}ms resync=${m.rsAppliedMs}ms kWait=${m.kWaitMs}ms cut(sent ${m.cutSent}, exec ${m.cutExec})${m.pollReads ? ` poll(reads ${m.pollReads}, sawHold ${m.pollSawHold}, sawWait ${m.pollSawWait}, readsInGHold ${m.pollReadsInHold}, gaps ${m.pollGapMs})` : ''}${r.bad.length ? ' bad: ' + r.bad.join(' / ') : ''}`);
    results.push(r);
  }

  let S = null, bi = 0, inBattle = 0, fails = 0;
  for (let n = FROM; n <= plan.length; n++) {
    if (!S || inBattle >= PER) {
      if (S) await endBattle(S);
      bi++; inBattle = 0;
      console.log(`--- battle ${bi}`);
      try { S = await battle(bi); fails = 0; } catch (e) { console.log('battle setup failed: ' + String(e && e.message).split('\n').slice(0, 3).join(' | ')); S = null; n--; if (++fails >= SETUP_TRIES) { console.log(SETUP_TRIES + ' battle setups failed in a row: stopping'); break; } await sleep(30000 * fails); continue; }   // (a loaded machine: wait, try again)
    }
    inBattle++;
    console.log(`--- trial ${n} of ${plan.length}: ${plan[n - 1].mode}, page ${plan[n - 1].drop} drops`);
    await trial(S, n, plan[n - 1]);
    if (results[results.length - 1].bad.some((x) => /trial stopped|settled/.test(x))) inBattle = PER;   // (a fresh battle after a stopped trial)
  }
  if (S) await endBattle(S);
  await b.close();

  // The table.
  const f1 = (v) => (v == null ? '-' : v);
  console.log('\n| # | way | dropped | loss seen (after the cut) | server held (R.held on to off) | G.hold ticks | seat missing (loss to return) | attempts | accepted | resync applied | other page waited | order during the cut sent / carried out | original poll: reads, saw G.hold, saw waiting, reads inside a G.hold tick | result |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of results) { const m = r.m; console.log(`| ${r.n} | ${r.mode} | ${r.drop} | ${f1(m.lossCause)} ${f1(m.lossMs)} ms | ${f1(m.heldMs)} ms | ${f1(m.holdTicks)} | ${f1(m.gapMs)} ms | ${f1(m.attempts)} | ${f1(m.acceptMs)} ms | ${f1(m.rsAppliedMs)} ms | ${f1(m.kWaitMs)} ms | ${f1(m.cutSent)} / ${f1(m.cutExec)} | ${m.pollReads ? `${m.pollReads}, ${m.pollSawHold}, ${m.pollSawWait}, ${m.pollReadsInHold}` : '-'} | ${r.ok ? 'PASS' : 'FAIL: ' + r.bad.join('; ')} |`); }
  // Per scenario.
  console.log('\n| scenario | trials | passed | held (ms, min-max) | trials with no G.hold tick | trials with 1 tick | the original poll saw G.hold | saw the other page waiting |');
  console.log('|---|---|---|---|---|---|---|---|');
  const sum = {};
  for (const r of results) {
    const k = r.mode + ' ' + r.drop, s = sum[k] || (sum[k] = { n: 0, pass: 0, held: [], zero: 0, one: 0, polled: 0, saw: 0, sawW: 0, take: 0 });
    s.n++; if (r.ok) s.pass++; if (r.m.heldMs != null) s.held.push(r.m.heldMs);
    if (r.m.lossCause === 'takeover') s.take++;
    else if (r.m.holdTicks === 0) s.zero++; else if (r.m.holdTicks === 1) s.one++;
    if (r.m.pollReads) { s.polled++; if (r.m.pollSawHold) s.saw++; if (r.m.pollSawWait) s.sawW++; }
  }
  for (const k in sum) { const s = sum[k]; console.log(`| ${k} | ${s.n} | ${s.pass} | ${s.held.length ? Math.min(...s.held).toFixed(0) + '-' + Math.max(...s.held).toFixed(0) : '-'} | ${s.zero} | ${s.one} | ${s.polled ? s.saw + ' of ' + s.polled : '-'} | ${s.polled ? s.sawW + ' of ' + s.polled : '-'} |${s.take ? ' (' + s.take + ' rejoined before the server noticed)' : ''}`); }
  if (OUT) fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify({ results: results.map((r) => ({ n: r.n, mode: r.mode, drop: r.drop, battle: r.battle, ok: r.ok, bad: r.bad, notes: r.notes, m: r.m, file: r.file })), scenarios: sum }, null, 1));
  const pass = results.filter((r) => r.ok).length;
  console.log(`${pass} passed, ${results.length - pass} failed (of ${plan.length - FROM + 1} planned${FROM > 1 ? ', trials ' + FROM + '-' + plan.length + ' of the plan' : ''})`);
  const ok = pass === plan.length - FROM + 1 && results.length === plan.length - FROM + 1;
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.log('ERROR', e && e.stack); console.log('FAIL'); process.exit(1); });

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
