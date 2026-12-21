// Fog of war and information fairness (Round 3, section 3). Headless, PASS or FAIL.   node tools/sim/fog-fairness.js <repo>
// THE MODEL (world.js sideSees; dynamic fog since 2026-12-21, owner's item 17: world.js DYNAMIC FOG OF WAR). G.fog[side] marks
// the ground a side has uncovered; uncovered ground never closes again (allies share one array). An enemy unit is drawn, sent to
// an online guest and may be targeted only while it is in the side's live sight (liveSight); an enemy structure while the side
// remembers it (seen once, as last seen); nothing on covered ground is. (Until 2026-12-21 whatever stood on uncovered ground was
// shown, whether or not anyone looked at it now: cases 2-3 and 4 checked that and were changed with the model.) On
// top: a camouflaged structure, a submerged Submarine and a unit under a Convoy Screen are hidden from the other side until
// they are exposed (camoHidden). This test does not change that model; it checks that every system uses the SAME answer:
//   orders from a guest (netcore fairTarget), Smart Area Attack (saaEligible: picking, scoring, re-assignment), what a unit
//   fires at on its own, what the host puts in a guest's snapshot, and which aftermath events it sends.
// The ten cases of the brief, in order. A "snapshot" here is what the host would send a newly joined guest of side 0.
const [root] = process.argv.slice(2); const world = require(root + '/tools/sim/lib/harness.js').make(root);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'BAD  ') + m); if (!c) fails++; };
const J = (run, s) => JSON.parse(run(`JSON.stringify((() => { ${s} })())`));
// (shroud: every side back to knowing nothing. Dynamic fog keeps what a side has seen of enemy structures apart from the uncovered
// ground (world.js G.mem, G.memFog), so that is cleared with it: an earlier scene's whole-map reveal must not be remembered here.)
const LIB = `var shroud = () => { for (const f of G.fog) f.fill(0); G.mem = {}; G.memFog = {}; step(0.1); };
  var snap = (side) => { let got = null; NetCore.snapshots([NetCore.peer(side, true)], (P, s) => { got = s; }); return got || { e: {} }; };
  var inSnap = (side, e) => Object.prototype.hasOwnProperty.call(snap(side).e || {}, e.id);
  var views = (e) => ({ fog: !!G.fog[0][cellOfPos(e.x, e.y)], sees: sideSees(0, e), fair: NetCore.fairTarget(0, e), saa: saaEligible(0, e), snap: inSnap(0, e) });
  var same = (v, want) => v.sees === want && v.fair === want && v.saa === want && v.snap === want;
  var refused = (f, a) => { const c0 = JSON.stringify(canon()); const r = NetCore.applyCommand(0, { f, a }); return r === false && JSON.stringify(canon()) === c0; };
  var id = (e) => ({ $e: e.id });
  var farSpot = (dx) => ({ x: cy1.x + 170 + (dx || 0), y: cy1.y + 170 });   // beside the enemy's own base: ground side 0 has not uncovered
  var quiet = (us) => { for (const u of us) { u.hp = u.maxHp = 1e7; u.order.hold = true; u.cstance = 'holdfire'; } return us; };`;
let run, r;
const same = (v, want) => v.sees === want && v.fair === want && v.saa === want && v.snap === want;
run = world({ sides: [{ faction: 'allies', ally: 0 }, { faction: 'rebels', ally: 1 }] }); run(LIB);
// 1 Completely unexplored ground.
r = J(run, `shroud(); const p = spot(0.25), a = mk('mtank', 0, 4, p); step(1.5); const e = quiet(mk('scrapjaw', 1, 3, farSpot()));
  const v = e.map(views), res = commandAreaAttack(a, e), ref = [refused('commandAttack', [a.map(id), id(e[0])]), refused('commandAreaAttack', [a.map(id), e.map(id)])];
  return { v, assigned: res.assigned, ref, ok: v.every((x) => !x.fog && same(x, false)) };`);
