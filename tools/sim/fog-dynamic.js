// Dynamic fog of war (owner's item 17, 2026-12-21, single player and online, no classic option): headless, PASS or FAIL.
//   node tools/sim/fog-dynamic.js <repo> [--minutes 15]
// The rules (world.js DYNAMIC FOG OF WAR): enemy units only in live sight; enemy structures as last seen (a new one out of sight
// unknown, a destroyed one remembered until looked at again); ore as last seen; reconnaissance (glimpses, Radar Sweep) gives live
// sight for a while; the computer obeys the same rules (knownTo, inViewOf); an online guest is sent only what is in live sight
// (netcore snapshot), with structures left as last sent; saves keep the memory; a battle between two computers runs and fights.
const vm = require('vm'), path = require('path');
const root = path.resolve(process.argv[2] || '.');
const MIN = +((process.argv.find((a, i) => process.argv[i - 1] === '--minutes')) || 15);
const load = () => { const ctx = require(root + '/server/headless.js').load(); return (s) => vm.runInContext(s, ctx); };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const J = (run, s) => JSON.parse(run(`JSON.stringify(${s})`));

// 1. The rules, one scene: side 0 scouts side 1's Construction Yard, leaves, things change out of sight, it comes back.
{
  const run = load();
  run(`newWorld('allies', 'normal', 9); G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; }
    var refresh = () => { liveSightOf = { G: null, t: -1, m: {} }; revealAround(); fogRemember(); };
    var cy1 = buildingsOf(1).find((b) => b.type === 'cy');
    var home = buildingsOf(0).find((b) => b.type === 'cy');
    for (const u of G.entities.filter((e) => e.kind === 'unit' && e.team === 1)) { u.x = cy1.x + 30; u.y = cy1.y + 60; }   // (side 1's units at home)
    var foe = G.entities.find((e) => e.kind === 'unit' && e.team === 1);
    var scout = addUnit('rifle', G.teams[0], home.x, home.y + 80);
    refresh(); 0`);
  ok(run(`!knownTo(0, cy1) && !sideSees(0, foe)`), 'at the start side 0 knows nothing of side 1\'s base or units');
  run(`scout.x = cy1.x; scout.y = cy1.y + 90; refresh();
    var nbAt = null; { const s = liveSight(0), c0x = Math.floor(scout.x / CELL), c0y = Math.floor(scout.y / CELL);
      for (let d = 2; d < 6 && !nbAt; d++) for (const [x, y] of [[c0x + d, c0y], [c0x - d - 1, c0y], [c0x, c0y + d]]) { const cs = [idx(x, y), idx(x + 1, y), idx(x, y + 1), idx(x + 1, y + 1)];
        if (!nbAt && cs.every((c) => s[c] && !G.bld[c] && !G.block[c])) nbAt = { x, y, cs }; } }
    var oreC = -1; if (nbAt) { const s = liveSight(0); for (let j = -3; j <= 3 && oreC < 0; j++) for (let i = -3; i <= 3; i++) { const c = idx(Math.floor(scout.x / CELL) + i, Math.floor(scout.y / CELL) + j); if (s[c] && !G.bld[c] && !G.block[c] && !nbAt.cs.includes(c)) { oreC = c; break; } } }
    if (oreC >= 0) { G.ore[oreC] = 400; refresh(); } 0`);
  ok(run(`knownTo(0, cy1) && sideSees(0, cy1) && sideSees(0, foe) && inViewOf(0)(foe)`), 'scouted: the Construction Yard is known and side 1\'s units are in live sight');
  ok(run(`!!(G.mem[G.teams[0].ally][cy1.id] && G.mem[G.teams[0].ally][cy1.id].ghost && G.mem[G.teams[0].ally][cy1.id].hp === cy1.hp)`), 'the memory holds a last-seen copy of it');
  const oreC = J(run, `liveSight(0)[oreC] ? oreC : -1`);
  ok(J(run, '!!nbAt'), 'found open ground in the scout\'s sight for the checks below');
  run(`var oreWas = oreC >= 0 ? G.ore[oreC] : 0; scout.x = home.x; scout.y = home.y + 80; refresh(); 0`);
  ok(run(`G.fog[0][cellOfPos(cy1.x, cy1.y)] === 1 && !liveSight(0)[cellOfPos(cy1.x, cy1.y)]`), 'scout gone: the base\'s ground stays uncovered (explored) and is out of live sight');
  ok(run(`knownTo(0, cy1) && sideSees(0, cy1)`), 'out of sight the Construction Yard is still known (remembered): attack orders on it still go');
  ok(run(`!sideSees(0, foe) && !inViewOf(0)(foe) && !NetCore.fairTarget(0, foe)`), 'out of sight side 1\'s units are not shown, not seen by the computer and not a fair online target');
  run(`cy1.hp -= 300; var nb = addBuilding('power', G.teams[1], nbAt.x, nbAt.y); nb.buildT = 1; if (oreC >= 0) G.ore[oreC] = 0; refresh(); 0`);
  ok(run(`G.mem[G.teams[0].ally][cy1.id].hp === cy1.hp + 300`), 'damage out of sight: the remembered copy keeps the health it was last seen with');
  ok(run(`nbAt.cs.every((c) => G.fog[0][c] === 1) && !knownTo(0, nb) && !sideSees(0, nb)`), 'a structure built out of sight on explored ground stays unknown');
  if (oreC >= 0) ok(run(`G.oreMem[G.teams[0].ally].ore[oreC] === oreWas && G.ore[oreC] === 0`), `ore mined out of sight: remembered as last seen (${J(run, 'oreWas')})`);
  else ok(false, 'no ore cell found in the scouted area for the ore check');
  run(`cy1.alive = false; for (let y = cy1.cy; y < cy1.cy + cy1.h; y++) for (let x = cy1.cx; x < cy1.cx + cy1.w; x++) G.bld[idx(x, y)] = 0; G.byId.delete(cy1.id); G.entities = G.entities.filter((e) => e !== cy1); refresh(); 0`);
  ok(run(`!!G.mem[G.teams[0].ally][cy1.id]`), 'destroyed out of sight: still remembered (unknown until scouted again)');
  run(`scout.x = cy1.x; scout.y = cy1.y + 90; refresh(); 0`);
  ok(run(`!G.mem[G.teams[0].ally][cy1.id] && knownTo(0, nb)`), 'scouted again: the destroyed one is forgotten, the new one is known');
  if (oreC >= 0) ok(run(`G.oreMem[G.teams[0].ally].ore[oreC] === 0`), 'and the ore there is as it is now');
  // Reconnaissance
  run(`scout.x = home.x; scout.y = home.y + 80; refresh(); 0`);
  ok(run(`!sideSees(0, foe)`), 'scout home again: side 1\'s units out of sight');
  run(`glimpse(0, foe.x, foe.y, 3, 2); refresh(); 0`);
  ok(run(`sideSees(0, foe)`), 'a glimpse (reconnaissance) gives live sight there');
  run(`G.t += 2.5; refresh(); 0`);
  ok(run(`!sideSees(0, foe)`), 'and ends after its time');
  run(`G.sweeps = []; const w = foe.def.weapon || UNIT_DEFS.rifle.weapon; G.remote = false; fireWeapon(foe, w, scout); refresh(); 0`);
  ok(run(`(G.sweeps || []).some((s) => s.team === 0) && sideSees(0, foe)`), 'shot at from the fog: a glimpse of the shooter');
  run(`G.t += 3; G.sweeps = []; refresh(); launchSweep(G.teams[0], foe.x, foe.y); refresh(); 0`);
  ok(run(`sideSees(0, foe)`), 'Radar Sweep: live sight in its circle');
  run(`G.t += 30; refresh(); 0`);
  ok(run(`!sideSees(0, foe)`), 'and not after it ends');
  // Saves keep the memory
  const sv = run(`(() => { const s = SaveGame.freeze(G); const g = SaveGame.revive(JSON.parse(JSON.stringify(s)), MAP); const m = g.mem[g.teams[0].ally]; return JSON.stringify({ n: Object.keys(m).length, ghost: Object.values(m).every((x) => x.ghost && x.kind === 'bld'), ore: !!(g.oreMem && g.oreMem[g.teams[0].ally] && g.oreMem[g.teams[0].ally].ore.length === G.ore.length) }); })()`);
  const o = JSON.parse(sv); ok(o.n > 0 && o.ghost && o.ore, `a save keeps the remembered structures and ore ${sv}`);
  const old = run(`(() => { const s = SaveGame.freeze(G); const j = JSON.parse(JSON.stringify(s)); const g = SaveGame.revive(j, MAP); delete g.mem; delete g.oreMem; delete g.memFog; G = g; G.byId = new Map(G.entities.map((e) => [e.id, e])); refresh(); return JSON.stringify({ n: G.mem ? Object.keys(G.mem[G.teams[0].ally] || {}).length : -1, nbExpl: nbAt.cs.every((c) => G.fog[0][c] === 1), nbAlive: !!(G.byId.get(nb.id) && G.byId.get(nb.id).alive) }); })()`);
  ok(JSON.parse(old).n > 0, `a save from before (no memory): what stood on uncovered ground is remembered on loading ${old}`);
}

