// Dynamic fog R4: saves from older checkouts on a bridge map, and the exact round trip of each alliance's knowledge. Headless, PASS or FAIL.
//   node tools/sim/fog-r4-saves.js <repo> <old checkout> [label]
// (fog-r3-oldsave.js covers Bridge, a map with no spans; this one adds what it did not.)
// In the old checkout: Twin Lakes (bridge spans), two computers fighting for 150 s; then, by hand: one span broken; one of side 1's
// structures captured by side 0; side 0 building a unit (production under way); if it keeps memories (R2 on: G.mem), a look at side
// 1's base, then one of side 0's tanks ordered onto a structure side 0 remembers out of its sight. Frozen with its SaveGame.freeze.
// Here, adopted:
//   - the spans as they were (each span's hp and standing), and each alliance's knowledge of them built;
//   - the captured structure still side 0's (it and the ordered tank are made tough in the old game, so they last to the save and the end); the production still under way, and finished;
//   - the order on a remembered structure kept (when the old game had memories);
//   - firing, with a positive control: a tank of side 0 put by a structure of side 1 that it sees, ordered at it, fires (shots > 0),
//     and in all the 90 s played on, no shot at a structure out of the shooter's side's sight;
//   - a save made here, after the 90 s, loaded afresh: each alliance's knowledge the same, field by field (G.mem, G.obsMem, G.spanMem,
//     G.wallMem, G.oreMem, G.memFog, G.markWait, G.digView, G.digWait, G.keepMarks and the aftermath's sight bits, a.sa).
const vm = require('vm');
const path = require('path');
const [root, old] = process.argv.slice(2, 4).map((p) => path.resolve(p)), label = process.argv[4];
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const MAPID = 'twinlakes', SIDES = [{ faction: 'allies', ally: 0, ai: true }, { faction: 'soviets', ally: 1, ai: true }];
// (each context its own Math, seeded: server/headless.js hands every context this process's Math, so contexts would share one stream)
const SEED = `Math = Object.create(Math); var seedR = (s) => { Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };`;
const O = require(old + '/server/headless.js').load(), orun = (x) => vm.runInContext(x, O);
orun(`${SEED} seedR(4711); clockFix = 0; newWorld('allies', 'hard', 7, 0, false, '${MAPID}', ${JSON.stringify(SIDES)});
  for (let i = 0; i < 150 * 30; i++) update(1 / 30); 0`);
const before = JSON.parse(orun(`(() => { const r = { t: Math.round(G.t), mem: !!G.mem, ents: G.entities.filter((e) => e.alive).length, order: null, spans: null, cap: null, prod: null };
  for (const t of G.teams) t.isAI = false;
  // a span broken (the one nearest side 1's yard that still stands)
  const cy1 = G.entities.find((e) => e.alive && e.team === 1 && e.type === 'cy');
  if (G.spans && G.spans.length) { const s = G.spans.filter((x) => x.alive).sort((a, b) => Math.hypot(a.cx * CELL - cy1.x, a.cy * CELL - cy1.y) - Math.hypot(b.cx * CELL - cy1.x, b.cy * CELL - cy1.y))[0]; if (s) breakSpan(s, null); r.spans = G.spans.map((x) => [Math.round(x.hp), !!x.alive]); }
  // a structure of side 1 captured by side 0
  const b = G.entities.filter((e) => e.alive && e.kind === 'bld' && e.team === 1 && !e.def.wall && e.type !== 'cy' && !e.def.defense).sort((a, c) => a.id - c.id)[0];
  if (b) { captureBuilding(b, G.teams[0]); b.hp = b.maxHp = 1e7; r.cap = { id: b.id, type: b.type, team: b.team }; }
  // side 0 building a unit
  G.teams[0].credits = Math.max(G.teams[0].credits, 5000);
  const kinds = ['rifle', 'ltank', 'mtank', 'jeep']; for (const k of kinds) { try { if (startProduction(G.teams[0], k) !== false) { const q = G.teams[0].queues; const at = q && Object.values(q).find((x) => x && x.item && x.item.type === k || x && x.type === k || (Array.isArray(x) && x.length)); r.prod = { type: k, units0: G.entities.filter((e) => e.alive && e.team === 0 && e.kind === 'unit' && e.type === k).length, q: JSON.stringify(G.teams[0].queues).slice(0, 200) }; break; } } catch (e) {} }
  for (let i = 0; i < 30; i++) update(1 / 30);
  if (G.mem && typeof glimpse === 'function') { glimpse(0, cy1.x, cy1.y, 8, 0.5); for (let i = 0; i < 90; i++) update(1 / 30); }   // (a look at side 1's base, then out of sight)
  if (G.mem) { const M = G.mem[G.teams[0].ally] || {}, L = typeof liveSight === 'function' ? liveSight(0) : null;
    const g = Object.values(M).find((m) => m && m.alive !== false && m.kind === 'bld' && (!L || !bldLive(L, m))) || null;
    const tank = G.entities.find((e) => e.alive && e.team === 0 && e.kind === 'unit' && e.cls === 'veh' && e.def.weapon && !e.def.naval);
    if (g && tank) { tank.hp = tank.maxHp = 1e7; commandAttack([tank], g); r.order = { tank: tank.id, ghost: !!(tank.order.target && tank.order.target.ghost), target: tank.order.target && tank.order.target.id, type: tank.order.type, at: [Math.round(g.x), Math.round(g.y)] }; } }
  r.spans = G.spans ? G.spans.map((x) => [Math.round(x.hp), !!x.alive]) : null;
  r.queues = JSON.stringify(G.teams[0].queues);
  if (r.cap) { const c = G.byId.get(r.cap.id); r.capEnd = c ? { team: c.team, alive: !!c.alive, hp: Math.round(c.hp) } : 'gone'; }
  return JSON.stringify(r); })()`));
