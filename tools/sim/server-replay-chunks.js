// A long 3 v 3 recorded on the game server in one-minute chunks (10 snapshots a second), then Save replay with the upload
// interrupted, and asked again. Raw WebSocket players start a 3 v 3 on Berlin (ANY_BATTLE), the computer then plays all six
// sides at SPEED; at MINUTES of battle (or when it ends) it is ended. Supabase is a stand-in on a local port
// (SUPABASE_URL): storage takes replays/c/<id>/<k>.rhr once (a second time: 409 Duplicate), replay_add_chunked lists a
// replay only if every chunk is there. The first save is broken: chunk 5 is stored but the answer is lost (the connection
// cut), chunks from 12 on are refused (500). It must fail and list nothing. The second (two players asking at once) must
// send only the missing chunks and list the replay once; a third changes nothing. Every chunk is then checked (a header
// with its number, a whole first snapshot, the end in the last) and written to <out dir> for the browser tests.
// Needs `npm install` in server/.   node tools/sim/server-replay-chunks.js <repo> <out dir> [minutes] [speed]
const [root, out, MIN = '35', SPD = '1'] = process.argv.slice(2);
process.env.PORT = '18477'; process.env.SPEED = SPD; process.env.ANY_BATTLE = '1'; process.env.START_GRACE = '0';
process.env.SUPABASE_URL = 'http://127.0.0.1:18478/';
const http = require('http'), zlib = require('zlib'), fs = require('fs'), path = require('path');
// --- the Supabase stand-in
const store = new Map(), listed = new Map(), log = { posts: [], lists: 0 };
let plan = { lose: new Set(), refuseFrom: Infinity };
const mock = http.createServer((req, res) => {
  const bufs = [];
  req.on('data', (c) => bufs.push(c));
  req.on('end', () => {
    const body = Buffer.concat(bufs), u = req.url;
    let m = u.match(/^\/storage\/v1\/object\/replays\/c\/([0-9a-f-]{36})\/(\d+)\.rhr$/);
    if (m && req.method === 'POST') {
      const k = +m[2], key = m[1] + '/' + k;
      log.posts.push(k);
      if (k >= plan.refuseFrom) { res.writeHead(500); res.end('{"error":"internal"}'); return; }
      if (store.has(key)) { res.writeHead(409); res.end('{"statusCode":"409","error":"Duplicate","message":"The resource already exists"}'); return; }
      store.set(key, body);
      if (plan.lose.has(k)) { plan.lose.delete(k); req.socket.destroy(); return; }   // (stored, but the answer never comes back)
      res.writeHead(200); res.end('{"Key":"replays/c/' + key + '"}'); return;
    }
    if (u === '/rest/v1/rpc/replay_add_chunked' && req.method === 'POST') {
      log.lists++;
      const p = JSON.parse(body.toString()).p;
      for (let k = 0; k < p.chunks; k++) if (!store.has(p.id + '/' + k)) { res.writeHead(400); res.end('{"message":"missing chunk"}'); return; }
      if (!listed.has(p.id)) listed.set(p.id, Object.assign({ created_at: new Date().toISOString() }, p));
      res.writeHead(200); res.end(JSON.stringify(p.id)); return;
    }
    res.writeHead(404); res.end('{}');
  });
});
mock.listen(18478);
// --- the game server and its players
const WebSocket = require(root + '/server/node_modules/ws');
const { rooms } = require(root + '/server/server.js');
const VERSION = require(root + '/server/headless.js').load().get('VERSION');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function player(name) {
  const ws = new WebSocket('ws://127.0.0.1:18477'), p = { ws, name, last: {}, replay: [] };
  ws.on('message', (d) => {
    const t = d.toString();
    if (t.startsWith('{"k":"s"')) return;   // (snapshots: not read)
    const m = JSON.parse(t); p.last[m.k] = m;
    if (m.k === 'pong') return;
    if (m.k === 'start') ws.send(JSON.stringify({ k: 'loaded' }));
    if (m.k === 'replay') p.replay.push(m.ok);
  });
  p.open = new Promise((r) => ws.on('open', r));
  const beat = setInterval(() => { if (ws.readyState === 1) ws.send(JSON.stringify({ k: 'ping', t: Date.now() })); }, 1000);   // (a phone's heartbeat: a silent one is dropped)
  ws.on('close', () => clearInterval(beat));
  p.send = (m) => ws.send(JSON.stringify(m));
  return p;
}
(async () => {
  const fails = [], res = {};
  const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
  const ps = [player('P0')]; await ps[0].open;
  ps[0].send({ k: 'create', name: 'P0', v: VERSION, gid: 'g0', faction: 'allies', map: 'berlin' }); await wait(200);
  const code = ps[0].last.room.code;
  ps[0].send({ k: 'setup', mode: '3v3' }); await wait(300);
  for (let i = 1; i < 6; i++) { const p = player('P' + i); ps.push(p); await p.open; p.send({ k: 'join', code, name: 'P' + i, v: VERSION, gid: 'g' + i }); }
  await wait(300);
  ps[0].send({ k: 'go' });
  await wait(3000);
  const R = rooms.get(code);
  check(R && R.phase === 'battle' && R.rec, 'a 3 v 3 is under way and recorded');
  for (const t of R.G.teams) { t.isAI = true; t.auto = true; }
  const a0 = Date.now();
  let lastMin = -1;
  while (!R.G.over && R.G.t < +MIN * 60) {
    await wait(2000);
    const m = Math.floor(R.G.t / 60);
    if (m !== lastMin && m % 5 === 0) { lastMin = m; console.log(`  ${m} min of battle, ${Math.round((Date.now() - a0) / 1000)} s, chunk ${R.rec && R.rec.k}, ${R.G.entities.filter((e) => e.alive && e.kind === 'unit').length} units`); }
  }
  res.battleMinutes = +(R.G.t / 60).toFixed(1); res.wallSeconds = Math.round((Date.now() - a0) / 1000);
  if (!R.G.over) {   // (the battle is ended: players quitting hands their sides to the computer, which at test speed can
    // hold this process long enough for the server to drop everyone as silent, and the room would close before Save replay)
    R.run("endBattle(0, 'win')");
    await wait(3000);
  }
  check(R.G.over && R.lastRec, `the battle ended (${R.G.over && R.G.over.how}) and its replay is kept for saving`);
  const K = R.lastRec;
  await K.ready;
  res.chunks = K.parts.length; res.savedMB = +(K.bytes / 1e6).toFixed(2); res.biggestChunkMB = +(Math.max(...K.parts.map((b) => b.length)) / 1e6).toFixed(2);
  // Save 1: interrupted
  plan = { lose: new Set([5]), refuseFrom: 12 };
  ps[0].send({ k: 'savereplay' });
  for (let i = 0; i < 300 && !ps[0].replay.length; i++) await wait(200);
  check(ps[0].replay[0] === false, `the first save fails (answer: ${ps[0].replay[0]})`);
  check(listed.size === 0, `nothing is listed after the failed save (${listed.size} rows)`);
  const stored1 = [...store.keys()].length, posts1 = log.posts.length;
  check(stored1 === 12, `chunks 0-11 are stored, 5 among them though its answer was lost (${stored1} stored)`);
  // Save 2: two players ask at once
  plan = { lose: new Set(), refuseFrom: Infinity };
  ps[1].send({ k: 'savereplay' }); ps[2].send({ k: 'savereplay' });
  for (let i = 0; i < 300 && !(ps[1].replay.length && ps[2].replay.length); i++) await wait(200);
  const posts2 = log.posts.slice(posts1);
  check(ps[1].replay[0] === true && ps[2].replay[0] === true, 'the second save succeeds, for both players who asked');
  check(posts2.every((k) => k >= 12) && posts2.length === res.chunks - 12, `only the missing chunks are sent again (${posts2.length}: ${posts2[0]}..${posts2[posts2.length - 1]})`);
  check(listed.size === 1 && [...listed.values()][0].chunks === res.chunks, `the replay is listed once, with all ${res.chunks} chunks`);
  // Save 3: again
  const posts3 = log.posts.length, lists3 = log.lists;
  ps[3].send({ k: 'savereplay' });
  for (let i = 0; i < 50 && !ps[3].replay.length; i++) await wait(100);
  check(ps[3].replay[0] === true && log.posts.length === posts3 && log.lists === lists3 && listed.size === 1, 'asking again: saved, nothing sent, still one listing');
  res.uploads = { firstTry: posts1, secondTry: posts2.length, listCalls: log.lists };
  // Every chunk: plays on its own
  const row = [...listed.values()][0];
  fs.mkdirSync(out, { recursive: true });
  let bad = 0; const thin = [];
  for (let k = 0; k < row.chunks; k++) {
    const buf = store.get(row.id + '/' + k), text = zlib.gunzipSync(buf).toString();
    const lines = text.trim().split('\n'), head = JSON.parse(lines[0]), first = JSON.parse(lines[1]), last = JSON.parse(lines[lines.length - 1]);
    if (head.k !== 'rh-replay' || head.chunk !== k || first.k !== 's' || !first.full || (k === row.chunks - 1 && last.k !== 'end')) bad++;
    // a whole minute: 10 snapshots a second of battle. Only true at SPEED 1 (the default) with the CPU to spare: the server
    // counts snapshot time in its steps, so at SPEED 2 it makes 15 a second, and a server behind the clock steps seconds at a
    // time and makes fewer
    const n = lines.filter((l) => l.startsWith('{"k":"s"')).length;
    if (k < row.chunks - 1 && n < 550) thin.push(k + ':' + n);
    fs.writeFileSync(path.join(out, k + '.rhr'), buf);
  }
  check(!bad, `every chunk has its header, a whole first snapshot, and the last the end (${bad} bad)`);
  check(!thin.length, `every whole chunk has about 600 snapshots (thin: ${thin.slice(0, 6).join(', ') || 'none'})`);
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(Object.assign({ size_bytes: K.bytes }, row), null, 1));
  console.log(JSON.stringify(res, null, 1));
  console.log(fails.length ? fails.length + ' FAILED' : 'all passed');
  process.exit(fails.length ? 1 : 0);
})();
