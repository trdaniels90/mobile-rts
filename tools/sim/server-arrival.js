// Movement and arrival across a lost connection on the dedicated server (Phase 2.13): the dedicated movement regression kept beside
// server-reconnect.js. No browser: two plain WebSocket clients in this process speak the phones' protocol (create, join, go, loaded,
// a ping every second, as net.js does) to the in-process game server, and replay server-reconnect.js's trial sequence exactly on the
// server: MCVs deployed, a finished Barracks beside each yard (the same code), then per trial a soldier queued and a move, the mover
// chosen by the same rule and sent to the same spots, the arrival waited for the same way, then the follow-on order. The way the
// dropping seat loses its connection is chosen per battle (--cuts):
//   none    no disconnect at all (the control: case A);
//   close   the client closes its socket and rejoins at once, as net.js lost() + rejoinServer() (case B);
//   silent  the seat's connection goes dead both ways (net-trace T.silence); 2 s in, an order is sent into the dead connection; the
//           server finds the silence after SILENT (6 s) and holds; the client notices a moment later and rejoins (case C);
//   plan    server-reconnect.js's own alternation: close, close, silent, silent.
// Start positions (--seeds): the battle seeds to start from (pinned for the server's draw of the seed), so the starts are known:
// 769540597 puts side 0's yard where the 4th move of a battle ends beside a rock with friendly soldiers standing round it, and its
// follow-on spot behind the rock (the detour that made server-reconnect.js's old read fail); 602094737 a start with the same kind of
// detour by the north edge. 0 or 'random' for the server's own random seed.
// Checked in every trial, from the event trace (tools/sim/net-trace.js) and the server's state:
//   delivery: the move and the soldier carried out exactly once each; the order sent into the dead connection (silent) never carried
//             out; no simulation step while a seat was missing or held (G.t equal at the loss and the return);
//   arrival:  at the arrival check (the test's wait: up to 15 s while more than 40 px away and still on the move order, then 1.5 s),
//             BEFORE the follow-on order: within 40 px of the spot the game assigned, or off the move order and within 100 px
//             (server-reconnect.js's criterion, unchanged; the game's own rule, world.js arriveRadius: 3 px alone, 6 + 11 sqrt(n) px
//             at the edge of n friends standing within 2.5 cells, or wherever it has come no closer for 2 s).
// Recorded too (information): the mover's movement and path state, the friends round the spot, the simulation time the move had, and
// where the follow-on order has taken it 2.5 s later, measured from the first spot (what server-reconnect.js read until 2.13).
// node tools/sim/server-arrival.js <repo> [--cuts none,close,silent] [--seeds 769540597,602094737] [--per 8] [--out dir]
//   (TEST_PORT, default 18621; about 90 s a battle)
'use strict';
const fs = require('fs'), path = require('path');
const NT = require('./net-trace.js');
(async () => {
  const argv = process.argv.slice(2), root = path.resolve(argv[0]);
  const arg = (k, d) => { const i = argv.indexOf(k); return i > 0 ? argv[i + 1] : d; };
  const CUTS = arg('--cuts', 'none,close,silent').split(','), SEEDS = arg('--seeds', '769540597,602094737').split(','), PER = +arg('--per', 8), OUT = arg('--out', null);
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const PORT = process.env.TEST_PORT || '18621';
  process.env.PORT = PORT; process.env.WAIT_LIMIT = '120';
  if (process.env.START_GRACE === undefined) process.env.START_GRACE = '0';
  const { rooms, server } = require(root + '/server/server.js');
  const WS = require(root + '/server/node_modules/ws');
  const VERSION = /v: '([^']+)'/.exec(fs.readFileSync(root + '/src/version.js', 'utf8'))[1];
  const URL = 'ws://127.0.0.1:' + PORT;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const now = NT.now;
  await new Promise((r) => (server.listening ? r() : server.once('listening', r)));
  const results = [];

  function phone(tag, gid) {
    const P = { tag, gid, ws: null, code: null };
    P.connect = (first) => {
      const ws = new WS(URL);
      P.ws = ws;
      ws.on('open', () => ws.send(JSON.stringify(Object.assign({ name: tag, v: VERSION, gid: P.gid, pids: [] }, first))));
      ws.on('message', (d) => {
        const s = d.toString();
        if (s.startsWith('{"k":"s"')) return;
        let m; try { m = JSON.parse(s); } catch (_) { return; }
        if (m.k === 'room') P.code = m.code;
        if (m.k === 'start') ws.send(JSON.stringify({ k: 'loaded' }));
      });
      ws.on('error', () => {});
      return ws;
    };
    P.send = (o) => { if (P.ws && P.ws.readyState === 1) P.ws.send(JSON.stringify(o)); };
    P.ping = setInterval(() => P.send({ k: 'ping', t: Date.now() }), 1000);
    return P;
  }
  const cmd = (P, f, a) => P.send({ k: 'c', f, a });

  async function battle(bi, seed) {
    const A = phone('A', 'gid-arr-a-' + bi + '-' + Date.now()), B = phone('B', 'gid-arr-b-' + bi + '-' + Date.now());
    A.connect({ k: 'create', faction: 'allies', map: 'bridge' });
    for (let k = 0; k < 300 && !A.code; k++) await sleep(20);
    B.connect({ k: 'join', code: A.code });
    for (let k = 0; k < 300 && !(rooms.get(A.code) && rooms.get(A.code).seats.length === 2); k++) await sleep(20);
    const R = rooms.get(A.code);
    if (seed) {   // (the seed: server.js start() draws it first, from Math.random, as it handles 'go'; pinned for that one draw)
      R.seats[0].ws.prependListener('message', (d) => { if (/"k":"go"/.test(d.toString())) { const mr = Math.random; Math.random = () => { Math.random = mr; return seed / 1e9; }; } });
    }
    A.send({ k: 'go' });
    for (let k = 0; k < 600 && !(R.phase === 'battle' && !R.boot); k++) await sleep(50);
    if (R.phase !== 'battle' || R.boot) throw new Error('the battle did not start');
    const side = { A: R.seats.find((s) => s.gid === A.gid).side, B: R.seats.find((s) => s.gid === B.gid).side };
    for (const [P, sd] of [[A, side.A], [B, side.B]]) { const m = R.G.entities.find((e) => e.alive && e.team === sd && e.type === 'mcv'); if (m) cmd(P, 'deployFob', [{ $e: m.id }]); }
    for (let k = 0; k < 600 && ![0, 1].every((sd) => R.G.entities.some((e) => e.alive && e.team === sd && e.type === 'cy')); k++) await sleep(50);
    const T = NT.traceRoom(R);
    const inf = {};
    for (const sd of [side.A, side.B]) {   // (server-reconnect.js's scene, the same code)
      inf[sd] = R.run(`(() => { const t = G.teams[${sd}], y = G.entities.find((e) => e.alive && e.team === ${sd} && e.type === 'cy');
        for (let d = 3; d < 14; d++) for (let k = -d; k <= d; k++) for (const [ax, ay] of [[k, -d], [k, d], [-d, k], [d, k]]) { const cx = y.cx + ax, cy = y.cy + ay;
          if (canPlace(t, 'barracks', cx, cy, 0)) { const bb = addBuilding('barracks', t, cx, cy); bb.buildT = 1; return ['rifle', 'militia', 'engineer'].find((ty) => available(t, ty)); } }
        return null; })()`);
    }
    await sleep(1500);
    return { A, B, R, T, inf, side, bi, seed: R.G.seed };
  }

  const moverState = (R, id, ox, oy) => R.run(`(() => { const u = G.byId.get(${id}); if (!u) return null;
    return { t: +G.t.toFixed(3), x: Math.round(u.x), y: Math.round(u.y), type: u.type, order: u.order && u.order.type, dest: u.dest ? [Math.round(u.dest.x), Math.round(u.dest.y)] : null, needPath: !!u.needPath,
      path: u.path ? u.path.map((p) => [Math.round(p.x), Math.round(p.y)]) : null, pathIdx: u.pathIdx, stuckN: u.stuckN, crowdR: u.crowdR == null ? null : +u.crowdR.toFixed(1),
      d: +Math.hypot(u.x - ${ox}, u.y - ${oy}).toFixed(1),
      friends: G.entities.filter((e) => e !== u && e.alive && e.kind === 'unit' && e.team === u.team && Math.hypot(e.x - ${ox}, e.y - ${oy}) < CELL * 2.5).length,
      blocked: (() => { const c0 = cellOfPos(${ox}, ${oy}); let n = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const cx = cellX(c0) + i, cy = cellY(c0) + j; if (!inMap(cx, cy) || !freeCell(idx(cx, cy))) n++; } return n; })() };
  })()`);

  async function trial(S, n, mode, drop, cut) {
    const { R, T } = S, D = drop === 'A' ? S.A : S.B, sd = S.side[drop], inf = S.inf[sd];
    const r = { n, battle: S.bi, seed: S.seed, cut, mode, drop, side: sd, bad: [] };
    const check = (ok, msg) => { console.log(`  ${ok ? 'ok ' : 'BAD'} [${n}] ${msg}`); if (!ok) r.bad.push(msg.slice(0, 200)); return ok; };
    for (let k = 0; k < 300 && !(!R.G.hold && !R.held && R.seats.every((s) => s.ws && !s.away)); k++) await sleep(100);
    if (R.G.teams[sd].credits < 1500) R.run(`G.teams[${sd}].credits += 2000; 0`);
    const c0 = T.cmds.length, i0 = T.ev.length;
    const mover = R.run(`(() => { const u = G.entities.filter((e) => e.alive && e.team === ${sd} && e.kind === 'unit' && !e.def.harvester && e.type !== 'mcv' && e.type !== '${inf}')[${n} % 2] || G.entities.find((e) => e.alive && e.team === ${sd} && e.kind === 'unit' && !e.def.harvester && e.type !== 'mcv'); return u ? { id: u.id, type: u.type, x: Math.round(u.x), y: Math.round(u.y) } : null; })()`);
    if (!check(!!mover && !!inf, `the scene: side ${sd} (${drop}) has a unit to move (${mover && mover.type + ' ' + mover.id}) and infantry (${inf})`)) return r;
    const spot = (k) => [mover.x + [37, -29, 23, -41, 31][k] + (n % 7), mover.y + [23, 41, -35, -19, 27][k] - (n % 5)];
    const [mx, my] = spot(0), [cx, cy] = spot(1), [nx, ny] = spot(2);
    const is = (c, x, y) => c.f === 'commandMove' && c.a.includes(`,${x},${y}`);
    cmd(D, 'startProduction', [{ $t: sd }, inf]);
    for (let k = 0; k < 200 && !(R.G.teams[sd].queues.infantry || []).some((x) => x.type === inf && x.progress > 0); k++) await sleep(25);
    cmd(D, 'commandMove', [[{ $e: mover.id }], mx, my]);
    for (let k = 0; k < 200 && !T.cmds.slice(c0).some((c) => is(c, mx, my)); k++) await sleep(10);
    const u0 = R.G.byId.get(mover.id);
    const ord = u0 && u0.order && u0.order.type === 'move' ? { x: u0.order.x, y: u0.order.y } : { x: mx, y: my };
    r.mover = mover; r.assigned = [Math.round(ord.x), Math.round(ord.y)]; r.tMove = R.G.t;
    r.atMove = moverState(R, mover.id, ord.x, ord.y);
    const tCut = now();
    if (mode === 'close') { D.ws.close(); D.connect({ k: 'join', code: S.A.code }); }
    else if (mode === 'silent') {
      T.silence(sd);
      await sleep(2000);
      cmd(D, 'commandMove', [[{ $e: mover.id }], cx, cy]);   // (into the dead connection)
      for (let k = 0; k < 400 && !T.ev.slice(i0).some((e) => e.ev === 'loss' && e.side === sd); k++) await sleep(25);
      await sleep(300);   // (the page finds its own silence a little after the server: net.js checks every second)
      try { D.ws.terminate(); } catch (_) {}
      D.connect({ k: 'join', code: S.A.code });
    }
    if (mode !== 'none') {
      for (let k = 0; k < 600 && !T.ev.slice(i0).some((e) => (e.ev === 'reattach' || e.ev === 'takeover') && e.side === sd); k++) await sleep(50);
      for (let k = 0; k < 100 && (R.G.hold || R.held); k++) await sleep(50);
    }
    await sleep(1200);
    for (let k = 0; k < 300 && (R.G.teams[sd].queues.infantry || []).length; k++) await sleep(100);
    const mu = () => R.G.byId.get(mover.id);
    for (let k = 0; k < 150 && mu() && Math.hypot(mu().x - ord.x, mu().y - ord.y) > 40 && mu().order && mu().order.type === 'move'; k++) await sleep(100);
    await sleep(1500);
    r.atCheck = moverState(R, mover.id, ord.x, ord.y);
    r.simAllowed = +(R.G.t - r.tMove).toFixed(2);
    // the follow-on order, as server-reconnect.js gives it; where it has the unit 2.5 s later, from the first spot (information)
    cmd(D, 'commandMove', [[{ $e: mover.id }], nx, ny]);
    await sleep(2500);
    r.followOn = moverState(R, mover.id, ord.x, ord.y);
    const ev = T.ev.slice(i0), cm = T.cmds.slice(c0);
    const loss = ev.find((e) => e.ev === 'loss' && e.side === sd), back = ev.find((e) => (e.ev === 'reattach' || e.ev === 'takeover') && e.side === sd);
    const on = ev.find((e) => e.ev === 'held-on'), off = on && ev.find((e) => e.ev === 'held-off' && e.at > on.at);
    r.hold = { loss: loss ? loss.cause : null, lossMs: loss ? +(loss.at - tCut).toFixed(1) : null, tLoss: loss ? loss.t : null, tBack: back ? back.t : null, heldMs: on && off ? +(off.at - on.at).toFixed(1) : null,
      holdTicks: ev.filter((e) => e.ev === 'hold-tick').length, updHeld: ev.filter((e) => e.ev === 'update-held').length };
    r.exec = { move: cm.filter((c) => is(c, mx, my)).length, prod: cm.filter((c) => c.f === 'startProduction' && c.side === sd).length, cut: cm.filter((c) => is(c, cx, cy)).length, followOn: cm.filter((c) => is(c, nx, ny)).length };
    // delivery
    const lossOk = mode === 'none' ? !loss && !on : !!loss && loss.cause === mode && !!back && loss.t === back.t && !!on && !!off;
    check(r.exec.move === 1 && r.exec.prod === 1 && r.exec.cut === 0 && r.exec.followOn === 1 && !r.hold.updHeld && lossOk,
      `delivery: the move ${r.exec.move}, the soldier ${r.exec.prod}, the follow-on ${r.exec.followOn} carried out (each once); the order into the dead connection ${r.exec.cut}; ` +
      (mode === 'none' ? 'no loss, no hold' : `loss ${r.hold.loss} ${r.hold.lossMs} ms after the cut, held ${r.hold.heldMs} ms (${r.hold.holdTicks} tick(s)), G.t ${r.hold.tLoss} at the loss and ${r.hold.tBack} at the return`) + `; simulation steps while held ${r.hold.updHeld}`);
    // arrival, read before the follow-on order
    const a = r.atCheck, f = r.followOn;
    r.arrived = !!a && (a.d < 40 || (a.order !== 'move' && a.d < 100));
    r.oldRead = !!f && (f.d < 40 || (f.order !== 'move' && f.d < 100));   // (server-reconnect.js's read until 2.13: after the follow-on order)
    check(r.arrived, `arrival: ${mover.type} ${mover.id} from ${mover.x},${mover.y} to ${r.assigned} (${a && a.friends} friend(s) within 2.5 cells, ${a && a.blocked} of 25 cells round it blocked): at the check ${a && a.d} px from it, order ${a && a.order} (crowd radius ${a && a.crowdR}), ${r.simAllowed} s of simulation after the move` +
      ` [info: 2.5 s after the follow-on order ${f && f.d} px from the first spot, order ${f && f.order}${r.oldRead ? '' : ': the pre-2.13 read would have failed here'}]`);
    r.ok = !r.bad.length;
    console.log(`TRIAL ${n} ${r.ok ? 'PASS' : 'FAIL'} cut=${mode} drop=${drop} side=${sd} seed=${S.seed} ${mover.type}#${mover.id} -> ${r.assigned} check ${a && a.d}px ${a && a.order} | follow-on +2.5 s ${f && f.d}px ${f && f.order}${r.oldRead ? '' : ' (old read: FAIL)'}`);
    results.push(r);
    if (OUT) fs.appendFileSync(path.join(OUT, 'arrival.jsonl'), JSON.stringify(r) + '\n');
    return r;
  }

  let n = 0, bi = 0;
  for (const cut of CUTS) for (const sv of SEEDS) {
    bi++;
    const seed = sv === 'random' ? 0 : +sv;
    let S = null;
    for (let tries = 0; tries < 3 && !S; tries++) { try { S = await battle(bi, seed); } catch (e) { console.log('setup failed: ' + e.message); await sleep(5000); } }
    if (!S) { console.log('battle setup failed 3 times'); results.push({ n: 0, ok: false, bad: ['setup'] }); continue; }
    console.log(`--- battle ${bi}: cut ${cut}, seed ${S.seed}, side A ${S.side.A}, side B ${S.side.B}, infantry ${JSON.stringify(S.inf)}`);
    for (let j = 0; j < PER; j++) {
      n++;
      const k = j % 4, drop = k % 2 ? 'B' : 'A';
      await trial(S, n, cut === 'plan' ? (k < 2 ? 'close' : 'silent') : cut, drop, cut);
    }
    try { S.R.run(`for (const e of G.entities) if (e.alive && (PRODUCTION.includes(e.type) || e.def.deploys === 'cy' || e.type === 'cy' || e.type === 'mcv')) damage(e, 1e7, 'HE', null);`); } catch (_) {}
    await sleep(1500);
    clearInterval(S.A.ping); clearInterval(S.B.ping);
    try { S.A.ws.close(); S.B.ws.close(); } catch (_) {}
    await sleep(500);
  }
  console.log('\n| cut | trials | delivery ok | arrived (read before the follow-on) | distance at the check (px, max) | trials with friends at the spot | would have failed the pre-2.13 read |');
  console.log('|---|---|---|---|---|---|---|');
  for (const cut of CUTS) {
    const L = results.filter((r) => r.cut === cut);
    const D = L.filter((r) => r.atCheck);
    console.log(`| ${cut} | ${L.length} | ${L.filter((r) => !r.bad.some((b) => b.startsWith('delivery'))).length} | ${L.filter((r) => r.arrived).length} | ${D.length ? Math.max(...D.map((r) => r.atCheck.d)) : '-'} | ${D.filter((r) => r.atCheck.friends > 0).length} | ${L.filter((r) => r.atCheck && !r.oldRead).length} |`);
  }
  const pass = results.filter((r) => r.ok).length;
  console.log(`${pass} passed, ${results.length - pass} failed`);
  const ok = results.length === CUTS.length * SEEDS.length * PER && pass === results.length;
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.log('ERROR', e && e.stack); console.log('FAIL'); process.exit(1); });