// 1b. Ground uncovered without eyes on it (a whole-map reveal, a test scene, an old save's explored ground): what stands there is
// learnt once, as it is then; a structure built there afterwards is not. Camouflage closing again is forgotten wherever it is.
{
  const run = load();
  run(`newWorld('allies', 'normal', 9); G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; }
    var refresh = () => { liveSightOf = { G: null, t: -1, m: {} }; revealAround(); fogRemember(); };
    var cy1 = buildingsOf(1).find((b) => b.type === 'cy'); refresh(); var before = knownTo(0, cy1);
    G.fog[0].fill(1); refresh(); var after = knownTo(0, cy1) && !sideSees(0, G.entities.find((e) => e.kind === 'unit' && e.team === 1));
    var spot = null; for (let r = 4; r < 14 && !spot; r++) for (let j = -r; j <= r && !spot; j++) for (let i = -r; i <= r && !spot; i++) if (canPlace(G.teams[1], 'power', cy1.cx + i, cy1.cy + j, 1) && !liveSight(0)[idx(cy1.cx + i, cy1.cy + j)]) spot = [cy1.cx + i, cy1.cy + j];
    var nb = spot ? addBuilding('power', G.teams[1], spot[0], spot[1]) : null; if (nb) nb.buildT = 1; refresh(); 0`);
  ok(run(`!before && after`), 'a whole-map reveal (explored ground with no one looking): the enemy base on it is learnt, its units are not shown');
  ok(run(`!!nb && !knownTo(0, nb)`), 'a structure built afterwards on that already-explored ground stays unknown');
  run(`var pb = null; for (let r = 3; r < 16 && !pb; r++) for (let j = -r; j <= r && !pb; j++) for (let i = -r; i <= r && !pb; i++) if (canPlace(G.teams[1], 'pillbox', cy1.cx + i, cy1.cy + j, 1)) { pb = addBuilding('pillbox', G.teams[1], cy1.cx + i, cy1.cy + j); pb.buildT = 1; }
    var sc = addUnit('rifle', G.teams[0], pb.x, pb.y + CELL * 2); pb.exposed = true; pb.revealT = G.t + 99; refresh(); var seenOpen = !!G.mem[G.teams[0].ally][pb.id] && !camoHidden(pb, 0);
    sc.alive = false; G.entities = G.entities.filter((e) => e.alive); G.byId.delete(sc.id); pb.exposed = false; pb.revealT = -99; refresh(); 0`);
  ok(run(`seenOpen && camoHidden(pb, 0) && !G.mem[G.teams[0].ally][pb.id] && !knownTo(0, pb)`), `a camouflaged structure seen given away, then hidden again out of sight: forgotten (${J(run, '[seenOpen, camoHidden(pb, 0), !!G.mem[G.teams[0].ally][pb.id]]')})`);
}

