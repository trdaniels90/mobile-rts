// Connection ownership after a reconnect. Phase 2.14 A3 demonstrated the old rule (a late order from a superseded socket was
// carried out); Phase 2.15 A1 changed the server: a seat belongs to the socket that took it last (server.js `owns`, seat.gen),
// and every frame from any other socket is dropped.
//   node tools/sim/conn-ownership.js <repo> [--trials 3] [--expect reject|accept|report] [--no-scenarios]
//   (default report: ends PASS if every step ran and the observation is the same in every trial, whatever it is; reject or
//   accept also require that answer. The scenarios after the trials expect the Phase 2.15 rule; --no-scenarios skips them,
//   for running the trials alone against an older server.)
// The game server (server/server.js, in this process) with raw WebSocket clients speaking the game's own messages (create,
// join, go, loaded, c, ...), no browser. Side 1's player reconnects: a NEW socket joins with the same gid and takes the seat (the
// server closes the old one). The old socket stops reading (so it never sees that close, like a phone whose link stalls) and
// still has one order in flight. Each trial, on one of side 1's units:
//   1 control: the new socket's move to X is carried out (the unit's order and destination at X);
//   2 the late frame: the old socket's move to Y, sent after the new socket's move, reaches the server;
//   3 observed: whether the server carried it out (the unit now going to Y: an older order overrode the newer one) or not.
// Scenarios (each with a positive control from the socket that owns the seat):
//   S1 repeated reconnects (four sockets in turn; the three older ones are all refused; seat.gen 4)
//   S2 two tabs with the same id, both reading: the newer takes the seat, the server closes the older, its close does not
//      drop or hold the seat
//   S3 a delayed frame that arrives BEFORE the takeover is still carried out (it was not stale yet)
//   S4 ordering: three orders in a row from the owner, the last one stands
//   S5 battle messages from a stale socket: away, back, chat, mark, quit, watch, savequit, bye change nothing
//   S6 background and resume: the owner goes away (held), its link stalls, it comes back on a new socket and says back
//      (resumes); the stale socket's away afterwards holds nothing
//   S7 lobby messages from a stale socket: setup, lobby, faction, saves, load, go, bye change nothing (the leader's and a
//      guest's), and the same from the owner do
const path = require('path');
const argv = process.argv.slice(2), root = path.resolve(argv[0]);
const arg = (k, d) => { const i = argv.indexOf(k); return i > 0 ? argv[i + 1] : d; };
const TRIALS = +arg('--trials', 3), EXPECT = arg('--expect', 'report'), SCEN = !argv.includes('--no-scenarios');
const PORT = +(process.env.TEST_PORT || 18731);
process.env.PORT = String(PORT); process.env.WAIT_LIMIT = '60'; process.env.START_GRACE = '0';
const SRV = require(root + '/server/server.js'), { rooms } = SRV;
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
  if (SCEN) await scenarios();
  console.log(fails ? `FAIL (${fails})` : 'PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

// ---- Phase 2.15 scenarios ----
let n = 0;
async function room2(mode) {
  n++;
  const gA = 'sa' + n + Date.now().toString(36), gB = 'sb' + n + Date.now().toString(36);
  const A = client('A'); await A.open; A.send(Object.assign(hello(gA), { k: 'create', faction: 'allies', map: 'bridge' }));
  const room = await until(() => A.has('room')); const R = rooms.get(room.code);
  const B = client('B'); await B.open; B.send(Object.assign(hello(gB), { k: 'join', code: room.code, spec: false }));
  await until(() => B.has('room') && R.seats.length === 2 && R.seats.every((s) => s.ws));
  return { A, B, R, gA, gB, seatA: R.seats.find((s) => s.gid === gA), seatB: R.seats.find((s) => s.gid === gB) };
}
async function battle(x) {
  x.A.send({ k: 'go' });
  const ran = await until(() => x.R.phase === 'battle' && !x.R.boot && x.R.G && x.R.G.t > 1, 60000);
  ok(!!ran, `room ${x.R.code}: the battle runs`);
  const side = x.seatB.side;
  x.u = x.R.run(`(() => { const u = G.entities.find((e) => e.alive && e.kind === 'unit' && e.team === ${side} && e.def.speed > 0 && !e.def.naval); return u ? { id: u.id, x: u.x, y: u.y } : null; })()`);
  return ran;
}
const destOf = (R, id) => R.run(`(() => { const u = G.byId.get(${id}); const o = u && u.order; return { type: o && o.type, x: o && Math.round(o.x), y: o && Math.round(o.y) }; })()`);
const nearP = (d, p) => d && Math.abs(d.x - p.x) <= 24 && Math.abs(d.y - p.y) <= 24;
const mv = (u, p) => ({ k: 'c', f: 'commandMove', a: [[{ $e: u.id }], p.x, p.y] });
const sendRaw = (C, m) => new Promise((r) => C.ws.send(JSON.stringify(m), (e) => r(!e)));
async function retake(x, gid, tag) {   // a new socket for the same player; the old one stalls (paused) unless told otherwise
  const s = x.R.seats.find((o) => o.gid === gid), before = s.ws;
  const C = client(tag); await C.open; C.send(Object.assign(hello(gid), { k: 'join', code: x.R.code, spec: false }));
  await until(() => s.ws !== before && C.has('room'));
  if (x.R.phase === 'battle') await until(() => !x.R.boot && s.peer, 20000);
  return C;
}
const end = async (...cs) => { for (const c of cs) try { c.ws.terminate(); } catch (_) {} await wait(300); };
async function scenarios() {
  const dropped0 = SRV.staleCount ? SRV.staleCount() : 0;
  // S1 repeated reconnects
  { console.log('\n== S1 repeated reconnects');
    const x = await room2(); if (await battle(x)) {
      const socks = [x.B];
      for (let i = 2; i <= 4; i++) { socks[socks.length - 1].ws._socket.pause(); socks.push(await retake(x, x.gB, 'B' + i)); }
      ok(x.seatB.gen === 4, `the seat's generation counts the takes (${x.seatB.gen})`);
      const P = { x: Math.round(x.u.x + 80), y: Math.round(x.u.y) };
      socks[3].send(mv(x.u, P));
      ok(!!(await until(() => nearP(destOf(x.R, x.u.id), P), 5000)), 'control: the fourth (owning) socket\'s move is carried out');
      for (let i = 0; i < 3; i++) await sendRaw(socks[i], mv(x.u, { x: Math.round(x.u.x - 60 - 30 * i), y: Math.round(x.u.y + 40) }));
      await wait(600);
      ok(nearP(destOf(x.R, x.u.id), P), `the three older sockets' late moves are all refused (${JSON.stringify(destOf(x.R, x.u.id))})`);
      await end(x.A, ...socks);
    } }
  // S2 two tabs, both reading
  { console.log('\n== S2 two tabs with the same id');
    const x = await room2(); if (await battle(x)) {
      const T1 = x.B, T2 = await retake(x, x.gB, 'tab2');
      ok(!!(await until(() => T1.closed, 5000)), 'the server closes the older tab\'s socket (it saw the close)');
      await wait(300);
      ok(x.seatB.ws && x.seatB.ws.readyState === 1 && !x.R.held && !x.seatB.away, `the older tab's close neither drops nor holds the seat (ws open ${x.seatB.ws && x.seatB.ws.readyState === 1}, held ${!!x.R.held})`);
      const P = { x: Math.round(x.u.x + 70), y: Math.round(x.u.y - 30) };
      T2.send(mv(x.u, P));
      ok(!!(await until(() => nearP(destOf(x.R, x.u.id), P), 5000)), 'the newer tab commands');
      await end(x.A, T1, T2);
    } }
  // S3 a frame delayed but arriving before the takeover; S4 ordering
  { console.log('\n== S3 a delayed frame before the takeover, S4 ordering');
    const x = await room2(); if (await battle(x)) {
      const Y = { x: Math.round(x.u.x - 70), y: Math.round(x.u.y + 30) };
      await wait(400); x.B.send(mv(x.u, Y));
      ok(!!(await until(() => nearP(destOf(x.R, x.u.id), Y), 5000)), 'the old socket\'s move that arrives before any reconnect is carried out');
      x.B.ws._socket.pause();
      const B2 = await retake(x, x.gB, 'B2');
      ok(nearP(destOf(x.R, x.u.id), Y), 'the reconnect does not undo it');
      const ps = [1, 2, 3].map((i) => ({ x: Math.round(x.u.x + 40 * i), y: Math.round(x.u.y - 20 * i) }));
      for (const p of ps) B2.send(mv(x.u, p));
      await wait(800);
      ok(nearP(destOf(x.R, x.u.id), ps[2]), `three orders in a row from the owner: the last stands (${JSON.stringify(destOf(x.R, x.u.id))})`);
      await end(x.A, x.B, B2);
    } }
  // S5 battle messages from a stale socket
  { console.log('\n== S5 battle messages from a stale socket');
    const x = await room2(); if (await battle(x)) {
      x.B.ws._socket.pause();
      const B2 = await retake(x, x.gB, 'B2');
      const aGot = () => x.A.got.length;
      let k0 = aGot();
      for (const m of [{ k: 'away' }, { k: 'chat', text: 'stale chat' }, { k: 'mark', x: 100, y: 100 }, { k: 'watch' }]) await sendRaw(x.B, m);
      await wait(800);
      const newA = x.A.got.slice(k0).filter((m) => ['away', 'chat', 'mark'].includes(m.k));
      ok(!x.R.held && !x.seatB.away && !newA.length, `stale away, chat, mark: no hold, not away, nothing relayed (${JSON.stringify(newA)})`);
      x.R.saveId = 'conn-ownership-test';   // (as a saved co-op battle has; savequit needs one)
      await sendRaw(x.B, { k: 'savequit' }); await sendRaw(x.B, { k: 'quit' }); await sendRaw(x.B, { k: 'bye' });
      await wait(800);
      ok(rooms.has(x.R.code) && !x.R.quitting && !x.seatB.left && !x.R.G.teams[x.seatB.side].out && x.seatB.ws, `stale savequit, quit, bye: the room goes on, nobody quit or left (quitting ${!!x.R.quitting}, left ${!!x.seatB.left})`);
      delete x.R.saveId;
      k0 = aGot();
      B2.send({ k: 'chat', text: 'owner chat' });
      ok(!!(await until(() => x.A.got.slice(k0).find((m) => m.k === 'chat' && m.text === 'owner chat'), 3000)), 'control: the owner\'s chat is relayed');
      B2.send({ k: 'away' });
      ok(!!(await until(() => x.R.held && x.seatB.away, 3000)), 'control: the owner\'s away holds the battle');
      B2.send({ k: 'back' });
      ok(!!(await until(() => !x.R.held && !x.seatB.away, 5000)), 'control: the owner\'s back resumes it');
      B2.send({ k: 'quit' });
      ok(!!(await until(() => x.seatB.left || x.R.G.teams[x.seatB.side].out || x.R.G.over, 3000)), 'control: the owner\'s quit is carried out');
      await end(x.A, x.B, B2);
    } }
  // S6 background and resume
  { console.log('\n== S6 background and resume');
    const x = await room2(); if (await battle(x)) {
      x.B.send({ k: 'away' });   // the page is hidden (net.js sends away)
      ok(!!(await until(() => x.R.held, 3000)), 'the page goes to the background: the battle is held');
      x.B.ws._socket.pause();   // its link stalls while hidden
      const B2 = await retake(x, x.gB, 'B2');
      B2.send({ k: 'back' });
      ok(!!(await until(() => !x.R.held && !x.seatB.away, 5000)), 'it comes back on a new socket: the battle resumes');
      await sendRaw(x.B, { k: 'away' });
      await wait(800);
      ok(!x.R.held && !x.seatB.away, 'the stale socket\'s late away holds nothing');
      const P = { x: Math.round(x.u.x + 60), y: Math.round(x.u.y + 60) };
      B2.send(mv(x.u, P));
      ok(!!(await until(() => nearP(destOf(x.R, x.u.id), P), 5000)), 'the resumed socket commands');
      await end(x.A, x.B, B2);
    } }
  // S7 lobby messages from a stale socket
  { console.log('\n== S7 lobby messages from a stale socket');
    const x = await room2();
    const calls = { list: 0, get: 0 }, L0 = SRV.Saves.list, G0 = SRV.Saves.get;
    SRV.Saves.list = (p) => { calls.list++; return Promise.resolve([]); };
    SRV.Saves.get = (id) => { calls.get++; return Promise.resolve(null); };
    x.A.ws._socket.pause(); const A2 = await retake(x, x.gA, 'A2');
    x.B.ws._socket.pause(); const B2 = await retake(x, x.gB, 'B2');
    const before = JSON.stringify({ diff: x.R.diff, map: x.R.map, mode: x.R.mode, slots: x.R.slots.map((s) => s.faction) });
    const other = x.R.diff === 'hard' ? 'easy' : 'hard';
    for (const m of [{ k: 'setup', diff: other }, { k: 'lobby', faction: 'soviets', map: x.R.map }, { k: 'faction', slot: x.seatA.slot, faction: 'rebels' }, { k: 'saves' }, { k: 'load', id: 'nope' }, { k: 'go' }]) await sendRaw(x.A, m);
    await sendRaw(x.B, { k: 'faction', slot: x.seatB.slot, faction: 'rebels' });
    await sendRaw(x.B, { k: 'bye' });
    await wait(800);
    const after = JSON.stringify({ diff: x.R.diff, map: x.R.map, mode: x.R.mode, slots: x.R.slots.map((s) => s.faction) });
    ok(after === before && x.R.phase === 'lobby' && !calls.list && !calls.get && !x.R.loading && x.R.seats.length === 2,
      `stale setup, lobby, faction, saves, load, go, bye: nothing changed (${after}; phase ${x.R.phase}; saves listed ${calls.list}, loaded ${calls.get}; seats ${x.R.seats.length})`);
    A2.send({ k: 'setup', diff: other }); A2.send({ k: 'saves' });
    B2.send({ k: 'faction', slot: x.seatB.slot, faction: 'rebels' });
    ok(!!(await until(() => x.R.diff === other && calls.list === 1 && x.R.slots[x.seatB.slot].faction === 'rebels', 3000)), `control: the owners' setup, saves and faction are carried out (diff ${x.R.diff}, saves listed ${calls.list}, B's faction ${x.R.slots[x.seatB.slot].faction})`);
    SRV.Saves.list = L0; SRV.Saves.get = G0;
    await end(x.A, x.B, A2, B2);
  }
  if (SRV.staleCount) console.log(`server: ${SRV.staleCount() - dropped0} frames from superseded sockets dropped in the scenarios`);
}
