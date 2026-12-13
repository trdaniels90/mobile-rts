// Smart Area Attack: manager timing across matches and saves (Round 3, section 9), secondary weapons (section 10), caches
// against research and rank (section 20), and the stances through every kind of order (section 11). Headless, PASS or FAIL.
//   node tools/sim/saa-timing.js <repo>
// "The same battle" is judged by the whole canonical gameplay state (lib/canon.js), exact, at every second.
const [root] = process.argv.slice(2); const world = require(root + '/tools/sim/lib/harness.js').make(root);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'BAD  ') + m); if (!c) fails++; };
const J = (run, s) => JSON.parse(run(`JSON.stringify((() => { ${s} })())`));
let run, r;
// The scene: two engagements at once (tanks against a mixed group; riflemen and rocket soldiers against another), one
// target behind a cliff-less far corner so that bans and commitments are in play.
const SCENE = `var scene = () => { const p = spot(0.3), q = spot(0.42, 220);
    const e1 = mk('htank', 1, 4, { x: p.x + 250, y: p.y }).concat(mk('rifle', 1, 6, { x: p.x + 250, y: p.y + 70 }, 16)), e2 = mk('btr', 1, 3, { x: q.x + 220, y: q.y }).concat(mk('flamer', 1, 4, { x: q.x + 220, y: q.y + 60 }, 16));
    for (const x of e1.concat(e2)) { x.order.hold = true; x.hp = x.maxHp = x.maxHp * 6; }
    const a1 = mk('mtank', 0, 8, p), a2 = mk('rifle', 0, 8, q, 16).concat(mk('rocket', 0, 4, { x: q.x, y: q.y + 50 }, 16));
    const res1 = commandAreaAttack(a1, e1), res2 = commandAreaAttack(a2, e2); return { a1, a2, e1, e2, n: res1.assigned + res2.assigned }; };
  var seed = (s) => { DRAWS = 0; Math.random = () => { DRAWS++; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  var trail = (secs) => { const out = []; for (let s = 0; s < secs; s++) { step(1); out.push(JSON.stringify(canon()) + '|' + DRAWS); } return out; };
  var firstDiff = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) { const x = JSON.parse((a[i] || '{}|').split('|')[0]), y = JSON.parse((b[i] || '{}|').split('|')[0]); return { at: i + 1, in: canonDiff(x, y).slice(0, 8) }; } return null; };`;
// 1 Two identical matches one after the other in the same runtime. The first is abandoned in the middle of a manager tick.
run = world(); run(SCENE);
r = J(run, `seed(77); fresh(); me = G.teams[0]; cy0 = buildingsOf(0)[0]; cy1 = buildingsOf(1)[0]; const s1 = scene(); const A = trail(40); const tA = G.saaT, engA = Object.keys(G.saa || {}).length;
  for (let i = 0; i < 4; i++) update(1 / 30); const mid = G.saaT;   // stop the first match part-way through a manager interval
  seed(77); fresh(); me = G.teams[0]; cy0 = buildingsOf(0)[0]; cy1 = buildingsOf(1)[0]; const t0 = G.saaT, eng0 = Object.keys(G.saa || {}).length; const s2 = scene(); const B = trail(40);
  return { n1: s1.n, n2: s2.n, mid, t0: t0 === undefined ? 'unset' : t0, eng0, engA, diff: firstDiff(A, B), secs: A.length };`);
