// Trace of the rollback-rehearsal online start (Phase 2.14 A1): the same steps as rollback-rehearsal.js "online", with every page's
// console, the lobby / Net state each second, every websocket frame to and from the game server (type only) and the server's log.
//   node tools/sim/rollback-trace.js <repo> <rollback tree> <out dir> [port]   (WAIT_READY=1: wait for the ready lobby first, as the test now does)
const path = require('path'), fs = require('fs');
const [repo, RB, OUT] = process.argv.slice(2), PORT = +(process.argv[5] || 18684);
const { chromium } = require('playwright');
const E = require(path.resolve(repo, 'tools/sim/lib/release-env.js'));
fs.mkdirSync(OUT, { recursive: true });
const T0 = Date.now(), log = [], L = (m) => { const s = `${((Date.now() - T0) / 1000).toFixed(2).padStart(7)} ${m}`; log.push(s); console.log(s); };
(async () => {
  L(`env: HTTP_PROXY=${process.env.HTTP_PROXY || process.env.http_proxy || '-'} NO_PROXY=${process.env.NO_PROXY || process.env.no_proxy || '-'}`);
  const SR = await E.gameServer(RB, PORT, path.join(OUT, 'server.log'));
  L('server: ' + SR.line.trim());
  const W = E.web(PORT + 1); W.root = RB; await W.listen();
  const b = await chromium.launch(E.LAUNCH), rt = E.realtime();
  const page = async (tag) => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); const refused = await E.isolate(ctx, rt);
    const p = await E.openGame(ctx, W.base + 'index.html?server=' + encodeURIComponent(SR.url), tag); p.refused = refused;
    p.on('console', (m) => L(`${tag} console.${m.type()}: ${m.text().slice(0, 300)}`));
    p.on('pageerror', (e) => L(`${tag} PAGEERROR ${String(e).slice(0, 300)}`));
    const pend = p.pend = new Map();
    ctx.on('request', (r) => { if (!/\.(js|css|html)$/.test(r.url().split('?')[0])) { pend.set(r, Date.now()); if (process.env.REQLOG) L(`${tag} req ${r.url().slice(0, 140)}`); } });
    ctx.on('requestfinished', (r) => pend.delete(r)); ctx.on('requestfailed', (r) => { pend.delete(r); L(`${tag} reqfailed ${r.url().slice(0, 140)} ${r.failure() && r.failure().errorText}`); });
    p.on('websocket', (ws) => {
      L(`${tag} ws open ${ws.url()}`);
      const t = (d) => { try { const j = JSON.parse(d); return j.t || j.type || j.k || j.event || Object.keys(j).slice(0, 3).join(','); } catch (_) { return 'bin' + (d.length || 0); } };
      const seen = new Map();
      const note = (dir, d) => { const k = dir + t(typeof d === 'string' ? d : String(d)); const n = (seen.get(k) || 0) + 1; seen.set(k, n); if (n <= 3 || n % 50 === 0) L(`${tag} ws ${dir} ${k.slice(1)} #${n}${n <= 3 ? ' ' + String(d).slice(0, 220) : ''}`); };
      ws.on('framesent', (f) => note('>', f.payload)); ws.on('framereceived', (f) => note('<', f.payload)); ws.on('close', () => L(`${tag} ws closed`));
    });
    await p.click('#onlineBtn'); return p;
  };
  const A = await page('A'), B = await page('B');
  const state = (P) => P.evaluate(() => ({ role: Net.role, lobby: Net.lobby && { code: Net.lobby.code, via: Net.lobby.via, connected: Net.lobby.connected, seat: Net.lobby.seat, slot: Net.lobby.slot, me: Net.lobby.me, n: (Net.lobby.players || Net.lobby.seats || []).length }, me: typeof G !== 'undefined' && G ? G.me : null, t: typeof G !== 'undefined' && G ? G.t : null, n: typeof G !== 'undefined' && G && G.entities ? G.entities.length : 0, screen: (document.querySelector('.screen:not([hidden])') || {}).id || null })).catch((e) => ({ err: String(e).slice(0, 100) }));
  await A.click('[data-on=host]');
  await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected, null, { timeout: 30000 });
  const code = await A.evaluate(() => Net.lobby.code); L('room ' + code);
  await B.click(`[data-on=joinroom][data-v="${code}"]`, { timeout: 20000 }); L('B clicked join');
  await A.waitForSelector('[data-on=start]', { timeout: 20000 }); L('A sees start'); L('A ' + JSON.stringify(await state(A))); L('B ' + JSON.stringify(await state(B)));
  if (process.env.WAIT_READY) await A.waitForFunction(() => Net.lobby && Net.lobby.ready && !!document.querySelector('[data-on=start]:not([disabled])'), null, { timeout: 60000 });
  L('at click: ' + JSON.stringify(await A.evaluate(() => ({ ready: !!Net.lobby.ready, disabled: document.querySelector('[data-on=start]').disabled, guest: !!Net.lobby.guest }))));
  await A.evaluate(() => document.querySelector('[data-on=start]').click()); L('A clicked start');
  let okRun = false;
  for (let i = 0; i < 25; i++) {
    await A.waitForTimeout(1000);
    const a = await state(A), bb = await state(B); L(`A ${JSON.stringify(a)} | B ${JSON.stringify(bb)}`);
    if (i % 10 === 2) for (const P of [A, B]) for (const [r, t] of P.pend) L(`${P.tag} PENDING ${((Date.now() - t) / 1000).toFixed(1)} s ${r.url().slice(0, 160)}`);
    if (a.t > 3 && bb.t > 3) { okRun = true; break; }
  }
  L(`RESULT ${okRun ? 'battle ran' : 'battle did not run'}; refused A ${A.refused.length} B ${B.refused.length}: ${JSON.stringify(A.refused.concat(B.refused).slice(0, 5))}`);
  fs.writeFileSync(path.join(OUT, 'trace.txt'), log.join('\n') + '\n');
  await b.close(); SR.proc.kill(); await W.close(); process.exit(0);
})().catch((e) => { L('ERROR ' + e.stack); fs.writeFileSync(path.join(OUT, 'trace.txt'), log.join('\n') + '\n'); process.exit(1); });
