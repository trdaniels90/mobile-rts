const { chromium } = require('playwright');
// The deliberate offender for tools/sim/no-public.js (Phase 2.11; Phase 2.13: CONTROLLED destinations only). Owner, 2026-12-21: "Do not
// test safeguards against actual Red Horizon public services. Use local stand-ins and controlled test destinations." So nothing here is
// ever aimed at a real host. Instead:
//   - the real public hosts are checked STATICALLY: the safeguard's own configuration (S.config, a pure classifier: no request) must
//     block every Red Horizon / Supabase host named in the game's source (src/, index.html, sw.js, server/, desktop/), and every other
//     absolute host there must be a known third party (fonts, GitHub, the SVG namespace). A new public host added to the game later
//     makes this fail until it is classified.
//   - the blocking itself is proved on test-only blocked hosts (no-public.js NO_PUBLIC_TEST_HOSTS / NO_PUBLIC_TEST_SUPA):
//     'localhost', which is a LOCAL stand-in server this test runs (HTTP and WebSocket on 127.0.0.1), so a leak would be seen arriving
//     there; the same server reached as 127.0.0.1 (not blocked) is the control that shows it is up; and 'rt.selftest.invalid'
//     (RFC 6761, resolves nowhere) as the Supabase-like host for the Realtime stand-in.
// Run under the safeguard with the test hosts set (the list line does it) it MUST end with exit code 1 ("FAIL (no-public: ...)")
// although its own checks pass: that failure is the proof that a fatal attempt fails a run. A check that fails: exit 4. Without the
// safeguard, or without the test hosts, it refuses to run (exit 2).
//   node tools/sim/run-suite.js <repo> --out <dir> --list tools/sim/suites/phase213-safety.txt --only no-public-selftest
//   (by hand: NO_PUBLIC_TEST_HOSTS=localhost NO_PUBLIC_TEST_SUPA=rt.selftest.invalid NODE_OPTIONS="--require <repo>/tools/sim/no-public.js"
//    node tools/sim/no-public-selftest.js <repo>)
(async () => {
  const root = require('path').resolve(process.argv[2] || '.');
  const fs = require('fs'), path = require('path'), http = require('http'), net = require('net');
  const S = global.__noPublic;
  if (!S) { console.log('FAIL: run me with NODE_OPTIONS=--require tools/sim/no-public.js'); process.exit(2); }
  const C = S.config;
  const TH = 'localhost', TS = 'rt.selftest.invalid';
  if (!C || C.publicHost(TH) !== 'test-host' || C.publicHost(TS) !== 'test-supabase') { console.log(`FAIL: set NO_PUBLIC_TEST_HOSTS=${TH} NO_PUBLIC_TEST_SUPA=${TS} (the test-only blocked hosts)`); process.exit(2); }
  let bad = 0; const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'BAD  ') + msg); if (!ok) bad++; };
  const fatalOf = (k) => S.fatal.filter((e) => e.kind === k).length;

  // 0 Static: the configuration blocks the real public hosts. Classification only (C.publicHost is a pure function); nothing is contacted.
  const files = [];
  for (const d of ['src', 'server', 'desktop']) { try { for (const f of fs.readdirSync(path.join(root, d))) if (/\.(js|html)$/.test(f)) files.push(path.join(d, f)); } catch (_) {} }
  files.push('index.html', 'sw.js');
  const hosts = new Map();   // host -> files
  for (const f of files) { let t = ''; try { t = fs.readFileSync(path.join(root, f), 'utf8'); } catch (_) { continue; } for (const m of t.matchAll(/\b(?:https?|wss?):\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) { const h = m[1].toLowerCase(); if (!hosts.has(h)) hosts.set(h, new Set()); hosts.get(h).add(f); } }
  const THIRD = ['fonts.googleapis.com', 'fonts.gstatic.com', 'www.w3.org', 'github.com', 'api.github.com'];   // (not Red Horizon's: web fonts, the SVG namespace, GitHub itself)
  const rows = [...hosts].map(([h, fs_]) => ({ h, k: C.publicHost(h), third: THIRD.includes(h), files: [...fs_].join(' ') }));
  for (const r of rows) console.log(`     host in the source: ${r.h} -> ${r.k ? (C.isFatal(r.k) ? 'BLOCKED, fatal (' + r.k + ')' : 'blocked, Supabase-like (' + r.k + ')') : r.third ? 'third party, not blocked' : 'UNCLASSIFIED'} [${r.files}]`);
  check(rows.length >= 3 && rows.every((r) => r.k || r.third), `0 static: every absolute host in the game's source is blocked or a known third party (${rows.length} hosts, ${rows.filter((r) => r.k).length} blocked)`);
  const netjs = fs.readFileSync(path.join(root, 'src/net.js'), 'utf8'), serverUrl = (/return q \|\| '(wss?:\/\/[^']+)'/.exec(netjs) || [])[1];
  const rep = fs.readFileSync(path.join(root, 'src/report.js'), 'utf8'), supaUrl = (/url:\s*'(https:\/\/[^']+)'/.exec(rep) || [])[1];
  const hostOf = (u) => { try { return new URL(u).hostname; } catch (_) { return ''; } };
  check(!!serverUrl && C.publicHost(hostOf(serverUrl)) === 'game-server' && C.isFatal('game-server') && new RegExp(C.patterns.GAME_URL, 'i').test(serverUrl),
    `0 static: the game server the game uses by default (net.js SERVER, ${serverUrl}) is on the fatal list, its URL matched by the browser pattern`);
  check(!!supaUrl && C.publicHost(hostOf(supaUrl)) === 'supabase' && new RegExp(C.patterns.SUPA_URL, 'i').test(supaUrl + 'rest/v1/x') && new RegExp(C.patterns.SUPA_RT, 'i').test(supaUrl.replace(/^https/, 'wss') + 'realtime/v1/websocket'),
    `0 static: the Supabase project (report.js, ${supaUrl}) is Supabase-like: HTTP matched (aborted), Realtime matched (local stand-in)`);
  check(['playredhorizon.com', 'www.playredhorizon.com', 'trdaniels90.github.io'].every((h) => C.isFatal(C.publicHost(h))) && C.publicHost('red-horizon-rts.fly.dev.example') === null && C.publicHost('127.0.0.1') === null,
    '0 static: the community site and the test build are fatal; look-alike names and 127.0.0.1 are not misclassified');

  // 1 The local stand-in: one HTTP + WebSocket server on 127.0.0.1 (port 0: any free one), counting what arrives by Host header.
  const arrived = []; const WS = require(root + '/server/node_modules/ws');
  const srv = http.createServer((q, r) => { arrived.push('http ' + q.headers.host); r.writeHead(200, { 'Content-Type': 'text/html', 'Access-Control-Allow-Origin': '*' }); r.end('<title>stand-in</title>ok'); });
  const wss = new WS.WebSocketServer({ server: srv }); wss.on('connection', (s, q) => { arrived.push('ws ' + q.headers.host); s.send('hi'); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port, CTRL = `127.0.0.1:${port}`, BLK = `${TH}:${port}`;
  const viaBlocked = () => arrived.filter((a) => a.endsWith(' ' + BLK)).length;
  // 2 Node, the control: the stand-in is up and answers when not named by a blocked host.
  const g = await new Promise((res) => http.get(`http://${CTRL}/`, (r) => { r.resume(); r.on('end', () => res(r.statusCode)); }).on('error', (e) => res(e.code)));
  const w = await new Promise((res) => { const s = new WS(`ws://${CTRL}/`); s.on('message', () => { s.close(); res('open'); }); s.on('error', (e) => res(e.code)); });
  check(g === 200 && w === 'open', `2 control: the local stand-in on ${CTRL} answers Node HTTP (${g}) and WebSocket (${w})`);
  // 3 Node, the same server named by the blocked test host: every way refused before any connection.
  const n0 = arrived.length, f0 = fatalOf('test-host'), tries = {};
  const code = async (fn) => { try { await fn(); return 'NOT REFUSED'; } catch (e) { return e.code || e.message; } };
  tries.fetch = await code(() => fetch(`http://${BLK}/`));
  tries['http.get'] = await code(() => new Promise((res, rej) => { http.get(`http://${BLK}/`, res).on('error', rej); }));
  tries['http.request(options)'] = await code(() => new Promise((res, rej) => { http.request({ hostname: TH, port, path: '/' }, res).on('error', rej).end(); }));
  tries['net.connect'] = await code(() => new Promise((res, rej) => { net.connect(port, TH).on('connect', res).on('error', rej); }));
  tries['tls.connect'] = await code(() => new Promise((res, rej) => { require('tls').connect({ host: TH, port }).on('secureConnect', res).on('error', rej); }));
  tries['ws (server library)'] = await code(() => new Promise((res, rej) => { new WS(`ws://${BLK}/`).on('open', res).on('error', rej); }));
  if (typeof WebSocket === 'function') tries['global WebSocket'] = await code(() => new Promise((res, rej) => { const s = new WebSocket(`ws://${BLK}/`); s.onopen = res; s.onerror = rej; }));
  await new Promise((r) => setTimeout(r, 300));
  check(Object.values(tries).every((v) => v === 'ENOPUBLIC') && arrived.length === n0 && fatalOf('test-host') - f0 === Object.keys(tries).length,
    `3 Node to the blocked test host: every way refused (${JSON.stringify(tries)}); nothing arrived at the stand-in (${arrived.length - n0}); ${fatalOf('test-host') - f0} fatal events`);

  // 4 The browser: the control loads; the blocked host's HTTP, WebSocket and navigation never arrive.
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  await p.goto(`http://${CTRL}/`);
  check((await p.title()) === 'stand-in', `4 control: Chromium loads the stand-in at ${CTRL}`);
  const nb = viaBlocked(), fb = fatalOf('test-host');
  const inPage = await p.evaluate(async (u) => {
    const out = {};
    try { await fetch('http://' + u + '/x'); out.fetch = 'REACHED'; } catch (e) { out.fetch = 'failed'; }
    out.ws = await new Promise((res) => { const s = new WebSocket('ws://' + u + '/'); const t = setTimeout(() => res('TIMEOUT'), 8000); s.onmessage = () => { clearTimeout(t); res('REACHED'); }; s.onerror = () => { clearTimeout(t); res('failed'); }; s.onclose = () => { clearTimeout(t); res('closed'); }; });
    return out;
  }, BLK);
  if (C.cache) {
    // (NO_PUBLIC_CACHE: no request routes, the browser's only way out is the refusing proxy, and Chromium never proxies a loopback name.
    // So plain HTTP to 'localhost' is NOT covered in this mode: a known limit for loopback names only; every real public host is remote and
    // goes to the refusing proxy. Shown with the .invalid test host instead.)
    const q = await ctx.newPage(); const r = await q.goto(`http://${TS}/rest/v1/x`, { timeout: 10000 }).then((x) => 'status ' + (x && x.status())).catch((e) => (String(e.message).match(/net::ERR_[A-Z_]+/) || ['error'])[0]); await q.close();
    check(inPage.ws !== 'REACHED' && r !== 'status 200', `4 (NO_PUBLIC_CACHE) WebSocket to ${BLK} ${inPage.ws}; HTTP to ${TS} through the refusing proxy: ${r} (HTTP to a loopback name: not covered in this mode, see the note)`);
  } else {
    const q = await ctx.newPage(); const nav = await q.goto(`http://${BLK}/`, { timeout: 10000 }).then(() => 'LOADED').catch((e) => (String(e.message).match(/net::ERR_[A-Z_]+/) || ['error'])[0]); await q.close();
    await p.waitForTimeout(500);
    check(inPage.fetch === 'failed' && inPage.ws !== 'REACHED' && nav !== 'LOADED' && viaBlocked() === nb && fatalOf('test-host') - fb >= 3,
      `4 Chromium to the blocked test host: fetch ${inPage.fetch}, WebSocket ${inPage.ws}, navigation ${nav}; nothing arrived at the stand-in (${viaBlocked() - nb}); ${fatalOf('test-host') - fb} fatal events`);
  }

  // 5 The game's own code: a page told to use the game server at the blocked test host (?server=ws://localhost:<port>) opens Play online
  // and hosts. Its connection attempt (net.js viaServer) is blocked in the browser and never arrives. (It then falls back to phone to phone
  // through Supabase Realtime, which the local stand-in in no-public.js answers, as in every online test: nothing leaves this process.)
  const g0 = await ctx.newPage();
  await g0.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const fg = fatalOf('test-host'), ng = viaBlocked();
  await g0.goto('file://' + root + '/index.html?gl=off&server=' + encodeURIComponent(`ws://${BLK}`));
  await g0.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); });
  await g0.click('#onlineBtn');
  await g0.click('[data-on=host]').catch(() => {});
  await g0.waitForTimeout(4000);
  const via = await g0.evaluate(() => Net.lobby && (Net.lobby.via || Net.lobby.failed || 'none'));
  // (NO_PUBLIC_CACHE: the page's plain HTTP GET /rooms to the loopback name does arrive, the mode's known limit shown in check 4; only
  // its WebSocket, which is routed, is counted there.)
  const arr5 = arrived.filter((a) => a.endsWith(' ' + BLK)).slice(ng), counted5 = C.cache ? arr5.filter((a) => a.startsWith('ws ')) : arr5;
  check(fatalOf('test-host') - fg > 0 && counted5.length === 0 && via !== 'server', `5 the game's own server connection to ws://${BLK} was blocked in the browser (${fatalOf('test-host') - fg} attempt(s)), never arrived (${counted5.length}${C.cache ? '; NO_PUBLIC_CACHE, plain HTTP to the loopback name not covered: ' + (arr5.length - counted5.length) + ' arrived' : ''}); hosting went on as: ${via}`);
  await g0.close();

  // 6 The Supabase-like stand-in, on the test host: a join is answered, a broadcast reaches the other socket only; its HTTP is aborted.
  const a0 = S.aborted;
  const rt = await p.evaluate(async (h) => {
    const url = 'wss://' + h + '/realtime/v1/websocket?apikey=x&vsn=1.0.0', topic = 'realtime:pvp-SELFTEST';
    const open = () => new Promise((res) => { const w = new WebSocket(url); w.got = []; w.onmessage = (m) => w.got.push(JSON.parse(m.data)); w.onopen = () => res(w); w.onerror = () => res(null); });
    const a = await open(), c = await open();
    if (!a || !c) return { ok: false };
    for (const w of [a, c]) w.send(JSON.stringify({ topic, event: 'phx_join', payload: {}, ref: '1', join_ref: '1' }));
    await new Promise((r) => setTimeout(r, 300));
    a.send(JSON.stringify({ topic, event: 'broadcast', payload: { type: 'broadcast', event: 'hello', payload: { n: 7 } }, ref: '2', join_ref: '1' }));
    await new Promise((r) => setTimeout(r, 300));
    let http = 'REACHED'; try { await fetch('https://' + h + '/rest/v1/x'); } catch (_) { http = 'failed'; }
    return { ok: true, joinA: a.got.some((d) => d.event === 'phx_reply' && d.payload.status === 'ok'), toC: c.got.filter((d) => d.event === 'broadcast' && d.payload.event === 'hello').length, toA: a.got.filter((d) => d.event === 'broadcast').length, http };
  }, TS);
  await p.waitForTimeout(300);
  check(rt.ok && rt.joinA && rt.toC === 1 && rt.toA === 0 && rt.http === 'failed' && S.aborted > a0, `6 the Realtime stand-in on ${TS}: join ok, a broadcast to the other socket only; its HTTP aborted (${JSON.stringify(rt)}; served locally: ${S.local}, aborted: ${S.aborted - a0})`);
  await b.close(); wss.close(); srv.close();
  const real = S.fatal.filter((e) => e.kind !== 'test-host').length;
  check(real === 0, `no attempt on any real public host in this run (${real}); the fatal attempts are all on the test host (${fatalOf('test-host')})`);
  console.log(bad ? `FAIL (${bad})` : 'selftest checks passed; the safeguard must now fail this run (the test-host attempts above)');
  process.exit(bad ? 4 : 0);   // (4: a check failed; 1, set by the safeguard at exit: the expected result)
})().catch((e) => { console.log('ERROR', e && e.stack); process.exit(4); });
