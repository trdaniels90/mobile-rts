// Dynamic fog R3: saves made by an older checkout (before dynamic fog, or R2), loaded by this one and played on. Headless, PASS or FAIL.
//   node tools/sim/fog-r3-oldsave.js <repo> <old checkout> [label]
// In the old checkout: Bridge, two computers fighting for 150 s; if it keeps memories (R2: G.mem), a look at side 1's base, then one of side 0's tanks is ordered
// onto a structure side 0 remembers out of its sight (an active order on a memory). Frozen with its SaveGame.freeze. Here: adopted
// and played on for 90 s: no error; each alliance's knowledge for routes (G.obsMem), bridges (G.spanMem) and memories built; the order
// on the memory kept and carried out (to where it was seen), no shot at a structure out of the shooter's sight; the save made here
// from it loads again the same.
const vm = require('vm');
const path = require('path');
const [root, old] = process.argv.slice(2, 4).map((p) => path.resolve(p)), label = process.argv[4];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const O = require(old + '/server/headless.js').load(), orun = (x) => vm.runInContext(x, O);
orun(`newWorld('allies', 'hard', 7, 0, false, 'bridge', [{ faction: 'allies', ally: 0, ai: true }, { faction: 'soviets', ally: 1, ai: true }]);
  for (let i = 0; i < 150 * 30; i++) update(1 / 30); 0`);
const before = JSON.parse(orun(`(() => { const r = { t: Math.round(G.t), mem: !!G.mem, ents: G.entities.filter((e) => e.alive).length, order: null };
  if (G.mem && typeof glimpse === 'function') { const cy1 = G.entities.find((e) => e.alive && e.team === 1 && e.type === 'cy'); glimpse(0, cy1.x, cy1.y, 8, 0.5); for (let i = 0; i < 90; i++) update(1 / 30); }   // (a look at side 1's base, then out of sight)
  if (G.mem) { const M = G.mem[G.teams[0].ally] || {}, L = typeof liveSight === 'function' ? liveSight(0) : null;
    const g = Object.values(M).find((m) => m && m.alive !== false && m.kind === 'bld' && (!L || !bldLive(L, m))) || null;
    const tank = G.entities.find((e) => e.alive && e.team === 0 && e.kind === 'unit' && e.cls === 'veh' && e.def.weapon && !e.def.naval);
    if (g && tank) { G.teams[0].isAI = false; commandAttack([tank], g); r.order = { tank: tank.id, ghost: !!(tank.order.target && tank.order.target.ghost), target: tank.order.target && tank.order.target.id, type: tank.order.type, at: [Math.round(g.x), Math.round(g.y)] }; } }
  return JSON.stringify(r); })()`));
console.log(`old game (${label || old}): ` + JSON.stringify(before));
const state = orun('SaveGame.freeze(G)');
const N = require(root + '/server/headless.js').load(), run = (x) => vm.runInContext(x, N);
N.__state = state;
let err = null;
try { run(`newWorld('allies', 'hard', 7, 0, false, 'bridge'); SaveGame.adopt(__state, MAP); 0`); } catch (e) { err = 'adopt: ' + e.message; }
ok(!err, `adopted here${err ? ' ERROR ' + err : ''}`);
const o0 = before.order ? JSON.parse(run(`(() => { const u = G.byId.get(${before.order.tank}); return JSON.stringify(u ? { type: u.order.type, ghost: !!(u.order.target && u.order.target.ghost), target: u.order.target && u.order.target.id } : null); })()`)) : null;
if (before.order) ok(o0 && o0.type === 'attack' && o0.target === before.order.target && o0.ghost === before.order.ghost, `the order on a remembered structure kept on loading (${JSON.stringify(before.order)} → ${JSON.stringify(o0)})`);
run(`var blind = 0, shots = 0; var f0 = fireWeapon; fireWeapon = function (src, w, t) { if (src && src.team !== undefined && t && t.kind === 'bld' && t.team !== undefined && hostile(src.team, t.team)) { shots++; if (!bldLive(liveSight(src.team), t)) blind++; } return f0.apply(this, arguments); };
  var tr = []; 0`);
try { run(`for (let s = 0; s < 90; s++) { for (let i = 0; i < 30; i++) update(1 / 30); ${before.order ? `const u = G.byId.get(${before.order.tank}); tr.push(u && u.alive ? [u.order.type, Math.round(Math.hypot(u.x - ${before.order.at[0]}, u.y - ${before.order.at[1]}) / CELL)] : null);` : ''} } 0`); } catch (e) { err = 'play: ' + e.message + ' ' + (e.stack || '').split('\n')[1]; }
const st = JSON.parse(run(`JSON.stringify({ t: Math.round(G.t), obs: G.obsMem ? Object.keys(G.obsMem).length : 0, span: G.spanMem ? Object.keys(G.spanMem).length : 0, mem: G.mem ? Object.keys(G.mem).length : 0, blind, shots })`));
ok(!err && st.obs >= 2 && st.mem >= 2 && (st.span >= 2 || !run('G.spans && G.spans.length')), `played on 90 s: no error${err ? ' ERROR ' + err : ''}; knowledge built per alliance (routes ${st.obs}, bridges ${st.span}, memories ${st.mem})`);
ok(st.blind === 0, `no shot at a structure out of the shooter's side's sight (${st.blind} of ${st.shots} at enemy structures)`);
if (before.order) {
  const tr = JSON.parse(run('JSON.stringify(tr)')), near = tr.findIndex((x) => x && x[1] <= 4);
  const L = tr.filter(Boolean);
  ok(near >= 0 || tr.some((x) => x && x[0] !== 'attack') || (L.length > 60 && L[L.length - 1][1] < L[0][1] * 0.5), `the tank goes on to where the structure was seen (there, its order ended there, or more than halfway closer in 90 s) (closest ${Math.min(...tr.filter(Boolean).map((x) => x[1]))} cells; ${JSON.stringify(tr.filter((x, i) => i % 15 === 0))})`);
}
// saved again here and loaded again
let err2 = null, same = false;
try { const s2 = run('SaveGame.freeze(G)'); const M = require(root + '/server/headless.js').load(); M.__state = s2; vm.runInContext(`newWorld('allies', 'hard', 7, 0, false, 'bridge'); SaveGame.adopt(__state, MAP); 0`, M);
  const k = 'JSON.stringify([Math.round(G.t), G.entities.filter((e) => e.alive).length, Object.keys(G.mem || {}).length, G.obsMem ? Object.values(G.obsMem).map((a) => a.reduce((s, v) => s + v, 0)) : null])';
  same = vm.runInContext(k, M) === run(k); if (!same) err2 = vm.runInContext(k, M) + ' vs ' + run(k); } catch (e) { err2 = e.message; }
ok(same, `saved here and loaded again: the same (time, things, memories, route knowledge)${err2 ? ' ' + err2 : ''}`);
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exitCode = fails ? 1 : 0;
