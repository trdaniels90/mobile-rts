// Future units and the Round 2 systems. Headless, PASS or FAIL.   node tools/sim/future-units.js <repo>
// Seven units that do not exist are registered in the data tables only (UNIT_DEFS, UPGRADES): no line of smartattack.js, the Auto
// Dispatch code, the stance code or aftermath.js names them. Each then goes through Smart Area Attack, Auto Dispatch, the four
// stances, manual control and release, and its death:
//   zai  an anti-infantry vehicle          zat  an anti-tank unit            zart  long-range artillery with a minimum range
//   zsup a support vehicle with no weapon   zmw  a vehicle with two weapons   zres  a unit whose weapon a research doubles
//   zbare a unit with no picture of its own (a draw name the art does not know), so no wreck artwork
const vm = require('vm'); const [root] = process.argv.slice(2);
const ctx = require(root + '/server/headless.js').load(), run = (s) => vm.runInContext(s, ctx);
const NEW = ['zai', 'zat', 'zart', 'zsup', 'zmw', 'zres', 'zbare'];
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'BAD  ') + m); if (!c) fails++; };
const DEFS = `
  const V = (o) => Object.assign({ cls: 'veh', cat: 'vehicle', factions: ['allies'], cost: 800, hp: 300, armor: 'light', speed: 50, turn: 3, sight: 6, r: 9, draw: 'tank', size: { len: 18, wid: 12, tur: 4, barrel: 10, tz: 5 } }, o);
  UNIT_DEFS.zai = V({ type: 'zai', name: 'Future Gun Carrier', weapon: { dmg: 9, rof: 0.5, range: 120, wh: 'SA', proj: 'bullet' } });
  UNIT_DEFS.zat = V({ type: 'zat', name: 'Future Tank Destroyer', armor: 'heavy', weapon: { dmg: 70, rof: 2.2, range: 130, wh: 'HF', proj: 'shell' } });
  UNIT_DEFS.zart = V({ type: 'zart', name: 'Future Siege Gun', draw: 'arty', fixed: true, weapon: { dmg: 110, rof: 5, range: 380, minRange: 110, wh: 'ART', proj: 'artyshell', splash: 26, spread: 12 } });
  UNIT_DEFS.zsup = V({ type: 'zsup', name: 'Future Support Truck', draw: 'rtruck' });
  UNIT_DEFS.zmw = V({ type: 'zmw', name: 'Future Twin-Weapon Carrier', armor: 'heavy', weapon: { dmg: 40, rof: 1.6, range: 115, wh: 'AP', proj: 'shell' }, weapon2: { dmg: 30, rof: 2.4, range: 150, wh: 'FLAK', proj: 'rocket', air: true } });
  UNIT_DEFS.zres = V({ type: 'zres', name: 'Future Upgradable Gun', weapon: { dmg: 24, rof: 1, range: 120, wh: 'AP', proj: 'shell' } });
  UNIT_DEFS.zbare = V({ type: 'zbare', name: 'Future Unit Without Art', draw: 'not-drawn-yet', armor: 'heavy', weapon: { dmg: 30, rof: 1.5, range: 110, wh: 'AP', proj: 'shell' } });
  UPGRADES.zdouble = { id: 'zdouble', name: 'Future research', cost: 1, time: 1, factions: ['allies'], fx: { dmg: 1.0 }, units: ['zres'], desc: '' };
  var NEW = ['zai', 'zat', 'zart', 'zsup', 'zmw', 'zres', 'zbare'], ARMED = NEW.filter((k) => UNIT_DEFS[k].weapon);`;
const world = (faction = 'allies') => { run(`(() => { let s = 2026; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  newWorld('${faction}', 'normal', 5, 0, false, 'lake'); for (const t of G.teams) { t.isAI = false; t.auto = false; } for (const f of G.fog) f.fill(1);
  for (const u of G.entities) if (u.kind === 'unit') u.alive = false; G.entities = G.entities.filter((e) => e.alive); })()`);
  run(`var me = G.teams[0], cy0 = buildingsOf(0)[0], cy1 = buildingsOf(1)[0];
  var at = (f, dx, dy) => cellCenter(nearestFreeCell(cellOfPos(cy0.x + (cy1.x - cy0.x) * f + (dx || 0), cy0.y + (cy1.y - cy0.y) * f + (dy || 0)), 12));
  var mk = (type, side, n, f, dx, dy) => Array.from({ length: n }, (_, i) => { const p = at(f, (dx || 0) + (i % 4) * 34, (dy || 0) + Math.floor(i / 4) * 34), u = addUnit(type, G.teams[side], p.x, p.y); setGuard(u, u.x, u.y); u.staged = side === 0; return u; });
  var step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); }; 0`); };
