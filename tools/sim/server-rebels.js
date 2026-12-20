const { chromium, devices } = require('playwright');
// The Rebels' private multiplayer test (release hold): a test game server in this process started with REBELS_TEST=1, two
// phones (pages, ?rebels=1) host and join by the room code, 1 v 1. node tools/sim/server-rebels.js <repo> [only]
// Matrix: the Rebels as host and as guest against the Allies and the Soviets, and an Allies v Soviets regression. In each:
// the lobby offers the Rebels to both, the sides start as chosen, both phones show the same battle, a Rebel order goes
// through (an Ore Yard queued on the server), and the Rebel phone has no power bar.
// The gate: a second server run without REBELS_TEST (a child process, as the public service runs) turns `rebels` into
// `allies` from a raw connection, and a page with ?rebels=1 on it is not offered the Rebels; a page without ?rebels=1 on
// the test server is not offered them either.
// Then, with the Rebels as the guest (ROUTES): the Route Post and radar checks (see `routes` below). Then General Rank online
// (`generals`, only=generals): the Rebels as guest and as host, points and powers through each phone's UI. Ends PASS or FAIL.
(async () => {
  const [root, only] = process.argv.slice(2);
  const PORT = +(process.env.TEST_PORT || 18491), PUB = PORT + 1;   // (TEST_PORT: other free ports when 18491-2 are taken)
  process.env.PORT = String(PORT); process.env.WAIT_LIMIT = '60'; process.env.START_GRACE = '0'; process.env.REBELS_TEST = '1';
  const { rooms } = require(root + '/server/server.js');
  const { spawn } = require('child_process');
  let fails = 0;
  const ok = (c, msg) => { console.log((c ? '  ok   ' : '  FAIL ') + msg); if (!c) fails++; };
  const b = await chromium.launch();
  const pages = [];
  const open = async (tag, q = 'rebels=1', port = PORT) => {
    const p = await (await b.newContext({ ...devices['iPhone 13 landscape'] })).newPage();
    p.tag = tag; p.errs = []; p.on('pageerror', (e) => p.errs.push(tag + ': ' + e.message));
    await p.route(/fonts|supabase\.co/, (r) => r.abort());
    await p.goto('file://' + root + '/index.html?server=' + encodeURIComponent('ws://localhost:' + port) + (q ? '&' + q : ''));
    await p.tap('#onlineBtn');
    pages.push(p);
    return p;
  };
  const close = async (...ps) => { for (const p of ps) await p.context().close().catch(() => {}); };
  const offered = (p) => p.evaluate(() => [...document.querySelectorAll('[data-on-sel=faction] option')].map((o) => o.value));
  // A host and a guest in one room, in the lobby.
  const room = async (qa, qb, port) => {
    const A = await open('host', qa, port), B = await open('guest', qb, port);
    await A.tap('[data-on=host]');
    await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected, null, { timeout: 20000 });
    const code = await A.evaluate(() => Net.lobby.code);
    await B.waitForSelector(`[data-on=joinroom][data-v="${code}"]`, { timeout: 20000 });
    await B.tap(`[data-on=joinroom][data-v="${code}"]`);
    await A.waitForSelector('[data-on=start]', { timeout: 20000 });
    await B.waitForFunction(() => Net.lobby && Net.lobby.mine === 1, null, { timeout: 20000 });
    return { A, B, code };
  };
  const pick = async (P, slot, f) => {
    await P.selectOption(`[data-on-sel=faction][data-slot="${slot}"]`, f);
    await P.waitForFunction(([s, f]) => Net.lobby.slots[s].faction === f, [slot, f], { timeout: 10000 });
  };
  const begin = async (A, B) => {
    await A.tap('[data-on=start]');
    // (Held until both pages have loaded the battle's art, net.js boot / BOOT_LIMIT 60 s: wait 90 s. Then each deploys its Mobile
    // Construction Yard: the server gives the real start, 2026-12-13, "C&C-style start" in docs/NOTES.md; the checks below build
    // from the yard. DEPLOY is deployFob, a guest order through netcore.)
    for (const P of [A, B]) await P.waitForFunction(() => Net.role === 'guest' && G && G.entities.length > 0 && G.t > 1, null, { timeout: 90000 });
    for (const P of [A, B]) await P.evaluate(() => { const m = G.entities.find((e) => e.alive && e.team === G.me && e.type === 'mcv'); if (m) deployFob(m); });
    for (const P of [A, B]) await P.waitForFunction(() => G.entities.some((e) => e.alive && e.team === G.me && e.type === 'cy'), null, { timeout: 30000 });
  };
  const serverOf = (code) => rooms.get(code);
  const out = { matrix: [] };

  // --- The matrix ---
  const cases = [['rebels', 'allies'], ['rebels', 'soviets'], ['allies', 'rebels'], ['soviets', 'rebels'], ['allies', 'soviets']];
  for (const [hf, gf] of cases) {
    if (only && only !== 'matrix') break;
    const tag = `host ${hf} v guest ${gf}`;
    const { A, B, code } = await room();
    ok((await offered(A)).includes('rebels') && (await offered(B)).includes('rebels'), `${tag}: the lobby offers the Rebels to host and guest`);
    // each picks their own side (the guest's own choice goes through the server too)
    await pick(A, 0, hf);
    if (await B.evaluate(() => Net.lobby.slots[1].faction) !== gf) await pick(B, 1, gf);
    await A.waitForFunction(([h, g]) => Net.lobby.slots[0].faction === h && Net.lobby.slots[1].faction === g, [hf, gf], { timeout: 10000 }).catch(() => {});
    const lob = await A.evaluate(() => Net.lobby.slots.map((x) => x.faction));
    ok(lob[0] === hf && lob[1] === gf, `${tag}: the lobby holds the sides chosen (${lob.join(' v ')})`);
    await begin(A, B);
    const S = serverOf(code).G;
    const sides = [await A.evaluate(() => [G.me, G.teams.map((t) => t.faction).join(' v ')]), await B.evaluate(() => [G.me, G.teams.map((t) => t.faction).join(' v ')])];
    ok(sides[0][0] === 0 && sides[1][0] === 1 && sides[0][1] === `${hf} v ${gf}` && sides[1][1] === sides[0][1] && S.teams.map((t) => t.faction).join(' v ') === sides[0][1], `${tag}: both phones and the server play ${sides[0][1]}`);
    // A Rebel order through the server: an Ore Yard. Allies v Soviets: a Power Plant each.
    const R = hf === 'rebels' ? A : gf === 'rebels' ? B : null;
    for (const P of R ? [R] : [A, B]) await P.evaluate(() => startProduction(G.teams[G.me], G.teams[G.me].faction === 'rebels' ? 'refinery' : 'power'));
    await A.waitForTimeout(2500);
    const q = S.teams.map((t) => t.queues.structure && t.queues.structure.type);
    if (R) {
      const side = await R.evaluate(() => G.me);
      ok(q[side] === 'refinery', `${tag}: the Rebel phone's order reached the server (structure queue ${q[side]})`);
      const ui = await R.evaluate(() => ({ power: getComputedStyle(document.getElementById('powerBar')).visibility, hq: nameOf('cy', G.teams[G.me].faction), noPower: noPower(G.teams[G.me]) }));
      ok(ui.noPower && ui.hq === 'Field Headquarters' && ui.power === 'hidden', `${tag}: the Rebel phone plays without power (${JSON.stringify(ui)})`);
    } else ok(q[0] === 'power' && q[1] === 'power', `${tag}: regression, both phones' orders reached the server (${q.join(', ')})`);
    out.matrix.push({ tag, sides: sides[0][1], errs: [...A.errs, ...B.errs].slice(0, 3) });
    ok(!A.errs.length && !B.errs.length, `${tag}: no page errors${A.errs.length + B.errs.length ? ' ' + JSON.stringify([...A.errs, ...B.errs].slice(0, 2)) : ''}`);
    await close(A, B);
  }

  // --- The gate ---
  if (!only || only === 'gate') {
    // (released 2026-12-12) A page without any flag is offered the Rebels.
    { const { A, B } = await room('', ''); ok((await offered(A)).includes('rebels') && (await offered(B)).includes('rebels'), 'release: a plain page is offered the Rebels'); await close(A, B); }
    // The public configuration: a server without REBELS_TEST in a child process.
    const child = spawn(process.execPath, [root + '/server/server.js'], { env: Object.assign({}, process.env, { PORT: String(PUB), REBELS_TEST: '' }), stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 2500));
    try {
      const WebSocket = require(root + '/server/node_modules/ws');
      const VERSION = require('vm').runInNewContext(require('fs').readFileSync(root + '/src/version.js', 'utf8') + '; VERSION');
      const raw = await new Promise((res) => {
        const ws = new WebSocket('ws://localhost:' + PUB), seen = [];
        ws.on('open', () => ws.send(JSON.stringify({ k: 'create', v: VERSION, name: 'Gate', gid: 'gate1', faction: 'rebels', map: 'bridge' })));
        ws.on('message', (d) => {
          const m = JSON.parse(String(d)); if (m.k !== 'lobby') return; seen.push(m.slots.map((x) => x.faction).join(' v ') + (m.rebels ? ' (rebels allowed)' : ''));
          if (seen.length === 1) ws.send(JSON.stringify({ k: 'faction', slot: 0, faction: 'rebels' }));
          if (seen.length === 1) ws.send(JSON.stringify({ k: 'setup', mode: '2v2', map: 'lakes' }));
          if (seen.length >= 3) { ws.close(); res(seen); }
        });
        setTimeout(() => { try { ws.close(); } catch (_) {} res(seen); }, 6000);
      });
      ok(raw.length >= 3 && raw.every((s) => /^rebels v/.test(s) && /allowed/.test(s)), `release: the public configuration keeps the Rebels from a raw connection, also when the room becomes a 2 v 2 (${raw.join(' | ')})`);
      const { A, B } = await room('pace=candidate', '', PUB);
      ok((await offered(A)).includes('rebels') && (await offered(B)).includes('rebels'), 'release: plain pages on the public configuration are offered the Rebels');
      await pick(A, 0, 'rebels');
      await begin(A, B);
      const pp = await Promise.all([A, B].map((P) => P.evaluate(() => G.pace + ' ' + GEN.xp.join('/') + ' drop ' + G.drop)));
      const fs2 = await Promise.all([A, B].map((P) => P.evaluate(() => G.teams.map((t) => t.faction).join(' v '))));
      ok(fs2.every((x) => /^rebels v /.test(x)), `release: the battle on the public configuration starts with the Rebels on both phones (${fs2.join(' | ')})`);
      ok(pp.every((x) => x === 'control 30/75/140/230 drop 32'), `release: a host page with ?pace=candidate (and the page's default drop, 24) on the public configuration plays at control with the 32 drop on both phones (${pp.join(' | ')})`);
      await close(A, B);
    } finally { child.kill(); }
  }

  // --- Route Posts and radar with the Rebels as the guest (host Allies, side 0; guest Rebels, side 1) ---
  async function routes() {
    const { A, B, code } = await room();
    await pick(A, 0, 'allies'); await pick(B, 1, 'rebels');
    await begin(A, B);
    const SR = serverOf(code), run = (x) => SR.run(x);
    // Staging on the server: a Barracks, a Vehicle Works, two Route Posts (the exit toward the middle of the map), four
    // Militia by the first post; the Allies have not uncovered the exit's ground.
    const ids = JSON.parse(run(`(() => {
      const T = G.teams[1], hq = buildingsOf(1).find((b) => b.type === 'cy');
      const put = (type, dx, dy) => { for (let r = 0; r < 14; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const x = hq.cx + dx + i, y = hq.cy + dy + j; if (canPlace(T, type, x, y, 1)) { const b = addBuilding(type, T, x, y); b.buildT = 1; return b; } } };
      const tw = [Math.sign(MID - hq.cx) || 1, Math.sign(MID - hq.cy) || 1];
      put('barracks', -tw[0] * 4, -tw[1] * 3); put('factory', -tw[0] * 6, tw[1] * 2);
      const p1 = put('route', tw[0] * 4, 0), p2 = put('route', tw[0] * 14, tw[1] * 10);
      for (let y = p2.cy - 4; y < p2.cy + p2.h + 4; y++) for (let x = p2.cx - 4; x < p2.cx + p2.w + 4; x++) if (inMap(x, y)) G.fog[0][idx(x, y)] = 0;
      const sq = []; for (let i = 0; i < 4; i++) { const c = cellCenter(nearestFreeCell(cellOfPos(p1.x - 10 + i * 7, p1.y + 30), 4)); sq.push(addUnit('militia', T, c.x, c.y).id); }
      routeOf(T).ready = 0;
      return JSON.stringify({ p1: p1.id, p2: p2.id, sq });
    })()`));
    await A.waitForTimeout(1200);
    // A transfer, ordered from the guest's phone. Every 0.25 s: the guest's status line, and whether the host (the
    // opponent) knows anything of the route (its own copy of the Rebel team's route, the exit post, its cue).
    const watch = async (secs, extra = '') => {
      const log = [];
      for (let i = 0; i < secs * 4; i++) {
        await B.waitForTimeout(250);
        const g = await B.evaluate(([p1]) => { const p = G.byId.get(p1); return p ? routeStatus(G.teams[G.me], p) : 'no post'; }, [ids.p1]);
        const h = await A.evaluate(([p2]) => { const b = G.byId.get(p2); return { route: !!G.teams[1].route, post: !!(b && b.alive), cue: b && b.alive && b.routeIn != null ? b.routeIn : null, t: G.t }; }, [ids.p2]);
        const sv = JSON.parse(run(`JSON.stringify({ t: G.t, rin: (G.byId.get(${ids.p2}) || {}).routeIn, back: (G.byId.get(${ids.p1}) || {}).routeIn, tr: routeOf(G.teams[1]).transit.length, g: !!routeOf(G.teams[1]).gather ${extra} })`));
        log.push({ g, h, sv });
        if (log.length > 8 && !sv.tr && !sv.g && log.slice(-6).every((x) => !x.sv.tr && !x.sv.g)) break;
      }
      return log;
    };
    const order = (sq) => B.evaluate(([sq, p1]) => commandRoute(sq.map((id) => G.byId.get(id)).filter(Boolean), G.byId.get(p1)), [sq, ids.p1]);
    const census = async () => {
      const srv = JSON.parse(run(`JSON.stringify(unitsOf(1).filter((u) => u.type === 'militia').map((u) => u.id))`));
      const gst = await B.evaluate(() => G.entities.filter((e) => e.alive && e.team === G.me && e.type === 'militia').map((e) => e.id));
      return { srv, gst, dup: gst.length - new Set(gst).size };
    };
    const seen = (log, re) => log.some((x) => re.test(x.g));
    // After a transfer: the squad is the 4 that went in; out come 4 new ones (routeEmerge makes them afresh), on the server
    // and the guest alike, no duplicates, none of the old ones left.
    const outOnce = (prev, now, sq) => { const fresh = now.srv.filter((id) => !prev.srv.includes(id)); return { fresh, ok: fresh.length === sq.length && now.srv.length === prev.srv.length && sq.every((id) => !now.srv.includes(id)) && now.gst.length === now.srv.length && now.srv.every((id) => now.gst.includes(id)) && now.dup === 0 }; };
    const regroup = (sq) => run(`(() => { const b1 = G.byId.get(${ids.p1}); for (const id of ${JSON.stringify(sq)}) { const u = G.byId.get(id); if (!u || !u.alive) continue; const c = cellCenter(nearestFreeCell(cellOfPos(b1.x, b1.y + 30), 5)); u.x = c.x; u.y = c.y; setGuard(u, u.x, u.y); } routeOf(G.teams[1]).ready = 0; })()`);
    let sq = ids.sq;
    // Parts 1-4 test the paired Route Post (gather, one transfer, recharge, ROUTE wait/stuck/room/cool 4/1/6/45). The Tunnel Network
    // replaced it on 2026-12-12 (727bd5eb, released in 2026.12.12.5; "Tunnel Network: the Route Posts' overhaul" in docs/NOTES.md:
    // one shared network, records queued at a tunnel, no gather, no transit, no recharge), so they run only on a build that still
    // has it. The network online is covered by tools/sim/tunnel-online.js (a real server session: a guest's order, its own view,
    // nothing to the opponent, capacity, call-out, forged orders) and tools/sim/tunnel-network.js (rules, blocked exits, a tunnel
    // lost with units queued, saves). Part 5 (radar) runs either way.
    const legacy = run(`Array.isArray(routeOf(G.teams[1]).transit)`) === true;
    if (!legacy) console.log('  skip routes parts 1-4 (the paired Route Post): this build has the Tunnel Network; see tunnel-online.js and tunnel-network.js');
    if (legacy) {
    const before = await census();

    // 1. A plain transfer; the defender has not uncovered the exit.
    await order(ids.sq);
    const L1 = await watch(14);
    const c1 = await census();
    ok(seen(L1, /gathering|in transit/) && seen(L1, /in transit, out in [1-6] s/), `routes, guest: the Rebel phone shows the gather and the transfer (${[...new Set(L1.map((x) => x.g))].join(' / ')})`);
    ok(seen(L1, /recharging: \d+ s/), 'routes, guest: then the recharge, counted down on the Rebel phone');
    ok(L1.every((x) => !x.h.route), 'routes, host: the opponent never receives the Rebel route\'s state');
    ok(L1.every((x) => !x.h.post && x.h.cue === null), 'routes, host without sight of the exit: neither the exit post nor its arrival cue reaches the opponent');
    // The Route Post candidate (round 10): B + C on the server (the host) and on both phones; the squad left in one transfer.
    const rv = (o) => [o.wait, o.stuck, o.room, o.cool].join('/');
    const cand = { srv: rv(JSON.parse(run('JSON.stringify(ROUTE)'))), host: rv(await A.evaluate(() => ROUTE)), guest: rv(await B.evaluate(() => ROUTE)) };
    const trips = L1.reduce((n, x, i) => n + (x.sv.tr && !(i && L1[i - 1].sv.tr) ? 1 : 0), 0);
    ok(cand.srv === '4/1/6/45' && cand.host === cand.srv && cand.guest === cand.srv && trips === 1, `routes: the candidate gather (wait/stuck/room/recharge ${cand.srv} on the server, host ${cand.host}, guest ${cand.guest}); the 4 went in one transfer (${trips})`);
    const o1 = outOnce(before, c1, sq); sq = o1.fresh;
    ok(o1.ok, `routes: the 4 Militia come out once, the same on the guest as on the server (new ${o1.fresh.length}; Militia server ${c1.srv.length}, guest ${c1.gst.length}, duplicates ${c1.dup})`);

    // 2. The defender has uncovered the exit: the cue reaches them, 2.2 s ahead of the arrival.
    run(`(() => { const b = G.byId.get(${ids.p2}); for (let y = b.cy - 4; y < b.cy + b.h + 4; y++) for (let x = b.cx - 4; x < b.cx + b.w + 4; x++) if (inMap(x, y)) G.fog[0][idx(x, y)] = 1; })()`);
    regroup(sq);
    await A.waitForTimeout(1500);
    await order(sq);
    const L2 = await watch(14, ', out: unitsOf(1).filter((u) => u.type === "militia" && Math.hypot(u.x - G.byId.get(' + ids.p2 + ').x, u.y - G.byId.get(' + ids.p2 + ').y) < 90).length');
    // (the post keeps the last transfer's time: this transfer's is the latest)
    const newest = Math.max(...L2.map((x) => x.sv.rin || 0)), rin = { rin: newest };
    const hostCue = L2.find((x) => x.h.cue != null && Math.abs(x.h.cue - newest) < 0.05);
    const firstOut = L2.find((x) => x.sv.out > 0);
    ok(hostCue && rin && Math.abs(hostCue.h.cue - rin.rin) < 0.05, `routes, host with sight of the exit: the arrival time reaches the opponent (${hostCue ? hostCue.h.cue.toFixed(2) : '-'} v the server's ${rin ? rin.rin.toFixed(2) : '-'})`);
    const lead = hostCue ? rin.rin - hostCue.h.t : null;
    ok(hostCue && firstOut && lead <= 2.2 + 0.3 && lead >= 2.2 - 0.6, `routes, host: the arrival time reaches the opponent as the 2.2 s warning starts, not before (held ${lead !== null ? lead.toFixed(1) : '-'} s ahead)`);
    const ownLead = (L2.find((x) => x.sv.rin === newest) || {}).sv;
    ok(L2.every((x) => !x.h.route), 'routes, host with sight: still nothing of the route itself (gather, transit, recharge)');
    const c2 = await census(), o2 = outOnce(c1, c2, sq); sq = o2.fresh;
    ok(o2.ok, `routes: out once again (new ${o2.fresh.length}, duplicates ${c2.dup})`);

    // 3. The exit blocked: every cell around the exit post taken until released.
    run(`(() => { const b = G.byId.get(${ids.p2}); globalThis.__blk = []; for (let y = b.cy - 2; y < b.cy + b.h + 2; y++) for (let x = b.cx - 2; x < b.cx + b.w + 2; x++) { const c = idx(x, y); if (inMap(x, y) && !G.block[c] && !G.bld[c]) { G.block[c] = 1; __blk.push(c); } }
    })()`);
    regroup(sq);
    await A.waitForTimeout(1500);
    await order(sq);
    const L3a = await watch(12);
    const blockedSeen = seen(L3a, /exit blocked/);
    const heard = await B.evaluate(() => (window.__evaHeard || []).join('|'));
    run(`for (const c of __blk) G.block[c] = 0; 0`);
    const L3b = await watch(6);
    const c3 = await census();
    ok(blockedSeen, `routes, guest: a blocked exit shows on the Rebel phone (${[...new Set(L3a.map((x) => x.g))].join(' / ')})`);
    ok(L3a.concat(L3b).every((x) => !x.h.route), 'routes, host: nothing of the blocked transfer reaches the opponent');
    const o3 = outOnce(c2, c3, sq); sq = o3.fresh;
    ok(o3.ok, `routes: once the exit is clear, out once (new ${o3.fresh.length}, duplicates ${c3.dup})`);

    // 4. The exit post destroyed in transit, survivors on: the squad turns back and comes out of the first post, once; the post's
    // survivors (a Rebel building's: Militia or a Technician) come out where it stood, are new units of their own, and reach the
    // guest once. The escape roll is forced so there are always survivors; their kind and health are left to the game.
    regroup(sq);
    await A.waitForTimeout(1500);
    await order(sq);
    await B.waitForTimeout(3000);
    const kill2 = JSON.parse(run(`JSON.stringify((() => { const b = G.byId.get(${ids.p2}), at = { x: b.x, y: b.y }, nid = G.nextId, es0 = escapeSurvivors;
      escapeSurvivors = function (bb, sold) { const mr = Math.random; let first = true; Math.random = () => (first ? ((first = false), 0.1) : mr());   // the escape roll passes
        try { return es0(bb, sold); } finally { Math.random = mr; } };
      try { if (b && b.alive) damage(b, 1e6, 'AP', null); } finally { escapeSurvivors = es0; }
      return { at, nid }; })())`));
    const L4 = await watch(10);
    const sv4 = JSON.parse(run(`JSON.stringify(unitsOf(1).filter((u) => u.id >= ${kill2.nid} && Math.hypot(u.x - ${kill2.at.x}, u.y - ${kill2.at.y}) < 6 * CELL).map((u) => ({ id: u.id, type: u.type, hp: Math.round(u.hp), max: u.maxHp })))`));
    const svIds = sv4.map((x) => x.id);
    const c4raw = await census(), c4 = { srv: c4raw.srv.filter((id) => !svIds.includes(id)), gst: c4raw.gst.filter((id) => !svIds.includes(id)), dup: c4raw.dup };
    const o4 = outOnce(c3, c4, sq);
    const p1 = JSON.parse(run(`JSON.stringify((() => { const b = G.byId.get(${ids.p1}); return ${JSON.stringify(o4.fresh)}.map((id) => G.byId.get(id)).map((u) => Math.round(Math.hypot(u.x - b.x, u.y - b.y))); })())`));
    const gsv = await B.evaluate((ids) => { const all = G.entities.filter((e) => e.alive && ids.includes(e.id)); return { n: all.length, uniq: new Set(all.map((e) => e.id)).size, mine: all.every((e) => e.team === G.me), types: all.map((e) => e.type) }; }, svIds);
    ok(seen(L4, /turning back/) || seen(L4, /build a second one/), `routes, guest: the lost exit shows on the Rebel phone (${[...new Set(L4.map((x) => x.g))].join(' / ')})`);
    ok(o4.ok && p1.length === 4 && p1.every((d) => d < 90), `routes, survivors on: the returning squad comes back out of the first post, once (new ${o4.fresh.length}, duplicates ${c4.dup}, distances from it ${p1.join(',')})`);
    ok(sv4.length >= 1 && sv4.every((x) => (x.type === 'militia' || x.type === 'technician') && x.hp < x.max) && !svIds.some((id) => o4.fresh.includes(id)),
      `routes, survivors on: the destroyed post's survivors are new Rebel units where it stood, apart from the squad (${JSON.stringify(sv4)})`);
    ok(gsv.n === sv4.length && gsv.uniq === gsv.n && gsv.mine, `routes, survivors on: the guest gets each survivor once, as its own (${JSON.stringify(gsv)})`);
    ok(L4.every((x) => !x.h.route), 'routes, host: nothing of the turned-back transfer reaches the opponent');
    }   // (legacy)

    // 5. Radar on the guest: a Radar Truck lights the minimap; losing it darkens it; a new one from the Vehicle Works lights it again.
    const lit = () => B.evaluate(() => ({ radar: hasRadar(G.teams[G.me]), trucks: unitsOf(G.me).filter((u) => u.def.radar).length }));
    run(`(() => { const hq = buildingsOf(1).find((b) => b.type === 'cy'); if (!unitsOf(1).some((u) => u.def.radar)) addUnit('rtruck', G.teams[1], hq.x + 40, hq.y + 70); })()`);
    await B.waitForTimeout(1500);
    const r1 = await lit();
    run(`for (const u of unitsOf(1).filter((u) => u.def.radar)) damage(u, 1e6, 'AP', null); 0`);
    await B.waitForTimeout(1500);
    const r2 = await lit();
    const shot2 = await B.locator('#radar').screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/guest-radar-lost.png' : undefined });
    await B.evaluate(() => startProduction(G.teams[G.me], 'rtruck'));
    await B.waitForFunction(() => unitsOf(G.me).some((u) => u.def.radar), null, { timeout: 40000 }).catch(() => {});
    await B.waitForTimeout(800);
    const r3 = await lit();
    ok(r1.radar && !r2.radar && r3.radar, `radar, guest: on with a truck, off when it is lost, on again when a new one is built (${JSON.stringify([r1, r2, r3])})`);
    ok(!A.errs.length && !B.errs.length, `routes: no page errors${A.errs.length + B.errs.length ? ' ' + JSON.stringify([...A.errs, ...B.errs].slice(0, 2)) : ''}`);
    await close(A, B);
  }
  // --- Route Posts and radar with the Rebels as the guest ---
  if ((!only || only === 'routes') && typeof routes === 'function') await routes();

  // --- (round 11) The crewed, camouflaged Rocket Emplacement online: host Allies (side 0), guest Rebels (side 1). The Allied phone
  // never gets the crew, and gets the post only while it gives itself away; the Rebel phone has the net and its three crew, their
  // ranks as the server has them; a save and load on the server keeps them.
  async function remp() {
    const { A, B, code } = await room();
    await pick(A, 0, 'allies'); await pick(B, 1, 'rebels');
    await begin(A, B);
    const SR = serverOf(code), run = (x) => SR.run(x);
    const ids = JSON.parse(run(`(() => {
      const T = G.teams[1], hq = buildingsOf(1).find((b) => b.type === 'cy'), tw = [Math.sign(MID - hq.cx) || 1, Math.sign(MID - hq.cy) || 1];
      let post = null;
      for (let r = 0; r < 14 && !post; r++) for (let j = -r; j <= r && !post; j++) for (let i = -r; i <= r && !post; i++) { const x = hq.cx + tw[0] * 7 + i, y = hq.cy + tw[1] * 7 + j; if (canPlace(T, 'remp', x, y, 1)) { post = addBuilding('remp', T, x, y); post.buildT = 1; } }
      for (let y = post.cy - 12; y < post.cy + 12; y++) for (let x = post.cx - 12; x < post.cx + 12; x++) if (inMap(x, y)) G.fog[0][idx(x, y)] = 1;   // the Allies see the ground there
      for (let i = 0; i < 10; i++) update(1 / 30);
      return JSON.stringify({ post: post.id, crew: G.entities.filter((u) => u.alive && u.inHouse === post).map((u) => u.id), tw });
    })()`));
    await A.waitForTimeout(2500);
    const look = (P) => P.evaluate((ids) => { const p = G.byId.get(ids.post); const crew = ids.crew.map((id) => G.byId.get(id)).filter((u) => u && u.alive);
      return { post: !!(p && p.alive), shown: !!(p && p.alive && !camoHidden(p, G.me)), crew: crew.length, inPost: crew.filter((u) => u.inHouse && u.inHouse.id === ids.post).length, ranks: crew.map((u) => u.rank || 0).join(',') }; }, ids);
    const h0 = await look(A), g0 = await look(B);
    ok(g0.post && g0.crew === 3 && g0.inPost === 3, `remp, guest (Rebels): the post and its three crew in it on the Rebel phone (${JSON.stringify(g0)})`);
    ok(!h0.shown && h0.crew === 0, `remp, host (Allies): hidden while idle, no crew on the Allied phone (${JSON.stringify(h0)})`);
    // An Allied helicopter flies at it; sampled every 0.2 s on the Allied phone.
    run(`(() => { const p = G.byId.get(${ids.post}), h = addUnit('heli', G.teams[0], p.x + ${ids.tw[0]} * 260, p.y + ${ids.tw[1]} * 60); h.alt = HELI_ALT; h.as = 'fly'; h.def = Object.assign({}, h.def, { weapon: null }); h.order = { type: 'move', x: p.x, y: p.y }; h.dest = { x: p.x, y: p.y }; globalThis.__h = h; return 0; })()`);
    const L = [];
    for (let i = 0; i < 200; i++) {   // (until it has been hidden on the server for 2 s: a pilot who bails out close by also gives it away, CAMO_DETECT)
      await A.waitForTimeout(200);
      const srv = JSON.parse(run(`JSON.stringify({ t: G.t, exp: !!G.byId.get(${ids.post}).exposed, shots: ${JSON.stringify(ids.crew)}.reduce((s, id) => s + ((G.byId.get(id) || {}).shots || 0), 0), heli: __h.alive })`));
      L.push({ srv, h: await look(A) });
      if (!srv.heli && L.length > 10 && L.slice(-10).every((x) => !x.srv.exp)) break;
    }
    const fired = L.find((x) => x.srv.shots > 0), shownDuring = L.filter((x) => x.srv.exp && x.srv.shots > 0).map((x) => x.h.shown), last = L[L.length - 1];
    ok(!!fired && L.every((x) => x.h.crew === 0), `remp, host: the crew fired (${fired ? fired.srv.shots : 0} shots on the server); the Allied phone never got a crew member`);
    ok(shownDuring.length && shownDuring.filter((x) => x).length >= shownDuring.length - 2, `remp, host: the post shows on the Allied phone while it fires (${shownDuring.filter((x) => x).length}/${shownDuring.length} samples)`);
    ok(!last.srv.exp && !last.h.shown, `remp, host: hidden again on the Allied phone once it stops (${JSON.stringify(last)})`);
    const srvRanks = JSON.parse(run(`JSON.stringify(${JSON.stringify(ids.crew)}.map((id) => (G.byId.get(id).rank || 0) + '/' + (G.byId.get(id).kills || 0)))`));
    const g1 = await look(B);
    ok(g1.ranks === srvRanks.map((x) => x.split('/')[0]).join(','), `remp, guest: the crew's ranks on the Rebel phone match the server's (rank/kills ${srvRanks.join(' ')}; phone ${g1.ranks})`);
    const sv = run(`(() => { const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); const p = G.byId.get(${ids.post}); return G.entities.filter((u) => u.alive && u.inHouse === p).map((u) => (u.rank || 0) + '/' + (u.kills || 0)).join(' '); })()`);
    ok(sv === srvRanks.join(' '), `remp: saved and loaded on the server, the same crew in the post (${sv})`);
    ok(!A.errs.length && !B.errs.length, `remp: no page errors${A.errs.length + B.errs.length ? ' ' + JSON.stringify([...A.errs, ...B.errs].slice(0, 2)) : ''}`);
    await close(A, B);
  }
  if (!only || only === 'remp') await remp();

  // --- General Rank online (rank.js): the Rebels as guest, then as host, against the Allies. Each phone spends its points in the General
  // Rank panel (taps) and calls a power from the sidebar and the map; the host (the game server) checks and carries out every order.
  async function generals(rebelHost) {
    // (round 5: the host's page asks for the candidate pace, ?pace=candidate; the guest's address has none)
    const { A, B, code } = await room('rebels=1&pace=candidate');
    await pick(A, 0, rebelHost ? 'rebels' : 'allies'); await pick(B, 1, rebelHost ? 'allies' : 'rebels');
    await begin(A, B);
    const SR = serverOf(code), run = (x) => SR.run(x), rs = rebelHost ? 0 : 1, as = 1 - rs, R = rebelHost ? A : B, L = rebelHost ? B : A;
    const tag = `generals, Rebels ${rebelHost ? 'host' : 'guest'}`;
    const paceOf = async () => ({ srv: run(`G.pace + ' ' + GEN.xp.join('/') + ' ' + GEN.startCharge[3]`), ph: await Promise.all([A, B].map((P) => P.evaluate(() => G.pace + ' ' + GEN.xp.join('/') + ' ' + GEN.startCharge[3]))) });
    const CAND = 'candidate 30/75/180/320 0.5';
    { const pc = await paceOf(); ok(pc.srv === CAND && pc.ph.every((x) => x === CAND), `${tag}: the host's ?pace=candidate is the battle's pace on the server and on both phones (the guest's address has none) ${JSON.stringify(pc)}`); }
    run(`(() => {
      const put = (T, type, dx, dy) => { const hq = buildingsOf(T.id).find((b) => b.type === 'cy'); for (let r = 0; r < 16; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const x = hq.cx + dx + i, y = hq.cy + dy + j; if (canPlace(T, type, x, y, 1)) { const b = addBuilding(type, T, x, y); b.buildT = 1; return b; } } };
      const Rb = G.teams[${rs}], Al = G.teams[${as}];
      for (const t of ['barracks', 'factory']) put(Rb, t, 0, 4);
      put(Rb, 'route', 4, 0); put(Rb, 'route', -5, 3);
      for (const t of ['power', 'power', 'power', 'power', 'barracks', 'factory', 'dome', 'airfield']) put(Al, t, 0, 4);
      updatePower(); genXp(Rb, 75); return 0; })()`);
    await A.waitForTimeout(1500);
    const spend = async (P, id) => {
      if (await P.evaluate(() => document.getElementById('general') ? document.getElementById('general').hidden : true)) await P.tap('#genBtn');
      // (round 3 panel: a rank tab on a phone, then the tile, then Unlock in the detail area, then Confirm)
      const rk = await P.evaluate((id) => genNode(G.teams[G.me], id).rank, id);
      if (await P.$(`#general [data-tab="${rk}"]`)) await P.tap(`#general [data-tab="${rk}"]`);
      await P.waitForSelector(`#general [data-node="${id}"]`, { timeout: 5000 }); await P.tap(`#general [data-node="${id}"]`);
      await P.waitForSelector(`#general [data-gen="${id}"]`, { timeout: 5000 });
      await P.tap(`#general [data-gen="${id}"]`); await P.waitForSelector(`#general [data-yes="${id}"]`, { timeout: 3000 });
      await P.tap(`#general [data-yes="${id}"]`); await P.waitForTimeout(1200);
    };
    await spend(R, 'fieldshop'); await spend(R, 'tunnel');
    await R.tap('#general [data-b="close"]');
    const srv = JSON.parse(run(`JSON.stringify(G.teams[${rs}].gen)`));
    const ph = await R.evaluate(() => G.teams[G.me].gen);
    ok(srv.spent.fieldshop === 1 && srv.spent.tunnel === 1 && srv.pts === 1 && ph.pts === 1 && ph.spent.tunnel === 1, `${tag}: the Rebel phone's points spent through the panel, on the server and back on the phone (${srv.pts} left)`);
    await R.evaluate(() => { spendPoint(G.teams[G.me], 'fwdexit'); spendPoint(G.teams[G.me], 'fieldshop'); });
    await R.waitForTimeout(1200);
    const srv2 = JSON.parse(run(`JSON.stringify(G.teams[${rs}].gen)`));
    ok(srv2.pts === 1 && !srv2.spent.fwdexit && srv2.spent.fieldshop === 1, `${tag}: a rank-5 choice and a bought one, sent from the phone: refused by the host`);
    // What each phone has of the other side: the opponent sees the Rebels' public rank only; the owner sees all of it, also after a reconnect.
    run(`G.teams[${rs}].credits = 9000; startResearch(G.teams[${rs}], 'fieldoptics'); 0`);
    await R.waitForTimeout(1500);
    const seen2 = await L.evaluate((i) => { const t = G.teams[i]; return { gen: t.gen, labs: Object.keys(t.labs || {}).length, powers: Object.values(t.powers || {}).some((v) => v > 0) }; }, rs);
    ok(seen2.gen && seen2.gen.pub && seen2.gen.rank === 3 && seen2.gen.pts === 0 && Object.keys(seen2.gen.spent).length === 0 && seen2.gen.xp === 0 && seen2.labs === 0 && !seen2.powers,
      `${tag}: the Allied phone has the Rebels' public rank (3) only: no XP, points, choices, research queue or power charge ${JSON.stringify(seen2.gen && { rank: seen2.gen.rank, pts: seen2.gen.pts, spent: seen2.gen.spent })}`);
    const own0 = await R.evaluate(() => { const t = G.teams[G.me]; return { pub: !!t.gen.pub, pts: t.gen.pts, spent: t.gen.spent, xp: Math.round(t.gen.xp), labs: Object.values(t.labs || {}).map((r) => r.id) }; });
    ok(!own0.pub && own0.pts === 1 && own0.spent.tunnel === 1 && own0.xp >= 75 && own0.labs.includes('fieldoptics'), `${tag}: the Rebel phone has its own unspent point, choices, XP and research queue ${JSON.stringify(own0)}`);
    await R.evaluate(() => Net.test.drop());
    await R.waitForTimeout(2500);
    await R.waitForFunction(() => !Net.waiting && Net.lobby.connected, null, { timeout: 20000 }).catch(() => {});
    await R.waitForTimeout(2000);
    const own1 = await R.evaluate(() => { const t = G.teams[G.me]; return { pub: !!t.gen.pub, pts: t.gen.pts, spent: t.gen.spent, xp: Math.round(t.gen.xp), labs: Object.values(t.labs || {}).map((r) => r.id), resyncs: Net.test.resyncs }; });
    const srv3 = JSON.parse(run(`JSON.stringify({ pts: G.teams[${rs}].gen.pts, spent: G.teams[${rs}].gen.spent, xp: Math.round(G.teams[${rs}].gen.xp), labs: Object.values(G.teams[${rs}].labs).map((r) => r.id) })`));
    ok(!own1.pub && own1.pts === srv3.pts && JSON.stringify(own1.spent) === JSON.stringify(srv3.spent) && own1.xp === srv3.xp && JSON.stringify(own1.labs) === JSON.stringify(srv3.labs),
      `${tag}: the Rebel phone dropped and reconnected: its own rank, points, choices and research restored as the host has them ${JSON.stringify(own1)}`);
    { const pc = await paceOf(); ok(pc.srv === CAND && pc.ph.every((x) => x === CAND), `${tag}: after the reconnect the pace is still the host's candidate, on the server and both phones ${JSON.stringify(pc)}`); }
    run(`G.teams[${rs}].powers.tunnel = POWERS.tunnel.charge; G.teams[${rs}].route = { ready: 0, gather: null, transit: [] }; 0`);
    const post = JSON.parse(run(`JSON.stringify((() => { const p = buildingsOf(${rs}).filter((b) => b.def.route).sort((a, b) => a.id - b.id)[0]; return { x: p.x, y: p.y, id: p.id }; })())`));
    const m0 = +run(`unitsOf(${rs}).filter((u) => u.type === 'militia' && u.gen).length`);
    await R.waitForTimeout(1200);
    await R.evaluate((p) => __ps.centerOn(p.x, p.y), post); await R.waitForTimeout(500);
    let tapped = false;
    for (const c of await R.$$('[data-type="pw:tunnel"]')) if (await c.isVisible()) { await c.tap(); tapped = true; break; }
    await R.waitForTimeout(300);
    await R.evaluate((p) => { const s = __ps.w2s(p.x, p.y); __ps.tap(s.x, s.y); }, post);
    await R.waitForTimeout(200);
    await R.evaluate(() => { const b = document.getElementById('placeOk'); if (b && !b.hidden && !b.disabled) b.click(); });
    await R.waitForTimeout(5000);
    const m1 = +run(`unitsOf(${rs}).filter((u) => u.type === 'militia' && u.gen).length`);
    const seen = await R.evaluate(() => unitsOf(G.me).filter((u) => u.type === 'militia').length);
    const srvM = +run(`unitsOf(${rs}).filter((u) => u.type === 'militia').length`);
    ok(tapped && m1 - m0 === 2 && seen === srvM, `${tag}: Tunnel Reinforcements from the sidebar and the map: ${m1 - m0} Militia out once on the server, the phone shows ${seen} of ${srvM}`);
    await spend(L, 'observers'); await L.tap('#general [data-b="close"]');
    run(`G.teams[${as}].powers.spy = POWERS.spy.charge; 0`);
    await L.waitForTimeout(1200);
    const hq = JSON.parse(run(`JSON.stringify((() => { const b = buildingsOf(${rs}).find((b) => b.type === 'cy'); return { x: b.x, y: b.y }; })())`));
    await L.evaluate((p) => __ps.centerOn(p.x, p.y), hq); await L.waitForTimeout(500);
    let lt = false;
    for (const c of await L.$$('[data-type="pw:spy"]')) if (await c.isVisible()) { await c.tap(); lt = true; break; }
    await L.waitForTimeout(300);
    await L.evaluate((p) => { const s = __ps.w2s(p.x, p.y); __ps.tap(s.x, s.y); }, hq); await L.waitForTimeout(200);
    await L.evaluate(() => { const b = document.getElementById('placeOk'); if (b && !b.hidden && !b.disabled) b.click(); });
    await L.waitForTimeout(1500);
    ok(lt && +run(`G.entities.filter((u) => u.alive && u.flight && u.flight.key === 'spy' && u.team === ${as}).length`) === 1 && +run(`G.teams[${as}].powers.spy`) < 5, `${tag}: the Allied phone bought Recon Flight and launched it from the sidebar and the map`);
    run(`genXp(G.teams[${as}], 400); spendPoint(G.teams[${as}], 'heavybomb'); G.teams[${as}].powers.bomb = POWERS.bomb.charge; launchPower(G.teams[${as}], 'bomb', ${hq.x}, ${hq.y}); 0`);
    await A.waitForTimeout(1500);
    const cues = await Promise.all([R, L].map((P) => P.evaluate(() => G.effects.some((f) => f.type === 'warn' && f.shape === 'line'))));
    ok(cues[0] && cues[1], `${tag}: the bombing corridor's cue reaches the target (the Rebel phone: ${cues[0]}) and the caster (the Allied phone: ${cues[1]})`);
    // (round 6) The drop rule: the pages' default, 24, is the battle's on the server and both phones; the Allied phone buys Improved Drop II
    // through its panel, has the Airborne division, and the count it shows (panel and paraDropText) is what lands when it calls a drop.
    { const dr = { srv: run('G.drop'), ph: await Promise.all([A, B].map((P) => P.evaluate(() => G.drop))) };
      ok(dr.srv === '24' && dr.ph.every((x) => x === '24'), `${tag}: the drop rule is 24 on the server and both phones ${JSON.stringify(dr)}`); }
    await spend(L, 'para');
    run(`G.teams[${as}].upgrades = G.teams[${as}].upgrades || {}; G.teams[${as}].upgrades.para2 = true; G.teams[${as}].powers.para = POWERS.para.charge; 0`);
    await L.waitForTimeout(1500);
    const shown = await L.evaluate(() => { const t = G.teams[G.me]; const own = document.querySelector('#general .gr-now'); return { text: paraDropText(t), panel: own ? own.textContent : '' }; });
    await L.tap('#general [data-b="close"]');
    const home = JSON.parse(run(`JSON.stringify((() => { const b = buildingsOf(${as}).find((b) => b.type === 'cy'); const mx = MAP / 2; return { x: (b.cx + (mx - b.cx) * 0.25) * CELL, y: (b.cy + (mx - b.cy) * 0.25) * CELL }; })())`));
    run(`var dropIds = new Set(G.entities.map((e) => e.id)); 0`);
    await L.evaluate((p) => __ps.centerOn(p.x, p.y), home); await L.waitForTimeout(500);
    let pt = false;
    for (const c of await L.$$('[data-type="pw:para"]')) if (await c.isVisible()) { await c.tap(); pt = true; break; }
    await L.waitForTimeout(300);
    await L.evaluate((p) => { const s = __ps.w2s(p.x, p.y); __ps.tap(s.x, s.y); }, home); await L.waitForTimeout(200);
    await L.evaluate(() => { const b = document.getElementById('placeOk'); if (b && !b.hidden && !b.disabled) b.click(); });
    await L.waitForTimeout(16000);
    const landed = +run(`G.entities.filter((e) => !dropIds.has(e.id) && e.team === ${as} && e.gen && e.kind !== 'bld' && UNIT_DEFS[e.type] && !UNIT_DEFS[e.type].air).length`);
    const onPhone = await L.evaluate(() => unitsOf(G.me).filter((u) => u.gen && UNIT_DEFS[u.type] && !UNIT_DEFS[u.type].air).length);
    const n = +(shown.text.match(/\d+/) || [0])[0];
    ok(pt && n === 22 && shown.panel.includes('22 → 24 soldiers with Airborne') && landed === 22 && onPhone === 22,
      `${tag}: the Allied phone (${rebelHost ? 'guest' : 'host'}) shows "${shown.panel}" and called a drop: ${landed} landed on the server, ${onPhone} on its screen`);
    // A save and load of the battle on the server (as a saved co-op battle is made again: SaveGame.freeze, SaveGame.adopt): the pace kept.
    const sv = run(`(() => { const st = SaveGame.freeze(G), xp = G.teams[${rs}].gen.xp; genPaceSet('control'); SaveGame.adopt(st, MAP); return G.pace + ' ' + GEN.xp.join('/') + ' ' + GEN.startCharge[3] + ' ' + (G.teams[${rs}].gen.xp === xp) + ' ' + G.drop; })()`);
    ok(sv === CAND + ' true 24', `${tag}: saved and loaded on the server: the pace is still candidate and the drop rule 24 (${sv})`);
    // (round 6, changed 2026-12-15) The playtest record is private now (rank.js ptOn): the server never keeps it, so no phone gets one
    // and neither debrief shows a Playtest record.
    const srvPt = run('JSON.stringify(G.log.pt || null)');
    run(`endBattle(G.teams[${as}].ally, 'quit'); 0`);
    await A.waitForTimeout(8000);
    const after = await Promise.all([A, B].map((P) => P.evaluate(() => { const d = document.querySelector('#debrief .db-pt'); return { pt: !!G.log.pt, shown: !!d && !d.hidden }; })));
    ok(srvPt === 'null' && after.every((x) => !x.pt && !x.shown), `${tag}: no playtest record on the server or either phone, none in either debrief (${srvPt.slice(0, 40)} ${JSON.stringify(after)})`);
    ok(!A.errs.length && !B.errs.length, `${tag}: no page errors${A.errs.length + B.errs.length ? ' ' + JSON.stringify([...A.errs, ...B.errs].slice(0, 2)) : ''}`);
    await close(A, B);
  }
  if (!only || only === 'generals') { await generals(false); await generals(true); }

  await b.close();
  console.log(fails ? `FAIL (${fails})` : 'PASS');
  process.exit(fails ? 1 : 0);
})();
