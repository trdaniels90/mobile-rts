// Online 1 v 1 ratings from the game server (raw WebSocket players, no browser, no database): with a token set and fetch
// caught, a finished 1 v 1 sends rate_1v1 once with the winner's and loser's ids (supabase/record.sql); a 2 v AI co-op
// battle sends none. Needs `npm install` in server/. node tools/sim/server-rating.js <repo>
const root = process.argv[2];
process.env.PORT = '18478'; process.env.SPEED = '4'; process.env.SERVER_TOKEN = 'test-token'; process.env.REPLAY_STORE = 'mem';
const calls = [];
globalThis.fetch = async (url, o) => { calls.push({ fn: String(url).split('/rpc/')[1], body: o && o.body ? JSON.parse(o.body) : null }); return { ok: true, status: 200, text: async () => '', json: async () => null }; };
const WebSocket = require(root + '/server/node_modules/ws');
const { rooms, server } = require(root + '/server/server.js');
const VERSION = require(root + '/server/headless.js').load().get('VERSION');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
function player() {
  const ws = new WebSocket('ws://127.0.0.1:18478'), p = { ws, last: {} };
  ws.on('message', (d) => { const m = JSON.parse(d); p.last[m.k] = m; if (m.k === 'start') ws.send(JSON.stringify({ k: 'loaded' })); });
  p.open = new Promise((r) => ws.on('open', r)); p.send = (m) => ws.send(JSON.stringify(m));
  return p;
}
async function battle(mode, endWith) {
  const A = player(); await A.open;
  A.send({ k: 'create', name: 'A', v: VERSION, gid: 'ga' + mode, pids: ['acct-a', 'dev-a'], faction: 'allies', map: 'bridge' }); await wait(200);
  const code = A.last.room.code;
  if (mode !== '1v1') { A.send({ k: 'setup', mode, map: 'bridge', diff: 'normal' }); await wait(200); }
  const B = player(); await B.open; B.send({ k: 'join', code, name: 'B', v: VERSION, gid: 'gb' + mode, pids: ['acct-b', 'dev-b'] }); await wait(300);
  A.send({ k: 'go' }); await wait(2500);
  const R = rooms.get(code);
  check(R && R.phase === 'battle', `${mode}: battle started`);
  calls.length = 0;
  R.run(`endBattle(${endWith}, 'win')`); await wait(800);
  const rated = calls.filter((c) => c.fn === 'rate_1v1');
  for (const p of [A, B]) try { p.ws.close(); } catch (_) {}
  await wait(300);
  return { R, rated, A, B };
}
(async () => {
  const one = await battle('1v1', 1);   // alliance 1 (B's side) wins
  check(one.rated.length === 1, `1 v 1: rate_1v1 sent once (${one.rated.length})`);
  const p = one.rated[0] && one.rated[0].body;
  check(p && p.p_token === 'test-token' && p.p.win.join() === 'acct-b,dev-b' && p.p.lose.join() === 'acct-a,dev-a' && /^[0-9a-f-]{36}$/.test(p.p.id), `with the winner, the loser and the battle id: ${JSON.stringify(p && p.p)}`);
  const co = await battle('coop', 0);
  check(co.rated.length === 0, `co-op: no rating (${co.rated.length})`);
  console.log(fails.length ? fails.length + ' failed' : 'all passed');
  server.close(); process.exit(fails.length ? 1 : 0);
})();