if (!r.ok || r.assigned) console.log(JSON.stringify(r));
ok(r.ok && r.assigned === 0 && r.ref.every(Boolean), `1 unexplored ground: three enemy vehicles there are not seen, not a fair target, not eligible for Smart Area Attack and not in the guest's snapshot; an area attack swept over them assigns ${r.assigned}; a guest's attack and area attack on them are refused with nothing changed`);
// 2 and 3 Previously explored ground, nobody watching it now. (Dynamic fog: enemies arriving there are NOT shown. The spot is
// picked where nothing of side 0, structures included, has it in sight once the scout is gone; before 2026-12-21 the test's spot
// lay beside side 0's own Construction Yard, so it was watched.)
r = J(run, `shroud(); const p = spot(0.25), a = mk('mtank', 0, 4, p); let q = null;
  for (const k of [0.55, 0.6, 0.65, 0.7, 0.5, 0.45]) { const t = spot(k); if (G.entities.every((x) => !x.alive || x.team !== 0 || x === undefined || Math.hypot(x.x - t.x, x.y - t.y) > 13 * CELL)) { q = t; break; } }
  const scout = mk('ltank', 0, 1, q)[0]; step(1.5); const lit = !!G.fog[0][cellOfPos(q.x, q.y)];
  scout.alive = false; G.entities = G.entities.filter((x) => x.alive); step(30);   // the scout is gone: nobody of side 0 within 10 cells for 30 s
  const e = quiet(mk('scrapjaw', 1, 2, q)); const nearest = Math.round(Math.min(...G.entities.filter((u) => u.alive && u.team === 0).map((u) => Math.hypot(u.x - q.x, u.y - q.y))) / CELL);
  const v = e.map(views); const res = commandAreaAttack(a, e); commandStop(a); return { lit, nearest, v, assigned: res.assigned, ok: v.every((x) => x.fog && same(x, false)) };`);
if (!r.ok || r.assigned) console.log(JSON.stringify(r));
ok(r.lit && r.ok && r.assigned === 0, `2-3 ground uncovered earlier and not watched now (the scout died 30 s before; the nearest unit is ${r.nearest} cells away): enemies that arrive there are NOT shown: not on the screen, not in the snapshot, not a fair target and not for Smart Area Attack (${r.assigned} assigned). Dynamic fog: explored ground out of live sight shows the ground and remembered structures only`);
// 4 Entering and leaving observation.
r = J(run, `shroud(); const p = spot(0.25), a = mk('mtank', 0, 3, p); step(1.5); const edge = farSpot(); const e = quiet(mk('scrapjaw', 1, 1, edge))[0]; const log = [];
  const P = NetCore.peer(0, true); const send = () => { let got = null; NetCore.snapshots([P], (pp, s) => { got = s; }); return got; };
  send(); log.push(['hidden', views(e)]); const inP = { x: p.x + 90, y: p.y }; e.x = inP.x; e.y = inP.y; setGuard(e, e.x, e.y); e.order.hold = true; step(0.2);
  const s1 = send(); log.push(['in view', views(e)]); const res = commandAreaAttack(a, [e]); step(1); const on = a.filter((u) => u.order.area && u.order.target === e).length;
  e.x = edge.x; e.y = edge.y; setGuard(e, e.x, e.y); e.order.hold = true; const s2 = send(), s3 = send(); step(1.5); log.push(['hidden again', views(e)]);
  return { log, on, first: !!(s1.e && s1.e[e.id]), last: !!(s2.r && s2.r.includes(e.id)), then: !!(s3.e && s3.e[e.id]) || !!(s3.r && s3.r.includes(e.id)), after: a.map((u) => u.order.type + (u.order.target === e ? '!' : '')).join(), eng: Object.keys(G.saa || {}).length, tgt: a.some((u) => u.target === e) };`);
ok(same(r.log[0][1], false) && same(r.log[1][1], true) && same(r.log[2][1], false) && r.on === 3 && r.first && r.last && !r.then && r.after === 'guard,guard,guard' && !r.tgt,
  `4 entering and leaving: hidden -> every view false; walks onto uncovered ground -> every view true, ${r.on} tanks given it by an area attack; back under the shroud -> every view false again, the guest's copy has it taken off (dynamic fog: off their copy out of live sight) and then nothing, and the engagement ends (orders ${r.after}): nobody follows it into ground the side cannot see`);
// 5 A camouflaged Rebel emplacement on uncovered ground, not detected.
r = J(run, `fresh(); me = G.teams[0]; cy0 = buildingsOf(0)[0]; cy1 = buildingsOf(1)[0]; for (const f of G.fog) f.fill(1); const p = spot(0.3), c = cellOfPos(p.x + 420, p.y);
  const b = addBuilding('remp', G.teams[1], cellX(c), cellY(c)); b.buildT = 1; b.hp = b.maxHp = 1e7; b.revealT = 0; b.exposed = false; const a = mk('mtank', 0, 4, p); for (const u of a) u.hp = u.maxHp = 1e7;
  let tg = 0; for (let s = 0; s < 8; s++) { step(1); if (b.exposed) tg = -99; tg += a.filter((u) => u.target === b).length; }
  const v = views(b), d = Math.round(Math.min(...a.map((u) => Math.hypot(u.x - b.x, u.y - b.y))) / CELL), res = commandAreaAttack(a, [b]);
  globalThis.__b = b; globalThis.__a = a; return { v, d, tg, assigned: res.assigned, ref: [refused('commandAttack', [a.map(id), id(b)]), refused('commandAreaAttack', [a.map(id), [id(b)]]), refused('commandEngineer', [a.map(id), id(b)])], camo: !!b.def.camo };`);
