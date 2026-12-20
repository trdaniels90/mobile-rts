const { chromium } = require('playwright');
// The deliberate offender for tools/sim/no-public.js (Phase 2.11): it tries to reach the public game server the ways a test
// could by mistake, and checks the stand-in for Supabase Realtime answers locally. Run under the safeguard it MUST end with
// exit code 1 ("FAIL (no-public: ...)") although its own checks pass: that failure is the proof. Without the safeguard it
// refuses to run at all (it would otherwise really contact the public server).
//   NODE_OPTIONS="--require <repo>/tools/sim/no-public.js" node tools/sim/no-public-selftest.js <repo>
//   node tools/sim/run-suite.js <repo> --only no-public-selftest   (the runner applies the preload)
(async () => {
  const [root] = process.argv.slice(2);
  if (!global.__noPublic) { console.log('FAIL: run me with NODE_OPTIONS=--require tools/sim/no-public.js (I would contact the public server otherwise)'); process.exit(2); }
  let bad = 0; const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'BAD  ') + msg); if (!ok) bad++; };
  // 1 Node: a fetch and a WebSocket to the public game server.
  let e1 = null; try { await fetch('https://red-horizon-rts.fly.dev/'); } catch (e) { e1 = e.code || e.message; }
  check(e1 === 'ENOPUBLIC', `node fetch to the public game server refused (${e1})`);
  let e2 = null; try { require('https').get('https://red-horizon-rts.fly.dev/'); } catch (e) { e2 = e.code; }
  check(e2 === 'ENOPUBLIC', `node https.get to the public game server refused (${e2})`);
  let e3 = null; try { require(root + '/server/node_modules/ws'); const WS = require(root + '/server/node_modules/ws'); new WS('wss://red-horizon-rts.fly.dev'); } catch (e) { e3 = e.code; }
  check(e3 === 'ENOPUBLIC', `node ws (the server's library) to the public game server refused (${e3})`);
  // 2 The browser: a page opened with no ?server= goes to the public game server when Play online is opened (net.js SERVER).
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  await p.route(/fonts/, (r) => r.abort());
  await p.goto('file://' + root + '/index.html');
  await p.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); });
  await p.click('#onlineBtn');
  await p.click('[data-on=host]').catch(() => {});
  await p.waitForTimeout(4000);
  const via = await p.evaluate(() => Net.lobby && (Net.lobby.via || Net.lobby.failed || 'none'));
  const nFatal = global.__noPublic.fatal.filter((e) => e.kind === 'game-server').length;
  check(nFatal > 0, `the page's attempt to reach wss://red-horizon-rts.fly.dev was blocked in the browser (${nFatal} attempt(s)); hosting went on as: ${via}`);
  // 3 The local stand-in for Supabase Realtime: a join is answered, a broadcast reaches another socket on the topic, not the sender.
  const rt = await p.evaluate(async () => {
    const url = 'wss://yorrgemlhoxbxvyvzcwe.supabase.co/realtime/v1/websocket?apikey=x&vsn=1.0.0', topic = 'realtime:pvp-SELFTEST';
    const open = () => new Promise((res) => { const w = new WebSocket(url); w.got = []; w.onmessage = (m) => w.got.push(JSON.parse(m.data)); w.onopen = () => res(w); w.onerror = () => res(null); });
    const a = await open(), c = await open();
    if (!a || !c) return { ok: false };
    for (const w of [a, c]) w.send(JSON.stringify({ topic, event: 'phx_join', payload: {}, ref: '1', join_ref: '1' }));
    await new Promise((r) => setTimeout(r, 300));
    a.send(JSON.stringify({ topic, event: 'broadcast', payload: { type: 'broadcast', event: 'hello', payload: { n: 7 } }, ref: '2', join_ref: '1' }));
    await new Promise((r) => setTimeout(r, 300));
    return { ok: true, joinA: a.got.some((d) => d.event === 'phx_reply' && d.payload.status === 'ok'), toC: c.got.filter((d) => d.event === 'broadcast' && d.payload.event === 'hello').length, toA: a.got.filter((d) => d.event === 'broadcast').length };
  });
  check(rt.ok && rt.joinA && rt.toC === 1 && rt.toA === 0, `Supabase Realtime answered by the local stand-in: join ok, a broadcast to the other socket only (${JSON.stringify(rt)}; served locally: ${global.__noPublic.local})`);
  await b.close();
  console.log(bad ? `FAIL (${bad})` : 'selftest checks passed; the safeguard must now fail this run (attempts above)');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('ERROR', e && e.stack); process.exit(1); });
