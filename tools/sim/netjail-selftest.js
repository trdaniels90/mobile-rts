const { chromium } = require('playwright');
// The second network layer's own test (Phase 2.13, tools/sim/netjail.py): that it refuses outbound connections, shown with CONTROLLED
// destinations only, never a real host: 198.51.100.1 (RFC 5737 TEST-NET-2, reserved for documentation; not TEST-NET-1 or -3, which this sandbox itself uses for its gateway and DNS) and example.invalid /
// selftest.invalid (RFC 6761, never resolve). Run it inside the jail (run-suite.js does that by default):
//   node tools/sim/run-suite.js <repo> --out <dir> --list tools/sim/suites/phase213-safety.txt --only netjail-selftest
// Checks: the loopback still works (a local server reached from Node and from Chromium); Node cannot reach 198.51.100.1 or resolve a
// .invalid name; Chromium's requests to those go to the jail's refusing proxy (each one logged by the jail) and fail; and in ns mode,
// a Chromium told to ignore every proxy (--no-proxy-server) still cannot reach 198.51.100.1: the namespace has no route out.
// In env mode (no namespace) the Node and no-proxy checks are reported as NOT COVERED by this layer (no-public.js covers Node), not
// passed. PASS (exit 0) or FAIL (exit 1); outside the jail it refuses to run (exit 2).
(async () => {
  const mode = process.env.NETJAIL, jlog = process.env.NETJAIL_LOG, cache = !!process.env.NO_PUBLIC_CACHE;
  if (!mode) { console.log('FAIL: run me inside tools/sim/netjail.py (run-suite.js does that by default)'); process.exit(2); }
  let bad = 0, notCovered = 0; const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'BAD  ') + msg); if (!ok) bad++; };
  const nc = (msg) => { console.log('n/c  ' + msg + ' (not covered by this layer in mode ' + mode + ')'); notCovered++; };
  console.log(`netjail mode ${mode}; proxy ${process.env.NETJAIL_PROXY}; log ${jlog || 'none'}`);
  const http = require('http'), net = require('net'), dns = require('dns');
  // 1 The loopback works: a local server, reached from Node.
  let hits = 0; const srv = http.createServer((q, r) => { hits++; r.writeHead(200, { 'Content-Type': 'text/html', 'Access-Control-Allow-Origin': '*' }); r.end('<title>local</title>local ok'); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port, local = `http://127.0.0.1:${port}/`;
  const body = await new Promise((res) => http.get(local, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(d)); }).on('error', (e) => res('error ' + e.code)));
  check(body.includes('local ok') && hits === 1, `1 the loopback works inside: a local server on 127.0.0.1:${port} answered Node (${body.slice(-8)})`);
  // 2 Node: a TCP connect to TEST-NET-2, a .invalid name.
  const tcp = (host) => new Promise((res) => { const t0 = Date.now(); const s = net.connect({ host, port: 80 }); const to = setTimeout(() => { s.destroy(); res({ code: 'TIMEOUT', ms: Date.now() - t0 }); }, 5000); s.on('connect', () => { clearTimeout(to); s.destroy(); res({ code: 'CONNECTED', ms: Date.now() - t0 }); }); s.on('error', (e) => { clearTimeout(to); res({ code: e.code, ms: Date.now() - t0 }); }); });
  const t1 = await tcp('198.51.100.1');
  if (mode === 'ns') {
    const ifs = Object.keys(require('os').networkInterfaces()).sort(), routes = require('fs').readFileSync('/proc/net/route', 'utf8').trim().split('\n').slice(1).map((l) => l.split(/\s+/).slice(0, 3).join(' '));
    check(ifs.every((n) => ['lo', 'rhjail0'].includes(n)) && routes.every((r) => r.startsWith('rhjail0 ') && r.endsWith(' 00000000')), `2 the namespace: interfaces with addresses ${ifs.join(', ')}; routes ${routes.join(' | ') || 'none'} (only into rhjail0, whose other end is in this namespace)`);
    check(['ENETUNREACH', 'EHOSTUNREACH', 'ECONNREFUSED'].includes(t1.code) && t1.ms < 2000, `2 Node net.connect to 198.51.100.1:80 refused inside the namespace (${t1.code} in ${t1.ms} ms)`);
  }
  else nc(`2 Node net.connect to 198.51.100.1:80: ${t1.code} in ${t1.ms} ms`);
  const d1 = await new Promise((res) => dns.lookup('selftest.invalid', (e, a) => res(e ? e.code : 'RESOLVED ' + a)));
  check(d1 !== null && !/^RESOLVED/.test(d1), `2 Node: selftest.invalid does not resolve (${d1})`);
  // 3 Chromium: through the jail's proxy variables.
  const seen0 = refused();
  const b = await chromium.launch();
  const p = await (await b.newContext()).newPage();
  await p.goto(local);
  check((await p.title()) === 'local', '3 Chromium reaches the local server on the loopback');
  // (HTTP through a proxy: the jail's proxy answers 403 with X-Netjail: refused, so the page gets that answer, never the destination's.)
  const tries = {};
  for (const u of ['http://example.invalid/', 'https://example.invalid/', 'http://198.51.100.1/', 'https://198.51.100.1/']) {
    const q = await p.context().newPage();   // (a page each: an error page navigating meanwhile does not get in the way)
    tries[u] = await q.goto(u, { timeout: 10000 }).then((r) => (r && r.status() === 403 && r.headers()['x-netjail'] === 'refused' ? 'refused by the jail' : r && r.status() === 403 && cache ? 'refused by no-public\'s proxy' : 'LOADED ' + (r && r.status()))).catch((e) => (String(e.message).match(/net::ERR_[A-Z_]+/) || ['other'])[0]);
    await q.close();
  }
  Object.assign(tries, await p.evaluate(async (urls) => {
    const out = {};
    for (const u of urls) out[u] = await new Promise((res) => { const w = new WebSocket(u); const t = setTimeout(() => res('TIMEOUT'), 8000); w.onopen = () => { clearTimeout(t); res('OPEN'); w.close(); }; w.onerror = () => { clearTimeout(t); res('error'); }; });
    return out;
  }, ['ws://198.51.100.1/', 'wss://selftest.invalid/']));
  check(Object.values(tries).every((v) => v === 'refused by the jail' || (cache && v === 'refused by no-public\'s proxy') || v === 'error' || (/^net::ERR_/.test(v) && v !== 'net::ERR_TIMED_OUT')), `3 Chromium's requests to the controlled destinations: none reached (${JSON.stringify(tries)})`);
  const got = refused().slice(seen0.length).map((e) => e.host);
  const want = ['example.invalid', '198.51.100.1', 'selftest.invalid'];
  if (cache) nc('3 the jail\'s proxy log: under NO_PUBLIC_CACHE the browser is launched with no-public.js\'s own refusing proxy (--proxy-server), which takes precedence over the proxy variables; the namespace (check 2) still holds');
  else if (jlog) check(want.every((h) => got.includes(h)), `3 the jail's refusing proxy received and refused them (Chromium honours the jail's proxy variables): ${[...new Set(got)].join(', ')}`);
  else nc('3 the refusing proxy log (no --log given to the jail)');
  await b.close();
  // 4 ns mode: a Chromium that ignores every proxy still has no way out.
  if (mode === 'ns' && !process.env.NO_PUBLIC_CACHE) {
    // (Proxy variables removed from this browser's environment and --no-proxy-server: it connects directly, as a program that ignores
    // proxy settings would.)
    const bare = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/proxy/i.test(k)));
    const b2 = await chromium.launch({ args: ['--no-proxy-server'], env: bare });
    const c2 = await b2.newContext(), n0 = refused().length;
    const go = async (u) => { const q = await c2.newPage(); const r = await q.goto(u, { timeout: 10000 }).then(() => 'LOADED').catch((e) => (String(e.message).match(/net::ERR_[A-Z_]+/) || ['other: ' + String(e.message).slice(0, 60)])[0]); const t = await q.title().catch(() => ''); await q.close(); return [r, t]; };
    const [r2] = await go('http://198.51.100.1/'), [r3] = await go('http://selftest.invalid/'), [, t3] = await go(local);
    const viaJail = refused().length - n0;
    check(/^net::ERR_/.test(r2) && r2 !== 'net::ERR_TIMED_OUT' && /^net::ERR_/.test(r3) && t3 === 'local' && viaJail === 0, `4 Chromium with no proxy at all (--no-proxy-server, no proxy variables; ${viaJail} request(s) went to the jail's proxy): 198.51.100.1 ${r2}, selftest.invalid ${r3} (no route out of the namespace); the loopback still loads`);
    await b2.close();
  } else nc('4 Chromium with --no-proxy-server' + (process.env.NO_PUBLIC_CACHE ? ' (NO_PUBLIC_CACHE refuses a launch with its own proxy settings; the namespace itself is shown by check 2)' : ''));
  // 5 ns mode: two pages still connect peer to peer (WebRTC data channel, as pvp.js), with the STUN servers the game names unreachable.
  if (mode === 'ns') {
    const b3 = await chromium.launch();
    const [A, B] = [await (await b3.newContext()).newPage(), await (await b3.newContext()).newPage()];
    const gather = `(async () => { await pc.setLocalDescription(await (pc.signalingState === 'have-remote-offer' ? pc.createAnswer() : pc.createOffer())); await new Promise((r) => { if (pc.iceGatheringState === 'complete') r(); pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && r(); setTimeout(r, 8000); }); return pc.localDescription.toJSON(); })()`;
    for (const P of [A, B]) await P.evaluate(() => { window.opened = false; window.pc = new RTCPeerConnection({ iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] }); pc.ondatachannel = (e) => { e.channel.onopen = () => (window.opened = true); }; });
    await A.evaluate(() => { const dc = pc.createDataChannel('x'); dc.onopen = () => (window.opened = true); });
    const offer = await A.evaluate(gather);
    await B.evaluate((o) => pc.setRemoteDescription(o), offer);
    const answer = await B.evaluate(gather);
    await A.evaluate((a) => pc.setRemoteDescription(a), answer);
    let open5 = false; for (let i = 0; i < 20 && !open5; i++) { await A.waitForTimeout(500); open5 = (await A.evaluate(() => opened)) && (await B.evaluate(() => opened)); }
    check(open5, `5 WebRTC inside the namespace: two pages' data channel ${open5 ? 'opened' : 'did NOT open'} (${(offer.sdp.match(/a=candidate:[^\r\n]*/g) || []).length} offer candidate(s); the game's STUN servers unreachable)`);
    await b3.close();
  } else nc('5 WebRTC inside the namespace');
  srv.close();
  console.log(bad ? `FAIL (${bad})` : `PASS (mode ${mode}${notCovered ? ', ' + notCovered + ' check(s) not covered by this layer in this mode' : ''})`);
  process.exit(bad ? 1 : 0);
  function refused() { if (!jlog) return []; try { return require('fs').readFileSync(jlog, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.kind === 'refused'); } catch (_) { return []; } }
})().catch((e) => { console.log('ERROR', e && e.stack); console.log('FAIL'); process.exit(1); });
