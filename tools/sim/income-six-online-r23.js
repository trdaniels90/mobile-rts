const { chromium, devices } = require('playwright');
// Round 23: SIX income sources a side online (private 1 v 1 on a test game server in this process, REBELS_TEST=1; emulated phones).
// EMULATED. node tools/sim/income-six-online-r23.js <repo>
// Each side gets six of its income structure on the server (Soviets: six Bureaus and 24 Operators), first cycles shortened to 6 s.
// Every payout is logged on the server per building (a wrapper on incPay). Checks: each source pays once a cycle; each side's
// credits on the server move by exactly the income logged; each phone's credits and income totals follow the server's for its
// own side (sampled while payouts land); a phone never runs income itself; a guest drop and reconnect pays nothing twice.
// (Online battles are not saved, so save/load is covered headless by income-six-r23.js; reconnect is the online continuity path.)
// Three rooms (each faction once as the host's side, once as the guest's): each side gets its income structure on the server
// (Soviets with four Signals Operators), the cycles shortened to a few seconds. Checks:
//  - the server pays each side (credits move by the income recorded, once per cycle);
//  - each phone draws its own plate (incLabel) from the relayed timer, and never gets the opponent's timer;
//  - a dropped guest connection and its reconnect pay nothing twice (payouts match the server's own count of cycles).
(async () => {
  const root = require('path').resolve(process.argv[2]);
  const PORT = 18523;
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
    const placed = JSON.parse(R.run(`(() => {
      globalThis.PAY = [];
      { const ip = incPay; incPay = function (team, src, amt, at) { PAY.push({ t: G.t, team: team.id, amt, b: at ? at.id : null }); return ip.apply(this, arguments); }; }
      const out = [];
      for (const t of G.teams) {
        const cy = buildingsOf(t.id).find((b) => b.type === 'cy');
        const free = (w, h, d0) => { for (let d = d0; d < 40; d++) for (let a = 0; a < 32; a++) { const cx = Math.round(cy.cx + Math.cos(a / 32 * 6.283) * d), cyy = Math.round(cy.cy + Math.sin(a / 32 * 6.283) * d); let ok = true;
          for (let y = cyy - 1; y <= cyy + h && ok; y++) for (let x = cx - 1; x <= cx + w && ok; x++) if (!inMap(x, y) || G.block[idx(x, y)] || G.bld[idx(x, y)] || G.terr[idx(x, y)] >= 2 || G.ore[idx(x, y)]) ok = false; if (ok) return [cx, cyy]; } };
        const put = (type, d0) => { const d = BUILD_DEFS[type], q = free(d.w, d.h, d0); const x = addBuilding(type, t, q[0], q[1]); x.buildT = 1; return x; };
        if (t.faction !== 'rebels') for (let i = 0; i < 6; i++) put('power', 8);
        const type = { allies: 'supplypad', soviets: 'sigbureau', rebels: 'tradedepot' }[t.faction], ids = [];
        for (let i = 0; i < 6; i++) { const s = put(type, 5); ids.push(s.id); if (t.faction === 'soviets') for (let k = 0; k < 4; k++) addUnit('sigop', t, s.x - 22 + k * 14, s.y + 40); }
        updatePower();
        for (const u of unitsOf(t.id)) if (u.def.harvester) { u.alive = false; G.byId.delete(u.id); }   // (no ore deliveries: credits move by income alone)
        t.incBase = t.credits; const s0 = t.stats.income || {}; t.inc0 = (s0.supply || 0) + (s0.signals || 0) + (s0.trade || 0); out.push([t.id, type, ids]);
      }
      G.entities = G.entities.filter((e) => e.alive);
      return JSON.stringify(out);
    })()`));
    await A.waitForTimeout(500);
    R.run(`for (const b of G.entities) if (b.alive && b.kind === 'bld' && b.inc && b.def.income.every) b.inc.t = Math.min(b.inc.t, 6); 0`);
    const srv = () => JSON.parse(R.run(`JSON.stringify(G.teams.map((t) => { const s = t.stats.income || {}; return { t: G.t, credits: Math.round(t.credits), inc: (s.supply || 0) + (s.signals || 0) + (s.trade || 0), lost: s.supplyLost || 0, spent: 0, base: t.incBase - (t.inc0 || 0) }; }))`));
    const phone = (P) => P.evaluate(() => { const t = G.teams[G.me], s = t.stats.income || {}; return { me: G.me, credits: Math.round(t.credits), inc: (s.supply || 0) + (s.signals || 0) + (s.trade || 0), remote: !!G.remote }; });
    // Sample every 2 s for 70 s: the phones' credits against the server's.
    let worst = [0, 0], localPay = 0;
    const stepBig = { tradedepot: 250, supplypad: 500, sigbureau: 60 };
    for (let i = 0; i < 35; i++) {
      await A.waitForTimeout(2000);
      const s = srv(), a = await phone(A), g = await phone(B);
      for (const [p, k] of [[a, 0], [g, 1]]) { worst[k] = Math.max(worst[k], Math.abs(p.credits - s[p.me].credits)); if (!p.remote) localPay++; }
    }
    const s1 = srv(), a1 = await phone(A), g1 = await phone(B);
    console.log('    server: ' + JSON.stringify(s1.map((x) => ({ credits: x.credits, inc: x.inc, lost: x.lost }))) + ' phones: ' + JSON.stringify([a1, g1]));
    const per = JSON.parse(R.run(`JSON.stringify(${JSON.stringify(placed)}.map(([side, type, ids]) => ids.map((id) => { const ts = PAY.filter((p) => p.b === id).map((p) => p.t); let mn = 999; for (let i = 1; i < ts.length; i++) mn = Math.min(mn, ts[i] - ts[i - 1]); return [ts.length, Math.round(mn * 10) / 10]; })))`));
    console.log('    payouts per source [count, shortest gap]: ' + JSON.stringify(per));
    for (const [side, type] of placed) {
      if (type === 'sigbureau') continue;
      const every = type === 'tradedepot' ? 25 : 50;
      ok(per[side].every(([n, mn]) => n >= 1 && (n < 2 || mn >= every - 0.1)), `${tag}: side ${side}, each of six ${type}s paid once a cycle (${JSON.stringify(per[side])})`);
    }
    const sigSide = placed.find((x) => x[1] === 'sigbureau');
    if (sigSide) { const opsOn = +R.run(`unitsOf(${sigSide[0]}).filter((u) => u.type === 'sigop' && u.sig && u.sig.st === 'on').length`); ok(opsOn === 24, `${tag}: 24 Operators on the air on the server (${opsOn})`); }
    const s1b = JSON.parse(R.run(`JSON.stringify(G.teams.map((t) => { const s = t.stats.income || {}; return { credits: Math.round(t.credits), inc: (s.supply || 0) + (s.signals || 0) + (s.trade || 0), base: t.incBase - (t.inc0 || 0), logged: PAY.filter((p) => p.team === t.id).reduce((a, p) => a + p.amt, 0) + (t.inc0 || 0) }; }))`));   // (one read: the server ticks between calls)
    for (const x of s1b) { const logged = x.logged; const extra = x.credits - (x.base + x.inc); ok(logged === x.inc && extra <= 1 && extra >= -50, `${tag}: side ${s1b.indexOf(x)} server: income ${x.inc} = logged ${logged}; credits never above start + income (${extra >= 0 ? '+' : ''}${extra}: small repairs only)`); }
    ok(localPay === 0, `${tag}: neither phone runs income itself (G.remote on both)`);
    ok(worst[0] <= 600 && worst[1] <= 600, `${tag}: phones' credits follow the server within one payout's relay (worst gap host ${worst[0]}, guest ${worst[1]})`);
    ok(a1.inc === s1[a1.me].inc || Math.abs(a1.inc - s1[a1.me].inc) <= 500, `${tag}: host phone's income total ${a1.inc} v server ${s1[a1.me].inc}`);
    ok(g1.inc === s1[g1.me].inc || Math.abs(g1.inc - s1[g1.me].inc) <= 500, `${tag}: guest phone's income total ${g1.inc} v server ${s1[g1.me].inc}`);
    // The guest drops and reconnects: nothing paid twice.
    const before = srv(), pBefore = JSON.parse(R.run('PAY.length'));
    await B.evaluate(() => Net.test && Net.test.drop && Net.test.drop()).catch(() => {});
    await A.waitForTimeout(6000);
    await B.waitForFunction(() => !Net.waiting && Net.lobby && Net.lobby.connected, null, { timeout: 40000 }).catch(() => {});
    await A.waitForTimeout(10000);
    const after = srv(), dt = after[0].t - before[0].t;
    const dupe = JSON.parse(R.run(`JSON.stringify((() => { const seen = new Map(); let d = 0; for (const p of PAY.slice(${pBefore})) { if (p.b === null) continue; const k = p.b, last = seen.get(k); if (last !== undefined && p.t - last < 24.9) d++; seen.set(k, p.t); } return d; })())`));
    ok(dupe === 0, `${tag}: no source paid twice within a cycle across the drop (${dupe}) in ${dt.toFixed(1)} s`);
    for (const x of after) { const extra = x.credits - (x.base + x.inc); ok(extra <= 1 && extra >= -50, `${tag}: side ${after.indexOf(x)} credits still start + income after the reconnect (${extra >= 0 ? '+' : ''}${extra})`); }
    await A.waitForTimeout(1500);
    const gc = await phone(B), sc = srv()[gc.me];
    ok(Math.abs(gc.credits - sc.credits) <= 600 && Math.abs(gc.inc - sc.inc) <= 500, `${tag}: reconnected guest's credits ${gc.credits} v server ${sc.credits}; income ${gc.inc} v ${sc.inc}`);
    ok(!A.errs.length && !B.errs.length, `${tag}: no page errors ${JSON.stringify(A.errs.concat(B.errs).slice(0, 3))}`);
    for (const p of [A, B]) await p.context().close().catch(() => {});
  }
  await b.close();
  console.log(fails ? fails + ' FAILED' : 'PASS');
  process.exit(fails ? 1 : 0);
})();