// 2. Online: what the host sends a guest (netcore snapshot), side 0 as the guest.
{
  const run = load();
  run(`newWorld('allies', 'normal', 9); G.me = 1; for (const t of G.teams) { t.isAI = false; t.auto = false; }
    var refresh = () => { liveSightOf = { G: null, t: -1, m: {} }; revealAround(); fogRemember(); };
    var cy1 = buildingsOf(1).find((b) => b.type === 'cy'), home = buildingsOf(0).find((b) => b.type === 'cy');
    for (const u of G.entities.filter((e) => e.kind === 'unit' && e.team === 1)) { u.x = cy1.x + 30; u.y = cy1.y + 60; }
    var foe = G.entities.find((e) => e.kind === 'unit' && e.team === 1), scout = addUnit('rifle', G.teams[0], cy1.x, cy1.y + 90);
    refresh(); var P = NetCore.peer(0, true), snaps = []; var snap = () => { NetCore.snapshots([P], (p, s) => snaps.push(s)); return snaps[snaps.length - 1]; }; 0`);
  let s = J(run, 'snap()');
  ok(s.e[J(run, 'cy1.id')] && s.e[J(run, 'foe.id')], 'guest with a scout at the base: the structure and the unit are sent');
  run(`scout.x = home.x; scout.y = home.y + 80; refresh(); 0`);
  s = J(run, 'snap()');
  ok(s.r.includes(J(run, 'foe.id')) && !s.r.includes(J(run, 'cy1.id')), 'scout gone: the unit is taken off the guest\'s copy, the structure is left as last sent');
  run(`foe.x += 5; cy1.hp -= 300; refresh(); 0`);
  s = J(run, 'snap()');
  ok(!s.e[J(run, 'foe.id')] && !s.e[J(run, 'cy1.id')], 'out of sight: no news of the unit or of the structure\'s health');
  const fresh = () => J(run, `(() => { const Q = NetCore.peer(0, true); let o = null; NetCore.snapshots([Q], (p, x) => { o = x; }); return o; })()`);
  s = fresh(); { const c = s.e[J(run, 'cy1.id')], was = J(run, 'G.mem[G.teams[0].ally][cy1.id].hp');
    ok(c && c.hp === was && was === J(run, 'cy1.hp') + 300 && !s.e[J(run, 'foe.id')] && !('ghost' in c), `a guest reconnecting (a fresh copy): the structure out of sight is sent as remembered (health ${c && c.hp}, now ${J(run, 'cy1.hp')}), the unit is not`); }
  run(`var id1 = cy1.id; cy1.alive = false; G.byId.delete(cy1.id); G.entities = G.entities.filter((e) => e !== cy1); refresh(); 0`);
  s = J(run, 'snap()');
  ok(!s.r.includes(J(run, 'id1')), 'destroyed out of sight: not taken off the guest\'s copy');
  s = fresh(); ok(!!s.e[J(run, 'id1')] && s.e[J(run, 'id1')].type === 'cy', 'and a guest reconnecting then is still sent it, as remembered');
  run(`scout.x = cy1.x; scout.y = cy1.y + 90; refresh(); 0`);
  s = J(run, 'snap()');
  ok(s.r.includes(J(run, 'id1')) && s.e[J(run, 'foe.id')] && s.e[J(run, 'foe.id')].type, 'seen again: the structure goes, the unit is sent whole again');
  ok(J(run, `snaps.every((x) => !x.p.some((q) => q.team === 1 && !liveSight(0)[cellOfPos(q.x, q.y)]))`), 'no enemy shots sent out of live sight');
}

