// Connection ownership after a reconnect (Phase 2.14 A3): a DEMONSTRATION of the server's current rule, not a change to it.
//   node tools/sim/conn-ownership.js <repo> [--trials 3] [--expect reject|accept|report]   (default report: ends PASS if every
//   step ran and the observation is the same in every trial, whatever it is; reject or accept also require that answer)
// The game server (server/server.js, in this process) with two raw WebSocket clients speaking the game's own messages (create,
// join, go, loaded, c), no browser. Side 1's player reconnects: a NEW socket joins with the same gid and takes the seat (the
// server closes the old one). The old socket stops reading (so it never sees that close, like a phone whose link stalls) and
// still has one order in flight. Each trial, on one of side 1's units:
//   1 control: the new socket's move to X is carried out (the unit's order and destination at X);
//   2 the late frame: the old socket's move to Y, sent after the new socket's move, reaches the server;
//   3 observed: whether the server carried it out (the unit now going to Y: an older order overrode the newer one) or not.
// Also recorded: the seat's socket is the new one; the old socket's state on the server; that the server's close of the old
// socket did not end the seat (no drop, no 'away'); the battle clock running. Nothing is changed in the game or the server.
const path = require('path');
const argv = process.argv.slice(2), root = path.resolve(argv[0]);
const arg = (k, d) => { const i = argv.indexOf(k); return i > 0 ? argv[i + 1] : d; };
const TRIALS = +arg('--trials', 3), EXPECT = arg('--expect', 'report');
const PORT = +(process.env.TEST_PORT || 18731);
process.env.PORT = String(PORT); process.env.WAIT_LIMIT = '60'; process.env.START_GRACE = '0';
const { rooms } = require(root + '/server/server.js');
const WebSocket = require(root + '/server/node_modules/ws');
const VERSION = require('vm').runInNewContext(require('fs').readFileSync(root + '/src/version.js', 'utf8') + ';VERSION');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; return c; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = f(); if (v) return v; await wait(20); } return null; };
function client(tag) {
  const ws = new WebSocket('ws://127.0.0.1:' + PORT + '/'), C = { ws, tag, got: [], closed: false };
  ws.on('message', (d) => { let m; try { m = JSON.parse(d.toString()); } catch (_) { return; } C.got.push(m); if (m.k === 'boot' || m.k === 'start') ws.send(JSON.stringify({ k: 'loaded' })); });
  ws.on('close', () => { C.closed = true; });
  ws.on('error', () => {});
  C.open = new Promise((r) => ws.on('open', r));
  C.send = (m) => ws.send(JSON.stringify(m));
  C.has = (k) => C.got.find((m) => m.k === k);
  return C;
}
const hello = (gid) => ({ name: 'Tester', v: VERSION, gid, pids: [gid + '-p'] });
(async () => {
  const results = [];
  for (let trial = 1; trial <= TRIALS; trial++) {
    console.log(`\n== trial ${trial}`);
    const gA = 'ga' + trial + Date.now().toString(36), gB = 'gb' + trial + Date.now().toString(36);
    const A = client('A'); await A.open; A.send(Object.assign(hello(gA), { k: 'create', faction: 'allies', map: 'bridge' }));
    const room = await until(() => A.has('room')); const R = rooms.get(room.code);
    const B1 = client('B1'); await B1.open; B1.send(Object.assign(hello(gB), { k: 'join', code: room.code, spec: false }));
    await until(() => B1.has('room') && R.seats.length === 2 && R.seats.every((s) => s.ws));
    A.send({ k: 'go' });
    const ran = await until(() => R.phase === 'battle' && !R.boot && R.G && R.G.t > 1, 60000);
    ok(!!ran, `room ${room.code}: the battle runs on the server (G.t ${R.G ? R.G.t.toFixed(1) : '-'} s)`);
    if (!ran) { results.push(null); continue; }
    const seatB = R.seats.find((s) => s.gid === gB), side = seatB.side;
    const u = R.run(`(() => { const u = G.entities.find((e) => e.alive && e.kind === 'unit' && e.team === ${side} && e.def.speed > 0 && !e.def.naval); return u ? { id: u.id, x: u.x, y: u.y } : null; })()`);
    ok(!!u, `side ${side} (B) has a unit to move (${JSON.stringify(u)})`);
    const X = { x: Math.round(u.x + 96), y: Math.round(u.y) }, Y = { x: Math.round(u.x - 96), y: Math.round(u.y + 48) };
    const dest = () => R.run(`(() => { const u = G.byId.get(${u.id}); const o = u && u.order; return { type: o && o.type, x: o && Math.round(o.x), y: o && Math.round(o.y), t: +G.t.toFixed(2) }; })()`);
    const near = (d, p) => d && Math.abs(d.x - p.x) <= 24 && Math.abs(d.y - p.y) <= 24;
    // the old socket stops reading: it will never see the server's close (a stalled link), but can still send
    B1.ws._socket.pause();
    const oldWs = seatB.ws;
    const B2 = client('B2'); await B2.open; B2.send(Object.assign(hello(gB), { k: 'join', code: room.code, spec: false }));
    const took = await until(() => seatB.ws !== oldWs && B2.has('room'));
    const backOn = await until(() => !R.boot && seatB.peer, 20000);
    ok(!!took && !!backOn, `B reconnects on a new socket: the seat's socket is the new one (${!!took}), old socket readyState on the server ${oldWs.readyState} (2 closing, 3 closed)`);
    // 1 control: the newer order, from the socket that owns the seat
    B2.send({ k: 'c', f: 'commandMove', a: [[{ $e: u.id }], X.x, X.y] });
    const d1 = await until(() => { const d = dest(); return near(d, X) ? d : null; }, 5000);
    ok(!!d1, `control: the new socket's move to (${X.x},${X.y}) is carried out (${JSON.stringify(d1 || dest())})`);
    // 2 the late frame from the old socket, sent after the newer order
    const sent = await new Promise((r) => B1.ws.send(JSON.stringify({ k: 'c', f: 'commandMove', a: [[{ $e: u.id }], Y.x, Y.y] }), (e) => r(!e)));
    await wait(600);
    const d2 = dest(), overrode = near(d2, Y), kept = near(d2, X);
    ok(sent, `the old socket's late move to (${Y.x},${Y.y}) was written to the connection`);
    console.log(`     observed: ${overrode ? 'ACCEPTED: the older order from the superseded socket overrode the newer one' : kept ? 'REJECTED: the newer order stands' : 'neither'} (${JSON.stringify(d2)}); seat still owned by the new socket: ${seatB.ws !== oldWs}; held ${!!R.held}`);
    ok(overrode || kept, 'the outcome is one of the two (accepted or rejected)');
    results.push(overrode ? 'accept' : kept ? 'reject' : 'other');
    for (const c of [A, B1, B2]) try { c.ws.terminate(); } catch (_) {}
    await wait(300);
  }
  const seen = [...new Set(results)];
  console.log(`\nsummary: ${results.join(', ')}`);
  ok(seen.length === 1 && seen[0] !== null && seen[0] !== 'other', `the same observation in every trial (${seen.join('/')})`);
  if (EXPECT !== 'report') ok(seen.length === 1 && seen[0] === EXPECT, `expected ${EXPECT}`);
  console.log(fails ? `FAIL (${fails})` : 'PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
