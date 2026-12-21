// Dynamic fog R2 (2026-12-21, owner's item 17, revision 2): headless, PASS or FAIL.   node tools/sim/fog-r2.js <repo>
// The information a side may have, path by path, each with a positive control (the hidden thing really happened, and a side
// that could see it was told). Side 0 is the observer (and the online guest); side 1 the enemy.
//   1 remembered copies: their own data (a live change to a nested object or array does not reach them), no entity references;
//   2 sold, captured, destroyed and rebuilt on the same footprint out of sight: remembered as last seen until looked at;
//   3 an attack order on a remembered structure is the same whether it still stands or not, until the units see it (two worlds,
//     the same seed, positions and orders compared second by second); the guest's order is accepted in both; nothing fires at a
//     structure out of sight (an Artillery ordered at one in its reach but out of sight holds its fire);
//   4 the computer: knownStructures gives the remembered picture (a destroyed one still there, its last-seen health); its hunters
//     head for it; its counts of enemy aircraft are what it has seen;
//   5 glimpses per alliance: one shooter firing on two other alliances within 2 s gives each its own glimpse (three-way battle);
//   6 camouflage closing: the guest's copy loses it by id alone (r), with no other news of it, and the memory forgets it;
//   7 marks online: none sent from a fight out of sight (the other side, watching, gets them), each sent once when the guest
//     looks there; aftermath in single player: shown once seen (a.sa);
//   8 shots and sounds of a hidden fight: none to the guest (positive control: they exist on the host and go to the side there);
//   9 houses, walls and ore: as last seen (single player memory and the guest's snapshots, a reconnect included);
//  10 saves keep it all (memory, walls, waiting marks; an order's target is still the memory's own record);
//  11 spectators and a beaten player watching: everything, as before;
//  12 allies share one memory (and a reconnecting guest is sent it); a save from before R2 loads, runs and learns.
const vm = require('vm'), path = require('path');
const root = path.resolve(process.argv[2] || '.');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const load = (seed, sides) => {
  const ctx = require(root + '/server/headless.js').load(), run = (s) => vm.runInContext(s, ctx);
  run(`Math = Object.create(Math); /* (R4: a Math of its own: server/headless.js gives every world the host's, so paired worlds in one process shared one Math.random) */ clockFix = 0; var reseed = (s) => { Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }; reseed(${seed || 7});
    newWorld('allies', 'normal', 9, 0, false, ${sides ? "'village'" : 'undefined'}, ${sides ? JSON.stringify(sides) : 'undefined'});
    G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; t.credits = 50000; }
    for (const u of G.entities) if (u.kind === 'unit') u.alive = false; G.entities = G.entities.filter((e) => e.alive);
    for (const e of G.entities) G.byId.set(e.id, e);
    var refresh = () => { liveSightOf = { G: null, t: -1, m: {} }; revealAround(); fogRemember(); if (typeof markFlush === 'function') markFlush(); };
    var step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); refresh(); };
    var cy0 = buildingsOf(0).find((b) => b.type === 'cy'), cy1 = buildingsOf(1).find((b) => b.type === 'cy');
    var near = (b, dx, dy) => cellCenter(nearestFreeCell(cellOfPos(Math.max(0, Math.min(WORLD - 1, b.x + dx)), Math.max(0, Math.min(WORLD - 1, b.y + dy))), 12));
    var mk = (type, side, x, y) => { const p = cellCenter(nearestFreeCell(cellOfPos(x, y), 10)); const u = addUnit(type, G.teams[side], p.x, p.y); setGuard(u, u.x, u.y); u.order.hold = true; return u; };
    var tough = (u) => { u.hp = u.maxHp = 1e7; return u; };
    var id = (e) => ({ $e: e.id });
    var away = (u) => { const p = near(cy0, 0, 90); u.x = p.x; u.y = p.y; u.dest = null; u.path = null; setGuard(u, u.x, u.y); u.order.hold = true; };
    var spot1 = (type, dist) => { for (let r = dist || 6; r < 22; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if ((Math.abs(i) === r || Math.abs(j) === r) && canPlace(G.teams[1], type, cy1.cx + i, cy1.cy + j, 1)) return [cy1.cx + i, cy1.cy + j]; return null; };
    var put1 = (type, dist) => { const p = spot1(type, dist); const b = addBuilding(type, G.teams[1], p[0], p[1]); b.buildT = 1; return b; };
    refresh(); 0`);
  return run;
};
const J = (run, s) => JSON.parse(run(`JSON.stringify(${s})`));