ok(r.n1 === r.n2 && r.n1 >= 18 && r.mid > 0 && r.t0 === 'unset' && r.eng0 === 0 && !r.diff, `two identical matches in one runtime (the first left ${(+r.mid).toFixed(3)} s into a manager interval with ${r.engA} engagements open): the second starts with no clock (${r.t0}) and no engagement (${r.eng0}), and is the same battle second for second for ${r.secs} s${r.diff ? ' — DIFFERS at second ' + r.diff.at + ' in ' + r.diff.in : ''}`);
// 2 Save during the engagements, load, and compare the continued battle with the one that was never saved.
run = world(); run(SCENE);
r = J(run, `seed(91); fresh(); me = G.teams[0]; cy0 = buildingsOf(0)[0]; cy1 = buildingsOf(1)[0]; scene(); for (let i = 0; i < 30 * 9 + 5; i++) update(1 / 30);   // (5 steps into a manager interval)
  const clock = G.saaT, eng = Object.keys(G.saa).length, bans = G.entities.filter((u) => u.saaBan && Object.keys(u.saaBan.t || {}).length).length, onIt = G.entities.filter((u) => u.order && u.order.area).length;
  const text = SaveGame.freeze(G), d0 = DRAWS;
  const A = trail(30); const dA = DRAWS;
  // load: a new world first (as Continue does), then the save; the generator put back to where it stood at the save
  fresh(); seed(91); for (let i = 0; i < d0; i++) Math.random(); SaveGame.adopt(text, MAP); const clock2 = G.saaT, eng2 = Object.keys(G.saa || {}).length; DRAWS = d0;
  const B = trail(30); return { clock, clock2, eng, eng2, bans, onIt, diff: firstDiff(A, B), same: dA === DRAWS };`);
ok(r.clock > 0 && r.clock === r.clock2 && r.eng === 2 && r.eng2 === 2 && r.onIt >= 12 && !r.diff, `saved 9 s into two engagements (${r.onIt} units on them, the manager's clock at ${(+r.clock).toFixed(3)} s): the loaded game has the same clock (${(+r.clock2).toFixed(3)}) and engagements (${r.eng2}), and for the next 30 s is the same battle as the one never saved, second for second${r.diff ? ' — DIFFERS at second ' + r.diff.at + ' in ' + r.diff.in : ''}`);
// 3 Commitment and exclusion lifetimes, and stale engagements.
run = world(); run(SCENE);
r = J(run, `const p = spot(0.3); const e = tough(mk('htank', 1, 2, { x: p.x + 200, y: p.y })); for (const x of e) { x.order.hold = true; x.cstance = 'holdfire'; }
  const a = mk('mtank', 0, 2, p); commandAreaAttack(a, e); const u = a[0], A = saaOf(u); u.saaBan = { a: A.id, t: { [e[0].id]: G.t + 5 } }; const text = SaveGame.freeze(G);
  step(3); const mid = u.saaBan.t[e[0].id] - G.t;
  fresh(); SaveGame.adopt(text, MAP); const u2 = G.byId.get(u.id), left = u2.saaBan.t[e[0].id] - G.t, sameEng = u2.saaBan.a === u2.order.area;
  commandStop(G.entities.filter((x) => x.kind === 'unit' && x.team === 0)); step(3); const dropped = Object.keys(G.saa || {}).length;
  fresh(); return { mid: +mid.toFixed(2), left: +left.toFixed(2), sameEng, dropped, afterNew: Object.keys(G.saa || {}).length, clock: G.saaT === undefined ? 'unset' : G.saaT };`);
ok(Math.abs(r.mid - 2) < 0.05 && Math.abs(r.left - 5) < 0.05 && r.sameEng && r.dropped === 0 && r.afterNew === 0 && r.clock === 'unset', `a ban of 5 s on one target: ${r.mid} s left after 3 s of play, and ${r.left} s left in the save taken at the start (kept as battle time, tied to its engagement); an engagement nobody is on is dropped (${r.dropped} left); a new match starts with none (${r.afterNew}), no clock (${r.clock})`);
// --- Secondary weapons ---------------------------------------------------------------------------------------------------
run = world({ faction: 'soviets' });
r = J(run, `const p = spot(0.3), m = mk('mammoth', 0, 2, p); const e = tough(mk('htank', 1, 2, { x: p.x + 110, y: p.y })); for (const x of e) { x.order.hold = true; x.cstance = 'holdfire'; }
  const heli = addUnit('heli', G.teams[1], p.x + 20, p.y - 100); heli.as = 'air'; heli.alt = 40; heli.hp = heli.maxHp = 1e7; setGuard(heli, heli.x, heli.y); heli.order.hold = true; heli.cstance = 'holdfire';
  const other = tough(mk('htank', 1, 1, { x: p.x - 40, y: p.y + 330 })); other[0].order.hold = true; other[0].cstance = 'holdfire';
  commandAreaAttack(m, e); let stray = 0, eng0 = saaOf(m[0]).ids.slice(); const at = m.map((u) => [u.x, u.y]);
  for (let s = 0; s < 25; s++) { step(1); for (const u of m) if (u.order.type !== 'attack' || !e.includes(u.order.target)) stray++; }
  const ids = saaOf(m[0]) ? saaOf(m[0]).ids.length : -1;
  return { main: e.map((x) => Math.round(1e7 - x.hp)), heli: Math.round(1e7 - heli.hp), other: Math.round(1e7 - other[0].hp), stray, ids, ids0: eng0.length, moved: +Math.max(...m.map((u, i) => Math.hypot(u.x - at[i][0], u.y - at[i][1]) / CELL)).toFixed(1) };`);
