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
      tick: () => { for (const u of units) { if (!u.alive) continue; const o = u.order;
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
for (const [k, f] of Object.entries(T)) if (!only.length || only.includes(k)) { try { f(); } catch (e) { check(false, k + ': ' + e.stack.split('\n').slice(0, 3).join(' ')); } }
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