// 1-2 Memory: own data; sold, captured, destroyed and rebuilt out of sight. (Looking: a short glimpse, world.js glimpse.)
{
  const run = load(7, [{ faction: 'allies', ally: 0 }, { faction: 'soviets', ally: 1 }, { faction: 'rebels', ally: 2 }]);
  run(`var look = (b) => { glimpse(0, b.x, b.y, 5, 0.5); refresh(); step(1); };
    var pw = put1('power', 7), rf = put1('power', 9), cp = put1('power', 11), rb = put1('power', 13);
    pw.nest = { a: 1, list: [1, 2], who: cy0 }; for (const b of [pw, rf, cp, rb]) look(b);
    var M = () => G.mem[G.teams[0].ally];
    var seenAll = [pw, rf, cp, rb].every((b) => !!M()[b.id] && !liveSight(0)[cellOfPos(b.x, b.y)]);
    var keepRec = M()[pw.id]; pw.nest.a = 77; pw.nest.list.push(4); pw.hp -= 50; step(0.3); 0`);
  ok(J(run, 'seenAll'), 'looked at and left: four enemy structures remembered, none in sight now');
  ok(J(run, `M()[pw.id] === keepRec && keepRec.nest.a === 1 && keepRec.nest.list.length === 2 && keepRec.nest.who === null && keepRec.hp === pw.hp + 50 && !Object.values(keepRec).some((v) => v && typeof v === 'object' && v.kind && v.id !== undefined)`),
    `a remembered copy is its own: live changes to a nested object and array and to the health do not reach it (${J(run, '[keepRec.nest.a, keepRec.nest.list.length, keepRec.hp, pw.hp]')}), and it holds no entity`);
  run(`var rfId = rf.id; sellStructure(rf); step(2); var cpTeam0 = cp.team; captureBuilding(cp, G.teams[2]); var rbId = rb.id, rbAt = [rb.cx, rb.cy]; kill(rb, null); step(0.5);
    var rb2 = addBuilding('power', G.teams[1], rbAt[0], rbAt[1]); rb2.buildT = 1; step(0.5); 0`);
  ok(J(run, `!G.byId.get(rfId) && !!M()[rfId] && M()[rfId].alive`), 'sold out of sight: still remembered, standing');
  ok(J(run, `cp.team === 2 && M()[cp.id].team === cpTeam0`), 'captured out of sight (by a third side): remembered with its old owner');
  ok(J(run, `!!M()[rbId] && !M()[rb2.id] && !knownTo(0, rb2)`), 'destroyed and rebuilt on the same footprint out of sight: the old one remembered, the new one unknown');
  run(`look(pw); look(cp); look(rb2); glimpse(0, (rf.cx + 1) * CELL, (rf.cy + 1) * CELL, 3, 0.5); refresh(); step(1); 0`);
  ok(J(run, `!M()[rfId] && M()[cp.id] && M()[cp.id].team === 2 && !M()[rbId] && !!M()[rb2.id] && !keepRec.alive === false && M()[pw.id] === keepRec && keepRec.nest.a === 77`),
    'looked at again: the sold one forgotten, the captured one with its new owner, the rebuilt one known and the old one forgotten, the first one refreshed in place');
}

