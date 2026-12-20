// Deployment order and interrupted deployments (Phase 2.12): what each side sees when the game server and the clients are not on
// the same version, all on 127.0.0.1 (lib/release-env.js: local web hosts, local game servers from each tree, a local stand-in for
// Supabase Realtime so phone-to-phone rooms meet without the public project). Nothing is published or deployed.
//   node tools/sim/deploy-order.js --cand <tree> --old <tree 2026.12.18> --older <tree 2026.12.17.3> --rollback <tree> --out <dir>
//     [--port 18690] [--only prev,early,swap,rollback]
// Sections:
//   prev      previous-version clients (--old, --older) against the candidate's server: the Play online page, the host's page after
//             Host a game, a second client of the same old version joining the host's phone-to-phone code (the battle starts), and an
//             old host with a candidate-version joiner (refused: "different version")
//   early     clients updated before the server: candidate clients against the old server (host page, joiner page, room list)
//   swap      a new server goes up while a battle runs on the old one (Fly replaces the single machine): two old clients in a
//             battle on the old server, the old server stopped, the candidate's started on the same address; what each client shows
//   rollback  the server rolled back mid-way: candidate clients in a battle on the candidate's server, replaced by the rollback
//             server; then fresh candidate clients and rollback clients against it
// Every text the pages show is printed as it is (quoted), so docs/release-checklist.md can cite it. Ends PASS or FAIL.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const E = require('./lib/release-env.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const CAND = path.resolve(arg('cand')), OLD = path.resolve(arg('old')), OLDER = path.resolve(arg('older')), RB = path.resolve(arg('rollback')), OUT = path.resolve(arg('out'));
const PORT = +arg('port', 18690), ONLY = arg('only', 'prev,early,swap,rollback').split(',');
const V = { cand: E.version(CAND), old: E.version(OLD), older: E.version(OLDER), rb: E.version(RB) };
fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; return c; };
const say = (m) => console.log('     ' + m);
const head = (m) => console.log(`\n== ${m}  [${new Date().toISOString()}]`);
const TXT = () => { const r = document.querySelector('.on-error, .on-code') ? document.querySelector('.on-error, .on-code').closest('div') : null;
  const pick = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null).map((e) => e.innerText.trim()).filter(Boolean);
  return { error: pick('.on-error'), intro: pick('.lb-intro'), small: pick('.pf-small'), code: pick('.on-code'), form: !!document.querySelector('#onCode'), wait: pick('.nw-title'), r: !!r }; };
