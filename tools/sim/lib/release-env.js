// Local stand-ins for a release rehearsal (tools/sim/release-version.js, tools/sim/rollback-rehearsal.js). Everything here is on
// 127.0.0.1: nothing is published and no public server is contacted.
//   web(port)            a static web host for a game tree that can be swapped while pages are open (as GitHub Pages serving a new
//                        commit at the same address): ETag per file content and max-age=600 like Pages, so the service worker's
//                        revalidation is what brings new files
//   gameServer(root, port, log)   the tree's own server/server.js in a child process (no reporting: SUPABASE_URL points at a closed
//                        local port, REPLAY_STORE=mem); resolves with the version its health check reports
//   isolate(ctx)         a browser context that can reach only 127.0.0.1/localhost: every other request is refused and counted; the
//                        public game server's address and Supabase Realtime never open (Realtime is answered by realtime() below)
//   realtime()           a stand-in for Supabase Realtime's broadcast channels (the Phoenix messages net.js signal() uses), so two
//                        pages can meet phone to phone with a room code without the public project
//   version(root)        VERSION as the tree's src/version.js says
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto'), cp = require('child_process'), vm = require('vm');

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.etc': 'application/octet-stream', '.rhr': 'application/octet-stream' };
const sha = (b, a = 'sha256') => crypto.createHash(a).update(b).digest('hex');
const sha256File = (f) => sha(fs.readFileSync(f));

function version(root) {
  const c = {}; vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(root, 'src/version.js'), 'utf8') + ';this.__v = VERSION', c);
  return c.__v;
}