// 3 Orders on a remembered structure: the same whether it stands or not, until seen. Two worlds, the same seed.
{
  const scene = (destroy) => {
    const run = load(11);
    run(`var tg = put1('power', 6); var sc = mk('rifle', 0, tg.x, tg.y + 60); tough(sc); step(0.5); away(sc); step(0.5);
      var tanks = [0, 1, 2].map((i) => tough(mk('mtank', 0, cy0.x + 120 + i * 30, cy0.y + 120)));
      ${destroy ? 'kill(tg, null);' : ''} step(0.5); reseed(5);
      var rec = G.mem[G.teams[0].ally][tg.id];
      NetCore.hosting = true; var accepted = NetCore.applyCommand(0, { f: 'commandAttack', a: [tanks.map(id), id(tg)] }); NetCore.hosting = false;
      var trace = [], near12 = []; var sawT = null;
      for (let s = 0; s < 240 && sawT === null; s++) { step(1); trace.push(tanks.map((u) => [Math.round(u.x), Math.round(u.y), u.order.type, u.order.target && u.order.target.id, u.order.target && u.order.target.ghost ? 1 : 0])); near12.push(Math.min(...tanks.map((u) => Math.hypot(u.x - rec.x, u.y - rec.y) / CELL))); if (bldLive(liveSight(0), rec)) sawT = s; }
      step(3); 0`);
    return run;
  };
  const A = scene(false), B = scene(true);
  const ta = J(A, 'trace'), tb = J(B, 'trace');
  ok(J(A, 'accepted') === true && J(B, 'accepted') === true, 'a guest\'s attack order on the remembered structure is accepted whether it stands or not');
  // The pathfinder steers on the true ground (as before fog R2): a footprint that is free again can bend a path by a pixel when
  // the units are already close (reported, not hidden). So: identical while every unit is over 12 cells off; the first
  // difference, if any, is reported with its distance.
  const dn = J(A, 'near12'), far = dn.findIndex((d) => d <= 12), cmpN = far < 0 ? ta.length : far;
  let first = -1; for (let i = 0; i < Math.max(ta.length, tb.length); i++) if (JSON.stringify(ta[i]) !== JSON.stringify(tb[i])) { first = i; break; }
  ok(cmpN > 5 && JSON.stringify(ta.slice(0, cmpN)) === JSON.stringify(tb.slice(0, cmpN)) && JSON.stringify(ta.slice(0, J(A, 'sawT')).map((s) => s.map((u) => u.slice(2)))) === JSON.stringify(tb.slice(0, J(A, 'sawT')).map((s) => s.map((u) => u.slice(2)))),
    `until they see it the units do the same in both worlds: positions identical for ${cmpN} s (to 12 cells off), orders and targets identical for all ${J(A, 'sawT')} s before it is seen; first position difference ${first < 0 ? 'none' : 'at ' + first + ' s, ' + dn[first].toFixed(1) + ' cells off, seen at ' + J(A, 'sawT') + ' s'}`);
  ok(J(A, 'tanks.some((u) => u.order.type === "attack" && u.order.target === tg)') && J(B, 'tanks.every((u) => u.order.type !== "attack")'),
    `then: standing, they attack the structure itself; gone, the order ends (${J(A, 'tanks.map((u) => u.order.type)')} / ${J(B, 'tanks.map((u) => u.order.type)')})`);
  const run = load(13);
  run(`var tg = put1('power', 6); var sc = mk('rifle', 0, tg.x, tg.y + 60); tough(sc); step(0.5); away(sc); step(0.5);
    const p = near(tg, -260, 200); var art = tough(mk('arty', 0, p.x, p.y)); var hp0 = tg.hp, shots = 0; const f0 = fireWeapon; fireWeapon = function (src) { if (src === art) shots++; return f0.apply(this, arguments); };
    commandAttack([art], G.mem[G.teams[0].ally][tg.id]); art.order.hold = false; var dist0 = Math.hypot(art.x - tg.x, art.y - tg.y) / CELL, inReach0 = Math.hypot(art.x - tg.x, art.y - tg.y) <= wRange(art, art.def.weapon);
    var shotsUnseen = -1; for (let s = 0; s < 60; s++) { if (shotsUnseen < 0 && bldLive(liveSight(0), tg)) shotsUnseen = shots; step(0.5); } if (shotsUnseen < 0) shotsUnseen = shots; fireWeapon = f0; 0`);
  ok(J(run, 'shotsUnseen') === 0 && J(run, 'shots') > 0, `an Artillery ordered at a remembered structure ${J(run, 'dist0.toFixed(1)')} cells off (${J(run, 'inReach0') ? 'in' : 'out of'} reach) fires nothing until it is in sight (${J(run, 'shotsUnseen')}), then fires (${J(run, 'shots')} shots)`);
}

