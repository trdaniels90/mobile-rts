const { chromium } = require('playwright');
// Online command security and fog fairness, in a real host-and-guest session: the dedicated server runs in this process
// (server/server.js), two pages (PC-sized) host and join through it over WebSocket and start a battle. Then one of them:
//   1 uses the new commands the ordinary way (Smart Area Attack, a stance, Release to Auto Dispatch) and the server carries them out;
//   2 sends what a modified client could (Net.test.raw): orders for the other side's units, a target it was never shown, allied and
//     neutral targets, the same unit many times, invalid ids, malformed payloads, an oversized list, an invalid stance, a dead unit;
//     the server ignores each, and keeps running;
//   3 is never told about an enemy unit in ground it has not uncovered (the snapshots' rule, unchanged).
// node tools/sim/online-commands.js <repo>
(async () => {
  const [root] = process.argv.slice(2);
  const PORT = process.env.TEST_PORT || '18473';   // (TEST_PORT: another free port when 18473 is taken)
  process.env.PORT = PORT; process.env.WAIT_LIMIT = '60';
  const { rooms } = require(root + '/server/server.js');
  const R = () => [...rooms.values()][0];
  const b = await chromium.launch();
  const open = async (tag) => {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    p.errs = []; p.on('pageerror', (e) => p.errs.push(tag + ': ' + e.message));
    await p.route(/fonts|supabase\.co/, (r) => r.abort());
    await p.goto('file://' + root + '/index.html?server=' + encodeURIComponent('ws://localhost:' + PORT));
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
  // (The battle is held until both pages have loaded its art, net.js boot / server.js R.boot, BOOT_LIMIT 60 s: headless loading
  // takes 10-25 s, more under load, so wait 90 s. Then each deploys its Mobile Construction Yard: the server gives the real start,
  // 2026-12-13, "C&C-style start" in docs/NOTES.md; DEPLOY is deployFob, a guest order through netcore. The scene needs the yards.)
  for (const P of [A, B]) await P.waitForFunction(() => Net.role === 'guest' && G.entities.length > 0, null, { timeout: 90000 });
  for (const P of [A, B]) await P.evaluate(() => { const m = G.entities.find((e) => e.alive && e.team === G.me && e.type === 'mcv'); if (m) deployFob(m); });
  for (const P of [A, B]) await P.waitForFunction(() => G.entities.some((e) => e.alive && e.team === G.me && e.type === 'cy'), null, { timeout: 30000 });
  const sa = await A.evaluate(() => G.me), sb = await B.evaluate(() => G.me);
  check(sa !== sb && await A.evaluate(() => Net.lobby.via) === 'server', `a real session: two clients in one battle through the game server (sides ${sa} and ${sb}; each page is a guest of the server's world)`);
  const run = (s) => R().run(s), wait = (ms = 700) => A.waitForTimeout(ms);
  // The scene, made on the server: B gets four tanks; A gets three tanks in ground B has uncovered (beside B's yard) and one beside its own yard, in ground B has not.
  const sc = run(`(() => { const cyB = G.entities.find((e) => e.alive && e.team === ${sb} && e.type === 'cy'), cyA = G.entities.find((e) => e.alive && e.team === ${sa} && e.type === 'cy');
    const near = (x, y) => { const c = nearestFreeCell(cellOfPos(x, y), 10), p = cellCenter(c); return p; };
    const mk = (type, side, x, y) => { const p = near(x, y), u = addUnit(type, G.teams[side], p.x, p.y); u.hp = u.maxHp = 1e6; return u; };
    const mine = [0, 1, 2, 3].map((i) => mk('mtank', ${sb}, cyB.x + 60 + i * 30, cyB.y + 150)), seen = [0, 1, 2].map((i) => mk('mtank', ${sa}, cyB.x + 60 + i * 30, cyB.y + 260));
    const hid = mk('mtank', ${sa}, cyA.x + 80, cyA.y + 120);
    const house = G.entities.find((e) => e.alive && e.kind === 'bld' && e.team === undefined);
    return { mine: mine.map((u) => u.id), seen: seen.map((u) => u.id), hid: hid.id, hidFog: G.fog[${sb}][cellOfPos(hid.x, hid.y)], seenFog: seen.map((u) => G.fog[${sb}][cellOfPos(u.x, u.y)]), house: house ? house.id : null, cyA: cyA.id }; })()`);
  await wait(1500);
  sc.seenFog = run(`(${JSON.stringify(sc.seen)}).map((id) => { const u = G.byId.get(id); return G.fog[${sb}][cellOfPos(u.x, u.y)]; })`);
  check(sc.hidFog === 0 && sc.seenFog.every((v) => v), `the scene: three enemy tanks in ground side ${sb} has uncovered, one in ground it has not (fog ${sc.hidFog})`);
  // 3 Fog fairness: B's copy has the three, never the hidden one.
  const copy = await B.evaluate((s) => ({ seen: s.seen.filter((id) => G.byId.get(id)).length, hid: !!G.byId.get(s.hid), any: G.entities.some((e) => e.id === s.hid) }), sc);
  check(copy.seen === 3 && !copy.hid && !copy.any, `fog fairness: the guest's copy holds the three enemies it is shown (${copy.seen}/3) and nothing of the one it is not (${copy.hid})`);
  // 1 The new commands, the ordinary way.
  const st = (ids) => run(`(${JSON.stringify(ids)}).map((id) => { const u = G.byId.get(id); return u && u.alive ? { o: u.order.type, area: u.order.area || 0, tg: u.order.target ? u.order.target.id : (u.target ? u.target.id : 0), st: stanceOf(u), ctl: unitControl(u), x: Math.round(u.order.x || 0), y: Math.round(u.order.y || 0) } : null; })`);
  await B.evaluate((s) => { commandAreaAttack(s.mine.map((id) => G.byId.get(id)), s.seen.map((id) => G.byId.get(id))); }, sc); await wait();
  let s1 = st(sc.mine); const eng = run(`Object.values(G.saa || {}).map((A) => ({ side: A.side, ids: A.ids.length }))`);
  check(s1.every((u) => u.o === 'attack' && u.area && sc.seen.includes(u.tg)) && eng.length === 1 && eng[0].side === sb && eng[0].ids === 3, `Smart Area Attack from the guest: the server gives all four an attack in one engagement of 3 targets (${JSON.stringify(eng)})`);
  await B.evaluate((s) => { setStance(s.mine.map((id) => G.byId.get(id)), 'hold'); }, sc); await wait();
  check(st(sc.mine).every((u) => u.st === 'hold'), 'a stance from the guest: all four on Hold Position on the server');
  run(`(${JSON.stringify(sc.seen)}).forEach((id) => { const u = G.byId.get(id); u.cstance = 'holdfire'; u.manual = true; u.reserve = true; })`); await wait(900);
  const told = await B.evaluate((s) => ({ own: s.mine.map((id) => G.byId.get(id).cstance), foe: s.seen.map((id) => { const u = G.byId.get(id); return [u.cstance, u.manual, u.reserve, u.staged, u.saaBan].filter((v) => v !== undefined && v !== null).length; }) }), sc);
  check(told.own.every((v) => v === 'hold') && told.foe.every((n) => n === 0), `what the guest is told: its own units' stance (${told.own}), so its STANCE button reads right; nothing of the stance or control state of the enemy tanks it sees (${told.foe})`);
  run(`(${JSON.stringify(sc.seen)}).forEach((id) => { const u = G.byId.get(id); delete u.cstance; u.manual = false; u.reserve = false; })`);
  await B.evaluate((s) => { commandStop(s.mine.map((id) => G.byId.get(id))); setStance(s.mine.map((id) => G.byId.get(id)), 'guard'); }, sc); await wait();
  await B.evaluate((s) => { commandGuard(s.mine.map((id) => G.byId.get(id)), G.byId.get(s.mine[0]).x, G.byId.get(s.mine[0]).y); }, sc); await wait();
  const before = st(sc.mine); await B.evaluate((s) => { commandRelease(s.mine.map((id) => G.byId.get(id))); }, sc); await wait();
  check(before.every((u) => u.ctl === 'manual') && st(sc.mine).every((u) => u.ctl === 'auto'), `Release to Auto Dispatch from the guest: manual (${before.map((u) => u.ctl)}) to automatic (${st(sc.mine).map((u) => u.ctl)}) on the server`);
  // 2 What a modified client could send. Each time: the server's state is as it was.
  const raw = async (o) => { await B.evaluate((m) => Net.test.raw(m), o); await wait(350); };
  const E = (id) => ({ $e: id }), units = sc.mine.map(E);
  await B.evaluate((s) => { commandStop(s.mine.map((id) => G.byId.get(id))); }, sc); await wait();
  for (let i = 0; i < 40 && !st(sc.mine).every((u) => u.o === 'guard'); i++) await wait(500);   // (settled, so a change below is an order that got through)
  const foe = () => JSON.stringify(st(sc.seen.concat(sc.hid)).map((u) => [u.o, u.area, u.st, u.ctl])), own = () => JSON.stringify(st(sc.mine).map((u) => [u.o, u.area, u.st]));   // (order, engagement, stance: a move, an attack or a stance that got through shows here)
  let f0 = foe(), o0 = own();
  await raw({ k: 'c', f: 'commandMove', a: [sc.seen.concat(sc.hid).map(E), 100, 100] });
  await raw({ k: 'c', f: 'commandStop', a: [sc.seen.map(E)] });
  await raw({ k: 'c', f: 'setStance', a: [sc.seen.map(E), 'holdfire'] });
  await raw({ k: 'c', f: 'commandRelease', a: [sc.seen.map(E)] });
  await raw({ k: 'c', f: 'sellStructure', a: [E(sc.cyA)] });
  check(foe() === f0 && run(`!!(G.byId.get(${sc.cyA}) && G.byId.get(${sc.cyA}).alive && !(G.byId.get(${sc.cyA}).sellT > 0))`), 'ownership: move, stop, stance and release for the other side\'s units, and selling its yard: nothing changed');
  await raw({ k: 'c', f: 'commandAttack', a: [units, E(sc.hid)] });
  await raw({ k: 'c', f: 'commandAreaAttack', a: [units, [E(sc.hid)]] });
  check(own() === o0 && run(`Object.keys(G.saa || {}).filter((k) => G.saa[k].ids.includes(${sc.hid})).length`) === 0 && !st(sc.mine).some((u) => u.tg === sc.hid), 'visibility: an attack and an area attack on the unit it was never shown (its id guessed): no order, no engagement');
  await raw({ k: 'c', f: 'commandAttack', a: [units, E(sc.mine[1])] });
  await raw({ k: 'c', f: 'commandAreaAttack', a: [units, [E(sc.mine[2]), E(sc.mine[3])].concat(sc.house ? [E(sc.house)] : [])] });
  if (sc.house) await raw({ k: 'c', f: 'commandAttack', a: [units, E(sc.house)] });
  check(own() === o0, `allied and neutral targets: an attack on its own tank, an area attack on its own tanks${sc.house ? ' and a neutral house' : ''}: no order`);
  for (const a of ['x', null, 5, {}, [[units], 1, 2], [units, 'abc', 5], [units, 1e999, 5], [units, { $e: 'x' }], [[{ $e: 999999 }, { $e: -1 }, { $e: null }, null, 7, 'q'], 50, 50], [units, 1, 2, 3, 4, 5, 6, 7, 8, 9]])
    await raw({ k: 'c', f: 'commandMove', a });
  for (const f of [5, null, '__proto__', 'constructor', 'toString', 'eval', 'newWorld', 'endBattle', 'x'.repeat(5000)]) await raw({ k: 'c', f, a: [units, 100, 100] });
  await raw({ k: 'c' }); await raw({ k: 'c', f: 'commandMove' });
  if (own() !== o0 || foe() !== f0) console.log('     was', o0, f0, 'now', own(), foe());
  check(own() === o0 && foe() === f0, 'malformed payloads and invalid ids (no arguments, a list in a list, a word or infinity for a place, ids that do not exist, ten arguments, commands that are not on the list): nothing changed');
  await raw({ k: 'c', f: 'commandMove', a: [Array.from({ length: 5000 }, (_, i) => E(sc.mine[i % 4])), 300, 300] });
  check(own() === o0, 'an oversized list (5000 entries): dropped whole');
  for (const s of ['berserk', '', null, 7, { $e: sc.mine[0] }, ['hold'], 'x'.repeat(200)]) await raw({ k: 'c', f: 'setStance', a: [units, s] });
  check(own() === o0, 'invalid stances (unknown name, empty, a number, an object, a list, a long string): the stance stays guard');
  const dup = Array.from({ length: 60 }, (_, i) => E(sc.mine[i % 4]));
  await raw({ k: 'c', f: 'commandAreaAttack', a: [dup, Array.from({ length: 90 }, (_, i) => E(sc.seen[i % 3]))] });
  s1 = st(sc.mine); const eng2 = run(`Object.values(G.saa || {}).map((A) => ({ ids: A.ids.length, units: G.entities.filter((u) => u.alive && u.kind === 'unit' && u.order.area === A.id).length }))`);
  check(own() === o0 && eng2.length === 0, `duplicates (each unit 15 times, each target 30 times): refused whole, since Round 3 a repeated entity is a malformed order (engagements ${JSON.stringify(eng2)})`);
  await raw({ k: 'c', f: 'commandAreaAttack', a: [units, sc.seen.map(E)] });
  s1 = st(sc.mine); const eng3 = run(`Object.values(G.saa || {}).map((A) => ({ ids: A.ids.length, units: G.entities.filter((u) => u.alive && u.kind === 'unit' && u.order.area === A.id).length }))`);
  check(s1.every((u) => u.o === 'attack') && eng3.length === 1 && eng3[0].ids === 3 && eng3[0].units === 4, `the same order written properly straight after: one engagement of 3 targets and 4 units (${JSON.stringify(eng3)})`);
  await B.evaluate((s) => { commandStop(s.mine.map((id) => G.byId.get(id))); }, sc); await wait();
  run(`(() => { const u = G.byId.get(${sc.mine[3]}); u.hp = 0; u.alive = false; const t = G.byId.get(${sc.seen[2]}); t.hp = 0; t.alive = false; })()`); await wait(300);
  await raw({ k: 'c', f: 'commandMove', a: [[E(sc.mine[3])], 400, 400] });
  await raw({ k: 'c', f: 'commandAttack', a: [units, E(sc.seen[2])] });
  await raw({ k: 'c', f: 'commandAreaAttack', a: [units, [E(sc.seen[2])]] });
  check(st(sc.mine.slice(0, 3)).every((u) => u.o !== 'attack') && run('Object.keys(G.saa || {}).length') <= 1, 'dead units: an order for a unit that just died, and attacks on a target that just died: nothing');
  // Aftermath on a guest: tanks die on the server where the guest sees them; its copy gets what they leave, and it expires there.
  const made = run(`(() => { const cyB = G.entities.find((e) => e.alive && e.team === ${sb} && e.type === 'cy'); const us = []; for (let i = 0; i < 8; i++) { const p = cellCenter(nearestFreeCell(cellOfPos(cyB.x + 40 + i * 28, cyB.y + 200), 10)); us.push(addUnit('mtank', G.teams[${sa}], p.x, p.y)); } return us.map((u) => u.id); })()`);
  await wait(900); const killT = run('G.t'); run(`(${JSON.stringify(made)}).forEach((id) => kill(G.byId.get(id), null))`); await wait(1500);
  const amS = run('(G.aftermath || []).length');
  // (Every item: a life, and a birth time on the battle clock, not after now. The list also holds older things than the eight
  // tanks' since weapon fire leaves aging scars and pits, 22c59364 Round 3, after this check was written: the first version
  // required every birth time within 30 s of now, which the scars of the fighting earlier in the test are not.)
  const amG = await B.evaluate((killT) => { const L = G.aftermath || [], n = L.length, wrecks = L.filter((a) => a.k === 'wreck').length;
    const ok = (a) => a.life > 0 && a.life < 2000 && a.t0 >= 0 && a.t0 <= G.t + 0.5, lives = L.every(ok), fresh = L.filter((a) => Math.abs(a.t0 - killT) < 5).length;
    const odd = L.filter((a) => !ok(a)).map((a) => `${a.k}@${(+a.t0).toFixed(1)}+${Math.round(a.life)}`), now = +G.t.toFixed(1);
    const keep = G.t; G.t = Math.max(...L.map((a) => a.t0 + a.life), 0) + 1; amSweep(); const left = (G.aftermath || []).length; G.t = keep; return { n, wrecks, lives, left, odd, now, fresh }; }, killT);
  if (!amG.lives) console.log(`     outside the check at t ${amG.now}: ${amG.odd.length}: ${amG.odd.slice(0, 20).join(' ')}`);
  check(amS > 0 && amG.n > 0 && amG.fresh > 0 && amG.wrecks > 0 && amG.lives && amG.left === 0, `aftermath on the guest: eight tanks destroyed in its sight leave ${amS} things on the server and ${amG.n} on the guest's copy (${amG.fresh} born at the kill, ${amG.wrecks} wrecks; the guest applies its own detail setting), each with its birth time and a life; past that life the guest's copy drops them all (${amG.left} left)`);
  const hidAt = run(`(() => { const u = G.byId.get(${sc.hid}), p = { x: u.x, y: u.y, fog: G.fog[${sb}][cellOfPos(u.x, u.y)], n0: (G.aftermath || []).length }; u.hp = u.maxHp = 100; kill(u, null); return p; })()`); await wait(1500);
  const hidS = run(`(G.aftermath || []).filter((a) => Math.hypot(a.x - ${hidAt.x}, a.y - ${hidAt.y}) < 60).length`), hidG = await B.evaluate((p) => (G.aftermath || []).filter((a) => Math.hypot(a.x - p.x, a.y - p.y) < 60).length, hidAt);
  const hidA = await A.evaluate((p) => (G.aftermath || []).filter((a) => Math.hypot(a.x - p.x, a.y - p.y) < 60).length, hidAt);
  check(hidAt.fog === 0 && hidS > 0 && hidG === 0 && hidA > 0, `aftermath and fog: a tank destroyed in ground the guest has not uncovered leaves ${hidS} things on the server, ${hidA} on its owner's copy and none on the guest's (${hidG})`);
  // Still running, both clients in step.
  const t0 = run('G.t'); await wait(1500); const t1 = run('G.t');
  const sync = await B.evaluate((s) => s.mine.slice(0, 3).map((id) => { const u = G.byId.get(id); return u ? [Math.round(u.x), Math.round(u.y)] : null; }), sc);
  const srv = run(`(${JSON.stringify(sc.mine.slice(0, 3))}).map((id) => { const u = G.byId.get(id); return [Math.round(u.x), Math.round(u.y)]; })`);
  const off = Math.max(...sync.map((p, i) => (p ? Math.hypot(p[0] - srv[i][0], p[1] - srv[i][1]) : 999)));
  check(t1 > t0 + 1 && off < 12 && !A.errs.length && !B.errs.length && !(R().errors && R().errors.length), `afterwards: the server's battle still runs (${t0.toFixed(1)} s to ${t1.toFixed(1)} s), the guest's copy is in step (${Math.round(off)} px), no errors on either page (${A.errs.concat(B.errs).join('; ') || 'none'})`);
  // The wreck itself (Phase 2.11). The aftermath check above counts what eight deaths leave in a crowd; here each tank dies alone,
  // in its own patch of uncovered ground (AM_PATCH, 6 cells: no crowding, the chance is the profile's own), until three have left
  // a wreck (a wreck is a chance per death: aftermath.js AM_TUNE.wreck, a Medium Tank 'heavy': p 0.65, life 240-420 s at
  // Standard, times AM_LEVELS[level].life). For each wreck made on the server: the same wreck (place, birth time, life, the
  // tank's type and facing) on B's copy (the guest that saw it die) and on A's (the tank's owner, the lobby host), born on the
  // battle clock at the kill, with a life inside the range. Then it expires on all three when its life is over: the server's
  // clock is moved on to 4 s before the first wreck's end (a wreck lives 4 to 7 minutes; WRECK_REAL=1 waits in real time instead),
  // it is still there a second later on all three, and gone from all three once its end has passed (each copy's own sweep).
  {
    const prof = run(`(() => { const p = amProfile(UNIT_DEFS.mtank); return { weight: p.weight, p: p.wreck, life: p.wreckLife, level: amLevel, mul: AM_LEVELS[amLevel].life, patch: AM_PATCH * CELL }; })()`);
    // (the spots: one per patch around B's yard, on open ground with no wreck yet; each patch's cells uncovered for both sides
    // first, as tunnel-online.js does for its scene, so the guest and the owner are both told of what lies there)
    const spots = run(`(() => { const cy = G.entities.find((e) => e.alive && e.team === ${sb} && e.type === 'cy'), P = AM_PATCH * CELL, out = [];
      for (let r = 1; r <= 6 && out.length < 16; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || out.length >= 16) continue;
        const x = (Math.floor(cy.x / P) + dx + 0.5) * P, y = (Math.floor(cy.y / P) + dy + 0.5) * P;
        if (x < CELL * 2 || y < CELL * 2 || x > WORLD - CELL * 2 || y > WORLD - CELL * 2) continue;
        const c = nearestFreeCell(cellOfPos(x, y), 2); if (c == null || c < 0) continue;
        const p = cellCenter(c);
        if (Math.floor(p.x / P) !== Math.floor(x / P) || Math.floor(p.y / P) !== Math.floor(y / P)) continue;
        if (amWater(p.x, p.y) || amCount('wreck', p.x, p.y).here) continue;
        out.push(p);
      }
      for (const p of out) for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const c = cellOfPos(Math.max(0, Math.min(WORLD - 1, p.x + i * CELL)), Math.max(0, Math.min(WORLD - 1, p.y + j * CELL))); G.fog[${sa}][c] = 1; G.fog[${sb}][c] = 1; }
      return out; })()`);
    await wait(1500);
    const made = [];
    for (const p of spots) {
      if (made.length >= 3) break;
      // (Dynamic fog R2: a mark goes to a player whose side sees its spot as it is made, or once they look there. So the tank lives
      // a moment first (its owner sees it, as any unit's owner does) and B has a soldier watching beside the spot.)
      const pre = run(`(() => { const u = addUnit('mtank', G.teams[${sa}], ${p.x}, ${p.y}); u.order.hold = true; const q = cellCenter(nearestFreeCell(cellOfPos(${p.x}, ${p.y} + 2 * CELL), 4)); const o = addUnit('rifle', G.teams[${sb}], q.x, q.y); o.hp = o.maxHp = 1e6; o.cstance = 'holdfire'; setGuard(o, o.x, o.y); u.cstance = 'holdfire'; return [u.id, o.id]; })()`);
      await wait(700);
      const w = run(`(() => { const u = G.byId.get(${pre[0]}); const x = u.x, y = u.y, t = G.t, f = +u.face.toFixed(3); kill(u, null);
        const a = (G.aftermath || []).find((a) => a.k === 'wreck' && a.t0 === t && Math.hypot(a.x - x, a.y - y) < 1);
        return { tried: 1, t, x, y, w: a ? { x: a.x, y: a.y, t0: a.t0, life: a.life, ty: a.ty, face: a.face, f } : null }; })()`);
      if (w.w) made.push(w);
      await wait(400);
    }
    check(made.length >= 1, `wrecks: ${made.length} made on the server from tanks dying one at a time in their own patches (${spots.length} spots tried at most; profile ${JSON.stringify(prof)})`);
    const same = (L, w) => L.find((a) => a.k === 'wreck' && Math.abs(a.x - w.x) < 0.5 && Math.abs(a.y - w.y) < 0.5 && Math.abs(a.t0 - w.t0) < 0.011);
    // (a relayed call's numbers are rounded to 0.01, netcore.js pack: a copy's wreck is the server's to within 0.005)
    const look = (P) => P.evaluate((ws) => ws.map((w) => { const a = (G.aftermath || []).find((a) => a.k === 'wreck' && Math.abs(a.x - w.x) < 0.5 && Math.abs(a.y - w.y) < 0.5 && Math.abs(a.t0 - w.t0) < 0.011); return a ? { t0: a.t0, life: a.life, ty: a.ty, face: a.face, level: amLevel, now: G.t } : null; }), made.map((m) => m.w));
    // How soon each copy has them: read every 100 ms for up to 5 s.
    const seenAt = { A: null, B: null }, t0w = Date.now();
    let onA = [], onB = [];
    for (let i = 0; i < 50 && (seenAt.A === null || seenAt.B === null); i++) {
      if (seenAt.B === null) { onB = await look(B); if (onB.every(Boolean)) seenAt.B = Date.now() - t0w; }
      if (seenAt.A === null) { onA = await look(A); if (onA.every(Boolean)) seenAt.A = Date.now() - t0w; }
      if (seenAt.A === null || seenAt.B === null) await wait(100);
    }
    const lifeOk = (w, mul) => w.life >= prof.life[0] * mul - 0.01 && w.life <= prof.life[1] * mul + 0.01;
    const timed = made.every((m) => m.w.t0 === m.t && lifeOk(m.w, prof.mul) && m.w.ty === 'mtank');
    check(made.length && timed, `each wreck born on the server's battle clock at its tank's death (${made.map((m) => m.w.t0.toFixed(2) + ' s').join(', ')}), a Medium Tank's, life ${made.map((m) => Math.round(m.w.life) + ' s').join(', ')} within ${prof.life.map((v) => v * prof.mul).join('-')} s`);
    const match = (L) => L.length === made.length && L.every((a, i) => a && Math.abs(a.t0 - made[i].w.t0) <= 0.0051 && a.ty === made[i].w.ty && Math.abs(a.face - made[i].w.face) <= 0.0051 && Math.abs(a.life / AM_LEVELS_LIFE(a.level) - made[i].w.life / prof.mul) <= 0.0051);
    const show = (L) => L.map((a, i) => (a ? `${a.t0}/${made[i].w.t0.toFixed(3)} life ${a.life.toFixed(2)}/${made[i].w.life.toFixed(2)} face ${a.face}/${made[i].w.face}` : 'missing')).join('; ');
    function AM_LEVELS_LIFE(level) { return { off: 1, low: 0.6, standard: 1, high: 1.5 }[level] || 1; }   // (aftermath.js AM_LEVELS[].life: each copy applies its own setting)
    check(made.length && seenAt.B !== null && match(onB), `the same wrecks on B's copy, the guest that saw the tanks die: ${onB.filter(Boolean).length}/${made.length}, in place within ${seenAt.B} ms of the last kill being read, same birth time, life, type and facing (copy/server: ${show(onB)})`);
    check(made.length && seenAt.A !== null && match(onA), `and on A's copy, the tanks' owner (the lobby host): ${onA.filter(Boolean).length}/${made.length} within ${seenAt.A} ms (${show(onA)})`);
    if (made.length) {
      const first = made.reduce((m, w) => (w.w.t0 + w.w.life < m.w.t0 + m.w.life ? w : m)), end = first.w.t0 + first.w.life;
      const here = async () => ({ S: !!same(run(`G.aftermath || []`), first.w), A: !!(await look(A))[made.indexOf(first)], B: !!(await look(B))[made.indexOf(first)] });
      if (process.env.WRECK_REAL) { const left = end - run('G.t') - 4; console.log(`     waiting ${Math.round(left)} s of real time for the wreck's end`); await wait(Math.max(0, left) * 1000); }
      else run(`G.t = ${end - 4}`);
      await wait(1000);
      const before = await here(), tB = run('G.t');
      await wait(6000);
      const after = await here(), tA = run('G.t');
      const others = made.filter((m) => m !== first && m.w.t0 + m.w.life > tA + 1);
      const othersKept = others.every((m) => !!same(run(`G.aftermath || []`), m.w));
      check(before.S && before.A && before.B && !after.S && !after.A && !after.B && othersKept,
        `it expires at the end of its life everywhere: at ${tB.toFixed(1)} s (end ${end.toFixed(1)} s) still on the server, A and B (${JSON.stringify(before)}); at ${tA.toFixed(1)} s gone from all three (${JSON.stringify(after)})${process.env.WRECK_REAL ? '' : ' (the server clock moved on, not waited)'}; ${others.length} later wreck(s) still there`);
    }
  }
  await b.close();
  console.log(bad ? 'FAIL' : 'PASS'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('ERROR', e.message); process.exit(1); });
