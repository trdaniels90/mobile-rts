// Manual orders against the automatic systems (the Combat Automation brief, section 7), headless.
//   node tools/sim/manual-priority.js <repo> [only,comma,list]
// Each scenario: the player's side with Auto Attack (Auto Dispatch) ON and the enemy base known, a player's order given, then
// the battle run on (with the automatic systems: launchGroups, base defence, scrambles, releaseIdle) for up to 240 s. A unit
// counts as overridden if the game, not the player, gives it a new order: sent hunting (Auto Attack), walked home (releaseIdle),
// pulled into base defence, or wandered more than LEASH cells from where the player put it. Prints what happened and when;
// the rule each scenario checks is the brief's ("automatic dispatch must not override these decisions").
const vm = require('vm');
const root = process.argv[2], only = (process.argv[3] || '').split(',').filter(Boolean);
const headless = require(root + '/server/headless.js');
let ok = true;
const check = (good, msg) => { ok = ok && !!good; console.log(`${good ? 'ok  ' : 'BAD '} ${msg}`); return !!good; };
function world(opt = {}) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`(() => { let s = 4242; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })()`);
  run(`newWorld('${opt.faction || 'allies'}', 'normal', 5, 0, false, '${opt.map || 'lake'}');
    for (const t of G.teams) { t.isAI = false; t.auto = false; }
    for (const f of G.fog) f.fill(1);
    for (const b of G.entities) if (b.kind === 'bld') b.hp = b.maxHp = 1e9;
    for (const u of G.entities) if (u.kind === 'unit') u.alive = false;
    G.entities = G.entities.filter((e) => e.alive);
    var me = G.teams[0], cy0 = buildingsOf(0)[0], cy1 = buildingsOf(1)[0];
    var step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); };
    // A spot on open ground: k of the way from our base to theirs.
    var spot = (k, side = 0) => { for (let s = 0; s < 14; s++) for (const sg of [1, -1]) { const x = cy0.x + (cy1.x - cy0.x) * k + sg * s * CELL, y = cy0.y + (cy1.y - cy0.y) * k + sg * s * CELL * 0.5; if (passableAt(x, y)) return { x, y }; } return { x: cy0.x, y: cy0.y }; };
    var mk = (type, side, n, at) => Array.from({ length: n }, (_, i) => { const u = addUnit(type, G.teams[side], at.x + (i % 4) * 14, at.y + Math.floor(i / 4) * 14); setGuard(u, u.x, u.y); u.staged = side === 0; return u; });
    // Watch units for the game taking them over: the first time each changes to an order the player did not give.
    var watch = (units, keepAt, leash) => { const log = []; const was = new Map(units.map((u) => [u, u.order])); return {
      tick: () => { for (const u of G.entities) if (u.kind === 'unit' && u.alive && u.team === 0 && ((u.staged && (u.manual || u.reserve)) || (u.manual && u.reserve)) && !log.some((l) => /CONTRADICTION/.test(l))) log.push('CONTRADICTION ' + u.type + '#' + u.id + ' staged ' + !!u.staged + ' manual ' + !!u.manual + ' reserve ' + !!u.reserve);
        for (const u of units) { if (!u.alive) continue; const o = u.order;
        if (o !== was.get(u)) { was.set(u, o); log.push(Math.round(G.t) + 's ' + u.type + '#' + u.id + ' ' + o.type + (o.hold ? '/hold' : '') + (u.defending ? '/defending' : '') + (u.manual ? '' : '/auto')); }
        const dd = keepAt ? Math.hypot(u.x - keepAt.x, u.y - keepAt.y) : 0; if (keepAt && dd <= leash * CELL) u.wasAt = true;
        if (keepAt && u.wasAt && dd > leash * CELL && !u.farT) { u.farT = G.t; log.push(Math.round(G.t) + 's ' + u.type + '#' + u.id + ' left its post'); } } },
      hunted: () => units.some((u) => u.order.type === 'hunt'), arrived: () => units.filter((u) => u.wasAt).length, log };
    };
    var run = (w, s) => { for (let i = 0; i < s; i++) { step(1); w.tick(); } };
    0`);
  return run;
}
const T = {};
const SEC = 240;
// 1 A tank ordered to retreat (moved back towards the base) while Auto Attack is on.
T.retreat = () => {
  const r = world()(`(() => { setAuto(me, true); const home = scatterSpot(me); let a = scatterSpot(me); for (let i = 0; i < 40 && Math.hypot(a.x - home.x, a.y - home.y) < 6 * CELL; i++) a = scatterSpot(me); const t = mk('mtank', 0, 1, a);
    commandMove(t, home.x, home.y); const w = watch(t, home, 4); run(w, ${SEC}); return { hunted: w.hunted(), log: w.log, at: Math.round(Math.hypot(t[0].x - home.x, t[0].y - home.y) / CELL), from: [a.x, a.y].map(Math.round), home: [home.x, home.y].map(Math.round), pos: [t[0].x, t[0].y].map(Math.round) }; })()`);
  check(!r.hunted && r.at <= 4, `1 retreat with Auto on: still where sent after ${SEC} s (${r.at} cells off) ${JSON.stringify(r.log)}`);
};
// 2 Artillery put on a defensive position (a move order) with Auto on.
T.artillery = () => {
  const r = world({ faction: 'allies' })(`(() => { setAuto(me, true); const p = spot(0.3), a = mk('arty', 0, 3, spot(0.15)); commandMove(a, p.x, p.y);
    const w = watch(a, p, 5); run(w, ${SEC}); return { hunted: w.hunted(), log: w.log }; })()`);
  check(!r.hunted && !r.log.some((l) => /left its post/.test(l)), `2 artillery placed on a position: kept there ${JSON.stringify(r.log)}`);
};
// 3 Units guarding a spot (the Guard order) with Auto on.
T.guard = () => {
  const r = world()(`(() => { setAuto(me, true); const p = spot(0.4), a = mk('rifle', 0, 6, spot(0.15)); commandGuard(a, p.x, p.y);
    const w = watch(a, p, 8); run(w, ${SEC}); return { hunted: w.hunted(), log: w.log }; })()`);
  check(!r.hunted && !r.log.some((l) => /left its post/.test(l)), `3 guard a spot: kept there ${JSON.stringify(r.log)}`);
};
// 4 An army pulled away from a fight (moved back) while enemies are still there.
T.disengage = () => {
  const r = world()(`(() => { setAuto(me, true); const f = spot(0.5), a = mk('mtank', 0, 4, f), e = mk('rifle', 1, 6, { x: f.x + 60, y: f.y });
    for (const x of e) { x.hp = x.maxHp = 5000; x.def = Object.assign({}, x.def, { weapon: null }); }
    commandAttackMove(a, e[0].x, e[0].y); step(4); const back = spot(0.25); commandMove(a, back.x, back.y);
    const w = watch(a, back, 6); run(w, ${SEC}); return { hunted: w.hunted(), log: w.log }; })()`);
  check(!r.hunted && !r.log.some((l) => /left its post/.test(l)), `4 army moved away from a fight: stays away ${JSON.stringify(r.log)}`);
};
// 5 A manual attack on an enemy vehicle, Auto on: after the kill, the unit is not sent off by the game.
T.manualTarget = () => {
  for (const auto of [true, false]) {
    const r = world()(`(() => { setAuto(me, ${auto}); const p = spot(0.4), a = mk('mtank', 0, 2, p), e = mk('ltank', 1, 1, { x: p.x + 80, y: p.y });
      e[0].def = Object.assign({}, e[0].def, { weapon: null }); commandAttack(a, e[0]);
      const w = watch(a, p, 6); run(w, ${SEC}); return { dead: !e[0].alive, hunted: w.hunted(), log: w.log }; })()`);
    check(r.dead && !r.hunted && !r.log.some((l) => /left its post|\/auto/.test(l)), `5 manual attack (Auto ${auto ? 'on' : 'off'}): target killed ${r.dead}, then left where it was ${JSON.stringify(r.log)}`);
  }
};
// 6 Smart Area Attack with Auto on: after the area is cleared, the units hold where the fight ended.
T.smartArea = () => {
  const r = world()(`(() => { setAuto(me, true); const p = spot(0.4), a = mk('mtank', 0, 4, p), e = mk('rifle', 1, 4, { x: p.x + 90, y: p.y });
    for (const x of e) x.def = Object.assign({}, x.def, { weapon: null });
    commandAreaAttack(a, e); const w = watch(a, p, 8); run(w, ${SEC}); return { cleared: e.every((x) => !x.alive), hunted: w.hunted(), log: w.log }; })()`);
  check(r.cleared && !r.hunted && !r.log.some((l) => /left its post|\/auto/.test(l)), `6 Smart Area Attack with Auto on: cleared ${r.cleared}, then held ${JSON.stringify(r.log)}`);
};
// 7 Reinforcements to a rally point the player set (inside the base, where Auto Attack's groups gather).
T.rally = () => {
  const r = world()(`(() => { setAuto(me, true); const f = addBuilding('factory', me, cy0.cx + 4, cy0.cy); f.buildT = 1; const p = { x: f.x + 5 * CELL, y: f.y + 3 * CELL }; setRally(f, p.x, p.y);
    const a = []; for (let i = 0; i < 10; i++) { a.push(spawnUnit(me, 'mtank', f)); step(1.5); }
    const w = watch(a, p, 8); run(w, 60); return { hunted: w.hunted(), log: w.log.slice(0, 4) }; })()`);
  check(!r.hunted, `7 reinforcements at a rally point the player set: stay there (Auto on) ${JSON.stringify(r.log)}`);
};
// 8 An ambush: Rebel units under a Convoy Screen, placed by the player, an enemy column walking by.
T.ambush = () => {
  const r = world({ faction: 'rebels' })(`(() => { const p = spot(0.4), a = mk('militia', 0, 6, spot(0.2)); commandMove(a, p.x, p.y); step(25);
    setStance(a, 'holdfire'); for (const u of a) u.screenT = G.t + 120;   // (the player sets Hold Fire, then the screen)
    const e = mk('rifle', 1, 4, { x: p.x + 2 * CELL, y: p.y - 3 * CELL }); for (const x of e) x.def = Object.assign({}, x.def, { weapon: null });
    const fired = () => a.some((u) => !(u.screenT > G.t)); let t = null; for (let i = 0; i < 60 && t === null; i++) { step(0.5); if (fired()) t = i * 0.5; }
    return { firedAfter: t, hidden: a.filter((u) => u.screenT > G.t).length, closest: Math.round(Math.min(...e.map((x) => Math.min(...a.map((u) => Math.hypot(u.x - x.x, u.y - x.y))))) / CELL) }; })()`);
  check(r.firedAfter === null, `8 ambush under a Convoy Screen: holds fire until ordered (fired after ${r.firedAfter} s; ${r.hidden}/6 still hidden; enemy within ${r.closest} cells) with Hold Fire`);
};
// ---- Review Round 2 (sections 10-12) ----
const noBad = (log) => !log.some((l) => /left its post|\/auto|CONTRADICTION/.test(l));
// 9 The owner's case: take a position (a manual attack), then leave the tanks there. Ten minutes on, Auto Dispatch on: still there.
T.tenMinutes = () => {
  const r = world()(`(() => { setAuto(me, true); const p = spot(0.5); const a = mk('mtank', 0, 4, p); const e = mk('ltank', 1, 2, { x: p.x + 60, y: p.y }); for (const x of e) x.hp = 60;
    commandAttack(a, e[0]); step(20); commandAttack(a.filter((u) => u.alive), e[1]); step(20);
    const at = { x: a[0].x, y: a[0].y }, w = watch(a, at, 6); run(w, 600);
    return { dead: e.every((x) => !x.alive), hunted: w.hunted(), control: a.map(unitControl), off: Math.round(Math.max(...a.map((u) => Math.hypot(u.x - at.x, u.y - at.y))) / CELL), log: w.log.slice(0, 4) }; })()`);
  check(r.dead && !r.hunted && noBad(r.log) && r.control.every((c) => c === 'manual'), `9 tanks left on a captured position for 10 minutes (Auto Dispatch on): still there (${r.off} cells off at most), control ${r.control[0]} ${JSON.stringify(r.log)}`);
};
// 10 Rally points: reserves, in every case the brief lists.
T.rallyCases = () => {
  const W = world();
  const one = (name, code) => { const r = W(`(() => { for (const u of G.entities) if (u.kind === 'unit') u.alive = false; G.entities = G.entities.filter((e) => e.alive); setAuto(me, true); ${code} })()`); check(r.ok, `10 rally, ${name}: ${r.note}`); };
  W(`var fac = addBuilding('factory', me, cy0.cx + 4, cy0.cy); fac.buildT = 1; var bar = addBuilding('barracks', me, cy0.cx - 5, cy0.cy + 1); bar.buildT = 1; var fac2 = addBuilding('factory', me, cy0.cx + 4, cy0.cy + 5); if (fac2) fac2.buildT = 1;
    var make = (b, type, n) => { const a = []; for (let i = 0; i < n; i++) { a.push(spawnUnit(me, type, b)); step(1.5); } return a; };
    var res = (a, p, sec, leash) => { const w = watch(a, p, leash || 8); run(w, sec || 60); return { ok: !w.hunted() && !w.log.some((l) => /left its post|CONTRADICTION/.test(l)) && a.every((u) => unitControl(u) === 'reserve') && w.arrived() === a.length, note: a.length + ' units, ' + w.arrived() + ' arrived, control ' + [...new Set(a.map(unitControl))].join('/') + ', hunting ' + w.hunted() + ' ' + JSON.stringify(w.log.slice(0, 3)) }; }; 0`);
  one('factory, inside the base, 12 tanks (a full wave) with Auto Dispatch on', `const p = { x: fac.x + 5 * CELL, y: fac.y + 3 * CELL }; setRally(fac, p.x, p.y); return res(make(fac, 'mtank', 12), p, 90);`);
  one('barracks', `const p = { x: bar.x - 4 * CELL, y: bar.y + 4 * CELL }; setRally(bar, p.x, p.y); return res(make(bar, 'rifle', 12), p, 90);`);
  one('two factories and the barracks, three rally points', `const p1 = spot(0.12), p2 = spot(0.16), p3 = spot(0.2); setRally(fac, p1.x, p1.y); setRally(fac2 || fac, p2.x, p2.y); setRally(bar, p3.x, p3.y);
    const a = make(fac, 'mtank', 4), b = make(fac2 || fac, 'ltank', 4), c = make(bar, 'rifle', 4); const w = watch(a.concat(b, c)); run(w, 120);
    const near = (l, p) => l.every((u) => Math.hypot(u.x - p.x, u.y - p.y) < CELL * 6);
    return { ok: !w.hunted() && near(a, fac2 ? p1 : p2) && near(b, p2) && near(c, p3) && !w.log.some((l) => /CONTRADICTION/.test(l)), note: 'each group at its own point: ' + [near(a, fac2 ? p1 : p2), near(b, p2), near(c, p3)].join(', ') + ', hunting ' + w.hunted() };`);
  one('a forward assembly point (a third of the way to the enemy)', `const p = spot(0.33); setRally(fac, p.x, p.y); return res(make(fac, 'mtank', 10), p, 150, 6);`);
  one('a defensive rally point, the base raided meanwhile', `const p = { x: fac.x + 6 * CELL, y: fac.y - 2 * CELL }; setRally(fac, p.x, p.y); const a = make(fac, 'mtank', 6); step(40);
    const raid = mk('ltank', 1, 3, { x: cy0.x - 9 * CELL, y: cy0.y + 2 * CELL }); for (const e of raid) { e.staged = false; e.hp = 9e5; } commandAttack(raid, bar);
    const r = res(a, p, 60, 9); r.note += ' (raiders 9+ cells away on the far side: the reserves stay; they fight what comes into their own reach)'; return r;`);
  one('units arriving while Auto Dispatch sends a wave of others', `const p = spot(0.18); const autos = mk('rifle', 0, 12, { x: cy0.x + 2 * CELL, y: cy0.y + 5 * CELL }); setRally(fac, p.x, p.y); const a = make(fac, 'mtank', 5); const w = watch(a, p, 8); run(w, 60);
    return { ok: !w.hunted() && autos.filter((u) => u.alive).every((u) => u.order.type === 'hunt' || !u.staged) && a.every((u) => unitControl(u) === 'reserve'), note: 'the 12 automatic riflemen went (' + autos.filter((u) => u.order.type === 'hunt').length + ' hunting), the 5 at the rally point stayed' };`);
  one('the rally point moved while units are in production', `const p1 = spot(0.12), p2 = { x: fac.x + 5 * CELL, y: fac.y + 4 * CELL }; setRally(fac, p1.x, p1.y); const a = make(fac, 'mtank', 3); setRally(fac, p2.x, p2.y); const b = make(fac, 'mtank', 3); step(60);
    const near = (l, p) => l.every((u) => Math.hypot(u.x - p.x, u.y - p.y) < CELL * 6);
    return { ok: near(a, p1) && near(b, p2) && a.concat(b).every((u) => unitControl(u) === 'reserve'), note: 'the first three at the old point ' + near(a, p1) + ', the next three at the new ' + near(b, p2) };`);
  one('NO RALLY: the building back to automatic management', `const p = spot(0.15); setRally(fac, p.x, p.y); const a = make(fac, 'mtank', 3); setRally(fac, null, null); const b = make(fac, 'mtank', 10); step(30);
    return { ok: a.every((u) => unitControl(u) === 'reserve' && u.order.type !== 'hunt') && b.every((u) => unitControl(u) === 'auto') && b.some((u) => u.order.type === 'hunt'), note: 'the 3 made with the rally point stay reserves; the 10 made after are automatic (' + b.filter((u) => u.order.type === 'hunt').length + ' sent as a wave)' };`);
  one('no rally point at all (the default): automatic, as before', `const b = make(fac, 'mtank', 10); step(30); return { ok: b.every((u) => unitControl(u) === 'auto') && b.some((u) => u.order.type === 'hunt'), note: b.filter((u) => u.order.type === 'hunt').length + ' of 10 sent as a wave' };`);
};
T.rallyTunnel = () => {
  const r = world({ faction: 'rebels' })(`(() => { setAuto(me, true); const bar = addBuilding('barracks', me, cy0.cx + 5, cy0.cy); bar.buildT = 1;
    const t = addBuilding('route', me, cy0.cx - 6, cy0.cy + 3); if (t) t.buildT = 1; const p = t ? { x: t.x + 3 * CELL, y: t.y + 2 * CELL } : { x: bar.x + 4 * CELL, y: bar.y + 4 * CELL }; setRally(bar, p.x, p.y);
    const type = 'militia'; const a = []; for (let i = 0; i < 10; i++) { a.push(spawnUnit(me, type, bar)); step(1.5); }
    const w = watch(a, p, 8); run(w, 90); return { tunnel: !!t, type, hunted: w.hunted(), routed: a.filter((u) => u.order.type === 'route' || u.inTunnel).length, control: [...new Set(a.map(unitControl))], log: w.log.slice(0, 3) }; })()`);
  check(!r.hunted && !r.routed && r.control.join() === 'reserve' && noBad(r.log), `10 rally beside a Tunnel Network (Rebels, tunnel built ${r.tunnel}): 10 ${r.type} stay at the rally point, none sent or taken into the tunnel ${JSON.stringify(r.log)}`);
};
// 11 Release to Auto Dispatch.
T.release = () => {
  let r = world()(`(() => { const p = spot(0.4); const a = mk('mtank', 0, 6, p); commandMove(a, p.x + 20, p.y); step(8); const rel = a.slice(0, 3), keep = a.slice(3);
    const n = commandRelease(rel); const w = watch(a); run(w, 90);
    const home = rel.every((u) => inBase(me, u)), res = { n, home, staged: rel.every((u) => u.staged), hunted: w.hunted(), keepCtl: keep.map(unitControl), keepOff: Math.round(Math.max(...keep.map((u) => Math.hypot(u.x - p.x - 20, u.y - p.y))) / CELL), log: w.log.filter((l) => /CONTRADICTION/.test(l)) };
    setAuto(me, true); step(5); res.after = rel.filter((u) => u.order.type === 'hunt').length; res.keepAfter = keep.filter((u) => u.order.type === 'hunt').length; return res; })()`);
  check(r.n === 3 && r.home && r.staged && !r.hunted && r.keepCtl.every((c) => c === 'manual') && r.keepOff <= 4 && !r.log.length, `11 release with Auto Dispatch off: the 3 released went to wait at the base (staged), nobody was sent; the 3 not released stayed manual where they were (${r.keepOff} cells off)`);
  check(r.after === 3 && r.keepAfter === 0, `11 Auto Dispatch then switched on: the 3 released go (${r.after}), the 3 kept do not (${r.keepAfter})`);
  r = world()(`(() => { setAuto(me, true); const p = spot(0.4); const a = mk('mtank', 0, 6, p); for (const u of a) u.staged = false; commandMove(a, p.x + 20, p.y); step(8); const others = mk('mtank', 0, 4, spot(0.45)); for (const u of others) u.staged = false; commandGuard(others, others[0].x, others[0].y);
    const n = commandRelease(a.slice(0, 2)); step(3);
    return { n, relHunt: a.slice(0, 2).filter((u) => u.order.type === 'hunt').length, restHunt: a.slice(2).concat(others).filter((u) => u.order.type === 'hunt').length }; })()`);
  check(r.n === 2 && r.relHunt === 2 && r.restHunt === 0, `11 release with Auto Dispatch on: only the 2 released head out (${r.relHunt}); the other 8 manual units are not dispatched (${r.restHunt})`);
  r = world()(`(() => { const p = spot(0.4); const a = mk('mtank', 0, 2, p); commandMove(a, p.x + 20, p.y); step(8); setStance(a, 'hold'); const h = addUnit('harv', me, p.x, p.y + 40); commandMove([h], p.x, p.y + 60); const e = addUnit(UNIT_DEFS.engineer ? 'engineer' : 'eng', me, p.x + 40, p.y + 40); commandMove([e], p.x + 40, p.y + 60); step(3);
    const auto = mk('rifle', 0, 2, { x: cy0.x + 3 * CELL, y: cy0.y + 5 * CELL }); const at = a.map((u) => [u.x, u.y]);
    const n = commandRelease(a.concat([h, e], auto, [null, { kind: 'bld' }])); step(40);
    return { n, moved: Math.round(Math.max(...a.map((u, i) => Math.hypot(u.x - at[i][0], u.y - at[i][1])))), ctl: a.map(unitControl), stance: a.map(stanceOf), hManual: !!h.manual, eManual: !!e.manual, autoStaged: auto.every((u) => u.staged) }; })()`);
  check(r.n === 2 && r.moved < 4 && r.ctl.every((c) => c === 'auto') && r.stance.every((x) => x === 'hold') && r.hManual && r.eManual && r.autoStaged, `11 release, eligibility: 2 of 8 things taken (tanks on Hold Position: released, stance kept, moved ${r.moved} px); the Ore Truck, the Engineer, units already automatic, a structure and a null left alone`);
  r = world()(`(() => { G.rules = { noAutoDispatch: true }; setAuto(me, true); const on = me.auto; const p = spot(0.4); const a = mk('mtank', 0, 12, p); commandMove(a, p.x + 20, p.y); step(6); commandRelease(a); step(120);
    return { on, hunted: a.some((u) => u.order.type === 'hunt'), home: a.every((u) => inBase(me, u)), ai: autoDispatchAllowed({ isAI: true }) }; })()`);
  check(!r.on && !r.hunted && r.home && r.ai, `11 the match rule (G.rules.noAutoDispatch, for a future competitive queue; nothing sets it today): Auto Dispatch stays off (${r.on}), 12 released units wait at the base and are never sent; computer sides unaffected`);
};
// 12 A player-ordered repair and a hunt with nothing known: the unit stays the player's.
T.lifecycle = () => {
  let r = world()(`(() => { setAuto(me, true); const d = addBuilding('depot', me, cy0.cx + 5, cy0.cy + 1); d.buildT = 1; const p = spot(0.3); const a = mk('mtank', 0, 2, p); for (const u of a) { u.staged = false; u.hp = u.maxHp * 0.5; } commandMove(a, p.x + 10, p.y); step(5); commandRepair(a, d);
    const w = watch(a); run(w, 200); return { hp: a.map((u) => Math.round(u.hp / u.maxHp * 100)), hunted: w.hunted(), ctl: a.map(unitControl), staged: a.map((u) => !!u.staged), bad: w.log.filter((l) => /CONTRADICTION/.test(l)) }; })()`);
  check(!r.hunted && r.ctl.every((c) => c === 'manual') && !r.staged.some(Boolean) && !r.bad.length, `12 manual tanks sent to the Service Depot (health now ${r.hp.join('/')}%), Auto Dispatch on: after the repair they are still manual, not staged, not sent`);
  r = world()(`(() => { G.fog[0].fill(0); G.seen = G.fog[0]; const p = spot(0.3); const a = mk('mtank', 0, 3, p); for (const u of a) u.staged = false; commandHunt(a); step(30);
    return { ctl: a.map(unitControl), off: Math.round(Math.max(...a.map((u) => Math.hypot(u.x - p.x, u.y - p.y))) / CELL), staged: a.some((u) => u.staged) }; })()`);
  check(r.ctl.every((c) => c === 'manual') && !r.staged && r.off <= 6, `12 ATTACK with no enemy base known: the tanks stop where they are (${r.off} cells off), still manual (they used to walk home and rejoin the automatic waves)`);
  r = world()(`(() => { const p = spot(0.4); const a = mk('mtank', 0, 3, p); commandMove(a, p.x + 200, p.y); step(2); commandStop(a); const at = a.map((u) => [u.x, u.y]); me.auto = true; step(200);
    return { off: Math.max(...a.map((u, i) => Math.hypot(u.x - at[i][0], u.y - at[i][1]))), ctl: a.map(unitControl), staged: a.some((u) => u.staged), ord: a.map((u) => u.order.type) }; })()`);
  check(r.off < 36 && !r.staged && r.ctl.every((c) => c === 'manual') && r.ord.every((o) => o === 'guard'), `12 Stop (Round 3): the tanks stop where they are and stay the player's; 200 s later with Auto Dispatch on, moved ${r.off.toFixed(0)} px, ${r.ctl[0]} (full coverage: stop-command.js)`);
};
for (const [k, f] of Object.entries(T)) if (!only.length || only.includes(k)) { try { f(); } catch (e) { check(false, k + ': ' + e.stack.split('\n').slice(0, 3).join(' ')); } }
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