console.log(`old game (${label || old}): ` + JSON.stringify(Object.assign({}, before, { queues: undefined, prod: before.prod && before.prod.type })));
const state = orun('SaveGame.freeze(G)');
const N = require(root + '/server/headless.js').load(), run = (x) => vm.runInContext(x, N);
N.__state = state;
let err = null;
try { run(`${SEED} seedR(4712); clockFix = 0; newWorld('allies', 'hard', 7, 0, false, '${MAPID}'); SaveGame.adopt(__state, MAP); for (const t of G.teams) t.isAI = false; 0`); } catch (e) { err = 'adopt: ' + e.message; }
ok(!err, `adopted here${err ? ' ERROR ' + err : ''}`);
if (err) { console.log('FAIL'); process.exit(1); }
const J = (s) => JSON.parse(run(`JSON.stringify(${s})`));
// spans
const sp = J('G.spans ? G.spans.map((x) => [Math.round(x.hp), !!x.alive]) : null');
ok(!!before.spans && before.spans.some((s) => !s[1]) && JSON.stringify(sp) === JSON.stringify(before.spans), `the bridge spans as saved (${JSON.stringify(before.spans)} → ${JSON.stringify(sp)})`);
// captured
const cap = before.cap && J(`(() => { const b = G.byId.get(${before.cap.id}); return b ? { team: b.team, alive: !!b.alive, type: b.type } : null; })()`);
ok(!!before.cap && cap && cap.team === 0 && cap.alive && cap.type === before.cap.type, `the captured structure still side 0's (${JSON.stringify(before.cap)} → ${JSON.stringify(cap)})`);
// order
const o0 = before.order ? J(`(() => { const u = G.byId.get(${before.order.tank}); return u ? { type: u.order.type, ghost: !!(u.order.target && u.order.target.ghost), target: u.order.target && u.order.target.id } : null; })()`) : null;
if (before.order) ok(o0 && o0.type === 'attack' && o0.target === before.order.target && o0.ghost === before.order.ghost, `the order on a remembered structure kept on loading (${JSON.stringify(before.order)} → ${JSON.stringify(o0)})`);
else console.log(`     (the old game keeps no memories (${before.mem ? 'memories but no remembered structure or tank' : 'pre-fog'}): no order on a memory to keep)`);
ok(J('JSON.stringify(G.teams[0].queues)') === before.queues, `production under way kept (${before.prod ? before.prod.type : 'none started'}; queues the same)`);
// played on 90 s; firing counted; a positive control placed after 10 s
run(`var blind = 0, shots = 0, ctlShots = 0, ctl = null, ctlT = null; var f0 = fireWeapon; fireWeapon = function (src, w, t) {
    if (src && src.team !== undefined && t && t.kind === 'bld' && t.team !== undefined && hostile(src.team, t.team)) { shots++; liveSightOf = { G: null, t: -1, m: {} }; if (!bldLive(liveSight(src.team), t)) blind++; if (src === ctl && t === ctlT) ctlShots++; }
    return f0.apply(this, arguments); };
  var tr = [], prodDone = false, prodType = ${JSON.stringify(before.prod && before.prod.type)}, prodN0 = prodType ? G.entities.filter((e) => e.alive && e.team === 0 && e.kind === 'unit' && e.type === prodType).length : 0; 0`);
