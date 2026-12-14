// Saves and the Round 2 systems. Headless, PASS or FAIL.
//   node tools/sim/save-round2.js <repo> <old checkout>     (old checkout: the baseline before this work, e.g. a worktree of 1e4e48c)
// 1 A save made by the old checkout (units commanded by hand, Auto Attack on, a battle under way) loaded here: safe defaults for the
//   new fields (stance Guard, a control state for every unit, no engagements), played on, then the new commands work and it saves again.
// 2 A save made here in the middle of an Auto Dispatch wave, with units on Hold Position, a rally-point reserve, units commanded by
//   hand, things left by the dead and a match rule: all of it is the same after loading, and the battle goes on (the wave still
//   hunting, the holders still on their spots, the reserve still the player's).
// 3 The save from 2 loaded by the old checkout (a player who goes back a version): reported, not required (see the note printed).
const vm = require('vm');
const [root, old] = process.argv.slice(2);
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'BAD  ') + m); if (!c) fails++; };
const prep = `
  var me = G.teams[0]; for (const t of G.teams) { t.isAI = false; t.auto = false; } for (const f of G.fog) f.fill(1);
  for (const u of G.entities) if (u.kind === 'unit') u.alive = false; G.entities = G.entities.filter((e) => e.alive);
  var cy0 = buildingsOf(0).find((b) => b.type === 'cy'), cy1 = buildingsOf(1).find((b) => b.type === 'cy');
  var at = (f, dx, dy) => cellCenter(nearestFreeCell(cellOfPos(cy0.x + (cy1.x - cy0.x) * f + (dx || 0), cy0.y + (cy1.y - cy0.y) * f + (dy || 0)), 12));
  var mk = (type, side, n, f, dx, dy) => Array.from({ length: n }, (_, i) => { const p = at(f, (dx || 0) + (i % 4) * 34, (dy || 0) + Math.floor(i / 4) * 34), u = addUnit(type, G.teams[side], p.x, p.y); setGuard(u, u.x, u.y); u.staged = side === 0; return u; });
  var step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); };`;
const world = `let s = 99; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  newWorld('allies', 'normal', 7, 0, false, 'bridge', [{ faction: 'allies', ally: 0, ai: false }, { faction: 'soviets', ally: 1, ai: false }]);`;
// 1 ---------------------------------------------------------------------------------------------------------------------------
const O = require(old + '/server/headless.js').load(), orun = (x) => vm.runInContext(x, O);
const o1 = JSON.parse(orun(`${world} ${prep}
  var a = mk('mtank', 0, 8, 0.25), b = mk('rifle', 0, 6, 0.25, 0, 90), e = mk('htank', 1, 5, 0.45).concat(mk('rifle', 1, 8, 0.45, 0, 80));
  commandMove(a.slice(0, 4), a[0].x + 120, a[0].y + 40); commandHunt(e); setAuto(me, true); step(25);
  JSON.stringify({ t: G.t, units: G.entities.filter((u) => u.kind === 'unit' && u.alive).length, manual: a.filter((u) => u.manual).length, hasStance: typeof setStance === 'function', hasSaa: typeof commandAreaAttack === 'function' })`));