(async () => {
  console.log(`versions: candidate ${V.cand} (${CAND}), old ${V.old}, older ${V.older}, rollback ${V.rb}`);
  const b = await chromium.launch(E.LAUNCH), rt = E.realtime(), refused = [];
  const hosts = {}; const web = async (k, root, n) => { if (!hosts[k]) { const W = E.web(PORT + n); W.root = root; await W.listen(); hosts[k] = W; } return hosts[k]; };
  const servers = []; process.on('exit', () => { for (const x of servers) try { x.stop(); } catch (_) {} });   // (a failed run leaves no server behind)
  const server = async (root, port, tag) => { const s = await E.gameServer(root, port, path.join(OUT, `server-${tag}.log`)); servers.push(s); say(`server ${tag} on ${s.url}: version ${s.health.version}`); return s; };
  const page = async (W, srvUrl, tag, vp) => { const ctx = await b.newContext({ viewport: vp || { width: 1280, height: 720 } }); refused.push(await E.isolate(ctx, rt));
    const p = await E.openGame(ctx, W.base + 'index.html?server=' + encodeURIComponent(srvUrl), tag); p.ctx = ctx; await p.click('#onlineBtn'); return p; };
  const settle = async (p, fn, ms = 20000) => p.waitForFunction(fn, null, { timeout: ms }).then(() => true).catch(() => false);
  const online = async (p) => { await settle(p, () => [...document.querySelectorAll('.pf-small, .on-browser')].some((e) => e.offsetParent !== null && !/Looking/.test(e.innerText)), 20000); await p.waitForTimeout(1500); return p.evaluate(TXT); };
  const hostPage = async (p) => { await p.click('[data-on=host]'); await settle(p, () => Net.lobby && Net.lobby.code && Net.lobby.status !== 'starting', 30000); await p.waitForTimeout(800);
    return Object.assign(await p.evaluate(TXT), await p.evaluate(() => ({ via: Net.lobby.via, lobbyCode: Net.lobby.code, why: Net.lobby.why || null }))); };
  const joinCode = async (p, code) => { await p.fill('#onCode', code); await p.press('#onCode', 'Enter'); };
  const show = (tag, t) => say(`${tag}: ${JSON.stringify(t)}`);
  const SA = await server(CAND, PORT + 5, 'cand-' + V.cand);
  // ---------------------------------------------------------------------------------------------------------------------------
  if (ONLY.includes('prev')) for (const [k, root, n] of [['old', OLD, 1], ['older', OLDER, 2]]) {
    head(`prev: ${V[k]} clients against the ${V.cand} server`);
    const W = await web(k, root, n);
    const A = await page(W, SA.url, k + '-A'), B = await page(W, SA.url, k + '-B');
    const ta = await online(A); show(`${V[k]} Play online page`, ta);
    ok(ta.form && ta.small.some((s) => /different version/.test(s)), `${V[k]} Play online page: "different version" and the phone-to-phone form`);
    const th = await hostPage(A); show(`${V[k]} host page after Host a game`, th);
    ok(th.via === 'p2p' && th.code.length === 1, `${V[k]} host: refused by the server, hosts phone to phone with code ${th.lobbyCode} (text shown: "${th.intro.join(' | ')}")`);
    await online(B); await joinCode(B, th.lobbyCode);
    const met = await settle(A, () => Net.lobby && Net.lobby.connected && Net.lobby.guest, 60000);
    ok(met, `${V[k]} joiner meets the ${V[k]} host phone to phone with the code`);
    if (met) { await A.waitForSelector('[data-on=start]', { timeout: 20000 }).catch(() => {}); await A.evaluate(() => { const s = document.querySelector('[data-on=start]'); if (s) s.click(); });
      const ran = await Promise.all([A, B].map((P) => settle(P, () => Net.role && G && G.t > 2, 180000)));
      const st = await Promise.all([A, B].map((P) => P.evaluate(() => ({ v: VERSION, via: Net.lobby && Net.lobby.via, t: Math.round(G.t) }))));
      ok(ran.every(Boolean), `${V[k]} phone-to-phone battle runs on both: ${JSON.stringify(st)}`); }
    await B.ctx.close();
    // an old host and a candidate-version joiner (phone to phone: the versions are compared when they meet)
    const WC = await web('cand', CAND, 3); const C = await page(WC, SA.url, 'cand-C');
    const A2 = await page(W, SA.url, k + '-A2'); const th2 = await hostPage(A2); const tc0 = await online(C);
    // (the candidate's server works for C, so its page has no code box: it cannot type the old host's code at all)
    show(`${V.cand} Play online page (its server works) while a ${V[k]} friend hosts code ${th2.lobbyCode}`, tc0);
    ok(!tc0.form, `${V.cand} player whose server works has no phone-to-phone code box, so cannot join a ${V[k]} friend's code from the page`);
    // the same join through Net.join (what the code box would do), to read what the phones say to each other
    await C.evaluate((c) => Net.join(c), th2.lobbyCode);
    await settle(C, () => Net.lobby && (Net.lobby.failed || Net.lobby.connected), 40000);
    const tc = await C.evaluate(TXT), tc2 = await C.evaluate(() => ({ failed: Net.lobby && Net.lobby.failed })), ta2 = await A2.evaluate(TXT);
    show(`${V.cand} Net.join of the ${V[k]} host's code`, Object.assign(tc, tc2)); show(`${V[k]} host meanwhile`, ta2);
    ok(/different version/.test(tc2.failed || ''), `${V.cand} joining a ${V[k]} phone-to-phone host (Net.join): refused ("${tc2.failed}")`);
    for (const P of [A, A2, C]) await P.ctx.close();
  }
  // ---------------------------------------------------------------------------------------------------------------------------
  if (ONLY.includes('early')) {
    head(`early: ${V.cand} clients (updated first) against the ${V.old} server`);
    const SO = await server(OLD, PORT + 6, 'old-' + V.old);
    const WC = await web('cand', CAND, 3), WO = await web('old', OLD, 1);
    const A = await page(WC, SO.url, 'cand-A'), B = await page(WC, SO.url, 'cand-B');
    const ta = await online(A); show(`${V.cand} Play online page`, ta);
    ok(ta.form && ta.small.some((s) => /different version/.test(s)), `${V.cand} Play online page against the ${V.old} server: "different version", phone-to-phone form`);
    const th = await hostPage(A); show(`${V.cand} host page after Host a game`, th);
    ok(th.via === 'p2p' && th.why === 'version' && th.intro.some((s) => /runs a different version/.test(s)), `${V.cand} host page names the different version (not "cannot be reached"): "${th.intro.join(' | ')}"`);
    await online(B); await joinCode(B, th.lobbyCode);
    ok(await settle(A, () => Net.lobby && Net.lobby.connected && Net.lobby.guest, 60000), `${V.cand} joiner meets the ${V.cand} host phone to phone`);
    // an old client still on the old server: a server room works for it
    const O1 = await page(WO, SO.url, 'old-O1'), O2 = await page(WO, SO.url, 'old-O2');
    const to = await online(O1); show(`${V.old} Play online page on its own server`, to);
    await O1.click('[data-on=host]'); const srvRoom = await settle(O1, () => Net.lobby && Net.lobby.via === 'server' && Net.lobby.connected, 30000);
    ok(srvRoom && !to.small.some((s) => /different version/.test(s)), `${V.old} clients keep using the ${V.old} server (room ${await O1.evaluate(() => Net.lobby && Net.lobby.code)})`);
    // the candidate's room list shows nothing joinable from the old server
    const rooms = await A.evaluate(() => fetch(new URLSearchParams(location.search).get('server').replace(/^ws/, 'http') + '/rooms').then((r) => r.json()).catch(() => null));
    say(`the ${V.old} server's /rooms as a ${V.cand} client reads it: ${JSON.stringify(rooms)}`);
    for (const P of [A, B, O1, O2]) await P.ctx.close();
    SO.stop();
  }
  // ---------------------------------------------------------------------------------------------------------------------------
  const battleOn = async (W, S, tag) => {
    const small = { width: 960, height: 540 };   // (battle pages small: a loaded machine starves a loading page, and the server drops a page silent for 30 s while loading)
    const A = await page(W, S.url, tag + '-A', small), B = await page(W, S.url, tag + '-B', small);
    // A local skirmish first on each page, then back to Play online: the sprite sheets and ground are cut once, so the online battle
    // loads within the server's 30 s (SILENT_START) even on a loaded machine (runs 3-5 lost both pages while loading)
    for (const P of [A, B]) { await E.skirmish(P); await P.evaluate(() => { __ps.startGame(); const m = document.getElementById('menu'); if (m) m.hidden = false; }); await P.waitForTimeout(1000); await P.click('#onlineBtn'); }
    await A.click('[data-on=host]'); await settle(A, () => Net.lobby && Net.lobby.code && Net.lobby.connected, 30000);
    const code = await A.evaluate(() => Net.lobby.code);
    for (let i = 0; i < 12 && !(await B.evaluate(() => !!(Net.lobby && Net.lobby.connected))); i++) {   // (the room list refreshes every few seconds)
      await B.click(`[data-on=joinroom][data-v="${code}"]`, { timeout: 5000 }).catch(() => B.click('[data-on=refresh]', { timeout: 2000 }).catch(() => {})); await B.waitForTimeout(2000); }
    // Start once the host's page shows the guest (the button is enabled); pressed again every 10 s until the battle loads
    for (let i = 0; i < 18 && !(await A.evaluate(() => !!Net.role)); i++) { await A.evaluate(() => { const s = document.querySelector('[data-on=start]'); if (s && !s.disabled) s.click(); }); await A.waitForTimeout(10000); }
    const ran = await Promise.all([A, B].map((P) => settle(P, () => Net.role && G && G.entities.length > 0 && G.t > 3, 180000)));
    return { A, B, code, ran: ran.every(Boolean) };
  };
  const watch = async (P, secs) => { const seen = []; for (let i = 0; i < secs; i++) { const s = await P.evaluate(() => ({ t: G ? Math.round(G.t) : null, hold: !!(G && G.hold), over: G && G.over ? { how: G.over.how || null, won: G.over.winner === G.teams[G.me].ally } : false, wait: [...document.querySelectorAll('.nw-title')].filter((e) => e.offsetParent !== null).map((e) => e.innerText.trim()).join(' / '),
      connected: !!(Net.lobby && Net.lobby.connected), role: Net.role || null, end: ((document.body.innerText.match(/(VICTORY|DEFEAT|Victory|Defeat)[^\n]*/) || [''])[0] + ' ' + (document.body.innerText.match(/Online vs[^\n]*/) || [''])[0]).trim().slice(0, 160) }));
    const k = JSON.stringify(Object.assign({}, s, { t: undefined })); if (!seen.length || seen[seen.length - 1].k !== k) seen.push({ at: i, k, s }); await P.waitForTimeout(1000); } return seen.map((x) => `${x.at}s ${JSON.stringify(x.s)}`); };
  if (ONLY.includes('swap')) {
    head(`swap: the ${V.cand} server replaces the ${V.old} server while two ${V.old} clients are in a battle`);
    const port = PORT + 7; let SO = await server(OLD, port, 'old-swap');
    const WO = await web('old', OLD, 1);
    const { A, B, code, ran } = await battleOn(WO, SO, 'old');
    ok(ran, `${V.old} battle running on the ${V.old} server (room ${code})`);
    SO.stop(); await new Promise((r) => setTimeout(r, 1500));
    const SN = await server(CAND, port, 'cand-swap');
    const [wa, wb] = await Promise.all([watch(A, 40), watch(B, 40)]);
    say(`${V.old} client A after the swap:\n       ` + wa.join('\n       ')); say(`${V.old} client B after the swap:\n       ` + wb.join('\n       '));
    const end = await Promise.all([A, B].map((P) => P.evaluate(() => ({ over: G && G.over ? G.over.how : null, hold: !!(G && G.hold), connected: !!(Net.lobby && Net.lobby.connected) }))));
    say(`server log of the new server: ${fs.readFileSync(path.join(OUT, 'server-cand-swap.log'), 'utf8').trim().split('\n').slice(0, 8).join(' | ')}`);
    ok(ran && end.every((e) => !e.connected), `after the swap neither ${V.old} client is back on the server (${JSON.stringify(end)}): a server deploy ends battles in progress`);
    for (const P of [A, B]) await P.ctx.close();
    SN.stop();
  }
  if (ONLY.includes('rollback')) {
    head(`rollback: the ${V.rb} server replaces the ${V.cand} server mid-battle`);
    const port = PORT + 8; const SC = await server(CAND, port, 'cand-rb');
    const WC = await web('cand', CAND, 3), WR = await web('rb', RB, 4);
    const { A, B, code, ran } = await battleOn(WC, SC, 'cand');
    ok(ran, `${V.cand} battle running on the ${V.cand} server (room ${code})`);
    SC.stop(); await new Promise((r) => setTimeout(r, 1500));
    const SR = await server(RB, port, 'rb');
    const [wa] = await Promise.all([watch(A, 40), watch(B, 40)]);
    say(`${V.cand} client A after the rollback:\n       ` + wa.join('\n       '));
    const endR = await Promise.all([A, B].map((P) => P.evaluate(() => ({ over: G && G.over ? G.over.how : null, connected: !!(Net.lobby && Net.lobby.connected) }))));
    ok(ran && endR.every((e) => !e.connected), `after the rollback deploy neither ${V.cand} client is back on the server (${JSON.stringify(endR)})`);
    for (const P of [A, B]) await P.ctx.close();
    const C = await page(WC, SR.url, 'cand-after'); const tc = await online(C); show(`${V.cand} Play online page on the ${V.rb} server`, tc);
    const th = await hostPage(C); show(`${V.cand} host page on the ${V.rb} server`, th);
    ok(tc.small.some((s) => /different version/.test(s)) && th.via === 'p2p' && th.why === 'version', `${V.cand} clients are refused by the ${V.rb} server ("different version") and host phone to phone`);
    const R1 = await page(WR, SR.url, 'rb-1'); const tr = await online(R1); await R1.click('[data-on=host]');
    const okR = await settle(R1, () => Net.lobby && Net.lobby.via === 'server' && Net.lobby.connected, 30000);
    show(`${V.rb} Play online page on the ${V.rb} server`, tr);
    ok(okR, `${V.rb} clients use the ${V.rb} server`);
    for (const P of [C, R1]) await P.ctx.close(); SR.stop();
  }
  for (const s of servers) try { s.stop(); } catch (_) {}
  const all = [].concat(...refused); say(`isolation: refused by the test ${all.length} request(s) to other hosts: ${JSON.stringify([...new Set(all.map((u) => u.split('/')[2] || u))])}`);
  ok(!all.some((u) => /fly\.dev/.test(u)), 'no page tried the public game server');
  await b.close(); for (const W of Object.values(hosts)) await W.close();
  console.log(`\n${fails ? `FAIL (${fails})` : 'PASS'}  [${new Date().toISOString()}]`); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); console.log('FAIL'); process.exit(1); });