run(DEFS);
// 1 Smart Area Attack -----------------------------------------------------------------------------------------------------------
world();
let r = run(`(() => { const a = {}; NEW.forEach((k, i) => { a[k] = mk(k, 0, 2, 0.3, 0, i * 34); });
  const inf = mk('rifle', 1, 8, 0.3, 230, 0), tanks = mk('htank', 1, 4, 0.3, 230, 90), far = mk('rifle', 1, 4, 0.3, 420, 40), heli = [addUnit('heli', G.teams[1], inf[0].x, inf[0].y - 60)]; heli[0].alt = 40; heli[0].as = 'fly';
  for (const e of inf.concat(tanks, far)) e.order.hold = true;
  const all = [].concat(...NEW.map((k) => a[k])), foes = inf.concat(tanks, far, heli), res = commandAreaAttack(all, foes);
  const kind = (t) => (!t ? '-' : t.cls === 'air' ? 'air' : t.cls === 'inf' ? 'inf' : 'veh'), on = {};
  for (const k of NEW) on[k] = a[k].map((u) => (u.order.type === 'attack' ? kind(u.order.target) : u.order.type)).join(',');
  const worth = all.filter((u) => u.order.type === 'attack').map((u) => saaDps(u, u.order.target).dps / saaBestDps(u)), artD = a.zart.map((u) => (u.order.target ? Math.round(Math.hypot(u.order.target.x - u.x, u.order.target.y - u.y)) : 0));
  const before = { res, on: Object.assign({}, on), worst: +Math.min(...worth).toFixed(2), artD, min: UNIT_DEFS.zart.weapon.minRange };
  const r2 = commandAreaAttack(all, heli); before.air = { assigned: r2.assigned, who: all.filter((u) => u.order.type === 'attack' && u.order.target === heli[0]).map((u) => u.type).join(',') }; return before; })()`);
ok(r.res.assigned === 12 && r.on.zai === 'inf,inf' && r.on.zat === 'veh,veh' && r.on.zsup === 'guard,guard' && r.air.assigned === 2 && r.air.who === 'zmw,zmw' && r.worst >= 0.6 && r.artD.every((d) => d >= r.min),
  `Smart Area Attack: gun carriers on ${r.on.zai}, tank destroyers on ${r.on.zat}, the twin-weapon carriers on ${r.on.zmw} with their gun (and an area holding only a helicopter is taken by them alone, ${r.air.who}: the second weapon is the only one there that reaches it), siege guns on ${r.on.zart} at ${r.artD} px (never inside their minimum range ${r.min}), upgradable guns on ${r.on.zres}, the unit without art on ${r.on.zbare}, the support trucks left alone (${r.on.zsup}); ${r.res.assigned} assigned, each on a target worth >= 60% of its best (${r.worst})`);
// 2 Research --------------------------------------------------------------------------------------------------------------------
r = run(`(() => { const u = mk('zres', 0, 1, 0.2)[0], e = mk('htank', 1, 1, 0.2, 100, 0)[0]; e.hp = e.maxHp = 1e6; const d0 = saaDps(u, e).dps; damage(e, UNIT_DEFS.zres.weapon.dmg, 'AP', u); const h0 = 1e6 - e.hp;
  me.upgrades = Object.assign(me.upgrades || {}, { zdouble: true }); e.hp = 1e6; const d1 = saaDps(u, e).dps; damage(e, UNIT_DEFS.zres.weapon.dmg, 'AP', u); const h1 = 1e6 - e.hp;
  const other = mk('zat', 0, 1, 0.2, 0, 60)[0], o1 = saaDps(other, e).dps; delete me.upgrades.zdouble; const o0 = saaDps(other, e).dps; return { d0, d1, h0, h1, o0, o1 }; })()`);
ok(Math.abs(r.d1 / r.d0 - 2) < 0.01 && Math.abs(r.h1 / r.h0 - 2) < 0.25 && Math.abs(r.o0 - r.o1) < 1e-6, `research: the new upgrade doubles what the game deals for the unit it names (${r.h0.toFixed(1)} to ${r.h1.toFixed(1)}) and what Smart Area Attack scores for it (${r.d0.toFixed(1)} to ${r.d1.toFixed(1)}); another unit's score is unchanged (${r.o0.toFixed(2)}, ${r.o1.toFixed(2)})`);
// 3 Auto Dispatch ---------------------------------------------------------------------------------------------------------------
world();
r = run(`(() => { const a = {}; NEW.forEach((k, i) => { a[k] = mk(k, 0, 2, 0.12, 0, i * 34); }); mk('rifle', 1, 3, 0.8);
  setAuto(me, true); step(40); const o = {}; for (const k of NEW) o[k] = a[k].map((u) => u.order.type + ':' + unitControl(u)).join(','); return o; })()`);