ok(r.camo && r.v.fog && same(r.v, false) && r.tg === 0 && r.assigned === 0 && r.ref.every(Boolean), `5 camouflage: a Rebel Rocket Emplacement on uncovered ground, ${r.d} cells from four tanks and not detected: every view false, no tank ever targets it (${r.tg}), an area attack over it assigns ${r.assigned}, a guest's orders naming it are refused`);
// 6 Detected.
r = J(run, `const b = __b, a = __a; const scout = mk('rifle', 0, 1, { x: b.x - 50, y: b.y })[0]; scout.hp = scout.maxHp = 1e7; scout.cstance = 'holdfire'; step(0.5); const v = views(b), d = +(Math.hypot(scout.x - b.x, scout.y - b.y) / CELL).toFixed(1);
  const res = commandAreaAttack(a, [b]); step(1); globalThis.__s = scout; return { v, d, assigned: res.assigned, on: a.filter((u) => u.order.target === b).length, exposed: b.exposed };`);
ok(r.exposed && same(r.v, true) && r.assigned === 4 && r.on === 4, `6 detected: a rifleman ${r.d} cells from it (inside the 3-cell detection range) exposes it: every view true, an area attack assigns all ${r.assigned} tanks`);
// 7 Detection lost during the engagement.
r = J(run, `const b = __b, a = __a, s = __s; s.alive = false; for (const u of a) { u.x -= 500; setGuard(u, u.x, u.y); u.cd = 99; } G.entities = G.entities.filter((x) => x.alive);
  const res = commandAreaAttack(a, [b]); const was = a.filter((u) => u.order.target === b).length; b.revealT = 0; b.exposed = false; step(1.5); b.revealT = 0; b.exposed = false; let fired = 0; const h0 = b.hp; for (let t = 0; t < 6; t++) { step(1); if (b.exposed) fired++; }
  return { was, v: views(b), after: a.map((u) => u.order.type + (u.order.target === b ? '!' : '')).join(), tg: a.filter((u) => u.target === b).length, hurt: h0 - b.hp, reexposed: fired };`);
ok(r.was === 4 && same(r.v, false) && !/!/.test(r.after) && r.tg === 0 && r.hurt === 0, `7 detection lost in mid-engagement (the spotter dies, the tanks are pushed back out of range): the emplacement is hidden again in every view; the four tanks that were ordered onto it drop it (orders ${r.after}), none keeps it as a target, no shot lands (damage ${r.hurt})`);
// 8 A modified guest naming hidden enemies.
r = J(run, `shroud(); const p = spot(0.25), a = mk('mtank', 0, 2, p); step(1.5); const hid = quiet(mk('scrapjaw', 1, 1, farSpot()))[0], seen = quiet(mk('scrapjaw', 1, 1, { x: p.x + 100, y: p.y }))[0]; step(0.2);
  const b = __b; b.exposed = false; b.revealT = 0; const U = a.map(id);
  const out = { attackHidden: refused('commandAttack', [U, id(hid)]), areaHidden: refused('commandAreaAttack', [U, [id(hid)]]), attackCamo: refused('commandAttack', [U, id(b)]), engineerHidden: refused('commandEngineer', [U, id(buildingsOf(1)[0])]),
    groundOk: NetCore.applyCommand(0, { f: 'commandAttackGround', a: [U, hid.x, hid.y] }) };
  const mixed = NetCore.applyCommand(0, { f: 'commandAreaAttack', a: [U, [id(seen), id(hid)]] }); const A = Object.values(G.saa || {}).pop(); out.mixed = mixed && A.ids.length === 1 && A.ids[0] === seen.id; out.tg = a.map((u) => u.order.target && u.order.target.id).every((t) => t === seen.id); return out;`);
