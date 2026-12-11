const { chromium, devices } = require('playwright');
// Round 17: secondary income online (private 1 v 1 on a test game server in this process, REBELS_TEST=1; emulated phones). EMULATED.
//   node tools/sim/income-online.js <repo>
// Three rooms (each faction once as the host's side, once as the guest's): each side gets its income structure on the server
// (Soviets with four Signals Operators), the cycles shortened to a few seconds. Checks:
//  - the server pays each side (credits move by the income recorded, once per cycle);
//  - each phone draws its own plate (incLabel) from the relayed timer, and never gets the opponent's timer;
//  - a dropped guest connection and its reconnect pay nothing twice (payouts match the server's own count of cycles).
(async () => {
  const root = require('path').resolve(process.argv[2]);
  const PORT = 18497;
  process.env.PORT = String(PORT); process.env.WAIT_LIMIT = '60'; process.env.START_GRACE = '0'; process.env.REBELS_TEST = '1';
  const { rooms } = require(root + '/server/server.js');
  let fails = 0;
  const ok = (c, msg) => { console.log((c ? '  ok   ' : '  FAIL ') + msg); if (!c) fails++; };
  const b = await chromium.launch();
  const open = async (tag, q) => {
    const p = await (await b.newContext({ ...devices['iPhone 13 landscape'] })).newPage();
    p.tag = tag; p.errs = []; p.on('pageerror', (e) => p.errs.push(tag + ': ' + e.message));
    await p.route(/fonts|supabase\.co|fly\.dev/, (r) => r.abort());
    await p.goto('file://' + root + '/index.html?' + q);
    return p;
  };
  for (const [hf, gf] of [['allies', 'soviets'], ['soviets', 'rebels'], ['rebels', 'allies']]) {
    const tag = `host ${hf} v guest ${gf}`;
    console.log(tag);
    const q = 'server=' + encodeURIComponent('ws://localhost:' + PORT) + '&rebels=1';
    const A = await open('host', q), B = await open('guest', q);
    for (const P of [A, B]) await P.tap('#onlineBtn');
    await A.tap('[data-on=host]');
    await A.waitForFunction(() => Net.lobby && Net.lobby.code && Net.lobby.connected, null, { timeout: 20000 });
    const code = await A.evaluate(() => Net.lobby.code);
    await B.waitForSelector(`[data-on=joinroom][data-v="${code}"]`, { timeout: 20000 });
    await B.tap(`[data-on=joinroom][data-v="${code}"]`);
    await A.waitForSelector('[data-on=start]', { timeout: 20000 });
    await B.waitForFunction(() => Net.lobby && Net.lobby.mine === 1, null, { timeout: 20000 });
    await A.evaluate(() => Net.setMap('village')).catch(() => {});
    for (const [P, s, f] of [[A, 0, hf], [B, 1, gf]]) {
      await P.selectOption(`[data-on-sel=faction][data-slot="${s}"]`, f).catch(() => {});
      await P.waitForFunction(([s, f]) => Net.lobby.slots[s].faction === f, [s, f], { timeout: 10000 }).catch(() => {});
    }
    await A.tap('[data-on=start]');
    for (const P of [A, B]) await P.waitForFunction(() => Net.role === 'guest' && G && G.entities.length > 0 && G.t > 1, null, { timeout: 90000 });
    const R = rooms.get(code);
    // On the server: each side's income structure beside its yard, power for it, operators for the Soviets; cycles of 6 s.
    const placed = R.run(`(() => {
      const out = [];
      for (const t of G.teams) {
        const cy = buildingsOf(t.id).find((b) => b.type === 'cy');
        const free = (w, h, d0) => { for (let d = d0; d < 30; d++) for (let a = 0; a < 24; a++) { const cx = Math.round(cy.cx + Math.cos(a / 24 * 6.283) * d), cyy = Math.round(cy.cy + Math.sin(a / 24 * 6.283) * d); let ok = true;
          for (let y = cyy - 1; y <= cyy + h && ok; y++) for (let x = cx - 1; x <= cx + w && ok; x++) if (!inMap(x, y) || G.block[idx(x, y)] || G.bld[idx(x, y)] || G.terr[idx(x, y)] >= 2 || G.ore[idx(x, y)]) ok = false; if (ok) return [cx, cyy]; } };
        const put = (type, d0) => { const d = BUILD_DEFS[type], q = free(d.w, d.h, d0); const x = addBuilding(type, t, q[0], q[1]); x.buildT = 1; return x; };
        if (t.faction !== 'rebels') { put('power', 9); put('power', 9); }
        const type = { allies: 'supplypad', soviets: 'sigbureau', rebels: 'tradedepot' }[t.faction], s = put(type, 5);
        if (t.faction === 'soviets') for (let i = 0; i < 4; i++) addUnit('sigop', t, s.x - 30 + i * 14, s.y + 46);
        t.incBase = t.credits; out.push([t.id, type, s.id]);
      }
      return JSON.stringify(out);
    })()`);
    const P = JSON.parse(placed);
    await A.waitForTimeout(500);
    R.run(`for (const b of G.entities) if (b.alive && b.kind === 'bld' && b.inc && b.def.income.every) b.inc.t = Math.min(b.inc.t, 6); 0`);
    const total = () => JSON.parse(R.run(`JSON.stringify(G.teams.map((t) => { const s = t.stats.income || {}; return { inc: (s.supply || 0) + (s.signals || 0) + (s.trade || 0), n: (s.supplyN || 0) + (s.tradeN || 0), lost: s.supplyLost || 0, sig: s.signals || 0 }; }))`));
    await A.waitForTimeout(16000);
    const t1 = total();
    console.log('    server after 16 s: ' + JSON.stringify(t1));
    for (const [side, type] of P) ok(t1[side].inc > 0, `${tag}: side ${side} (${type}) paid on the server ($${t1[side].inc})`);
    // Each phone: its own plate, and no timer of the opponent's.
    for (const [Pg, me] of [[A, 0], [B, 1]]) {
      const v = await Pg.evaluate(([P, me]) => {
        const own = G.byId.get(P.find((x) => x[0] === me)[2]), foe = G.byId.get(P.find((x) => x[0] !== me)[2]);
        return { me: G.me, own: own ? incLabel(own) : 'missing', ownT: own && own.inc ? typeof own.inc.t : 'none', foeT: foe && foe.inc ? typeof foe.inc.t : (foe ? 'no inc' : 'not seen'), credits: Math.round(G.teams[G.me].credits), stats: G.teams[G.me].stats.income || null };
      }, [P, me]);
      console.log(`    ${Pg.tag}: ` + JSON.stringify(v));
      ok(v.me === me && v.own && v.own.main && v.ownT === 'number', `${tag}: ${Pg.tag} draws its own plate ("${v.own && v.own.main}")`);
      ok(v.foeT !== 'number', `${tag}: ${Pg.tag} never gets the opponent's timer (${v.foeT})`);
    }
    // The guest drops and reconnects: nothing paid twice.
    const before = total();
    const sBefore = R.run('G.t');
    await B.evaluate(() => Net.test && Net.test.drop && Net.test.drop()).catch(() => {});
    await A.waitForTimeout(6000);
    await B.waitForFunction(() => !Net.waiting && Net.lobby && Net.lobby.connected, null, { timeout: 40000 }).catch(() => {});
    await A.waitForTimeout(8000);
    const after = total(), sAfter = R.run('G.t'), dt = sAfter - sBefore;
    // payouts expected in dt: trade/supply one each 6 s cycle (the shortened first cycles, then 25/50 s); operators 4 x 2.5/s
    const gain = after.map((x, i) => x.inc - before[i].inc);
    const dup = after.map((x, i) => R.run(`(() => { const t = G.teams[${i}], s = t.stats.income || {}; return Math.round(t.credits - t.incBase - ((s.supply || 0) + (s.signals || 0) + (s.trade || 0)) + (t.stats.spent || 0)); })()`));
    console.log(`    reconnect: ${dt.toFixed(1)} s of battle, income gained ${JSON.stringify(gain)}; resyncs ${await B.evaluate(() => (Net.test && Net.test.resyncs) || 0)}`);
    const sigSide = P.find((x) => x[1] === 'sigbureau');
    if (sigSide) ok(Math.abs((after[sigSide[0]].sig - before[sigSide[0]].sig) - 10 * dt) <= 12, `${tag}: operators earned at $10/s through the drop ($${after[sigSide[0]].sig - before[sigSide[0]].sig} in ${dt.toFixed(1)} s)`);
    for (const [side, type] of P) if (type !== 'sigbureau') ok(after[side].n - before[side].n <= Math.ceil(dt / (type === 'tradedepot' ? 25 : 50)) + 1, `${tag}: ${type} paid ${after[side].n - before[side].n} times in ${dt.toFixed(1)} s (no extra payout on reconnect)`);
    const gc = await B.evaluate(() => Math.round(G.teams[G.me].credits)), sc = +R.run(`Math.round(G.teams[1].credits)`);
    ok(Math.abs(gc - sc) <= 260, `${tag}: guest's credits follow the server after reconnecting (${gc} v ${sc})`);
    ok(!A.errs.length && !B.errs.length, `${tag}: no page errors ${JSON.stringify(A.errs.concat(B.errs).slice(0, 3))}`);
    for (const p of [A, B]) await p.context().close().catch(() => {});
  }
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'PASS');
  process.exit(fails ? 1 : 0);
})();