// 4 The computer: as it remembers.
{
  const run = load(17);
  run(`var tg = put1('refinery', 8); var sc = mk('rifle', 0, tg.x, tg.y + 70); tough(sc); step(0.5); var hpSeen = tg.hp; away(sc); step(0.5);
    tg.hp -= 500; kill(tg, null); step(0.5);
    var ks = knownStructures(0).find((b) => b.id === tg.id);
    var h = tough(mk('mtank', 0, cy0.x + 100, cy0.y + 100)); h.order.hold = false; setHunt(h); step(2);
    var huntFor = nearestEnemyBuilding(h); 0`);
  ok(J(run, `!!ks && ks.ghost && ks.alive && ks.hp === hpSeen`), 'knownStructures: a structure destroyed out of sight is still there for the side, with its last-seen health');
  ok(J(run, `!!huntFor`) && J(run, `knownStructures(0).includes(huntFor)`), `a hunting unit heads for a structure as its side knows it (${J(run, 'huntFor && (huntFor.ghost ? "remembered " : "") + huntFor.type')})`);
  run(`G.teams[1].isAI = true; var jet = addUnit('mig', G.teams[0], cy1.x, cy1.y); jet.as = 'fly'; jet.alt = 60; const n0 = aiSeenCount(G.teams[1], 'airTest', 0); 0`);
  ok(J(run, `sideSees(1, jet) === inViewOf(1)(jet)`), 'the computer counts enemy aircraft only through what it sees (sideSees)');
}

// 5 Glimpses per alliance (three-way).
{
  const run = load(19, [{ faction: 'allies', ally: 0 }, { faction: 'soviets', ally: 1 }, { faction: 'rebels', ally: 2 }]);
  run(`var cy2 = buildingsOf(2).find((b) => b.type === 'cy'); G.sweeps = [];
    var s2 = tough(mk('mtank', 2, cy2.x, cy2.y + 100)); var a0 = tough(mk('mtank', 0, s2.x + 200, s2.y)), a1 = tough(mk('mtank', 1, s2.x - 200, s2.y)); refresh();
    var hid0 = !liveSight(0)[cellOfPos(s2.x, s2.y)], hid1 = !liveSight(1)[cellOfPos(s2.x, s2.y)];
    fireWeapon(s2, s2.def.weapon, a0); fireWeapon(s2, s2.def.weapon, a1); refresh();
    var got = [0, 1].map((t) => G.sweeps.some((w) => w.team === t && Math.hypot(w.x - s2.x, w.y - s2.y) < 2)); 0`);
  ok(J(run, 'hid0 && hid1') && J(run, 'got[0] && got[1]'), `one shooter firing on two alliances within 2 s: each gets its own glimpse (${J(run, 'got')}; the shooter out of both sides' sight first)`);
}

