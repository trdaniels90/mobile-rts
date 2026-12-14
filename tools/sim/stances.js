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
    var mk = (type, side, n, at) => Array.from({ length: n }, (_, i) => { const u = addUnit(type, G.teams[side], at.x + (i % 4) * (UNIT_DEFS[type].cls === 'inf' ? 14 : 34), at.y + Math.floor(i / 4) * (UNIT_DEFS[type].cls === 'inf' ? 14 : 34)); setGuard(u, u.x, u.y); u.staged = side === 0; return u; });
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
// ---- Review Round 2, section 13 ----
// 8 Hold Position against every automatic movement, one by one, 90 s each: never more than a step from its spot.
T.holdEverything = () => {
  const W = world();
  W(`${foe} var held = (name, setup) => { for (const u of G.entities) if (u.kind === 'unit') u.alive = false; G.entities = G.entities.filter((e) => e.alive); me.auto = false; me.assist = false;
      const p = spot(0.25), us = mk('mtank', 0, 3, p); setStance(us, 'hold'); const at = us.map((u) => [u.x, u.y]); setup(us, p); let off = 0, hunts = 0;
      for (let i = 0; i < 90; i++) { step(1); us.forEach((u, k) => { if (u.alive) off = Math.max(off, Math.hypot(u.x - at[k][0], u.y - at[k][1])); if (u.order.type === 'hunt') hunts++; }); }
      const end = Math.max(...us.map((u, k) => (u.alive ? Math.hypot(u.x - at[k][0], u.y - at[k][1]) : 0)));
      return { name, off: Math.round(off), end: Math.round(end), hunts, stance: us.every((u) => !u.alive || stanceOf(u) === 'hold') }; }; 0`);
  const C = W('CELL');
  const cases = [
    ['Auto Dispatch switched on, and a full wave waiting beside them', `(us, p) => { mk('rifle', 0, 10, { x: p.x, y: p.y + 40 }); setAuto(me, true); }`],
    ['the base raided (base defence)', `(us, p) => { const r = mk('ltank', 1, 3, { x: cy0.x - 6 * CELL, y: cy0.y + 4 * CELL }); for (const e of r) { e.hp = 1e6; e.staged = false; } commandAttack(r, cy0); }`],
    ['shot at again and again from beyond their reach (retaliation)', `(us, p) => { for (const [dx, dy] of [[9, 0], [-9, 0], [0, 9]]) foeAt(p, dx, dy, true); }`],
    ['an enemy walking past just out of reach (pursuit)', `(us, p) => { const e = foeAt(p, 8, -6); e.order.hold = false; commandMove([e], p.x + 8 * CELL, p.y + 8 * CELL); }`],
    ['ATTACK pressed with no enemy base known, then nothing (the old walk home)', `(us, p) => { G.fog[0].fill(0); commandHunt(us); step(2); G.fog[0].fill(1); }`],
    ['Release to Auto Dispatch while on Hold Position, Auto Dispatch on', `(us, p) => { setAuto(me, true); for (const u of us) takeOver(u, 'move'); commandRelease(us); }`],
  ];
  for (const [name, setup] of cases) { const r = W(`held(${JSON.stringify(name)}, ${setup})`); check(r.off <= C * 3 && r.end <= C && r.hunts === 0 && r.stance, `8 Hold Position, ${r.name}: ${r.end} px from their spots after 90 s (${r.off} px at most, nudged by passing allies), never sent hunting, stance kept`); }
  // An explicit move is still obeyed, and the stance is kept at the new place.
  const r = W(`(() => { for (const u of G.entities) if (u.kind === 'unit') u.alive = false; G.entities = G.entities.filter((e) => e.alive); me.auto = false;
    const p = spot(0.25), u = mk('mtank', 0, 1, p)[0]; setStance([u], 'hold'); const to = { x: p.x + 5 * CELL, y: p.y }; commandMove([u], to.x, to.y); step(25);
    const arrived = Math.hypot(u.x - to.x, u.y - to.y) < CELL * 2, at = [u.x, u.y]; const e = foeAt(to, 8, 0, true); step(40);
    return { arrived, stance: stanceOf(u), off: Math.round(Math.hypot(u.x - at[0], u.y - at[1])), ctl: unitControl(u) }; })()`);
  check(r.arrived && r.stance === 'hold' && r.off <= C && r.ctl === 'manual', `8 Hold Position and an explicit move: obeyed (arrived ${r.arrived}), the stance is kept at the new spot (shot at from afar there: moved ${r.off} px)`);
};
// 9 Hold Fire: the paths a shot could still come from.
T.holdFireAll = () => {
  const r = world({ faction: 'soviets' })(`(() => { ${foe} const p = spot(0.3), u = mk('mammoth', 0, 1, p)[0]; setStance([u], 'holdfire');
    const g = foeAt(p, 3, 0), h = addUnit('heli', G.teams[1], p.x + 60, p.y - 40); h.as = 'air'; h.alt = 40; h.hp = h.maxHp = 1e6; h.def = Object.assign({}, h.def, { weapon: null, weapon2: null }); setGuard(h, h.x, h.y); h.order.hold = true;
    const s0 = u.shots || 0; step(20); const quiet = (u.shots || 0) === s0 && g.hp === g.maxHp && h.hp === h.maxHp;
    setAuto(me, true); u.staged = true; const r2 = mk('ltank', 1, 2, { x: cy0.x - 6 * CELL, y: cy0.y + 4 * CELL }); for (const e of r2) e.hp = 1e6; commandAttack(r2, cy0); step(20);
    const still = (u.shots || 0) === s0 && u.order.type === 'guard' && Math.hypot(u.x - p.x, u.y - p.y) < CELL;
    commandAttack([u], g); step(8); const fired = (u.shots || 0) > s0;
    return { quiet, still, fired, stance: stanceOf(u) }; })()`);
  check(r.quiet && r.still && r.fired && r.stance === 'holdfire', `9 Hold Fire (Mammoth Tank, two weapons): 20 s beside a soldier and under a helicopter, neither weapon fired (${r.quiet}); Auto Dispatch on and the base raided: not sent, not firing (${r.still}); an attack order: fires (${r.fired})`);
};
// 10 The Aggressive leash holds whatever the enemy does.
T.leash = () => {
  const W = world();
  const lim = (sight) => sight * 2.5 + 2;
  let r = W(`(() => { ${foe} const p = spot(0.35), u = mk('mtank', 0, 1, p)[0]; setStance([u], 'aggressive'); u.hp = u.maxHp = 1e7; let far = 0, spotOff = 0;
    for (let k = 0; k < 6; k++) { const e = foeAt({ x: u.x, y: u.y }, 3, (k % 2 ? 1 : -1), true); e.hp = e.maxHp = 1e7; for (let i = 0; i < 25; i++) { e.x += CELL * 0.7; step(1); far = Math.max(far, Math.hypot(u.x - p.x, u.y - p.y) / CELL); spotOff = Math.max(spotOff, u.order.type === 'guard' ? Math.hypot(u.order.x - p.x, u.order.y - p.y) / CELL : 0); } e.alive = false; }
    return { far: +far.toFixed(1), spotOff: +spotOff.toFixed(1), sight: u.def.sight, bound: +(Math.max(u.def.sight * CELL * 3, UNIT_DEFS.arty.weapon.range + CELL * 3) / CELL).toFixed(1) }; })()`);
  check(r.far > 4 && r.far <= r.bound + 2 && r.spotOff <= 2, `10 Aggressive, six enemies in a row each shooting and falling back across the map (repeated retaliation, consecutive engagements): never more than ${r.far} cells from its spot (the leash on answering fire: ${r.bound} cells, 3x sight or the shooter's range + 3); its spot moved ${r.spotOff} cells`);
  r = W(`(() => { ${foe} for (const u of G.entities) if (u.kind === 'unit') u.alive = false; G.entities = G.entities.filter((e) => e.alive);
    const p = spot(0.35), u = mk('mtank', 0, 1, p)[0]; setStance([u], 'aggressive'); commandGuard([u], p.x, p.y); u.hp = u.maxHp = 1e7; const e = foeAt(p, 3, 0, true); e.hp = e.maxHp = 1e7; let far = 0;
    for (let i = 0; i < 60; i++) { e.x += CELL * 0.6; step(1); far = Math.max(far, Math.hypot(u.x - p.x, u.y - p.y) / CELL); }
    const bound = Math.max(u.def.sight * 3, ((e.def.weapon && e.def.weapon.range) || 0) + CELL * 3) / CELL; e.alive = false; for (let i = 0; i < 40; i++) step(1);
    return { far: +far.toFixed(1), bound: +bound.toFixed(1), back: +(Math.hypot(u.x - p.x, u.y - p.y) / CELL).toFixed(1), spot: +(Math.hypot(u.order.x - p.x, u.order.y - p.y) / CELL).toFixed(1) }; })()`);
  check(r.far <= r.bound + 2 && r.back <= 1.5 && r.spot < 0.1, `10 Aggressive on a Guard order (an assigned defensive post), a target that keeps retreating: the chase stops at the leash (${r.far} cells out, bound ${r.bound}), and the unit goes back to the post (${r.back} cells from it, the post itself moved ${r.spot})`);
};
// 11 Aircraft take no stance (their rules are the airfield's): the command leaves them out, so none is shown for them.
T.aircraft = () => {
  const r = world()(`(() => { const p = spot(0.3), h = addUnit('heli', me, p.x, p.y), t = mk('mtank', 0, 1, p)[0]; setStance([h, t], 'holdfire'); return { heli: stanceOf(h), raw: h.cstance === undefined, tank: stanceOf(t) }; })()`);
  check(r.heli === 'guard' && r.raw && r.tank === 'holdfire', `11 aircraft: a stance command leaves the helicopter as it was (${r.heli}), the tank beside it takes it (${r.tank}); the STANCE button is only offered for ground fighters (ui.js)`);
};
for (const [k, f] of Object.entries(T)) if (!only.length || only.includes(k)) { try { f(); } catch (e) { check(false, k + ': ' + e.stack.split('\n').slice(0, 3).join(' ')); } }
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
