const { chromium } = require('playwright');
// The Tunnel Network online, in a real session (release candidate 2.10): the dedicated server runs in this process (server/server.js),
// two pages host and join through it over WebSocket and start a battle; side B gets Rebel tunnels and soldiers on the server. Then:
//   1 B sends soldiers in with a destination the ordinary way (commandRoute from its own page): the server's network holds them, they
//     come out at the destination, and B's copy shows them;
//   2 B's view of its network (routeView in its snapshots): its own records and capacity; A's copy is told nothing of it;
//   3 capacity on the server: 12 soldiers for 10 places, the rest waiting; B calls them out (commandTunnelOut) and the rest go in;
//   4 what a modified client could send (Net.test.raw): A's units into B's tunnel, B's units into A's tunnel, a destination that is A's
//     tunnel, commandTunnelOut / Hold for A's side or at A's tunnel, bad ids; the server ignores each.
// node tools/sim/tunnel-online.js <repo>
(async () => {
  const [root] = process.argv.slice(2);
  process.env.PORT = '18479'; process.env.WAIT_LIMIT = '60';
  const { rooms } = require(root + '/server/server.js');
  const Room = () => [...rooms.values()][0];
  const b = await chromium.launch();
  const open = async (tag) => {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    p.errs = []; p.on('pageerror', (e) => p.errs.push(tag + ': ' + e.message));
    await p.route(/fonts|supabase\.co/, (r) => r.abort());
    await p.goto('file://' + root + '/index.html?server=' + encodeURIComponent('ws://localhost:18479'));
    await p.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); });
    await p.click('#onlineBtn');
    return p;
  };
  let bad = 0; const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'BAD  ') + msg); if (!ok) bad++; };
  const A = await open('A'), B = await open('B');
  await A.click('[data-on=host]');
  await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected);
  const code = await A.evaluate(() => Net.lobby.code);
  await B.click(`[data-on=joinroom][data-v="${code}"]`, { timeout: 15000 });
  await A.waitForSelector('[data-on=start]', { timeout: 15000 });
  await A.click('[data-on=start]');
  for (const P of [A, B]) await P.waitForFunction(() => Net.role === 'guest' && G.entities.length > 0, null, { timeout: 90000 });   // (the battle waits for both pages to load its art: net.js boot)
  const sa = await A.evaluate(() => G.me), sb = await B.evaluate(() => G.me);
  check(sa !== sb && await A.evaluate(() => Net.lobby.via) === 'server', `a real session through the game server (sides ${sa} and ${sb})`);
  const run = (s) => Room().run(s), wait = (ms = 700) => A.waitForTimeout(ms);
  // The scene, made on the server: B has two tunnels near its yard (finished, guns off), 4 soldiers; A has one tunnel and 2 soldiers.
  const sc = run(`(() => { const yard = (s) => { const e = G.entities.find((e) => e.alive && e.team === s && e.type === 'cy') || G.entities.find((e) => e.alive && e.team === s && e.type === 'mcv') || G.entities.find((e) => e.alive && e.team === s); return { cx: e.cx != null ? e.cx : cellX(cellOfPos(e.x, e.y)), cy: e.cy != null ? e.cy : cellY(cellOfPos(e.x, e.y)) }; };   // (a battle may start with an MCV, not a yard)
    const tun = (s, dx, dy) => { const y = yard(s); for (let d = 0; d < 12; d++) for (let k = -d; k <= d; k++) for (const [ax, ay] of [[k, -d], [k, d], [-d, k], [d, k]]) { const cx = y.cx + dx + ax, cy = y.cy + dy + ay;
      if (canPlace(G.teams[s], 'route', cx, cy, 0) || (inMap(cx, cy) && [0, 1, 2].every((i) => [0, 1, 2].every((j) => freeCell(idx(cx + i, cy + j)))))) { const b = addBuilding('route', G.teams[s], cx, cy); b.buildT = 1; b.def = Object.assign({}, b.def, { weapon: null }); return b; } } };
    const T1 = tun(${sb}, 6, 6), T2 = tun(${sb}, -10, 8), TA = tun(${sa}, 6, 6);
    const mk = (type, s, near, n) => { const out = []; for (let i = 0; i < n; i++) { const c = nearestFreeCell(cellOfPos(near.x + 50 + (i % 4) * 18, near.y + 60 + Math.floor(i / 4) * 18), 10), p = cellCenter(c); const u = addUnit(type, G.teams[s], p.x, p.y); setGuard(u, u.x, u.y); out.push(u.id); } return out; };
    for (const s of [${sa}, ${sb}]) for (let c = 0; c < G.fog[s].length; c++) G.fog[s][c] = 1;
    return { T1: T1.id, T2: T2.id, TA: TA.id, mine: mk('militia', ${sb}, T1, 4), foe: mk('rifle', ${sa}, TA, 2) }; })()`);
  await wait(1500);
  const seen = await B.evaluate((s) => [s.T1, s.T2, ...s.mine].every((id) => G.byId.get(id)), sc);
  check(seen, `the scene reached B's copy: two tunnels and four soldiers of its own`);
  const net = () => run(`JSON.stringify({ n: (G.teams[${sb}].route && G.teams[${sb}].route.net || []).map((r) => [r.type, r.go]), used: tunnelUsed(G.teams[${sb}]), a: (G.teams[${sa}].route && G.teams[${sa}].route.net || []).length })`);
  // 1 In with a destination, the ordinary way.
  await B.evaluate((s) => { commandRoute(s.mine.map((id) => G.byId.get(id)), G.byId.get(s.T1), s.T2); }, sc);
  let n1 = null; for (let i = 0; i < 40; i++) { await wait(500); n1 = JSON.parse(net()); if (n1.n.length === 4) break; }
  check(n1.n.length === 4 && n1.n.every((r) => r[1] === sc.T2) && n1.used === 4, `B's order through the server: 4 underground, queued for its other tunnel (${JSON.stringify(n1)})`);
  // 2 B's view of it; A is told nothing.
  // (B's copy follows the server one snapshot behind: wait for it to catch up, a second or two at most, before the trip ends)
  let vb = null; for (let i = 0; i < 12; i++) { vb = await B.evaluate(() => { const r = G.teams[G.me].route; return r && r.view ? { n: r.net.length, cap: r.cap, go: r.net.map((x) => x.go) } : null; }); if (vb && vb.n === 4) break; await A.waitForTimeout(150); }
  const va = await A.evaluate((sb) => { const t = G.teams[sb]; return t && t.route ? JSON.stringify(t.route).length : 0; }, sb);
  check(vb && vb.n === 4 && vb.cap === 10 && vb.go.every((g) => g === sc.T2), `B's copy shows its own network: ${JSON.stringify(vb)}`);
  check(!va, `A's copy holds nothing of B's network (${va})`);
  let out = null; for (let i = 0; i < 40; i++) { await wait(500); out = run(`(${JSON.stringify(sc.mine)}).map((id) => { const u = G.entities.find((e) => e.alive && e.team === ${sb} && e.type === 'militia' && Math.hypot(e.x - G.byId.get(${sc.T2}).x, e.y - G.byId.get(${sc.T2}).y) < CELL * 5); return !!u; }).length && G.entities.filter((e) => e.alive && e.team === ${sb} && e.type === 'militia' && Math.hypot(e.x - G.byId.get(${sc.T2}).x, e.y - G.byId.get(${sc.T2}).y) < CELL * 5).length`); if (out === 4) break; }
  check(out === 4 && JSON.parse(net()).n.length === 0, `all four came out at the destination on the server (${out})`);
  await wait(1200);
  const outB = await B.evaluate((s) => { const T2 = G.byId.get(s.T2); return G.entities.filter((e) => e.alive && e.team === G.me && e.type === 'militia' && Math.hypot(e.x - T2.x, e.y - T2.y) < CELL * 5).length; }, sc);
  check(outB === 4, `and B's copy shows them there (${outB})`);
  // 3 Capacity on the server: 12 more soldiers for 10 places; then B calls them out at T2 and the rest go in.
  const more = run(`(() => { const T1 = G.byId.get(${sc.T1}), ids = []; for (let i = 0; i < 12; i++) { const c = nearestFreeCell(cellOfPos(T1.x + 40 + (i % 4) * 18, T1.y + 70 + Math.floor(i / 4) * 18), 12), p = cellCenter(c); const u = addUnit('militia', G.teams[${sb}], p.x, p.y); setGuard(u, u.x, u.y); ids.push(u.id); } return ids; })()`);
  await wait(1200);
  await B.evaluate((ids) => { const T1 = G.entities.find((e) => e.alive && e.team === G.me && e.type === 'route' && e.id === Math.min(...G.entities.filter((x) => x.alive && x.team === G.me && x.type === 'route').map((x) => x.id))); commandRoute(ids.map((id) => G.byId.get(id)).filter(Boolean), T1); }, more);
  let n3 = null, peak = 0; for (let i = 0; i < 40; i++) { await wait(500); n3 = JSON.parse(net()); peak = Math.max(peak, n3.used); if (n3.used === 10 && i > 10) break; }
  const waiting = run(`(${JSON.stringify(more)}).filter((id) => { const u = G.byId.get(id); return u && u.alive && u.order.type === 'route'; }).length`);
  check(peak === 10 && n3.used === 10 && waiting === 2, `capacity on the server: 10 of 12 in, never more (peak ${peak}), 2 waiting by the tunnel (${waiting})`);
  const vb3 = await B.evaluate(() => { const r = G.teams[G.me].route; return r ? r.net.length : -1; });
  check(vb3 === 10, `B's copy shows 10 underground (${vb3})`);
  await B.evaluate((s) => { commandTunnelOut(G.teams[G.me], s.T2, 'all'); }, sc);
  const nearT2 = () => run(`G.entities.filter((e) => e.alive && e.team === ${sb} && e.type === 'militia' && Math.hypot(e.x - G.byId.get(${sc.T2}).x, e.y - G.byId.get(${sc.T2}).y) < CELL * 6).length`);
  const waitN = () => run(`(${JSON.stringify(more)}).filter((id) => { const u = G.byId.get(id); return u && u.alive && u.order.type === 'route'; }).length`);
  let done = null, peak2 = 0; for (let i = 0; i < 80; i++) { await wait(500); done = JSON.parse(net()); peak2 = Math.max(peak2, done.used); if (!waitN() && done.n.every((r) => !r[1]) && done.n.length + nearT2() === 16) break; }
  const at2 = nearT2();
  check(!waitN() && peak2 <= 10 && done.n.every((r) => !r[1]) && done.n.length + at2 === 16, `B calls all out at its other tunnel: the 10 come out, the 2 who waited go in as places free (never over 10, peak ${peak2}); ${at2} at the far tunnel, ${done.n.length} still underground with no exit chosen`);
  // 4 A modified client. Each time the server's networks are as they were.
  const raw = async (P, o) => { await P.evaluate((m) => Net.test.raw(m), o); await wait(400); };
  const E = (id) => ({ $e: id });
  const spare = run(`G.entities.filter((e) => e.alive && e.team === ${sb} && e.type === 'militia').slice(0, 3).map((e) => e.id)`);
  const s0 = net(), foe0 = run(`(${JSON.stringify(sc.foe)}).map((id) => G.byId.get(id).order.type).join()`);
  await raw(B, { k: 'c', f: 'commandRoute', a: [sc.foe.map(E), E(sc.T1), 0] });
  await raw(B, { k: 'c', f: 'commandRoute', a: [[E(spare[0])], E(sc.TA), 0] });
  await raw(B, { k: 'c', f: 'commandRoute', a: [[E(spare[1])], E(sc.T1), sc.TA] });
  await raw(B, { k: 'c', f: 'commandTunnelOut', a: [{ $t: sa }, sc.TA, 'all'] });
  await raw(B, { k: 'c', f: 'commandTunnelOut', a: [{ $t: sb }, sc.TA, 'all'] });
  await raw(B, { k: 'c', f: 'commandTunnelHold', a: [{ $t: sa }, sc.TA, 'all'] });
  await raw(B, { k: 'c', f: 'commandTunnelOut', a: [{ $t: sb }, 999999, 'all'] });
  await raw(B, { k: 'c', f: 'commandRoute', a: [[E(spare[2])], E(999999), 'x'] });
  await wait(1500);
  const s1 = net(), foe1 = run(`(${JSON.stringify(sc.foe)}).map((id) => G.byId.get(id).order.type).join()`);
  const m1 = run(`[${spare[0]}, ${spare[1]}, ${spare[2]}].map((id) => { const u = G.byId.get(id); return u && u.alive ? u.order.type : 'gone'; }).join()`);
  check(s1 === s0 && foe1 === foe0, `forged tunnel orders (another side's units, another side's tunnel as entrance or destination, another side's network, bad ids): ignored (${s1})`);
  check(spare.length === 3 && !/route|gone/.test(m1), `B's soldiers above ground, named with A's tunnel or a bad id, were given no route order (${m1})`);
  const live = run(`G.t`) > 0 && run(`!!(G && G.teams)`);
  check(live, 'the server keeps running');
  const errs = A.errs.concat(B.errs);
  check(!errs.length, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
  await b.close();
  console.log(bad ? `FAIL (${bad})` : 'PASS');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); console.log('FAIL'); process.exit(1); });