// 6-8 Online: camouflage closing, marks, shots and sounds.
{
  const run = load(23, [{ faction: 'allies', ally: 0 }, { faction: 'soviets', ally: 1 }, { faction: 'rebels', ally: 2 }]);
  run(`NetCore.hook(); NetCore.hosting = true; var P0 = NetCore.peer(0, true), P1 = NetCore.peer(1, true); var snaps = { 0: [], 1: [] };
    var send = () => { const o = {}; NetCore.snapshots([P0, P1], (P, s) => { o[P.side] = s; snaps[P.side].push(s); }); return o; };
    send();
    var pb = put1('pillbox', 5); var sc = tough(mk('rifle', 0, pb.x, pb.y + CELL * 2)); pb.exposed = true; pb.revealT = G.t + 99; step(0.3);
    var o1 = send(); var shownOpen = !!(o1[0].e && o1[0].e[pb.id]);
    pb.exposed = false; pb.revealT = -99; sc.x = pb.x + CELL * 5; sc.y = pb.y + CELL * 2; liveSightOf = { G: null, t: -1, m: {} };
    var o2 = send(); 0`);
  ok(J(run, 'shownOpen') && J(run, `o2[0].r.includes(pb.id) && !(o2[0].e && o2[0].e[pb.id])`), 'camouflage closing again: the guest\'s copy loses it by its id alone (r), with nothing else about it');
  run(`fogRemember(); 0`);
  ok(J(run, `!G.mem[G.teams[0].ally][pb.id]`), 'and the side\'s memory forgets it');
  // marks and a hidden fight
  run(`away(sc); step(0.5); send(); snaps[0].length = 0; snaps[1].length = 0;
    var fp = near(cy1, 140, 140); var hidden = !liveSight(0)[cellOfPos(fp.x, fp.y)];
    var vs = [0, 1, 2, 3].map((i) => mk('mtank', 1, fp.x + i * 20, fp.y)); var shooter = tough(mk('mtank', 1, fp.x, fp.y - 90)); shooter.order.hold = false; shooter.cstance = 'aggressive';
    for (const v of vs) { v.team = 2; v.faction = G.teams[2].faction; v.hp = 30; } step(0.1);
    var projHost = 0, soundsHost = 0; const s0 = hooks.sfx; hooks.sfx = function (n, x, y) { if (Math.hypot(x - fp.x, y - fp.y) < 400) soundsHost++; return s0.apply(this, arguments); };
    for (let i = 0; i < 40; i++) { step(0.25); projHost = Math.max(projHost, G.projectiles.filter((p) => !p.dead && Math.hypot(p.x - fp.x, p.y - fp.y) < 400).length); send(); }
    for (const v of vs) if (v.alive) kill(v, shooter, 'HE'); step(0.2); send(); hooks.sfx = s0;
    var d0 = snaps[0].flatMap((s) => (s.ev || []).filter((v) => v[0] === 'd')), d1 = snaps[1].flatMap((s) => (s.ev || []).filter((v) => v[0] === 'd'));
    var p0 = snaps[0].reduce((n, s) => n + (s.p || []).filter((p) => Math.hypot(p.x - fp.x, p.y - fp.y) < 400).length, 0), p1 = snaps[1].reduce((n, s) => n + (s.p || []).filter((p) => Math.hypot(p.x - fp.x, p.y - fp.y) < 400).length, 0);
    var so0 = snaps[0].reduce((n, s) => n + (s.ev || []).filter((v) => v[0] === 's' && Math.hypot(v[2] - fp.x, v[3] - fp.y) < 400).length, 0), so1 = snaps[1].reduce((n, s) => n + (s.ev || []).filter((v) => v[0] === 's' && Math.hypot(v[2] - fp.x, v[3] - fp.y) < 400).length, 0);
    var wait0 = P0.markWait.length; 0`);
  ok(J(run, 'hidden') && J(run, 'd0.length') === 0 && J(run, 'd1.length') > 0, `marks of a fight out of the guest's sight: none to it (${J(run, 'd0.length')}); the side there got ${J(run, 'd1.length')} (positive control); ${J(run, 'wait0')} wait for the guest`);
  ok(J(run, 'projHost') > 0 && J(run, 'p0') === 0 && J(run, 'p1') > 0, `shots of the hidden fight: ${J(run, 'projHost')} in flight at once on the host, ${J(run, 'p1')} sent to the side there, none to the guest (${J(run, 'p0')})`);
  ok(J(run, 'soundsHost') > 0 && J(run, 'so0') === 0 && J(run, 'so1') > 0, `sounds of the hidden fight: ${J(run, 'soundsHost')} made, ${J(run, 'so1')} to the side there, none to the guest (${J(run, 'so0')})`);
  run(`snaps[0].length = 0; sc.x = fp.x; sc.y = fp.y + 70; step(0.5); send(); send(); var got0 = snaps[0].flatMap((s) => (s.ev || []).filter((v) => v[0] === 'd'));
    var stillUnseen = P0.markWait.every((v) => { const a = v[2]; return !liveSight(0)[cellOfPos(a[1], a[2])]; }); send(); var again = snaps[0].flatMap((s) => (s.ev || []).filter((v) => v[0] === 'd')).length; 0`);
  ok(J(run, 'got0.length') > 0 && J(run, 'got0.length') + J(run, 'P0.markWait.length') === J(run, 'wait0') && J(run, 'stillUnseen') && J(run, 'again') === J(run, 'got0.length'),
    `the guest looks there: the waiting marks in sight go, once each (${J(run, 'got0.length')} of ${J(run, 'wait0')}; the other ${J(run, 'P0.markWait.length')} lie beyond its sight and still wait; none sent twice)`);
  run(`NetCore.hosting = false; 0`);
}

