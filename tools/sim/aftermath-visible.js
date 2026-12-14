// Battlefield aftermath as a player sees it (Round 4 PC feedback #1): real battles in the browser on Copper Bluffs at the game's
// own zoom for a 1366 x 768 window and Standard effects, with the casualties and what each left, then the same ground 30 s,
// 2 min and 5 min later. Every picture is the implemented game (software-rendered: right to look at, says nothing about speed).
//   node tools/sim/aftermath-visible.js <repo> <out dir> [--scale 1|2]
// Writes <out>/<scene>.png and <out>/counts.json (casualties, items alive by kind, and on a checkout that has them the
// aftermath counters: tries, kept, turned down by chance, ground or caps, ended by age).
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
(async () => {
  const [root0, out, ...rest] = process.argv.slice(2); const root = path.resolve(root0); fs.mkdirSync(out, { recursive: true });
  const dsf = rest.includes('--scale') ? +rest[rest.indexOf('--scale') + 1] : 2;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: dsf });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/fonts|supabase\.co|fly\.dev/, (r) => r.abort());
  await p.goto('file://' + root + '/index.html');
  await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
  await p.evaluate(() => { amSetLevel('standard'); __ps.mapId = 'bluffs'; __ps.startGame(11); document.getElementById('menu').hidden = true; const s = document.getElementById('splash'); if (s) s.remove(); });
  await p.waitForTimeout(3000);
  await p.waitForFunction(() => { const d = document.getElementById('deploying'); return !d || d.hidden; }, null, { timeout: 240000, polling: 500 });
  await p.evaluate(() => {
    clockFix = 0;
    for (const t of G.teams) { t.isAI = false; t.auto = false; } for (const f of G.fog) f.fill(1); G.seen = G.fog[G.me]; G.shroudDirty = true;
    for (const e of G.entities) if (e.kind === 'bld') e.hp = e.maxHp = 1e9;
    for (const e of G.entities) if (e.kind === 'unit') e.alive = false;
    const br = G.bridges[0], ux = br.b.x - br.a.x, uy = br.b.y - br.a.y, L = Math.hypot(ux, uy);
    window.S = { br, mid: { x: (br.a.x + br.b.x) / 2, y: (br.a.y + br.b.y) / 2 }, open: { x: br.b.x + ux / L * 330, y: br.b.y + uy / L * 330 }, dir: { x: ux / L, y: uy / L } };
    S.near = (x, y) => cellCenter(nearestFreeCell(cellOfPos(Math.max(40, Math.min(WORLD - 40, x)), Math.max(40, Math.min(WORLD - 40, y))), 12));
    S.mk = (type, side, n, x, y, gap) => { const o = [], g = gap || 18; for (let i = 0; i < n; i++) { const q = S.near(x + (i % 5) * g, y + Math.floor(i / 5) * g), u = addUnit(type, G.teams[side], q.x, q.y); setGuard(u, u.x, u.y); u.staged = false; o.push(u); } return o; };
    S.ff = (s) => { for (let i = 0; i < Math.round(s * 30); i++) __ps.update(1 / 30); };
    S.look = (x, y) => { const c = document.getElementById('game'), cam = __ps.cam, [X, Y] = toView(x, y); cam.x = X - c.clientWidth / cam.z / 2; cam.y = Y - c.clientHeight / cam.z / 2; };
    S.reset = () => { for (const e of G.entities) if (e.kind === 'unit') e.alive = false; S.ff(0.2); G.aftermath = []; G.effects = G.effects.filter((f) => f.type !== 'ragdoll'); if (typeof AM_STATS === 'object') { AM_STATS.kinds = {}; for (const k in AM_STATS.deaths) AM_STATS.deaths[k] = 0; AM_STATS.burning = 0; AM_STATS.fallback = 0; } };
    S.count = (units) => { const k = {}; for (const a of G.aftermath) if (G.t < a.t0 + a.life) k[a.k] = (k[a.k] || 0) + 1; const dead = units.filter((u) => !u.alive);
      return { deadInfantry: dead.filter((u) => u.cls === 'inf').length, deadVehicles: dead.filter((u) => u.cls === 'veh').length, items: k, stats: typeof amStats === 'function' ? amStats() : null }; };
    // Fight until one side is gone or the time runs out, then let the last ragdolls settle.
    S.fight = (units, secs) => { for (let s = 0; s < secs; s++) { S.ff(1); const a = units.filter((u) => u.alive && u.team === 0).length, e = units.filter((u) => u.alive && u.team === 1).length; if (!a || !e) break; } for (const u of units) if (u.alive) { u.order = { type: 'guard', x: u.x, y: u.y, hold: true }; u.cstance = 'holdfire'; u.target = null; } S.ff(4); };
    const o = S.open, m = S.mid;
    S.scenes = {
      '1-infantry-firefight': () => { const a = S.mk('rifle', 0, 15, o.x - 90, o.y - 20), e = S.mk('rifle', 1, 15, o.x + 70, o.y - 20); commandAttackMove(a, o.x + 120, o.y); commandAttackMove(e, o.x - 120, o.y); return { units: a.concat(e), at: o, secs: 60 }; },
      '2-infantry-under-artillery': () => { const a = S.mk('arty', 0, 4, o.x - 300, o.y, 30), e = S.mk('rifle', 1, 18, o.x + 20, o.y - 30, 16).concat(S.mk('grenadier', 1, 6, o.x + 20, o.y + 40, 16)); for (const x of e) { x.order.hold = true; x.cstance = 'holdfire'; } commandAreaAttack(a, e); return { units: a.concat(e), at: { x: o.x + 40, y: o.y }, secs: 90 }; },
      '3-tank-battle': () => { const a = S.mk('mtank', 0, 8, o.x - 160, o.y - 40, 30).concat(S.mk('ltank', 0, 4, o.x - 180, o.y + 50, 30)), e = S.mk('htank', 1, 5, o.x + 120, o.y - 40, 30).concat(S.mk('ltank', 1, 5, o.x + 130, o.y + 50, 30)); commandAttackMove(a, o.x + 150, o.y); commandAttackMove(e, o.x - 150, o.y); return { units: a.concat(e), at: o, secs: 90 }; },
      '4-mixed-battle': () => { const a = S.mk('mtank', 0, 6, o.x - 150, o.y - 50, 30).concat(S.mk('rifle', 0, 14, o.x - 170, o.y + 30), S.mk('rocket', 0, 5, o.x - 190, o.y + 80)), e = S.mk('htank', 1, 4, o.x + 120, o.y - 50, 30).concat(S.mk('rifle', 1, 14, o.x + 130, o.y + 30), S.mk('arty', 1, 2, o.x + 220, o.y, 30)); commandAttackMove(a, o.x + 150, o.y); commandAttackMove(e, o.x - 150, o.y); return { units: a.concat(e), at: o, secs: 90 }; },
      '5-major-engagement': () => { const a = S.mk('mtank', 0, 10, o.x - 200, o.y - 70, 30).concat(S.mk('rifle', 0, 20, o.x - 220, o.y + 30), S.mk('rocket', 0, 8, o.x - 240, o.y + 90), S.mk('arty', 0, 3, o.x - 320, o.y, 30)), e = S.mk('htank', 1, 6, o.x + 160, o.y - 70, 30).concat(S.mk('ltank', 1, 5, o.x + 170, o.y + 90, 30), S.mk('rifle', 1, 20, o.x + 170, o.y + 30), S.mk('grenadier', 1, 8, o.x + 200, o.y - 10)); commandAttackMove(a, o.x + 180, o.y); commandAttackMove(e, o.x - 180, o.y); return { units: a.concat(e), at: o, secs: 120 }; },
      '6-bridge-battle': () => { const d = S.dir, a = S.mk('mtank', 0, 5, m.x - d.x * 150, m.y - d.y * 150, 26).concat(S.mk('rifle', 0, 10, m.x - d.x * 190, m.y - d.y * 190, 16)), e = S.mk('htank', 1, 4, m.x + d.x * 150, m.y + d.y * 150, 26).concat(S.mk('rifle', 1, 10, m.x + d.x * 190, m.y + d.y * 190, 16)); commandAttackMove(a, m.x + d.x * 200, m.y + d.y * 200); commandAttackMove(e, m.x - d.x * 200, m.y - d.y * 200); return { units: a.concat(e), at: m, secs: 90 }; },
    };
  });
  const shot = async (name) => { await p.waitForTimeout(1000); await p.screenshot({ path: path.join(out, name + '.png') }); };
  const R = { root, scenes: {} };
  for (const name of ['1-infantry-firefight', '2-infantry-under-artillery', '3-tank-battle', '4-mixed-battle', '6-bridge-battle', '5-major-engagement']) {
    await p.evaluate((n) => { S.reset(); const sc = S.scenes[n](); S.cur = sc; S.look(sc.at.x, sc.at.y); S.fight(sc.units, sc.secs); }, name);
    const row = { now: await p.evaluate(() => S.count(S.cur.units)) };
    await shot(name);
    if (name.startsWith('5')) {   // render cost right after the battle (software rendering: only for comparing two checkouts here)
      row.render = await p.evaluate(() => new Promise((res) => { const gaps = [], calls = []; let last = 0, n = 0; const f = (t) => { if (last) { gaps.push(t - last); calls.push(typeof GLR === 'object' ? GLR.calls || 0 : 0); } last = t; if (++n < 91) requestAnimationFrame(f); else { gaps.sort((a, b) => a - b); res({ frameMs: +(gaps.reduce((a, b) => a + b, 0) / gaps.length).toFixed(1), p95: Math.round(gaps[Math.floor(gaps.length * 0.95)]), drawCalls: Math.round(calls.reduce((a, b) => a + b, 0) / calls.length), items: G.aftermath.length }); } }; requestAnimationFrame(f); }));
      console.log('render', JSON.stringify(row.render));
    }
    if (name.startsWith('5')) {   // the same battlefield later on
      for (const [t, wait] of [['30s', 30], ['2min', 90], ['5min', 180]]) { await p.evaluate((w) => S.ff(w), wait); row[t] = await p.evaluate(() => S.count(S.cur.units)); await shot(name + '-' + t); }
    }
    R.scenes[name] = row;
    console.log(name, JSON.stringify({ dead: [row.now.deadInfantry, row.now.deadVehicles], items: row.now.items }));
  }
  R.errors = errs.slice(0, 10);
  fs.writeFileSync(path.join(out, 'counts.json'), JSON.stringify(R, null, 1));
  console.log('page errors', errs.length);
  await b.close();
})();
