// The fastest immediate reconnection there is, without a browser (Phase 2.12): two plain WebSocket clients in this process play the
// phones' part of the protocol (create, join, go, loaded, a ping every second, as net.js does) against the in-process game
// server, and one drops its connection and rejoins at once, exactly the way net.js does it (lost(): close the socket, then
// rejoinServer: a new socket, 'join' with the same gid as soon as it opens; no waiting for the old close). With no browser and
// no proxy in the way the new connection is back in a few milliseconds, usually before the server's next tick (33 ms).
// Read from the authoritative event trace (tools/sim/net-trace.js), each trial: the loss, the hold (R.held on and off, 'away'
// and 'resume' to the other client), G.hold on how many ticks (none, when the seat is back before the next tick), no
// simulation step while the seat was missing (G.t the same at the loss and the return), the rejoin accepted ('room') and the
// full snapshot (resync); and what a 20 ms poll of G.hold in this process (the reading tools/sim/server.js relied on, without
// its page calls in between) saw.
// --modes stall: the client stops pinging (a stalled page), the server drops it by silence, and the client then sends an order on its
// old socket before rejoining: where that order goes (received? during the hold? carried out?) is recorded.
// node tools/sim/server-rejoin-raw.js <repo> [--trials N] [--modes close,srvclose,stall] [--out dir]   (TEST_PORT, default 18611)
'use strict';
const fs = require('fs'), path = require('path');
const NT = require('./net-trace.js');
(async () => {
  const argv = process.argv.slice(2), root = path.resolve(argv[0]);
  const arg = (k, d) => { const i = argv.indexOf(k); return i > 0 ? argv[i + 1] : d; };
  const TRIALS = +arg('--trials', 30), MODES = arg('--modes', 'close,srvclose').split(','), OUT = arg('--out', null);
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const PORT = process.env.TEST_PORT || '18611';
  process.env.PORT = PORT; process.env.WAIT_LIMIT = '120';
  if (process.env.START_GRACE === undefined) process.env.START_GRACE = '0';
  const { rooms, server } = require(root + '/server/server.js');
  const WS = require(root + '/server/node_modules/ws');
  const VERSION = /v: '([^']+)'/.exec(fs.readFileSync(root + '/src/version.js', 'utf8'))[1];
  const URL = 'ws://127.0.0.1:' + PORT;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const now = NT.now;
  await new Promise((r) => (server.listening ? r() : server.once('listening', r)));

  // A phone, as net.js speaks to the server.
  function phone(tag, gid) {
    const P = { tag, gid, log: [], ws: null, code: null, wsN: 0 };
    P.connect = (first) => {
      const ws = new WS(URL), id = ++P.wsN;
      P.ws = ws;
      P.log.push({ at: now(), ev: 'ws-new', id });
      ws.on('open', () => { P.log.push({ at: now(), ev: 'ws-open', id }); ws.send(JSON.stringify(Object.assign({ name: tag, v: VERSION, gid: P.gid, pids: [] }, first))); });
      ws.on('message', (d) => {
        const s = d.toString();
        if (s.startsWith('{"k":"s"')) { if (s.includes('"full":true')) P.log.push({ at: now(), ev: 'resync-recv', id }); return; }
        let m; try { m = JSON.parse(s); } catch (_) { return; }
        if (m.k === 'pong' || m.k === 'boot' || m.k === 'lobby') return;
        P.log.push({ at: now(), ev: 'recv', k: m.k, id });
        if (m.k === 'room') P.code = m.code;
        if (m.k === 'start') ws.send(JSON.stringify({ k: 'loaded' }));
      });
      ws.on('close', () => P.log.push({ at: now(), ev: 'ws-close', id }));
      ws.on('error', () => {});
      return ws;
    };
    P.send = (o) => { if (P.ws && P.ws.readyState === 1) P.ws.send(JSON.stringify(o)); };
    P.ping = setInterval(() => { if (!P.stalled) P.send({ k: 'ping', t: Date.now() }); }, 1000);
    return P;
  }
  const A = phone('A', 'gid-a-' + Date.now()), B = phone('B', 'gid-b-' + Date.now());
  A.connect({ k: 'create', faction: 'allies', map: undefined });
  for (let k = 0; k < 200 && !A.code; k++) await sleep(20);
  B.connect({ k: 'join', code: A.code });
  for (let k = 0; k < 200 && !(rooms.get(A.code) && rooms.get(A.code).seats.length === 2); k++) await sleep(20);
  const R = rooms.get(A.code);
  A.send({ k: 'go' });
  for (let k = 0; k < 600 && !(R.phase === 'battle' && !R.boot); k++) await sleep(50);
  if (R.phase !== 'battle' || R.boot) { console.log('the battle did not start'); console.log('FAIL'); process.exit(1); }
  await sleep(1500);
  const T = NT.traceRoom(R);
  const sideOf = { A: R.seats.find((s) => s.gid === A.gid).side, B: R.seats.find((s) => s.gid === B.gid).side };
  const results = [];
  let n = 0;
  for (let i = 0; i < TRIALS; i++) for (const mode of MODES) for (const tag of ['A', 'B']) {
    n++;
    const D = tag === 'A' ? A : B, K = tag === 'A' ? B : A, sd = sideOf[tag];
    const i0 = T.ev.length, dl = D.log.length, kl = K.log.length;
    const reads = [];
    // (a 20 ms poll of G.hold in this process, from the drop on)
    const poll = setInterval(() => reads.push({ at: now(), hold: !!R.G.hold }), 20);
    const tCut = now();
    let late = null;
    if (mode === 'close') { const old = D.ws; old.close(); D.connect({ k: 'join', code: A.code }); }   // net.js lost() then rejoinServer()
    else if (mode === 'stall') {
      // A page that stops answering (its main thread stalled: no pings) without its connection failing. The server finds it
      // silent after SILENT and drops it (closing the socket). The page then wakes, and before it has seen the close it sends an
      // order on its old socket (as a page whose queued work runs before the close event would); then it sees the close and
      // rejoins at once.
      D.stalled = true;
      const u = R.G.entities.find((e) => e.alive && e.team === sd && e.kind === 'unit');
      for (const t0 = Date.now(); Date.now() - t0 < 15000 && !T.ev.slice(i0).some((e) => e.ev === 'loss' && e.side === sd);) await sleep(2);
      const old = D.ws, lx = Math.round(u.x) + 17 + n, ly = Math.round(u.y) + 13;
      late = { at: now(), rs: old.readyState, a: `,${lx},${ly}` };
      try { old.send(JSON.stringify({ k: 'c', f: 'commandMove', a: [[{ $e: u.id }], lx, ly] })); } catch (e) { late.err = e.message; }
      // and the other client, still connected, gives an order at the same moment: it reaches the server while the battle is held
      const uk = R.G.entities.find((e) => e.alive && e.team !== sd && e.kind === 'unit'), kx = Math.round(uk.x) + 19 + n, ky = Math.round(uk.y) + 11;
      late.k = `,${kx},${ky}`;
      K.send({ k: 'c', f: 'commandMove', a: [[{ $e: uk.id }], kx, ky] });
      D.stalled = false;
      if (old.readyState === 3) D.connect({ k: 'join', code: A.code }); else old.once('close', () => D.connect({ k: 'join', code: A.code }));
    }
    else { const seat = T.seat(sd); seat.ws.close(1001, 'test: server end closed'); D.ws.once('close', () => D.connect({ k: 'join', code: A.code })); }   // (the page's onclose: lost(), rejoin)
    for (let k = 0; k < 1200 && !T.ev.slice(i0).some((e) => e.ev === 'held-off'); k++) await sleep(10);
    for (let k = 0; k < 100 && !D.log.slice(dl).some((e) => e.ev === 'resync-recv'); k++) await sleep(10);
    await sleep(300);
    clearInterval(poll);
    const ev = T.ev.slice(i0), dL = D.log.slice(dl), kL = K.log.slice(kl);
    const f = (L, name, g) => L.find((e) => e.ev === name && (!g || g(e)));
    const loss = f(ev, 'loss', (e) => e.side === sd), on = f(ev, 'held-on'), off = on && f(ev, 'held-off', (e) => e.at > on.at);
    const back = f(ev, 'reattach', (e) => e.side === sd), take = f(ev, 'takeover', (e) => e.side === sd);
    const ticks = ev.filter((e) => e.ev === 'hold-tick'), upd = ev.filter((e) => e.ev === 'update-held');
    const away = f(kL, 'recv', (e) => e.k === 'away'), resume = away && f(kL, 'recv', (e) => e.k === 'resume' && e.at >= away.at);
    const room = f(dL, 'recv', (e) => e.k === 'room'), rs = f(dL, 'resync-recv');
    const sawHold = reads.some((r) => r.hold);
    const r = { n, mode, drop: tag, side: sd,
      lossMs: loss ? +(loss.at - tCut).toFixed(2) : null, takeover: !!take, heldMs: on && off ? +(off.at - on.at).toFixed(2) : null, heldBy: on && on.by,
      holdTicks: ticks.length, gapMs: loss && back ? +(back.at - loss.at).toFixed(2) : null, tLoss: loss && loss.t, tBack: back && back.t,
      updatesHeld: upd.length, kAway: !!away, kResumeMs: away && resume ? +(resume.at - away.at).toFixed(2) : null, accepted: !!room, resync: !!rs,
      pollReads: reads.length, pollSawHold: sawHold };
    if (late) { const rc = ev.filter((e) => e.ev === 'cmd-recv' && e.a.includes(late.a)), ex = ev.filter((e) => e.ev === 'cmd-exec' && e.a.includes(late.a)); const rk = ev.filter((e) => e.ev === 'cmd-recv' && e.a.includes(late.k)), xk = ev.filter((e) => e.ev === 'cmd-exec' && e.a.includes(late.k)); r.lateOther = { received: rk.length, receivedDuringHold: rk.filter((e) => e.hold).length, executed: xk.length }; r.late = { sentMsAfterLoss: +(late.at - loss.at).toFixed(2), readyState: late.rs, err: late.err || null, received: rc.length, receivedDuringHold: rc.filter((e) => e.hold).length, executed: ex.length }; }
    const ok = !!loss && loss.cause === (mode === 'stall' ? 'silent' : 'close') && !!on && on.by === 'drop' && !!off && !!back && back.at <= off.at && loss.t === back.t && !upd.length && !!away && !!resume && !!room && !!rs && (!ticks.length || ticks.every((e) => e.t === loss.t));
    r.ok = ok;
    results.push(r);
    console.log(`TRIAL ${n} ${ok ? 'PASS' : 'FAIL'} ${mode} drop=${tag} loss=${r.lossMs}ms seat missing ${r.gapMs}ms R.held ${r.heldMs}ms (by ${r.heldBy}) G.hold ticks ${r.holdTicks} sim steps while missing ${r.updatesHeld} G.t ${r.tLoss}->${r.tBack} other: away+resume ${r.kAway ? r.kResumeMs + 'ms apart' : 'NO'} rejoin accepted ${r.accepted} resync ${r.resync}${r.late ? ' | order on the old socket ' + JSON.stringify(r.late) + ', the other client\'s order at the same moment ' + JSON.stringify(r.lateOther) : ''} | 20 ms poll: ${r.pollReads} reads, saw G.hold ${r.pollSawHold}${take ? ' TAKEOVER' : ''}`);
    if (OUT) fs.writeFileSync(path.join(OUT, `raw-${String(n).padStart(3, '0')}-${mode}-${tag}.jsonl`), [JSON.stringify(r)].concat(ev.concat(dL.map((e) => Object.assign({ src: 'client', who: tag }, e)), kL.map((e) => Object.assign({ src: 'client', who: tag === 'A' ? 'B' : 'A' }, e))).sort((a, c) => a.at - c.at).map((e) => JSON.stringify(e))).join('\n') + '\n');
    await sleep(400);
  }
  clearInterval(A.ping); clearInterval(B.ping);
  try { A.ws.close(); B.ws.close(); } catch (_) {}
  console.log('\n| way | dropped | trials | passed | seat missing (ms, median, max) | R.held (ms, median, max) | trials with 0 G.hold ticks | 1 tick | 2+ | sim steps while missing | a 20 ms poll saw G.hold |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|');
  const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
  for (const mode of MODES) for (const tag of ['A', 'B']) {
    const L = results.filter((r) => r.mode === mode && r.drop === tag), g = L.map((r) => r.gapMs).filter((x) => x != null), h = L.map((r) => r.heldMs).filter((x) => x != null);
    console.log(`| ${mode} | ${tag} | ${L.length} | ${L.filter((r) => r.ok).length} | ${med(g)}, ${g.length ? Math.max(...g) : '-'} | ${med(h)}, ${h.length ? Math.max(...h) : '-'} | ${L.filter((r) => r.holdTicks === 0).length} | ${L.filter((r) => r.holdTicks === 1).length} | ${L.filter((r) => r.holdTicks > 1).length} | ${L.reduce((a, r) => a + r.updatesHeld, 0)} | ${L.filter((r) => r.pollSawHold).length} of ${L.length} |`);
  }
  if (OUT) fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(results, null, 1));
  const pass = results.filter((r) => r.ok).length;
  console.log(`${pass} passed, ${results.length - pass} failed`);
  console.log(pass === results.length ? 'PASS' : 'FAIL');
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.log('ERROR', e && e.stack); console.log('FAIL'); process.exit(1); });