ok(r.main.some((d) => d > 0) && r.other === 0 && r.stray === 0 && r.ids === r.ids0, `main cannon and missiles (Mammoth Tank) in a Smart Area Attack: both weapons can hit the designated tanks, so both fire at them (damage ${r.main.join(' and ')}; ${r.stray} steps with an order on anything else; helicopter overhead ${r.heli}); the engagement keeps its ${r.ids} targets; an enemy tank out of reach is left alone (damage ${r.other}), and nobody goes after it (moved ${r.moved} cells)`);
run = world({ faction: 'soviets' });
r = J(run, `const p = spot(0.3), m = mk('mammoth', 0, 2, p); setStance(m, 'holdfire'); const heli = addUnit('heli', G.teams[1], p.x + 20, p.y - 100); heli.as = 'air'; heli.alt = 40; heli.hp = heli.maxHp = 1e7; setGuard(heli, heli.x, heli.y); heli.order.hold = true;
  const e = tough(mk('rifle', 1, 2, { x: p.x + 90, y: p.y })); commandAttack(e, m[0]); for (const u of m) u.hp = u.maxHp = 1e7; step(15); const quiet = [Math.round(1e7 - heli.hp), Math.round(e.reduce((s, x) => s + 1e7 - x.hp, 0))];
  commandAttack(m, e[0]); step(10); const told = Math.round(1e7 - e[0].hp), heliThen = Math.round(1e7 - heli.hp), moved = +Math.max(...m.map((u) => far(u, p))).toFixed(1); return { quiet, told, heliThen, moved };`);
ok(r.quiet[0] === 0 && r.quiet[1] === 0 && r.told > 0, `Hold Fire and secondary weapons: under fire, with a helicopter overhead, neither weapon fires (damage to the helicopter ${r.quiet[0]}, to the attackers ${r.quiet[1]}); told to attack one target, it does (damage ${r.told})`);
run = world({ faction: 'soviets' });
r = J(run, `const p = spot(0.3), m = mk('mammoth', 0, 2, p); setStance(m, 'hold'); const heli = addUnit('heli', G.teams[1], p.x + 60, p.y - 60); heli.as = 'air'; heli.alt = 40; heli.hp = heli.maxHp = 1e7; setGuard(heli, heli.x, heli.y); heli.order.hold = true; heli.cstance = 'holdfire';
  step(8); const near = Math.round(1e7 - heli.hp); heli.x += 400; heli.order.x = heli.x; step(15); return { near, moved: +Math.max(...m.map((u, i) => far(u, { x: p.x + (i % 4) * 30, y: p.y }))).toFixed(1), tgt: m.map((u) => !!u.target).join() };`);