ok(r.attackHidden && r.areaHidden && r.attackCamo && r.engineerHidden && r.mixed && r.tg, `8 a modified guest: an attack on a unit under the shroud, an area attack on it, an attack on the camouflaged emplacement and an Engineer sent to an enemy yard it has not found are each refused with nothing changed; a list mixing a visible and a hidden enemy keeps only the visible one (the engagement holds 1 target). (Attack Ground on covered ground is allowed as it always was, host and guest alike: it names a place, not a unit: ${r.groundOk})`);
// 9 Aftermath outside observation.
r = J(run, `NetCore.hosting = true; shroud(); const p = spot(0.25), a = mk('mtank', 0, 2, p); step(1.5); const P0 = NetCore.peer(0, true), P1 = NetCore.peer(1, true); const got = { 0: [], 1: [] };
  const send = () => NetCore.snapshots([P0, P1], (P, s) => { for (const v of s.ev || []) if (v[0] === 'd') got[P.side].push(v[1]); });
  send(); got[0].length = 0; got[1].length = 0;
  const far = farSpot(), dieFar = mk('scrapjaw', 1, 4, far); const covered = dieFar.every((u) => !G.fog[0][cellOfPos(u.x, u.y)]);
  for (const u of dieFar) { kill(u, null, 'HE'); craterAt(u.x + 8, u.y, 3); scorch(G.tctx, u.x - 6, u.y, 8, 77); } send(); const farEv = { 0: got[0].slice(), 1: got[1].slice() }; got[0].length = 0; got[1].length = 0;
  const near = { x: p.x + 80, y: p.y }, dieNear = mk('scrapjaw', 1, 4, near); step(0.1); for (const u of dieNear) { kill(u, null, 'HE'); craterAt(u.x + 8, u.y, 3); scorch(G.tctx, u.x - 6, u.y, 8, 77); } send(); const nearEv = { 0: got[0].slice(), 1: got[1].slice() };
  NetCore.hosting = false; return { farEv, nearEv, covered, dug: G.entities.length >= 0 };`);
const cnt = (a) => { const o = {}; for (const k of a) o[k] = (o[k] || 0) + 1; return Object.keys(o).sort().map((k) => k + ' ' + o[k]).join(', ') || 'nothing'; };
const only = (a, name) => a.every((k) => k === name);
// (R2, 2026-12-21: marks go only where the player has live sight, dug craters too, and wait for them to look: none here.)
ok(r.covered && r.farEv[0].length === 0 && r.farEv[1].includes('amSpawn') && r.nearEv[0].includes('amSpawn') && r.nearEv[0].includes('scorch'), `9 aftermath: four vehicles destroyed, with a shell's scorch and small crater beside each, on ground side 0 has not uncovered: its guest is sent ${cnt(r.farEv[0]) || 'nothing'} of it (R2: no wreck, blood, scorch or crater, not even one that dug the ground: they wait until it looks there); the side that can see the place is sent ${cnt(r.farEv[1])}. The same on ground side 0 has uncovered: it is sent ${cnt(r.nearEv[0])}`);
// 10 Host and guest agree, entity by entity, across a mixed scene.
r = J(run, `fresh(); for (const f of G.fog) f.fill(0); step(0.1); const p = spot(0.25); mk('mtank', 0, 3, p); step(1.5); const all = [];
  for (let i = 0; i < 12; i++) all.push(quiet(mk(i % 2 ? 'scrapjaw' : 'militia', 1, 1, spot(0.2 + i * 0.055, (i % 3 - 1) * 60)))[0]);
  const c = cellOfPos(p.x + 150, p.y + 60), b = addBuilding('remp', G.teams[1], cellX(c), cellY(c)); b.buildT = 1; b.exposed = false; b.revealT = 0; all.push(b); all.push(buildingsOf(1)[0]);
  const scr = all[1]; scr.screenT = G.t + 99; scr.exposed = false;
  const S = snap(0).e, rows = all.map((e) => ({ t: e.type, sees: sideSees(0, e), fair: NetCore.fairTarget(0, e), saa: saaEligible(0, e), snap: Object.prototype.hasOwnProperty.call(S, e.id), mine: Object.prototype.hasOwnProperty.call(snap(1).e, e.id) }));
  return { n: rows.length, shown: rows.filter((x) => x.sees).length, agree: rows.every((x) => x.sees === x.fair && x.sees === x.saa && x.sees === x.snap), own: rows.every((x) => x.mine), rows: rows.filter((x) => !(x.sees === x.fair && x.sees === x.saa && x.sees === x.snap)) };`);
ok(r.agree && r.own && r.shown > 0 && r.shown < r.n, `10 host and guest: across ${r.n} enemy units and structures (on covered and uncovered ground, one camouflaged, one under a Convoy Screen) the four answers agree for every one: shown to the side, a fair target for its orders, eligible for Smart Area Attack, in its guest's snapshot (${r.shown} shown, ${r.n - r.shown} not); their owner's own guest is sent all of them`);
console.log(fails ? 'FAIL' : 'PASS'); process.exit(fails ? 1 : 0);
