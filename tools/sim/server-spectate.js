// Spectators and replays on the game server (raw WebSocket players, no browser): two players and two spectators in a
// 1 v 1 room, a third spectator refused; the room is still listed for watching once the players are in; spectators get
// the start (spec), whole-map snapshots and the end, and their messages cannot command; a player asks to keep the
// replay and it is kept once (REPLAY_STORE=mem), with a header, snapshots and the end. Needs `npm install` in server/.
// node tools/sim/server-spectate.js <repo>
const root = process.argv[2];
process.env.PORT = '18474'; process.env.SPEED = '4'; process.env.REPLAY_STORE = 'mem';
const WebSocket = require(root + '/server/node_modules/ws');
const zlib = require('zlib');
const { rooms, server, replayMem } = require(root + '/server/server.js');
const VERSION = require(root + '/server/headless.js').load().get('VERSION');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function player(name) {
  const ws = new WebSocket('ws://127.0.0.1:18474'), p = { ws, name, msgs: [], last: {}, snaps: 0, ents: new Set() };
  ws.on('message', (d) => {
    const m = JSON.parse(d); p.msgs.push(m.k); p.last[m.k] = m;
    if (m.k === 's') { p.snaps++; for (const id in m.e || {}) p.ents.add(+id); }
    if (m.k === 'start') ws.send(JSON.stringify({ k: 'loaded' }));
  });
  p.open = new Promise((r) => ws.on('open', r));
  p.send = (m) => ws.send(JSON.stringify(m));
  return p;
}
(async () => {
  const fails = [];
  const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
  const A = player('A'); await A.open;
  A.send({ k: 'create', name: 'A', v: VERSION, gid: 'ga', faction: 'allies', map: 'bridge' });
  await wait(200);
  const code = A.last.room.code;
  const B = player('B'); await B.open; B.send({ k: 'join', code, name: 'B', v: VERSION, gid: 'gb' });
  await wait(200);
  const listed = await (await fetch('http://127.0.0.1:18474/rooms')).json();
  const row = listed.rooms.find((r) => r.code === code);
  check(row && row.players === 2 && row.max === 2 && row.spec === 0 && row.specMax === 2, `full room still listed to watch: ${JSON.stringify(row)}`);
  const S1 = player('S1'), S2 = player('S2'), S3 = player('S3');
  await Promise.all([S1.open, S2.open, S3.open]);
  S1.send({ k: 'join', code, name: 'S1', v: VERSION, gid: 'gs1', spec: true }); await wait(100);
  S2.send({ k: 'join', code, name: 'S2', v: VERSION, gid: 'gs2', spec: true }); await wait(100);
  S3.send({ k: 'join', code, name: 'S3', v: VERSION, gid: 'gs3', spec: true }); await wait(300);
  check(S3.last.err && S3.last.err.why === 'full', 'a third spectator is refused');
  const L = A.last.lobby, LS = S1.last.lobby;
  check(L && L.specs.join() === 'S1,S2' && L.ready && L.players === 2, `players see the spectators (${L && L.specs}), still ready`);
  check(LS && LS.spec === true && LS.mine === null, 'a spectator is told it is one, with no place');
  S1.send({ k: 'faction', slot: 0, faction: 'soviets' }); S1.send({ k: 'go' }); await wait(200);
  check(A.last.lobby.slots[0].faction === 'allies' && !A.msgs.includes('start'), 'a spectator cannot change sides or start');
  A.send({ k: 'go' });
  await wait(3000);
  check(S1.last.start && S1.last.start.spec === true && !A.last.start.spec, 'spectators get the start as spectators');
  check(S1.msgs.includes('run'), 'spectators are told when the battle runs');
  const R = rooms.get(code);
  check(R && R.phase === 'battle' && R.rec, 'the battle is being recorded');
  await wait(15000);   // (60 s of battle at SPEED 4)
  const enemyOfA = (id) => { const e = R.G.byId.get(id); return e && e.team === 1; };
  check(S1.snaps > 20 && [...S1.ents].some(enemyOfA) && [...S1.ents].some((id) => { const e = R.G.byId.get(id); return e && e.team === 0; }), `spectator sees both sides (${S1.snaps} snapshots, ${S1.ents.size} entities)`);
  // A spectator coming in late: the room is listed (Watch only) once a place is free, and they get the start, the marks,
  // then (after saying loaded) 'run' and a full snapshot of the whole map.
  let open = (await (await fetch('http://127.0.0.1:18474/rooms')).json()).rooms.find((r) => r.code === code);
  check(!open, 'a battle with both spectator places taken is not listed');
  S2.send({ k: 'bye' }); await wait(300);
  open = (await (await fetch('http://127.0.0.1:18474/rooms')).json()).rooms.find((r) => r.code === code);
  check(open && open.battle > 30 && open.players === 2 && open.spec === 1, `a battle under way with a free place is listed to watch: ${JSON.stringify(open)}`);
  const S4 = player('S4'); await S4.open;
  S4.send({ k: 'join', code, name: 'S4', v: VERSION, gid: 'gs4', spec: true }); await wait(1500);
  check(S4.last.start && S4.last.start.spec === true && S4.last.start.map === 'bridge' && S4.last.start.seed === A.last.start.seed, 'the late spectator gets the start');
  check(S4.last.marks && Array.isArray(S4.last.marks.list), `and the marks of battle so far (${S4.last.marks && S4.last.marks.list.length})`);
  check(S4.msgs.includes('run') && S4.msgs.indexOf('run') > S4.msgs.indexOf('start'), 'and runs once loaded');
  check(S4.last.s && S4.snaps > 0 && [...S4.ents].some(enemyOfA) && [...S4.ents].some((id) => { const e = R.G.byId.get(id); return e && e.team === 0; }), `and sees the whole battle (${S4.snaps} snapshots, ${S4.ents.size} entities)`);
  check(S4.msgs.find((k, i) => k === 's' && i > S4.msgs.indexOf('run')) !== undefined, 'snapshots keep coming');
  const S5 = player('S5'); await S5.open; S5.send({ k: 'join', code, name: 'S5', v: VERSION, gid: 'gs5', spec: true }); await wait(300);
  check(S5.last.err && S5.last.err.why === 'full', 'a third spectator in battle is refused');
  check(R.held === false && !A.last.away, 'the players were never held');
  const before = R.G.teams[0].queues ? JSON.stringify(R.G.teams[0].queues) : '';
  S1.send({ k: 'c', f: 'startProduction', a: [{ $t: 0 }, 'rifle'] }); await wait(500);
  check(JSON.stringify(R.G.teams[0].queues) === before, 'a spectator\'s orders are ignored');
  R.run("endBattle(0, 'win')");
  await wait(1000);
  check(S1.last.end && S4.last.end && A.last.end, 'spectators and players get the end');
  B.send({ k: 'savereplay' }); S1.send({ k: 'savereplay' });
  await wait(1500);
  check(B.last.replay && B.last.replay.ok && S1.last.replay && S1.last.replay.ok, 'keeping the replay: both asked, both told it is kept');
  check(replayMem.size === 1, `kept once (${replayMem.size})`);
  const [rec] = replayMem.values();
  if (rec) {
    const lines = rec.parts.map((b) => zlib.gunzipSync(b).toString()).join('').trim().split('\n').map((x) => JSON.parse(x)).filter((x, i) => i === 0 || x.k !== 'rh-replay');
    const head = lines[0], end = lines[lines.length - 1], snaps = lines.filter((x) => x.k === 's');
    check(head.k === 'rh-replay' && head.v === VERSION && head.map === 'bridge' && head.sides.length === 2, `header: ${JSON.stringify(head).slice(0, 140)}`);
    check(snaps.length > 100 && snaps[0].full === true, `${snaps.length} snapshots, the first full (${Math.round(rec.parts.reduce((a, b) => a + b.length, 0) / 1024)} KB)`);
    check(end.k === 'end' && end.over.winner === 0, 'ends with the result');
    check(rec.meta.players.length === 2 && rec.meta.duration_s > 30 && rec.meta.winner === 0, `listing: ${JSON.stringify(rec.meta)}`);
  }
  await wait(300);
  check(R.phase === 'lobby' && R.specs.length === 2, 'back in the lobby, the spectators still there');
  S4.send({ k: 'bye' }); await wait(300);
  check(R.specs.length === 1 && A.last.lobby.specs.join() === 'S1', 'a spectator leaving frees the place');
  for (const p of [A, B, S1, S2, S3, S4, S5]) try { p.ws.close(); } catch (_) {}
  await wait(200);
  console.log(fails.length ? fails.length + ' failed' : 'all passed');
  server.close(); process.exit(fails.length ? 1 : 0);
})();