let perr = null;
try {
  run(`for (let s = 0; s < 90; s++) { for (let i = 0; i < 30; i++) update(1 / 30);
    if (prodType && G.entities.filter((e) => e.alive && e.team === 0 && e.kind === 'unit' && e.type === prodType).length > prodN0) prodDone = true;
    if (s === 10) {   // the positive control: a tough tank of side 0 put by a standing structure of side 1, ordered at it
      ctlT = G.entities.filter((e) => e.alive && e.kind === 'bld' && e.team === 1 && !e.def.wall).sort((a, b) => a.id - b.id)[0];
      if (ctlT) { const c = nearestFreeCell(cellOfPos(ctlT.x + 70, ctlT.y + 70), 10), p = cellCenter(c); ctl = addUnit('mtank', G.teams[0], p.x, p.y); ctl.hp = ctl.maxHp = 1e7; commandAttack([ctl], ctlT); }
    }
    ${before.order ? `const u = G.byId.get(${before.order.tank}); tr.push(u && u.alive ? [u.order.type, Math.round(Math.hypot(u.x - ${before.order.at[0]}, u.y - ${before.order.at[1]}) / CELL)] : null);` : ''} } 0`);
} catch (e) { perr = e.message; }
const st = J(`({ t: Math.round(G.t), obs: G.obsMem ? Object.keys(G.obsMem).length : 0, span: G.spanMem ? Object.keys(G.spanMem).length : 0, mem: G.mem ? Object.keys(G.mem).length : 0, blind, shots, ctlShots, ctlType: ctlT && ctlT.type, prodDone })`);
ok(!perr && st.obs >= 2 && st.mem >= 2 && st.span >= 2, `played on 90 s: no error${perr ? ' ERROR ' + perr : ''}; knowledge per alliance (routes ${st.obs}, bridges ${st.span}, memories ${st.mem})`);
ok(st.ctlShots > 0, `positive control: a tank by a structure of side 1 it sees (${st.ctlType}), ordered at it, fires (${st.ctlShots} shots)`);
ok(st.blind === 0 && st.shots >= st.ctlShots, `no shot at a structure out of the shooter's side's sight (${st.blind} blind of ${st.shots} shots at enemy structures, ${st.ctlShots} of them the control's)`);
ok(!before.prod || st.prodDone, `the production under way finished after loading (${before.prod ? before.prod.type : 'none'}: ${st.prodDone})`);
if (before.order) {
  const tr = J('tr'), near = tr.findIndex((x) => x && x[1] <= 4), L = tr.filter(Boolean);
  ok(near >= 0 || tr.some((x) => x && x[0] !== 'attack') || (L.length > 60 && L[L.length - 1][1] < L[0][1] * 0.5), `the tank goes on to where the structure was seen (there, its order ended, or more than halfway closer in 90 s: ${L.length ? L[0][1] : '-'} -> closest ${Math.min(...L.map((x) => x[1]))} -> ${L.length ? L[L.length - 1][1] : '-'} cells; ${L.length ? L[L.length - 1][0] : 'gone'} at the end; trace every 10 s ${JSON.stringify(tr.filter((_, i) => i % 10 === 0))})`);
}
// Before that save: this device shows side 0 (fogHostView), the battle is hosted (NetCore, marks kept with the alliances they went
// to, as the game server keeps a co-op battle's), and out of side 0's sight a crater is dug and the ground scorched: so G.digView,
// G.digWait and G.keepMarks hold something to compare. (G.markWait, the marks this device has yet to paint, is filled only where marks
// are painted: art.js returns before it on the game server (HEADLESS), so headless it stays empty; it is compared, not required.)
const extra = J(`(() => { G.me = 0; G.seen = G.fog[0]; NetCore.hook(); NetCore.hosting = true; G.keepMarks = G.keepMarks || [];
  const cy1 = G.entities.find((e) => e.alive && e.team === 1 && e.type === 'cy') || G.entities.find((e) => e.alive && e.team === 1 && e.kind === 'bld');
  liveSightOf = { G: null, t: -1, m: {} }; const L0 = liveSight(0), clear = (px, py) => { for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) { const cx = Math.floor(px / CELL) + i, cy = Math.floor(py / CELL) + j; if (!inMap(cx, cy) || L0[idx(cx, cy)]) return false; } return true; };
  let x = cy1.x, y = cy1.y; found: for (let r = 2; r < 60; r++) for (let a = 0; a < 16; a++) { const px = cy1.x + Math.cos(a * Math.PI / 8) * r * CELL, py = cy1.y + Math.sin(a * Math.PI / 8) * r * CELL; if (clear(px, py)) { x = px; y = py; break found; } }
  const hidden = clear(x, y);
  digViewKeep(); if (G.hgt) digCrater(x, y, 30); else digShown(x, y, 30);   /* (Twin Lakes has no hills (G.hgt): digCrater digs nothing there; what it would show waits the same way) */ scorch(G.tctx, x + 20, y, 18, 7); scorch(G.tctx, x - 30, y + 10, 14, 3);
  for (let i = 0; i < 15; i++) update(1 / 30); NetCore.snapshots([], () => {});
  return { hidden, digWait: (G.digWait || []).length, markWait: (G.markWait || []).length, keepMarks: (G.keepMarks || []).length, digView: !!G.digView }; })()`);