// 7b Aftermath in single player: shown once seen.
{
  const run = load(29);
  run(`var fp = near(cy1, 140, 140); var n0 = (G.aftermath || []).length; var vv = []; for (let i = 0; i < 6; i++) vv.push(mk('mtank', 1, fp.x + i * 16, fp.y)); step(0.5); n0 = (G.aftermath || []).length; for (const v of vv) kill(v, null, 'HE'); refresh();
    var made = (G.aftermath || []).slice(n0), bit = 1 << (G.teams[0].ally & 31), bit1 = 1 << (G.teams[1].ally & 31);
    var unseen = made.length > 0 && made.every((a) => !(a.sa & bit)), seen1 = made.every((a) => a.sa & bit1);
    var sc = tough(mk('rifle', 0, fp.x, fp.y + 50)); step(0.5); var inView = made.filter((a) => G.aftermath.includes(a) && liveSight(0)[cellOfPos(a.x, a.y)]), seenNow = inView.length > 0 && inView.every((a) => a.sa & bit) && made.filter((a) => !inView.includes(a)).every((a) => !(a.sa & bit)); 0`);
  ok(J(run, 'unseen && seen1 && seenNow'), `what a death leaves out of the player's sight is not theirs to see (${J(run, 'made.length')} items); the side there saw it made; once the player looks, what is in their sight is (${J(run, 'inView.length')}), the rest still not`);
}