const oldSave = orun('SaveGame.freeze(G)');
ok(!o1.hasStance && !o1.hasSaa && o1.manual > 0, `the old checkout: a battle at ${Math.round(o1.t)} s with ${o1.units} units, ${o1.manual} commanded by hand, Auto Attack on; it has no stances and no Smart Area Attack; saved (${Math.round(String(oldSave).length / 1024)} KB)`);
const N = require(root + '/server/headless.js').load(), run = (x) => vm.runInContext(x, N);
N.__state = oldSave;
let r = JSON.parse(run(`newWorld('allies', 'normal', 7, 0, false, 'bridge'); SaveGame.adopt(__state, MAP);
  var me = G.teams[0], step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); };
  var us = () => G.entities.filter((u) => u.kind === 'unit' && u.alive && u.team === 0), foes = () => G.entities.filter((u) => u.kind === 'unit' && u.alive && u.team === 1);
  var d = { units: G.entities.filter((u) => u.kind === 'unit' && u.alive).length, stances: [...new Set(us().map(stanceOf))], ctl: [...new Set(us().map(unitControl))].sort(), manual: us().filter((u) => u.manual).length, reserve: us().filter((u) => u.reserve).length, saa: Object.keys(G.saa || {}).length, am: (G.aftermath || []).length, rule: autoDispatchAllowed(me), auto: !!me.auto };
  let err = null; try { step(40); } catch (e) { err = String(e && e.stack || e).slice(0, 300); }
  d.err = err; d.after = us().length + ' v ' + foes().length; d.am2 = (G.aftermath || []).length;
  if (!foes().length) { for (let i = 0; i < 5; i++) { const p = us()[0] || buildingsOf(0)[0]; const u = addUnit('htank', G.teams[1], p.x + 260 + i * 30, p.y + 120); setGuard(u, u.x, u.y); } }
  const res = us().length && foes().length ? commandAreaAttack(us(), foes()) : null; setStance(us().slice(0, 2), 'hold'); try { step(5); } catch (e) { d.err = String(e).slice(0, 200); }
  d.saaRes = res; d.hold = us().filter((u) => stanceOf(u) === 'hold').length; const again = SaveGame.freeze(G); d.again = String(again).length; JSON.stringify(d)`));
ok(r.units === o1.units && r.stances.join() === 'guard' && r.ctl.every((c) => ['auto', 'manual', 'reserve', 'lifecycle'].includes(c)) && r.manual === o1.manual && r.reserve === 0 && r.saa === 0 && r.rule && r.auto, `the old save loaded here: ${r.units} units, every stance ${r.stances} (the default), control states ${r.ctl} (${r.manual} commanded by hand kept, no reserves), no engagements, Auto Dispatch on as saved and allowed`);
ok(!r.err && r.saaRes && r.saaRes.assigned > 0 && r.hold === 2 && r.again > 1000, `played on 40 s without an error (${r.after}; ${r.am2} things left by the dead); then a Smart Area Attack (${r.saaRes && r.saaRes.assigned} assigned) and a stance (${r.hold} on Hold Position) work, and it saves again${r.err ? ': ' + r.err : ''}`);
// 2 ---------------------------------------------------------------------------------------------------------------------------
const C = require(root + '/server/headless.js').load(), crun = (x) => vm.runInContext(x, C);
r = JSON.parse(crun(`${world} ${prep}
  G.rules = { noAutoDispatch: false, test: 'kept' };
  var wave = mk('mtank', 0, 10, 0.2), hold = mk('htank', 0, 3, 0.2, 0, 120), hand = mk('rocket', 0, 3, 0.2, 180, 0), foe = mk('htank', 1, 6, 0.55).concat(mk('rifle', 1, 8, 0.55, 0, 80));
  for (const x of foe) x.order.hold = true;
  setStance(hold, 'hold'); const hs = hold.map((u) => [u.x, u.y]);
  commandMove(hand, hand[0].x + 60, hand[0].y + 60);
  const fac = addBuilding('factory', me, cy0.cx + 4, cy0.cy); fac.buildT = 1; setRally(fac, fac.x + 5 * CELL, fac.y + 3 * CELL); spawnUnit(me, 'mtank', fac);
  setAuto(me, true); step(20);
  for (const x of foe.slice(0, 3)) kill(x, wave[0]); step(4);
  var ids = G.entities.filter((u) => u.kind === 'unit' && u.alive && u.team === 0).map((u) => u.id);
  var snap = () => ids.map((id) => { const u = G.byId.get(id); return !u || !u.alive ? null : [u.type, u.order.type, stanceOf(u), !!u.manual, !!u.reserve, !!u.staged, unitControl(u)].join(':'); });
  const before = snap(), am0 = JSON.stringify((G.aftermath || []).map((a) => [a.k, Math.round(a.x), Math.round(a.y), +a.t0.toFixed(2), +a.life.toFixed(2)])), t0 = G.t;
  const text = SaveGame.freeze(G); globalThis.__text = text; SaveGame.adopt(text, MAP); me = G.teams[0];
  const after = snap(), am1 = JSON.stringify((G.aftermath || []).map((a) => [a.k, Math.round(a.x), Math.round(a.y), +a.t0.toFixed(2), +a.life.toFixed(2)]));
  const d = { n: ids.length, same: JSON.stringify(before) === JSON.stringify(after), before, after, am: JSON.parse(am0).length, amSame: am0 === am1, rules: G.rules, auto: !!me.auto, t: G.t === t0,
    hunting: before.filter((s) => s && s.split(':')[1] === 'hunt').length, holders: before.filter((s) => s && s.split(':')[2] === 'hold').length, reserves: before.filter((s) => s && s.endsWith('reserve')).length, manual: before.filter((s) => s && s.endsWith('manual')).length };
  let err = null; try { step(30); } catch (e) { err = String(e && e.stack || e).slice(0, 300); }
  const hl = hold.map((u) => G.byId.get(u.id)).filter((u) => u && u.alive);
  d.err = err; d.holdOff = Math.round(Math.max(0, ...hl.map((u, i) => Math.hypot(u.x - hs[i][0], u.y - hs[i][1])))); d.holdSt = hl.every((u) => stanceOf(u) === 'hold');
  d.resCtl = G.entities.filter((u) => u.kind === 'unit' && u.alive && u.team === 0 && u.reserve).map(unitControl); d.waveOn = ids.map((id) => G.byId.get(id)).filter((u) => u && u.alive && u.order.type === 'hunt').length; d.left = (G.aftermath || []).length;
  JSON.stringify(d)`));