console.log('     knowledge before the save: ' + JSON.stringify(extra));
// A save made here, loaded afresh: each alliance's knowledge field by field.
const KNOW = `(() => {
  const canon = (v, d) => { if (v === null || v === undefined || typeof v !== 'object') return v; if (ArrayBuffer.isView(v)) return Array.from(v);
    if (d > 0 && v.kind && v.id !== undefined && G.byId && G.byId.get(v.id) === v) return { $e: v.id };   // (a live entity referred to: by id)
    if (Array.isArray(v)) return v.map((x) => canon(x, d + 1));
    const o = {}; for (const k of Object.keys(v).sort()) o[k] = canon(v[k], d + 1); return o; };
  const f = {};
  for (const k of ['mem', 'obsMem', 'spanMem', 'wallMem', 'oreMem', 'memFog', 'markWait', 'digView', 'digWait', 'keepMarks']) f[k] = G[k] === undefined ? 'absent' : JSON.stringify(canon(G[k], 0));
  f.amSa = JSON.stringify((G.aftermath || []).map((a) => [a.k, Math.round(a.x), Math.round(a.y), a.sa === undefined ? null : a.sa]));
  f.fog = JSON.stringify(G.fog.map((x) => { let n = 0, h = 0; for (let i = 0; i < x.length; i++) if (x[i]) { n++; h = (h * 31 + i) | 0; } return [n, h]; }));
  return JSON.stringify(f); })()`;
let rt = null, rterr = null;
try {
  const s2 = run('SaveGame.freeze(G)'); const M = require(root + '/server/headless.js').load(); M.__state = s2;
  vm.runInContext(`clockFix = 0; newWorld('allies', 'hard', 7, 0, false, '${MAPID}'); SaveGame.adopt(__state, MAP); 0`, M);
  const a = JSON.parse(run(KNOW)), b = JSON.parse(vm.runInContext(KNOW, M));
  rt = Object.keys(a).map((k) => [k, a[k] === b[k], a[k] ? a[k].length : 0, a[k] === b[k] ? '' : firstDiff(a[k], b[k])]);
} catch (e) { rterr = e.message; }
function firstDiff(x, y) { x = x || ''; y = y || ''; let i = 0; while (i < x.length && x[i] === y[i]) i++; return `at ${i}: ${x.slice(Math.max(0, i - 40), i + 60)} vs ${y.slice(Math.max(0, i - 40), i + 60)}`; }
ok(extra.hidden && !rterr && rt.every((r) => r[1]) && rt.every((r) => r[2] > 8 || r[0] === 'fog' || r[0] === 'markWait'), `a save made here, loaded afresh: each alliance's knowledge present and the same, field by field${rterr ? ' ERROR ' + rterr : ''} (${(rt || []).map((r) => `${r[0]} ${r[1] ? 'same' : 'DIFFERS ' + r[3]} (${r[2]} chars)`).join('; ')})`);
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exitCode = fails ? 1 : 0;