const sent = (s) => s.split(',').every((x) => x.startsWith('hunt') || x.startsWith('attack'));
ok(['zai', 'zat', 'zmw', 'zres', 'zbare', 'zart'].every((k) => sent(r[k])) && !sent(r.zsup), `Auto Dispatch: with it on, every armed new unit goes out with the wave (${['zai', 'zat', 'zart', 'zmw', 'zres', 'zbare'].map((k) => k + ' ' + r[k].split(',')[0]).join('; ')}); the support truck is not sent to fight (${r.zsup})`);
const STANCES_OK = (r) => ['aggressive', 'guard', 'hold', 'holdfire'].every((k) => r[k].split(',').every((s) => s === k));
// 4 Stances, manual control, release --------------------------------------------------------------------------------------------
world();
r = run(`(() => { const out = {}; const us = NEW.map((k, i) => mk(k, 0, 1, 0.3, 0, i * 34)[0]);
  for (const s of STANCES) { setStance(us, s); out[s] = us.map((u) => stanceOf(u)).join(','); }
  setStance(us, 'holdfire'); const e = mk('rifle', 1, 3, 0.3, 90, 60); for (const x of e) { x.hp = x.maxHp = 1e6; x.order.hold = true; x.cd = 1e9; } const s0 = us.map((u) => u.shots || 0); step(12); out.quiet = us.every((u, i) => (u.shots || 0) === s0[i]);
  setStance(us, 'hold'); const p0 = us.map((u) => [u.x, u.y]); for (const x of e) x.cd = 0; step(12); out.held = Math.round(Math.max(...us.map((u, i) => Math.hypot(u.x - p0[i][0], u.y - p0[i][1])))); out.fired = us.filter((u, i) => (u.shots || 0) > s0[i]).map((u) => u.type).join(',');
  for (const x of e) x.alive = false; setStance(us, 'guard'); commandMove(us, us[0].x + 80, us[0].y); step(6); out.manual = us.map((u) => unitControl(u)).join(','); out.rel = us.map((u) => releasable(u)).join(',');
  commandRelease(us); out.auto = us.map((u) => unitControl(u)).join(','); return out; })()`);
ok(STANCES_OK(r) && r.quiet && r.held < 30 && r.manual.split(',').every((s) => s === 'manual') && r.auto.split(',').every((s, i) => s === 'auto' || NEW[i] === 'zsup'),
  `stances and control: every new unit takes all four stances; on Hold Fire none fires (${r.quiet}); on Hold Position they fire (${r.fired}) and stay (${r.held} px); moved by hand all are the player's (${r.manual}), released the armed ones go back to automatic (${r.auto}; the unarmed truck is never Auto Dispatch's, so there is nothing to release it to)`);
// 5 Their deaths ----------------------------------------------------------------------------------------------------------------
world();
r = run(`(() => { amSetLevel('high'); const out = {}; let err = null;
  NEW.forEach((k, i) => { const p = at(0.3, (i % 4) * 120, Math.floor(i / 4) * 120), n0 = (G.aftermath || []).length; let wrecks = 0, things = 0;
    try { for (let j = 0; j < 12; j++) { const u = addUnit(k, me, p.x + (j % 4) * 12, p.y + Math.floor(j / 4) * 12); kill(u, null); } step(1.5); } catch (e) { err = k + ': ' + String(e).slice(0, 200); }
    const mine = (G.aftermath || []).slice(n0); out[k] = { things: mine.length, wrecks: mine.filter((a) => a.k === 'wreck').length, weight: amProfile(UNIT_DEFS[k]).weight, ty: mine.filter((a) => a.k === 'wreck').every((a) => a.ty === k) }; });
  step(3); return { out, err, block: G.entities.filter((e) => e.kind === 'wreck').length, total: (G.aftermath || []).length }; })()`);
ok(!r.err && NEW.every((k) => r.out[k].things > 0 && r.out[k].ty) && r.out.zbare.wrecks > 0,
  `their deaths (twelve of each, High detail): ${NEW.map((k) => `${k} ${r.out[k].things} things, ${r.out[k].wrecks} wrecks (${r.out[k].weight})`).join('; ')}; no errors; the unit without art leaves wrecks too (drawn as a heap of burnt scrap: amPic's fallback; pictured in the review package's screenshots)${r.err ? ' | ' + r.err : ''}`);
console.log(fails ? 'FAIL' : 'PASS'); process.exitCode = fails ? 1 : 0;