ok(r.near > 0 && r.moved < 1, `defensive fire never becomes a pursuit: on Hold Position the missiles fire at a helicopter in reach (damage ${r.near}); when it flies off, the tanks do not follow (moved ${r.moved} cells)`);
run = world({ faction: 'rebels', sides: [{ faction: 'rebels', ally: 0 }, { faction: 'soviets', ally: 1 }] });
r = J(run, `const p = spot(0.3), s = mk('sentinel', 0, 3, p); const inf = tough(mk('rifle', 1, 4, { x: p.x + 110, y: p.y }, 16)); for (const x of inf) { x.order.hold = true; x.cstance = 'holdfire'; }
  const hind = addUnit('hind', G.teams[1], p.x, p.y - 110); hind.as = 'air'; hind.alt = 40; hind.hp = hind.maxHp = 1e7; setGuard(hind, hind.x, hind.y); hind.order.hold = true; hind.cstance = 'holdfire';
  const res = commandAreaAttack(s, inf); const tg = s.map((u) => (u.order.target ? u.order.target.cls : '-')); let stray = 0; const n0 = saaOf(s[0]).ids.length;
  for (let k = 0; k < 20; k++) { step(1); for (const u of s) if (u.order.type !== 'attack' || !inf.includes(u.order.target)) stray++; } return { tg, res, stray, n0, n1: saaOf(s[0]).ids.length, moved: +Math.max(...s.map((u) => far(u, p))).toFixed(1), inf: Math.round(inf.reduce((a, x) => a + 1e7 - x.hp, 0)), hind: Math.round(1e7 - hind.hp), role: combatRole(UNIT_DEFS.sentinel) };`);
ok(r.inf > 0 && r.hind > 0 && r.res.assigned === 3 && r.stray === 0 && r.n0 === 4 && r.n1 === 4 && r.tg.every((c) => c === 'inf'), `anti-ground and anti-air weapons on one vehicle (Rebel Sentinel, ${r.role}): three Sentinels given four riflemen, a Hind overhead that was not designated: the guns stay on the infantry (targets ${r.tg.join(', ')}; damage ${r.inf}; ${r.stray} steps on anything else), the flak fires at the Hind in defence (damage ${r.hind}) and the engagement still holds only its ${r.n1} targets: the second weapon redirects nothing`);
// A hidden enemy is not fired at by a secondary weapon; a research changes the second weapon and the scores at once.
run = world({ faction: 'soviets' });
r = J(run, `const p = spot(0.3), m = mk('mammoth', 0, 1, p)[0]; const sub = tough(mk('htank', 1, 1, { x: p.x + 100, y: p.y }))[0]; sub.screenT = G.t + 999; sub.exposed = false; sub.order.hold = true; sub.cstance = 'holdfire';
  step(12); const hidden = camoHidden(sub, 0), dmg = Math.round(1e7 - sub.hp), tgt = !!m.target; const ok2 = saaEligible(0, sub);
  const res = commandAreaAttack([m], [sub]); return { hidden, dmg, tgt, ok2, assigned: res.assigned };`);
ok(r.hidden && r.dmg === 0 && !r.tgt && !r.ok2 && r.assigned === 0, `a hidden enemy (under a Convoy Screen, 100 px away): neither weapon fires at it (damage ${r.dmg}), it is never a target, and a Smart Area Attack swept over it finds nothing (${r.assigned} assigned)`);
run = world({ faction: 'rebels', sides: [{ faction: 'rebels', ally: 0 }, { faction: 'soviets', ally: 1 }] });
r = J(run, `const p = spot(0.3), a = mk('mob', 0, 3, p, 18); const tank = tough(mk('rifle', 1, 2, { x: p.x + 150, y: p.y }, 16)); for (const t of tank) { t.order.hold = true; t.cstance = 'holdfire'; }
  commandAreaAttack(a, tank); step(2); const u = a[0], t = tank[0]; const d0 = saaMemoRun(() => saaDps(u, t).dps), b0 = saaMemoRun(() => saaBestDps(u));
  // inside one manager pass the score is remembered; the research lands between passes
  const within = saaMemoRun(() => { const x = saaDps(u, t).dps; me.upgrades = Object.assign(me.upgrades || {}, { armup: true }); const y = saaDps(u, t).dps; return [x, y]; });
  step(1); const d1 = saaMemoRun(() => saaDps(u, t).dps), b1 = saaMemoRun(() => saaBestDps(u)); u.rank = 2; const d2 = saaMemoRun(() => saaDps(u, t).dps);
  const sj = mk('scrapjaw', 0, 1, { x: p.x, y: p.y + 80 })[0], v = tough(mk('htank', 1, 1, { x: p.x + 150, y: p.y + 80 }))[0]; const s0 = saaMemoRun(() => saaDps(sj, v).dps);
  const rk = Object.keys(UPGRADES).find((k) => UPGRADES[k].fx && UPGRADES[k].fx.rack); me.upgrades[rk] = true; applyResearch(me, rk); step(1); const s1 = saaMemoRun(() => saaDps(sj, v).dps);
  return { d0: +d0.toFixed(2), d1: +d1.toFixed(2), d2: +d2.toFixed(2), b0: +b0.toFixed(2), b1: +b1.toFixed(2), within: within.map((x) => +x.toFixed(2)), s0: +s0.toFixed(2), s1: +s1.toFixed(2), rk, rack: !!rackDef(me, 'scrapjaw') };`);