ok(r.hunting >= 5 && r.holders === 3 && r.reserves >= 1 && r.manual >= 1 && r.am > 0, `saved in the middle of an Auto Dispatch wave: ${r.hunting} units hunting, ${r.holders} on Hold Position, ${r.reserves} rally-point reserve, ${r.manual} commanded by hand, ${r.am} things left by the dead`);
ok(r.same && r.amSame && r.rules && r.rules.test === 'kept' && r.auto && r.t, `loaded: every unit's order, stance and control state the same (${r.n} units), the aftermath the same item for item (${r.am}), the match rules and Auto Dispatch as saved, the clock unchanged${r.same ? '' : ' | ' + JSON.stringify([r.before, r.after])}`);
ok(!r.err && r.holdSt && r.holdOff < 40 && r.resCtl.every((c) => c === 'reserve') && r.waveOn >= 1, `played on 30 s: the wave still hunting (${r.waveOn}), the holders on their spots (${r.holdOff} px at most) and still on Hold Position, the reserve still the player's (${r.resCtl})${r.err ? ': ' + r.err : ''}`);
// 3 ---------------------------------------------------------------------------------------------------------------------------
const O2 = require(old + '/server/headless.js').load(); O2.__text = crun('__text');
let back; try { back = JSON.parse(vm.runInContext(`newWorld('allies', 'normal', 7, 0, false, 'bridge'); SaveGame.adopt(__text, MAP); let err = null; try { for (let i = 0; i < 30 * 30; i++) update(1 / 30); } catch (e) { err = String(e).slice(0, 200); }
  JSON.stringify({ err, units: G.entities.filter((u) => u.kind === 'unit' && u.alive).length, t: Math.round(G.t) })`, O2)); } catch (e) { back = { err: 'refused: ' + String(e).slice(0, 160) }; }
console.log(`note this build's save in the old checkout (going back a version): ${back.err ? 'does not run (' + back.err + ')' : 'loads and plays on 30 s (' + back.units + ' units at ' + back.t + ' s)'}. The old game knows nothing of stances, reserves, engagements or the aftermath list: it ignores those fields (units behave as on Guard under the old rules, wrecks and bodies are not drawn). Not a supported direction; nothing is rewritten in the save.`);
console.log(fails ? 'FAIL' : 'PASS'); process.exitCode = fails ? 1 : 0;
