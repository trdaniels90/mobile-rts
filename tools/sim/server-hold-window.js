// The interval between R.held and G.hold (Phase 2.13): what happens to an order that reaches the game server between a fast socket close (server.js drop: seat.ws = null,
// R.held = true, 'away' sent) and the server's next tick (the only writer of G.hold). Plain WebSocket clients against the in-process
// server, with net-trace. The order is put into the window deterministically: a 'close' listener on the dropping seat's server-side
// socket, added after server.js's own (which calls drop()), runs in the same emit, before any tick, and emits the order on the
// server-side socket of the seat that sends it, through server.js's own 'message' handler (onMessage). (The rejoin case waits for
// the new socket with a setImmediate loop: whether a tick falls first depends on how fast it connects, and both outcomes are checked.)
// Cases (each --trials times):
//   other     the connected player's order in the window; the dropped player rejoins later (after the hold has ticks)
//   rejoin    the dropped player rejoins inside the window (its 'join' put in the window the same way) and its first order on the
//             new socket is put in the window right after it
//   before    the dropped player's order sent on its socket immediately before the close (the same TCP stream, ahead of the close)
//   stale     a takeover: the player rejoins on a new socket while the server still has the old one, then an order arrives on the
//             old socket (data that was still in flight): where it goes
// Recorded per case: hold flags at receipt, carried out how many times, simulation steps while a seat was missing, G.t at the
// loss and the return, the order's effect on the server state. Ends PASS when every order is carried out at most once, accepted only
// when G.hold was off, and no simulation step ran while a seat was missing.
// node tools/sim/server-hold-window.js <repo> [--trials 5] [--cases other,rejoin,before,stale] [--out dir]   (TEST_PORT, default 18631)
'use strict';
const fs = require('fs'), path = require('path');
(async () => {
  const argv = process.argv.slice(2), root = path.resolve(argv[0]);
  const arg = (k, d) => { const i = argv.indexOf(k); return i > 0 ? argv[i + 1] : d; };
  const TRIALS = +arg('--trials', 5), CASES = arg('--cases', 'other,rejoin,before,stale').split(','), OUT = arg('--out', null);
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const NT = require('./net-trace.js');
  const PORT = process.env.TEST_PORT || '18631';
  process.env.PORT = PORT; process.env.WAIT_LIMIT = '120';
  if (process.env.START_GRACE === undefined) process.env.START_GRACE = '0';
  const { rooms, server } = require(root + '/server/server.js');
  const WS = require(root + '/server/node_modules/ws');
  const VERSION = /v: '([^']+)'/.exec(fs.readFileSync(root + '/src/version.js', 'utf8'))[1];
  const URL = 'ws://127.0.0.1:' + PORT;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const now = NT.now;
  await new Promise((r) => (server.listening ? r() : server.once('listening', r)));
  function phone(tag, gid) {
    const P = { tag, gid, ws: null, code: null, log: [] };
    P.connect = (first) => {
      const ws = new WS(URL);
      P.ws = ws;
      ws.on('open', () => ws.send(JSON.stringify(Object.assign({ name: tag, v: VERSION, gid: P.gid, pids: [] }, first))));
      ws.on('message', (d) => { const s = d.toString(); if (s.startsWith('{"k":"s"')) { if (s.includes('"full":true')) P.log.push({ at: now(), ev: 'resync' }); return; }
        let m; try { m = JSON.parse(s); } catch (_) { return; } if (m.k === 'room') P.code = m.code; if (m.k === 'start') ws.send(JSON.stringify({ k: 'loaded' })); if (/^(room|away|resume)$/.test(m.k)) P.log.push({ at: now(), ev: m.k }); });
      ws.on('error', () => {});
      return ws;
    };
    P.send = (o) => { if (P.ws && P.ws.readyState === 1) P.ws.send(JSON.stringify(o)); };
    P.ping = setInterval(() => P.send({ k: 'ping', t: Date.now() }), 1000);
    return P;
  }
  const A = phone('A', 'gid-wa-' + Date.now()), B = phone('B', 'gid-wb-' + Date.now());
  A.connect({ k: 'create', faction: 'allies', map: 'bridge' });
  for (let k = 0; k < 300 && !A.code; k++) await sleep(20);
  B.connect({ k: 'join', code: A.code });
  for (let k = 0; k < 300 && !(rooms.get(A.code) && rooms.get(A.code).seats.length === 2); k++) await sleep(20);
  const R = rooms.get(A.code);
  A.send({ k: 'go' });
  for (let k = 0; k < 600 && !(R.phase === 'battle' && !R.boot); k++) await sleep(50);
  if (R.phase !== 'battle' || R.boot) { console.log('the battle did not start'); console.log('FAIL'); process.exit(1); }
  await sleep(1500);
  const T = NT.traceRoom(R);
  const sideOf = { A: R.seats.find((s) => s.gid === A.gid).side, B: R.seats.find((s) => s.gid === B.gid).side };
  const results = [];
  // Waits (setImmediate: the check phase) for f(); returns when it holds, in the same event-loop turn as the event that made it so.
  const when = (f, ms = 5000) => new Promise((res) => { const t0 = Date.now(); const lp = () => { if (f()) return res(true); if (Date.now() - t0 > ms) return res(false); setImmediate(lp); }; lp(); });
  // An order emitted on the server-side socket of a seat, as if it had just arrived: server.js's 'message' listener runs it.
  const inject = (ws, o) => ws.emit('message', Buffer.from(JSON.stringify(o)), false);
  let n = 0;
  for (let i = 0; i < TRIALS; i++) for (const cs of CASES) for (const tag of ['A', 'B']) {
    n++;
    for (let k = 0; k < 300 && !(!R.G.hold && !R.held && R.seats.every((s) => s.ws && !s.away)); k++) await sleep(20);
    await sleep(200);
    const D = tag === 'A' ? A : B, K = tag === 'A' ? B : A, sd = sideOf[tag], sk = sideOf[tag === 'A' ? 'B' : 'A'];
    const i0 = T.ev.length, c0 = T.cmds.length;
    const uk = R.G.entities.find((e) => e.alive && e.team === sk && e.kind === 'unit' && !e.def.harvester && e.type !== 'mcv' && e.def.speed);
    const ud = R.G.entities.find((e) => e.alive && e.team === sd && e.kind === 'unit' && !e.def.harvester && e.type !== 'mcv' && e.def.speed);
    const ko = { k: 'c', f: 'commandMove', a: [[{ $e: uk.id }], Math.round(uk.x) + 31 + n, Math.round(uk.y) + 17] };
    const dO = { k: 'c', f: 'commandMove', a: [[{ $e: ud.id }], Math.round(ud.x) + 29 + n, Math.round(ud.y) - 13] };
    const tag2 = (o) => `,${o.a[1]},${o.a[2]}`;
    const r = { n, case: cs, drop: tag, side: sd };
    const kSeat = T.seat(sk), dSeat = T.seat(sd);
    const credits0 = R.G.teams[sd].credits;
    if (cs === 'other') {
      // (a 'close' listener added now runs right after server.js's own, which calls drop(): the same emit, so no tick in between)
      const kws = kSeat.ws, oldD = D.ws, sws = dSeat.ws;
      sws.on('close', () => {
        r.inWindow = { heldNow: R.held, gHoldNow: !!R.G.hold, seatGone: dSeat.ws === null, ticksSinceLoss: T.ev.slice(i0).filter((e) => e.ev === 'hold-tick').length };
        inject(kws, ko);
      });
      oldD.close();
      r.injected = await when(() => !!r.inWindow);
      // the dropped one rejoins later: after the hold has ticked
      await sleep(250);
      D.connect({ k: 'join', code: A.code });
    } else if (cs === 'rejoin') {
      const oldD = D.ws;
      oldD.close();
      await when(() => dSeat.ws === null);
      r.inWindow = { heldNow: R.held, gHoldNow: !!R.G.hold };
      // the new socket: opened now; its join and first order are put in a window (the drop's or, if a tick passed, R.held still on)
      const nw = D.connect({ k: 'join', code: A.code });
      await when(() => !!dSeat.ws, 5000);
      r.atReattach = { heldNow: R.held, gHoldNow: !!R.G.hold, ticks: T.ev.slice(i0).filter((e) => e.ev === 'hold-tick').length };
      inject(dSeat.ws, dO);
    } else if (cs === 'before') {
      const oldD = D.ws;
      oldD.send(JSON.stringify(dO));
      oldD.close();
      await when(() => dSeat.ws === null);
      await sleep(250);
      D.connect({ k: 'join', code: A.code });
    } else if (cs === 'stale') {
      // the server still has the old socket; the player's new socket takes the seat over; then data on the old socket
      const oldS = dSeat.ws, oldC = D.ws;
      D.connect({ k: 'join', code: A.code });
      await when(() => dSeat.ws && dSeat.ws !== oldS, 5000);
      r.afterTakeover = { oldServerState: oldS.readyState, oldClientState: oldC.readyState, heldNow: R.held, gHoldNow: !!R.G.hold };
      inject(oldS, dO);   // (an order still in flight on the old connection)
      r.oldDelivered = true;
    }
    for (let k = 0; k < 300 && !(dSeat.ws && !R.held && !R.G.hold); k++) await sleep(20);
    await sleep(400);
    const ev = T.ev.slice(i0), cm = T.cmds.slice(c0);
    const loss = ev.find((e) => e.ev === 'loss' && e.side === sd), back = ev.find((e) => (e.ev === 'reattach' || e.ev === 'takeover') && e.side === sd);
    const recv = (o) => ev.filter((e) => e.ev === 'cmd-recv' && e.a.includes(tag2(o))), exec = (o) => cm.filter((c) => c.a.includes(tag2(o)));
    r.loss = loss ? { cause: loss.cause, t: loss.t } : null; r.back = back ? { ev: back.ev, t: back.t } : null;
    r.holdTicks = ev.filter((e) => e.ev === 'hold-tick').length; r.updHeld = ev.filter((e) => e.ev === 'update-held').length;
    r.k = { recv: recv(ko).map((e) => ({ hold: e.hold, accepted: e.accepted, t: e.t })), exec: exec(ko).length };
    r.d = { recv: recv(dO).map((e) => ({ hold: e.hold, accepted: e.accepted, t: e.t })), exec: exec(dO).length };
    const ukNow = R.G.byId.get(uk.id), udNow = R.G.byId.get(ud.id);
    r.kOrderOnServer = ukNow && ukNow.order ? [ukNow.order.type, Math.round(ukNow.order.x), Math.round(ukNow.order.y)] : null;
    r.dOrderOnServer = udNow && udNow.order ? [udNow.order.type, Math.round(udNow.order.x), Math.round(udNow.order.y)] : null;
    r.resyncToD = D.log.filter((e) => e.ev === 'resync').length;
    r.credits = [credits0, R.G.teams[sd].credits];
    // expectations
    const want = { other: () => r.k.exec === 1 && r.k.recv.length === 1 && r.k.recv[0].hold === false && r.k.recv[0].accepted && r.updHeld === 0 && !!loss && !!back && loss.t === back.t && r.inWindow.heldNow && !r.inWindow.gHoldNow && r.inWindow.seatGone,
      // (the join itself lands in the window only when the new socket is open before the next tick; otherwise the hold has begun and
      // the order is refused, as every order in a hold is: both are recorded, and either way it is carried out at most once)
      rejoin: () => r.d.recv.length === 1 && r.d.exec === (r.atReattach.gHoldNow ? 0 : 1) && r.d.recv[0].accepted === !r.atReattach.gHoldNow && r.updHeld === 0 && !!loss && !!back && loss.t === back.t,
      before: () => r.d.exec === 1 && r.updHeld === 0 && !!loss && !!back && loss.t === back.t,
      stale: () => r.d.exec <= 1 && r.updHeld === 0 };
    r.ok = want[cs]();
    results.push(r);
    D.log.length = 0;
    console.log(`TRIAL ${n} ${r.ok ? 'PASS' : 'FAIL'} ${cs} drop=${tag} ${JSON.stringify(r)}`);
    if (OUT) fs.appendFileSync(path.join(OUT, 'window.jsonl'), JSON.stringify(Object.assign({}, r, { trace: ev })) + '\n');
  }
  clearInterval(A.ping); clearInterval(B.ping);
  const pass = results.filter((r) => r.ok).length;
  console.log(`${pass} passed, ${results.length - pass} failed`);
  console.log(pass === results.length ? 'PASS' : 'FAIL');
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.log('ERROR', e && e.stack); console.log('FAIL'); process.exit(1); });