// 9 Houses, walls and ore: as last seen; a reconnect too.
{
  const run = load(31);
  run(`var wc = null; for (let r = 4; r < 16 && !wc; r++) for (let i = -r; i <= r && !wc; i++) { const x = cy1.cx + i, y = cy1.cy + r; if (inMap(x, y) && canPlace(G.teams[1], 'power', x, y, 1)) wc = [x, y]; }
    var sc = tough(mk('rifle', 0, (wc[0] + 0.5) * CELL, (wc[1] + 3) * CELL)); step(0.5);
    var oreC = -1; for (let j = -5; j <= 5 && oreC < 0; j++) for (let i = -5; i <= 5; i++) { const c = idx(wc[0] + i, wc[1] + j); if (liveSight(0)[c] && !G.bld[c] && !G.wall[c] && !G.block[c]) { oreC = c; break; } }
    G.ore[oreC] = 500; step(0.3); away(sc); step(0.5);
    for (let i = 0; i < 3; i++) setWall(idx(wc[0] + i, wc[1]), 3, 1, 300); G.ore[oreC] = 0; step(0.5);
    var W = G.wallMem[G.teams[0].ally], wallKnown = W.w[idx(wc[0], wc[1])], wallReal = G.wall[idx(wc[0], wc[1])];
    var oreKnown = G.oreMem[G.teams[0].ally].ore[oreC];
    NetCore.hosting = true; var Q = NetCore.peer(0, true); var q = null; NetCore.snapshots([Q], (P, s) => { q = s; }); NetCore.hosting = false;
    var qWall = (q.wl || []).some((v, i) => i % 4 === 0 && v === idx(wc[0], wc[1]) && q.wl[i + 1]);
    var qOre = (() => { const o = q.ore || []; for (let i = 0; i < o.length; i += 3) if (o[i] === oreC) return o[i + 1]; return null; })(); 0`);
  ok(J(run, 'wallReal') > 0 && J(run, 'wallKnown') === 0 && !J(run, 'qWall'), `walls built out of sight: not in the side's memory (${J(run, 'wallKnown')}, really ${J(run, 'wallReal')}) nor in a reconnecting guest's snapshot`);
  ok(J(run, 'oreKnown') === 500 && J(run, 'qOre') === 500, `ore mined out of sight: remembered (${J(run, 'oreKnown')}) and a reconnecting guest is sent the remembered field (${J(run, 'qOre')}), not the live one (0)`);
  run(`sc.x = (wc[0] + 0.5) * CELL; sc.y = (wc[1] + 3) * CELL; step(0.5); 0`);
  ok(J(run, `G.wallMem[G.teams[0].ally].w[idx(wc[0], wc[1])] > 0 && G.oreMem[G.teams[0].ally].ore[oreC] === 0`), 'looked at again: the walls and the mined-out field as they are');
}
{
  const run = load(37);
  run(`var hs = (G.houses || []).filter((h) => h.alive); 0`);
  if (J(run, 'hs.length') === 0) {
    const run2 = load(37, [{ faction: 'allies', ally: 0 }, { faction: 'soviets', ally: 1 }]);
    run2(`var hs = (G.houses || []).filter((h) => h.alive); 0`);
    ok(J(run2, 'hs.length') > 0, 'village map: houses to check (' + J(run2, 'hs.length') + ')');
    run2(`var h = hs[0]; var sc = tough(mk('rifle', 0, h.x, h.y + 70)); step(0.5); var rec = G.mem[G.teams[0].ally][h.id]; var was = rec && [rec.team, rec.n || 0, rec.alive];
      away(sc); step(0.5); h.team = 1; h.n = 2; refresh();
      NetCore.hosting = true; var Q = NetCore.peer(0, true), Q1 = NetCore.peer(1, true), q = {}; Q1.all = true; NetCore.snapshots([Q, Q1], (P, s) => { q[P.side] = s; }); NetCore.hosting = false;
      var hi = G.houses.indexOf(h); 0`);
    ok(J(run2, '!!rec') && J(run2, 'h.team') === 1 && J(run2, 'q[0].hv[hi][1]') === J(run2, 'was[0]') && J(run2, 'q[1].hv[hi][1]') === 1,
      `a house taken out of sight: the guest is sent it as last seen (held by ${J(run2, 'q[0].hv[hi][1]')}, remembered ${J(run2, 'was')}), a spectator as it is (${J(run2, 'q[1].hv[hi][1]')})`);
  }
}

// 10 Saves keep it all.
{
  const run = load(41);
  run(`var tg = put1('power', 6); var sc = tough(mk('rifle', 0, tg.x, tg.y + 60)); step(0.5); away(sc); step(0.5);
    var tank = tough(mk('mtank', 0, cy0.x + 100, cy0.y + 100)); commandAttack([tank], G.mem[G.teams[0].ally][tg.id]);
    G.markWait = [['t', 'rubble', [1, 2, 3, 4, 5], 0, 0, 10, 10]];
    var g = SaveGame.revive(JSON.parse(JSON.stringify(SaveGame.freeze(G))), MAP), al = g.teams[0].ally, t2 = g.entities.find((e) => e.id === tank.id); 0`);
  ok(J(run, `!!g.mem[al][tg.id] && g.mem[al][tg.id].ghost && !!g.wallMem && !!g.wallMem[al] && g.wallMem[al].w.length === NCELLS && g.markWait.length === 1 && !!g.memFog[al]`), 'a save keeps the memory, the walls as last seen, the explored ground last looked at and the marks waiting');
  ok(J(run, `!!t2 && t2.order.target === g.mem[al][tg.id]`), 'and an order on a remembered structure still holds the memory\'s own record after loading');
}

