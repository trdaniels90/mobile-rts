const { chromium, devices } = require('playwright');
// The dedicated server end to end: the server runs in this process (server/server.js), two phones
// (pages) host and join through it, play, one drops and comes back, then the battle ends. Also
// checks that with no server reachable, hosting falls back to phone to phone.
// node tools/sim/server.js <repo> [seconds]
(async () => {
  const [root, secs = '20'] = process.argv.slice(2);
  const PORT = process.env.TEST_PORT || '18471';   // (TEST_PORT: another free port when 18471 is taken)
  process.env.PORT = PORT; process.env.WAIT_LIMIT = '60';
  // (START_GRACE=0: no start-of-battle grace, server.js `early`, 2026-11-29, so the drop below holds the battle at once.)
  if (process.env.START_GRACE === undefined) process.env.START_GRACE = '0';
  const { rooms } = require(root + '/server/server.js');
  const R = () => [...rooms.values()][0];
  const b = await chromium.launch();
  const open = async (tag, server = 'ws://localhost:' + PORT) => {
    const p = await (await b.newContext({ ...devices['iPhone 13 landscape'] })).newPage();
    p.errs = []; p.on('pageerror', (e) => p.errs.push(tag + ': ' + e.message + ' @ ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
    await p.route(/fonts|supabase\.co/, (r) => r.abort());
    await p.goto('file://' + root + '/index.html?server=' + encodeURIComponent(server));
    await p.tap('#onlineBtn');
    return p;
  };
  const out = {};
  const A = await open('A'), B = await open('B');
  await A.tap('[data-on=host]');
  await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected);
  const code = await A.evaluate(() => Net.lobby.code);
  out.via = await A.evaluate(() => Net.lobby.via);
  await B.waitForSelector(`[data-on=joinroom][data-v="${code}"]`, { timeout: 15000 });
  out.listed = await B.evaluate(() => [...document.querySelectorAll(".on-rooms li")].map((l) => l.innerText.replace(/\s+/g, " ")));   // the server browser
  await B.tap(`[data-on=joinroom][data-v="${code}"]`, { timeout: 15000 });
  await A.waitForSelector('[data-on=start]', { timeout: 15000 });
  await A.selectOption('[data-on-sel=faction][data-slot="0"]', await A.evaluate(() => Net.lobby.slots[0].faction === 'allies' ? 'soviets' : 'allies')); await A.waitForTimeout(300);
  out.lobbyB = await B.evaluate(() => document.querySelector('.rl-rows').innerText.replace(/\s+/g, ' '));
  await A.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/online-lobby.png' : '/dev/null' }).catch(() => {});
  await A.tap('[data-on=start]');
  // (The battle is held until both pages have loaded its art, net.js boot / server.js R.boot, BOOT_LIMIT 60 s: headless
  // loading takes 10-25 s, more under load, so wait 90 s.)
  await A.waitForFunction(() => Net.role === 'guest' && G.entities.length > 0, null, { timeout: 90000 }).catch(async () => { console.log('A stuck', await A.evaluate(() => [Net.role, G && G.entities.length, JSON.stringify(Net.lobby)]), A.errs, B.errs); process.exit(1); });
  await B.waitForFunction(() => Net.role === 'guest' && G.entities.length > 0, null, { timeout: 90000 });
  // The server gives the real start (2026-12-13, "C&C-style start" in docs/NOTES.md: server.js loads with mcvStart): each
  // phone deploys its Mobile Construction Yard (DEPLOY, deployFob, a guest order through netcore) before building.
  out.mcvStart = [];
  for (const P of [A, B]) {
    out.mcvStart.push(await P.evaluate(() => { const m = G.entities.find((e) => e.alive && e.team === G.me && e.type === 'mcv'); if (m) deployFob(m); return !!m; }));
    await P.waitForFunction(() => G.entities.some((e) => e.alive && e.team === G.me && e.type === 'cy'), null, { timeout: 30000 });
  }
  const hashTerr = () => { let h = 0; for (let i = 0; i < G.terr.length; i++) h = (h * 31 + G.terr[i]) | 0; return h; };
  out.sides = [await A.evaluate(() => [G.me, G.teams[G.me].faction, G.remote]), await B.evaluate(() => [G.me, G.teams[G.me].faction, G.remote])];
  out.sameTerr = (await A.evaluate(hashTerr)) === (await B.evaluate(hashTerr));
  // Both order: each builds a power plant and moves its riflemen.
  for (const P of [A, B]) await P.evaluate(() => {
    startProduction(G.teams[G.me], 'power');
    const cy = G.entities.find((e) => e.team === G.me && e.type === 'cy');
    commandMove(unitsOf(G.me).filter((u) => u.type === 'rifle'), cy.x + 90, cy.y + 90);
  });
  await A.waitForTimeout(+secs * 1000);
  const S = R().G;
  out.server = { t: Math.round(S.t), q: S.teams.map((t) => t.queues.structure && t.queues.structure.type + (t.queues.structure.ready ? ' ready' : '')),
    rifleOrders: [0, 1].map((s) => S.entities.filter((e) => e.alive && e.team === s && e.type === 'rifle').map((u) => u.order.type).join()) };
  const posOf = (s) => Object.fromEntries(S.entities.filter((e) => e.alive && e.team === s).map((e) => [e.id, [e.x, e.y]]));
  for (const [P, tag] of [[A, 'A'], [B, 'B']]) {
    const g = await P.evaluate(() => Object.fromEntries(G.entities.filter((e) => e.alive && e.team === G.me).map((e) => [e.id, [e.x, e.y]])));
    const side = await P.evaluate(() => G.me), h = posOf(side);
    let off = 0, missing = 0;
    for (const id in h) { if (!g[id]) { missing++; continue; } off = Math.max(off, Math.hypot(g[id][0] - h[id][0], g[id][1] - h[id][1])); }
    out[tag] = { t: await P.evaluate(() => Math.round(G.t)), mine: Object.keys(g).length, missing, extra: Object.keys(g).filter((id) => !h[id]).length, maxOff: Math.round(off),
      q: await P.evaluate(() => { const q = G.teams[G.me].queues.structure; return q && q.type + (q.ready ? ' ready' : ''); }) };
  }
  // Place both power plants.
  out.placed = [];
  for (const P of [A, B]) out.placed.push(await P.evaluate(() => {
    const t = G.teams[G.me], cy = G.entities.find((e) => e.team === G.me && e.type === 'cy');
    for (let r = 3; r < 12; r++) for (let a = 0; a < 16; a++) if (placeStructure(t, 'power', Math.round(cy.cx + Math.cos(a / 16 * 6.28) * r), Math.round(cy.cy + Math.sin(a / 16 * 6.28) * r))) return true;
    return false;
  }));
  await A.waitForTimeout(1500);
  out.powerOnServer = [0, 1].map((s) => S.entities.filter((e) => e.alive && e.team === s && e.type === 'power').length);
  // B's connection drops: A waits, the server holds; B comes back with a full snapshot.
  // (B rejoins at once, net.js rejoinServer, so the hold can be short: watch for it through the 2.5 s rather than at its end.)
  out.drop = { aWaiting: false, serverHold: false };
  await B.evaluate(() => Net.test.drop());
  for (const t0 = Date.now(); Date.now() - t0 < 2500;) {
    if (S.hold) out.drop.serverHold = true;
    if (await A.evaluate(() => Net.waiting)) out.drop.aWaiting = true;
    await A.waitForTimeout(20);
  }
  await B.waitForFunction(() => !Net.waiting && Net.lobby.connected, null, { timeout: 15000 }).catch(() => {});
  await A.waitForTimeout(2000);
  out.back = { bWaiting: await B.evaluate(() => Net.waiting), aWaiting: await A.evaluate(() => Net.waiting), serverHold: !!S.hold, bResyncs: await B.evaluate(() => Net.test.resyncs),
    bMine: await B.evaluate(() => G.entities.filter((e) => e.alive && e.team === G.me).length), serverB: S.entities.filter((e) => e.alive && e.team === 1).length };
  // The battle ends: side 1 loses every production building.
  R().run(`for (const e of G.entities) if (e.alive && e.team === 1 && (PRODUCTION.includes(e.type) || e.def.deploys === 'cy')) damage(e, 1e7, 'HE', null);`);
  await A.waitForTimeout(4500);
  out.ends = [await A.textContent('#dbTitle').catch(() => null), await B.textContent('#dbTitle').catch(() => null)];
  out.roomPhase = R() && R().phase;
  // No server: hosting falls back to phone to phone.
  const C = await open('C', 'ws://localhost:1');
  await C.tap('[data-on=host]');
  await C.waitForSelector('.on-code', { timeout: 15000 }).catch(() => {});
  out.fallback = await C.evaluate(() => Net.lobby && Net.lobby.via);
  out.errs = [...A.errs, ...B.errs, ...C.errs].slice(0, 8);
  console.log(JSON.stringify(out, null, 1));
  // The verdict (the printout above was all this test gave before release candidate 2.10).
  let bad = 0; const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'BAD  ') + msg); if (!ok) bad++; };
  check(out.via === 'server', 'hosted through the game server');
  check(out.sides[0][0] !== out.sides[1][0] && out.sides.every((s) => s[2]), 'two sides, both remote copies');
  check(out.sameTerr, 'the same ground on both phones');
  check(out.server.q.every((q) => /^power/.test(q || '')), 'both power plants queued on the server');
  check(['A', 'B'].every((k) => !out[k].missing && !out[k].extra && out[k].maxOff < 100), 'each copy follows the server (nothing missing or extra, offsets under 100 px)');
  check(out.placed.every(Boolean) && out.powerOnServer.every((n) => n === 1), 'both power plants placed, on the server');
  check(out.drop.aWaiting && out.drop.serverHold, 'a dropped phone: the other waits and the server holds');
  check(!out.back.bWaiting && !out.back.aWaiting && !out.back.serverHold && out.back.bResyncs >= 1 && out.back.bMine === out.back.serverB, 'it comes back: resynced, nobody waiting, its side whole');
  check(out.ends[0] && out.ends[1] && out.ends[0] !== out.ends[1], 'the battle ends with a winner and a loser');
  check(out.fallback === 'p2p', 'with no server, hosting falls back to phone to phone');
  check(!out.errs.length, 'no page errors');
  console.log(bad ? `FAIL (${bad})` : 'PASS');
  await b.close();
  process.exit(bad ? 1 : 0);
})();
