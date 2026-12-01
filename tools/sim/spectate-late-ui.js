const { chromium, devices } = require('playwright');
// A spectator coming into an online battle already under way, in the browser, through the dedicated server (run in this
// process): two raw WebSocket players start a 1 v 1, it runs a while, then a page opens Play online, finds the battle
// in Open games ("in battle"), taps Watch, loads and watches: the whole map, the same entities and time as the server,
// no controls, no page errors; the players never held. node tools/sim/spectate-late-ui.js <repo> [shot.png]
(async () => {
  const [root, shot] = process.argv.slice(2);
  process.env.PORT = '18477'; process.env.SPEED = '4';
  const WebSocket = require(root + '/server/node_modules/ws');
  const { rooms, server } = require(root + '/server/server.js');
  const VERSION = require(root + '/server/headless.js').load().get('VERSION');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const fails = [];
  const check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
  const player = (name) => {
    const ws = new WebSocket('ws://127.0.0.1:18477'), p = { ws, last: {} };
    ws.on('message', (d) => { const m = JSON.parse(d); p.last[m.k] = m; if (m.k === 'start') ws.send(JSON.stringify({ k: 'loaded' })); if (m.k === 'ping') ws.send(JSON.stringify({ k: 'pong', t: m.t })); });
    p.open = new Promise((r) => ws.on('open', r)); p.send = (m) => ws.send(JSON.stringify(m));
    return p;
  };
  const A = player('A'); await A.open;
  A.send({ k: 'create', name: 'A', v: VERSION, gid: 'ga', faction: 'allies', map: 'bridge' }); await wait(200);
  const code = A.last.room.code;
  const B = player('B'); await B.open; B.send({ k: 'join', code, name: 'B', v: VERSION, gid: 'gb' }); await wait(200);
  A.send({ k: 'go' }); await wait(2000);
  const R = rooms.get(code);
  const keep = setInterval(() => { for (const p of [A, B]) p.send({ k: 'hb' }); }, 1000);
  await wait(10000);   // (about 40 s of battle at SPEED 4)
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13 landscape'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts|supabase\.co/, (r) => r.abort());
  await p.goto('file://' + root + '/index.html?server=ws%3A%2F%2Flocalhost%3A18477');
  await p.tap('#onlineBtn');
  await p.waitForSelector(`[data-on=specroom][data-v="${code}"]`, { timeout: 20000 });
  const row = await p.evaluate((c) => document.querySelector(`[data-on=specroom][data-v="${c}"]`).closest('li').textContent.replace(/\s+/g, ' ').trim(), code);
  check(/in battle \d+:\d\d/.test(row) && /2 playing/.test(row), `listed as a battle under way: "${row}"`);
  check(!(await p.$(`[data-on=joinroom][data-v="${code}"]`)), 'with no Join button');
  await p.tap(`[data-on=specroom][data-v="${code}"]`);
  await p.waitForFunction(() => typeof G !== 'undefined' && G && G.spectate && !G.boot && G.remote && G.entities.length > 4, null, { timeout: 60000 });
  await p.waitForTimeout(4000);
  const c = await p.evaluate(() => ({ t: G.t, n: G.entities.filter((e) => e.alive).length, teams: [...new Set(G.entities.map((e) => e.team))].sort(), online: document.getElementById('online').hidden }));
  const sn = R.G.entities.filter((e) => e.alive).length;
  check(Math.abs(c.t - R.G.t) < 5 && R.G.t > 30, `the spectator's clock follows the battle (${c.t.toFixed(1)} s, server ${R.G.t.toFixed(1)} s)`);
  check(Math.abs(c.n - sn) <= 3 && c.teams.includes(0) && c.teams.includes(1), `the whole battle: ${c.n} entities (server ${sn}), sides ${c.teams}`);
  check(c.online, 'the online page has closed');
  check(!R.held && !A.last.away && !B.last.away, 'the players were never held');
  check(R.specs.length === 1 && R.specs[0].peer, 'one spectator, watching');
  if (shot) await p.screenshot({ path: shot });
  check(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  clearInterval(keep);
  await b.close(); for (const x of [A, B]) try { x.ws.close(); } catch (_) {}
  console.log(fails.length ? fails.length + ' failed' : 'all passed');
  server.close(); process.exit(fails.length ? 1 : 0);
})();