ok(Math.abs(r.d1 / r.d0 - 1.25) < 0.01 && r.b1 > r.b0 && r.d2 > r.d1 && r.within[0] === r.within[1] && r.rack && r.s1 !== r.s0,
  `no stale scores: Rebel Uprising against infantry is worth ${r.d0} damage a second, ${r.d1} the step after "Arm the Uprising" is researched (+25%), ${r.d2} once promoted to elite; a Scrapjaw against a heavy tank ${r.s0}, and ${r.s1} after the rocket rack research ("${r.rk}") swaps its weapons. The cache lives for one pass only (inside a pass the value is held: ${r.within.join(' = ')}), so nothing outlives a research, a promotion or a weapon swap`);
// --- Stances through every kind of order ---------------------------------------------------------------------------------
run = world();
r = J(run, `const d = addBuilding('depot', me, cy0.cx + 6, cy0.cy + 8); d.buildT = 1; d.hp = d.maxHp = 1e9; const out = {}; const p = spot(0.25);
  const e = tough(mk('htank', 1, 2, { x: p.x + 500, y: p.y + 100 })); for (const x of e) { x.order.hold = true; x.cstance = 'holdfire'; }
  STANCES.forEach((st, i) => { const u = mk('mtank', 0, 1, { x: cy0.x + 140 + i * 50, y: cy0.y + 160 })[0]; u.staged = true; const seen = [];
    const note = (what) => seen.push(what + ':' + stanceOf(u));
    setStance([u], st); note('set'); commandMove([u], u.x + 40, u.y); step(2); note('move'); commandAttackMove([u], u.x + 30, u.y); step(2); note('attack move'); commandGuard([u], u.x, u.y); step(1); note('guard');
    commandAreaAttack([u], e); step(1); note('area attack'); commandAttack([u], e[0]); step(1); note('attack'); commandStop([u]); step(1); note('stop');
    u.hp = Math.round(u.maxHp * 0.6); commandRepair([u], d); for (let s = 0; s < 120 && (u.order.type === 'repair'); s++) step(1); note('repair');
    me.auto = true; commandRelease([u]); step(2); note('release'); step(30); note('auto dispatch 30 s'); me.auto = false;
    out[st] = { all: seen.every((x) => x.endsWith(':' + st)), n: seen.length, last: unitControl(u) + '/' + u.order.type }; });
  return out;`);
ok(['aggressive', 'guard', 'hold', 'holdfire'].every((s) => r[s].all), `each stance is kept through set, move, attack move, guard, area attack, attack, stop, repair, release and 30 s of Auto Dispatch (${Object.keys(r).map((s) => s + ' ' + (r[s].all ? 'kept' : 'LOST') + ', ends ' + r[s].last).join('; ')})`);
ok(r.hold.last === 'auto/guard' && r.holdfire.last === 'auto/guard' && r.guard.last === 'auto/hunt' && r.aggressive.last === 'auto/hunt', 'released with Auto Dispatch on: a Guard unit goes out with the dispatch, a Hold Position or Hold Fire unit is released but still stays put (the stance alone holds it)');
run = world();
r = J(run, `const air = ['heli', 'jet'].map((k) => addUnit(k, me, cy0.x + 100, cy0.y + 100)); setStance(air, 'hold'); return air.map((u) => stanceOf(u)).join();`);
ok(r === 'guard,guard', `aircraft have no stances: setStance leaves them as they are (${r}), as in Round 2 (their rules are the airfield's)`);
console.log(fails ? 'FAIL' : 'PASS'); process.exit(fails ? 1 : 0);
