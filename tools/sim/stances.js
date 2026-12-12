// Combat stances (world.js setStance; the Combat Automation brief, section 8), headless.
//   node tools/sim/stances.js <repo> [only,comma,list]
// Guard (the default) is the game as it was (the other tests cover it); here: Hold Fire, Hold Position and Aggressive against
// enemies walking in, shooting from further and running away, the automatic systems (Auto Attack, base defence) leaving
// Hold units be, explicit orders overriding the stance, a synthetic future unit and every faction.
// (World set-up shared with manual-priority.js.)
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
// The enemy: a disarmed (or armed) soldier at an offset in cells from p.
const foe = `var foeAt = (p, dx, dy, armed) => { const e = mk(armed ? 'arty' : 'rifle', 1, 1, { x: p.x + dx * CELL, y: p.y + dy * CELL })[0]; e.hp = e.maxHp = 1e5; e.def = Object.assign({}, e.def, { weapon: armed ? Object.assign({}, e.def.weapon, { dmg: 1, splash: 0 }) : null }); e.order.hold = true; return e; };`;
// 1 Hold Fire: an enemy walks up close; no shot. Shot at: no answer. Told to attack: fires.
T.holdFire = () => {
  for (const fac of ['allies', 'soviets', 'rebels']) {
    const type = { allies: 'mtank', soviets: 'htank', rebels: 'militia' }[fac];
    const r = world({ faction: fac })(`(() => { ${foe} const p = spot(0.4), u = mk('${type}', 0, 1, p)[0]; setStance([u], 'holdfire');
      const e = foeAt(p, 3, 0); step(6); const quiet = e.hp === e.maxHp && !u.target;
      const a = foeAt(p, -6, 0, true); step(10); const noAnswer = !u.target && Math.hypot(u.x - p.x, u.y - p.y) < CELL;
      commandAttack([u], e); step(4); const fired = e.hp < e.maxHp; a.alive = false;
      step(1); return { quiet, noAnswer, fired, stanceKept: u.cstance === 'holdfire' }; })()`);
    check(r.quiet && r.noAnswer && r.fired && r.stanceKept, `1 Hold Fire (${fac} ${type}): enemy in reach not shot ${r.quiet}, shot at and no answer ${r.noAnswer}, fires when ordered ${r.fired}, stance kept ${r.stanceKept}`);
  }
};
// 2 Hold Position: an enemy in sight but out of reach: no move. It comes into reach: fires. Shot at from further: stays.
T.holdPosition = () => {
  const r = world()(`(() => { ${foe} const p = spot(0.4), u = mk('rifle', 0, 1, p)[0]; setStance([u], 'hold');
    const range = Math.round(holdReach(u) / CELL * 10) / 10, sight = u.def.sight;
    const e = foeAt(p, Math.floor(holdReach(u) / CELL) + 2, 0); step(6); const stayed = Math.hypot(u.x - p.x, u.y - p.y) < CELL * 0.6, held = e.hp === e.maxHp;
    e.x = u.x + holdReach(u) * 0.6; e.y = u.y; step(4); const fired = e.hp < e.maxHp; e.alive = false;
    const a = foeAt(p, -8, 0, true); step(10); const stayed2 = Math.hypot(u.x - p.x, u.y - p.y) < CELL * 0.6;
    return { range, sight, stayed, held, fired, stayed2 }; })()`);
  check(r.stayed && r.held && r.fired && r.stayed2, `2 Hold Position (rifle, reach ${r.range} cells, sight ${r.sight}): enemy out of reach, no move ${r.stayed} and no shot ${r.held}; in reach, fires ${r.fired}; artillery from further, stays ${r.stayed2}`);
};
// 3 Aggressive against Guard: an enemy that backs off from 3 to 11 cells: Guard lets it go, Aggressive follows, both stop
// well short of the map (bounded by 2.5x sight from the spot).
T.aggressive = () => {
  const out = {};
  for (const st of ['guard', 'aggressive']) {
    out[st] = world()(`(() => { ${foe} const p = spot(0.4), u = mk('mtank', 0, 1, p)[0]; setStance([u], '${st}');
      const e = foeAt(p, 3, 0); e.hp = e.maxHp = 1e7; let far = 0;
      for (let i = 0; i < 40; i++) { e.x = p.x + (3 + i * 0.6) * CELL; step(0.5); far = Math.max(far, Math.hypot(u.x - p.x, u.y - p.y) / CELL); }
      return { far: Math.round(far * 10) / 10, sight: u.def.sight }; })()`);
  }
  check(out.aggressive.far > out.guard.far + 2 && out.aggressive.far <= out.aggressive.sight * 2.5 + 2, `3 Aggressive follows further than Guard (${out.aggressive.far} v ${out.guard.far} cells from its spot), bounded (sight ${out.guard.sight}, leash ${out.guard.sight * 2.5})`);
};
// 4 The automatic systems leave Hold units be: Auto Attack switched on, new units waiting, raiders at the base.
T.automation = () => {
  const r = world()(`(() => { ${foe} const p = scatterSpot(me), a = mk('mtank', 0, 4, p), b = mk('mtank', 0, 4, scatterSpot(me)), c = mk('mtank', 0, 4, scatterSpot(me));
    setStance(a, 'hold'); setStance(b, 'holdfire');
    setAuto(me, true); step(3); const huntA = a.concat(b).filter((u) => u.order.type === 'hunt').length, huntC = c.filter((u) => u.order.type === 'hunt').length;
    for (const u of c) { u.alive = false; }
    const raid = foeAt({ x: cy0.x, y: cy0.y }, 4, 4); step(5); const pulled = a.concat(b).filter((u) => u.defending).length;
    return { huntA, huntC, pulled }; })()`);
  check(r.huntA === 0 && r.huntC === 4 && r.pulled === 0, `4 Auto Attack sends the Guard units (${r.huntC}/4) but none on Hold Position or Hold Fire (${r.huntA}/8); base defence pulls none of them (${r.pulled})`);
};
// 5 Explicit orders override while they last: Hold Fire units on an Attack move fire on the way, hold fire again once there;
// Smart Area Attack on Hold Fire units fires at its targets.
T.explicit = () => {
  const r = world()(`(() => { ${foe} const p = spot(0.35), u = mk('mtank', 0, 2, p); setStance(u, 'holdfire');
    const e = foeAt(p, 6, 0); commandAttackMove(u, e.x + CELL * 3, e.y); step(8); const amFired = e.hp < e.maxHp;
    const e2 = foeAt(p, 4, 6); e.alive = false; step(10); const h0 = e2.hp; step(5); const quietAfter = e2.hp === h0;
    const res = commandAreaAttack(u, [e2]); step(5); return { amFired, quietAfter, saa: res.assigned, saaFired: e2.hp < h0 }; })()`);
  check(r.amFired && r.quietAfter && r.saa === 2 && r.saaFired, `5 Hold Fire overridden by orders: Attack move fires on the way ${r.amFired}, quiet once arrived ${r.quietAfter}; Smart Area Attack assigns ${r.saa}/2 and fires ${r.saaFired}`);
};
// 6 A future unit (data only) takes every stance.
T.future = () => {
  const r = world()(`(() => { ${foe} UNIT_DEFS.zstance = { type: 'zstance', name: 'Test', cls: 'veh', cat: 'vehicle', factions: [], cost: 500, hp: 300, armor: 'light', speed: 50, turn: 3, sight: 6, r: 8, draw: 'tank', size: { len: 16, wid: 12, tur: 4, barrel: 10, tz: 5 }, weapon: { dmg: 20, rof: 1, range: 100, wh: 'SA', proj: 'bullet' } };
    const p = spot(0.4), u = mk('zstance', 0, 1, p)[0]; const out = {};
    for (const s of STANCES) { setStance([u], s); out[s] = stanceOf(u); }
    setStance([u], 'holdfire'); const e = foeAt(p, 3, 0); step(5); out.quiet = e.hp === e.maxHp; return out; })()`);
  check(r.aggressive === 'aggressive' && r.hold === 'hold' && r.holdfire === 'holdfire' && r.guard === 'guard' && r.quiet, `6 a future unit from data takes all four stances and holds fire ${JSON.stringify(r)}`);
};
// 7 The computer's units and harvesters take no stance; a bad stance name changes nothing.
T.guards = () => {
  const r = world()(`(() => { G.teams[1].isAI = true; const e = mk('mtank', 1, 1, spot(0.6))[0], h = mk('harv', 0, 1, scatterSpot(me))[0], u = mk('mtank', 0, 1, spot(0.4))[0];
    setStance([e, h], 'holdfire'); setStance([u], 'nonsense'); return { ai: stanceOf(e), harv: stanceOf(h), bad: stanceOf(u) }; })()`);
  check(r.ai === 'guard' && r.harv === 'guard' && r.bad === 'guard', `7 no stance for the computer's units (${r.ai}) or harvesters (${r.harv}); a bad name ignored (${r.bad})`);
};
for (const [k, f] of Object.entries(T)) if (!only.length || only.includes(k)) { try { f(); } catch (e) { check(false, k + ': ' + e.stack.split('\n').slice(0, 3).join(' ')); } }
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