function web(port, log) {
  const W = { root: null, hits: [], block: null, files: null };   // files: { '/x': absolute path } served instead of root (a single-file build)
  W.server = http.createServer((rq, r) => {
    let u = decodeURIComponent(rq.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
    W.hits.push(u);
    if (W.block && W.block(u)) { r.writeHead(404); r.end(); return; }
    const f = (W.files && W.files[u]) || path.join(W.root, u);
    if (!(W.files && W.files[u]) && !path.resolve(f).startsWith(path.resolve(W.root))) { r.writeHead(403); r.end(); return; }
    fs.readFile(f, (e, d) => {
      if (e) { r.writeHead(404); r.end(); return; }
      const tag = '"' + sha(d, 'sha1') + '"';
      if (rq.headers['if-none-match'] === tag) { r.writeHead(304, { etag: tag, 'cache-control': 'max-age=600' }); r.end(); return; }
      r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', etag: tag, 'cache-control': 'max-age=600' }); r.end(d);
    });
  });
  W.listen = () => new Promise((res) => W.server.listen(port, '127.0.0.1', res));
  W.base = 'http://127.0.0.1:' + port + '/';
  W.close = () => new Promise((res) => W.server.close(res));
  if (log) W.server.on('listening', () => log(`web host ${W.base}`));
  return W;
}

function gameServer(root, port, logFile) {
  return new Promise((resolve, reject) => {
    const out = fs.openSync(logFile, 'a');
    const env = Object.assign({}, process.env, { PORT: String(port), SUPABASE_URL: 'http://127.0.0.1:9/', SERVER_TOKEN: '', REPLAY_STORE: 'mem', WAIT_LIMIT: '60' });
    const p = cp.spawn(process.execPath, [path.join(root, 'server/server.js')], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '', done = false;
    const onData = (d) => { fs.writeSync(out, d); buf += d; if (!done && /listening on/.test(buf)) { done = true; health().then((h) => resolve({ proc: p, port, url: 'ws://127.0.0.1:' + port, health: h, line: (buf.match(/.*listening on.*/) || [''])[0], stop: () => { p.kill(); } })).catch(reject); } };
    p.stdout.on('data', onData); p.stderr.on('data', onData);
    p.on('exit', (c) => { if (!done) reject(new Error('server exited ' + c + ': ' + buf.slice(-400))); });
    setTimeout(() => { if (!done) { p.kill(); reject(new Error('server did not start: ' + buf.slice(-400))); } }, 120000);
    const health = () => new Promise((res, rej) => http.get('http://127.0.0.1:' + port + '/', (r) => { let s = ''; r.on('data', (c) => (s += c)); r.on('end', () => { try { res(JSON.parse(s)); } catch (e) { rej(e); } }); }).on('error', rej));
  });
}

// A broadcast relay speaking the Phoenix channel messages of Supabase Realtime (join, heartbeat, broadcast to the others on the topic).
function realtime() {
  const topics = new Map(), R = { joins: 0, msgs: 0 };
  R.handle = (ws) => {
    const mine = new Set();
    ws.onMessage((m) => {
      let d; try { d = JSON.parse(m); } catch (_) { return; }
      if (d.event === 'phx_join') { R.joins++; if (!topics.has(d.topic)) topics.set(d.topic, new Set()); topics.get(d.topic).add(ws); mine.add(d.topic); ws.send(JSON.stringify({ topic: d.topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: d.ref })); }
      else if (d.event === 'heartbeat') ws.send(JSON.stringify({ topic: 'phoenix', event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: d.ref }));
      else if (d.event === 'broadcast') { R.msgs++; for (const o of topics.get(d.topic) || []) if (o !== ws) try { o.send(JSON.stringify({ topic: d.topic, event: 'broadcast', payload: d.payload, ref: null })); } catch (_) {} }
    });
    ws.onClose(() => { for (const t of mine) { const s = topics.get(t); if (s) s.delete(ws); } });
  };
  return R;
}

// Only 127.0.0.1 and localhost; Realtime answered locally; the public game server refused. Counts what was refused.
async function isolate(ctx, rt) {
  const refused = [];
  await ctx.route((u) => !/^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|file:|data:|blob:)/.test(u.href), (r) => { refused.push(r.request().url().slice(0, 90)); r.abort(); });
  await ctx.routeWebSocket((u) => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname), (ws) => {
    if (rt && /supabase\.co\/realtime\//.test(ws.url())) { rt.handle(ws); return; }
    refused.push('ws ' + ws.url().slice(0, 60)); ws.close(); });
  // WebRTC between two pages of this browser: host candidates only (no public STUN servers).
  await ctx.addInitScript(() => { const P = window.RTCPeerConnection; if (!P) return; window.RTCPeerConnection = function (cfg) { return new P(Object.assign({}, cfg, { iceServers: [] })); }; window.RTCPeerConnection.prototype = P.prototype; });
  return refused;
}
// A page of the game (errors kept, the splash gone), and a skirmish on it (Allies against an easy computer; the base set up).
async function openGame(ctx, url, tag) {
  const p = await ctx.newPage(); p.errs = []; p.tag = tag;
  p.on('pageerror', (e) => p.errs.push(tag + ': ' + String(e).slice(0, 160)));
  await p.goto(url, { timeout: 120000 });
  await p.waitForFunction(() => typeof VERSION === 'string' && window.__ps && __ps.startGame, null, { timeout: 120000 });
  await p.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); });
  return p;
}
const SIDES = [{ faction: 'allies', ally: 0, ai: false }, { faction: 'soviets', ally: 1, ai: true, diff: 'easy' }];
async function skirmish(p) {
  await p.evaluate((s) => { __ps.startGame(11, s); document.getElementById('menu').hidden = true; const sp = document.getElementById('splash'); if (sp) sp.remove(); }, SIDES);
  await p.waitForFunction(() => { const d = document.getElementById('deploying'); return G && G.entities.length && (!d || d.hidden || getComputedStyle(d).display === 'none'); }, null, { timeout: 240000 });
  await p.evaluate(() => { const m = G.entities.find((e) => e.alive && e.team === G.me && e.type === 'mcv'); if (m && typeof deployFob === 'function') deployFob(m); });
  await p.waitForFunction(() => G.entities.some((e) => e.alive && e.team === G.me && e.type === 'cy' && e.buildT >= 1), null, { timeout: 120000 }).catch(() => {});
}
const LAUNCH = { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] };

module.exports = { web, gameServer, realtime, isolate, version, sha256File, sha, LAUNCH, MIME, openGame, skirmish, SIDES };