// 3. Two computers fight a battle under the rules: no errors, both find and hit the other's base.
{
  const run = load();
  run(`newWorld('allies', 'normal', 9); for (const t of G.teams) { t.isAI = true; } G.me = 0; var err = null; 0`);
  const steps = MIN * 60 * 30;
  const r = J(run, `(() => { try { for (let i = 0; i < ${steps} && !G.over; i++) update(1 / 30); } catch (e) { err = String(e && e.stack || e); }
    const lost = G.teams.map((t) => t.stats.lost || 0), kills = G.teams.map((t) => t.stats.killed || 0);
    return { err, t: Math.round(G.t), over: !!G.over, kills, bldKilled: G.teams.map((t) => t.stats.bldKilled), mem: G.teams.map((t) => Object.keys(G.mem[t.ally] || {}).length) }; })()`);
  ok(!r.err, `a battle between two computers runs ${MIN} min with no error${r.err ? ': ' + r.err.slice(0, 300) : ''}`);
  ok(r.kills.every((k) => k > 0), `both sides fight (kills ${r.kills.join("/")}; structures destroyed ${r.bldKilled.join("/")}; remembered enemy structures ${r.mem.join('/')}; clock ${r.t} s${r.over ? ', over' : ''})`);
}
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exit(fails ? 1 : 0);