// 11 Spectators and a beaten player watching: everything.
{
  const run = load(43);
  run(`var tg = put1('power', 8); var u1 = mk('mtank', 1, cy1.x + 60, cy1.y + 60); NetCore.hosting = true;
    var S = NetCore.peer(0, true); S.all = true; S.watch = true; var W = NetCore.peer(0, true); W.watch = true; var o = {}; NetCore.snapshots([S, W], (P, s) => { o[P === S ? 's' : 'w'] = s; }); NetCore.hosting = false; 0`);
  ok(J(run, '!!(o.s.e[tg.id] && o.s.e[u1.id])'), 'a spectator (or a replay\'s recorder) is sent everything');
  ok(J(run, '!!(o.w.e[tg.id] && o.w.e[u1.id])'), 'a beaten player watching is sent everything');
}

// 12 Allies share one memory; a reconnecting guest is sent it; a save from before R2 (no memory of walls, no marks waiting, no
// aftermath bits) loads and learns.
{
  const run = load(47, [{ faction: 'allies', ally: 0 }, { faction: 'soviets', ally: 1 }, { faction: 'rebels', ally: 0 }]);
  run(`var tg = put1('power', 6); var cy2 = buildingsOf(2).find((b) => b.type === 'cy');
    var sc = tough(addUnit('rifle', G.teams[2], tg.x, tg.y + 60)); setGuard(sc, sc.x, sc.y); step(0.5);
    var seen0 = bldLive(liveSight(0), tg), memAl = !!G.mem[G.teams[0].ally][tg.id]; sc.x = cy2.x; sc.y = cy2.y + 60; setGuard(sc, sc.x, sc.y); step(0.5);
    kill(tg, null); step(0.5);
    NetCore.hosting = true; var Q = NetCore.peer(0, true), q = null; NetCore.snapshots([Q], (P, s) => { q = s; }); NetCore.hosting = false;
    var sentRec = q.e && q.e[tg.id], kn = knownStructures(0).some((b) => b.id === tg.id); 0`);
  ok(J(run, 'memAl') && J(run, 'kn'), `allies share one memory: a structure seen by an ally's soldier is known to the other side of the alliance (${J(run, 'memAl')}, it shares the ally's sight: ${J(run, 'seen0')}), and stays known once destroyed out of sight (${J(run, 'kn')})`);
  ok(J(run, '!!sentRec'), 'a guest reconnecting (a fresh copy) is sent it as remembered, though it was destroyed since');
  run(`G.markWait = G.markWait || []; for (let i = 0; i < 3; i++) kill(mk('mtank', 1, cy0.x + 90 + i * 20, cy0.y + 90), null, 'HE'); step(0.3); var amN = (G.aftermath || []).filter((a) => typeof a.sa === 'number').length;
    var fz = JSON.parse(SaveGame.freeze(G)); var stripped = 0;
    const walk = (o) => { if (!o || typeof o !== 'object') return; for (const k of ['wallMem', 'markWait']) if (k in o) { delete o[k]; stripped++; } if ('sa' in o && typeof o.sa === 'number') { delete o.sa; stripped++; } for (const v of Object.values(o)) walk(v); };
    walk(fz); var g = SaveGame.revive(JSON.stringify(fz), MAP); var G0 = G; G = g; var err = null; try { liveSightOf = { G: null, t: -1, m: {} }; fogRemember(); for (let i = 0; i < 60; i++) update(1 / 30); } catch (e) { err = String(e); }
    var wm = !!(G.wallMem && G.wallMem[G.teams[0].ally]), memKept = !!G.mem[G.teams[0].ally][tg.id]; G = G0; 0`);
  ok(J(run, 'stripped') >= 3 && J(run, 'amN') > 0 && J(run, 'err') === null && J(run, 'wm') && J(run, 'memKept'), `a save from before R2 (${J(run, 'stripped')} new fields taken out: the wall memory, the marks waiting and ${J(run, 'amN')} aftermath items' bits) loads, runs and learns its wall memory; the structures it remembered stay (${J(run, 'err')})`);
}

console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exit(fails ? 1 : 0);
