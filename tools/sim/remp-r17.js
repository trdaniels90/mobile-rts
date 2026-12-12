// Round 17: the Rocket Emplacement's crew is protected while it stands (world.js damage, crewed posts). Headless.
// node tools/sim/remp-r17.js <repo>
// 1. Hits on the crew: a splash on the post (it takes its own share; the crew nothing), a direct hit on a crewman (passed to
//    the post once), fire (no burning, no fire damage), a flamer-style splash (nothing to the crew).
// 2. A nearly destroyed post (5 HP): its crew still fire before the final hit; the final hit removes all three, once (losses and
//    the attacker's kills counted 3, not more; later hits change nothing).
// 3. The same after save and continue (freeze/adopt).
// 4. Snapshots (private multiplayer): the opponent never gets the crew, before or after; the owner's peer gets them while the
//    post stands and none after it falls.
const vm = require('vm');
const root = process.argv[2];
const headless = require(root + '/server/headless.js');
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fails++; };
function world(seed) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`newWorld('rebels', 'normal', ${seed}, 0, false, undefined, [{ faction: 'rebels', ally: 0, ai: false }, { faction: 'allies', ally: 1, ai: false }]);
  G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; }
  var R = G.teams[0], F = G.teams[1], cy = buildingsOf(0).find((b) => b.type === 'cy');
  var step = (s, f) => { for (let i = 0; i < Math.round(s * 30); i++) { update(1 / 30); if (f && f() === true) return true; } return false; };
  var spot = (() => { for (let d = 10; d < 70; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
    const cx = cy.cx + dx, cyy = cy.cy + dy; let ok = true;
    for (let k = -14; k <= 14 && ok; k++) for (let j = -2; j <= 2 && ok; j++) if (!inMap(cx + k, cyy + j) || G.block[idx(cx + k, cyy + j)] || G.bld[idx(cx + k, cyy + j)] || G.terr[idx(cx + k, cyy + j)] >= 4) ok = false;
    if (ok) return [cx, cyy]; } })();
  for (const e of G.entities) if (e.kind === 'unit') { e.alive = false; G.byId.delete(e.id); } G.entities = G.entities.filter((e) => e.alive);
  var post = addBuilding('remp', R, spot[0], spot[1]); post.buildT = 1; step(0.5); var dirX = post.x < WORLD / 2 ? 1 : -1;
  var foe = (type, d) => { const a = addUnit(type, F, post.x + dirX * d, post.y); a.def = Object.assign({}, a.def, { speed: 0 }); setGuard(a, a.x, a.y); return a; };
  0`);
  return run;
}

// 1. Hits on the crew.
{
  const run = world(17);
  const r = JSON.parse(run(`(() => {
    const r = {}, crew = crewOf(post), hp = () => crew.map((c) => Math.round(c.hp)).join(','), full = crew.map((c) => c.maxHp).join(',');
    const a = foe('ltank', 300); a.def = Object.assign({}, a.def, { weapon: null });
    r.crew = crew.length;
    let p0 = post.hp; splash(post.x, post.y, 30, 100, F.id, null, a); r.splashPost = Math.round(p0 - post.hp); r.splashCrew = hp();
    p0 = post.hp; damage(crew[0], 50, 'AP', a, a); r.directPost = Math.round(p0 - post.hp); r.directCrew = hp();
    update(1 / 30); p0 = post.hp; setOnFire(crew[1], a); r.burning = crew.map((c) => c.burnT || 0).join(',');
    damage(crew[2], 30, 'FIRE', a, { x: post.x, y: post.y }, true); r.fireSplashPost = Math.round(p0 - post.hp); r.fireCrew = hp();
    // A blast that reaches the post and its crew in the same instant: one hit on the post.
    update(1 / 30); p0 = post.hp; const at = { x: post.x + 3, y: post.y };
    damage(crew[0], 40, 'HE', a, at, true); damage(post, 40, 'HE', a, at, true); damage(crew[1], 40, 'HE', a, at, true);
    const one = p0 - post.hp; update(1 / 30); p0 = post.hp; damage(post, 40, 'HE', a, at, true); r.both = [+one.toFixed(1), +(p0 - post.hp).toFixed(1)]; r.bothOnce = one > 0 && one < 1.4 * r.both[1];   // (damage varies a little shot to shot; twice would be about double)
    for (let i = 0; i < 90; i++) update(1 / 30); r.after3s = hp(); r.full = full;
    return JSON.stringify(r);
  })()`));
  console.log(JSON.stringify(r));
  ok(r.crew === 3, 'the post is manned by 3');
  ok(r.splashPost > 0 && r.splashCrew === r.full, `splash on the post: the post lost ${r.splashPost} HP, the crew nothing (${r.splashCrew})`);
  ok(r.directPost > 0 && r.directCrew === r.full, `a direct hit on a crewman goes to the post (${r.directPost} HP after its armour), the crew unhurt`);
  ok(r.burning === '0,0,0', 'the crew do not catch fire');
  ok(r.fireSplashPost > 0 && r.fireCrew === r.full, `a fire splash on a crewman goes to the post (${r.fireSplashPost} HP), the crew unhurt`);
  ok(r.bothOnce, `a blast reaching the post and two crewmen at once hits the post once (${r.both} HP, as the post alone)`);
  ok(r.after3s === r.full, 'still unhurt 3 s later');
}

// 2 and 3. A nearly destroyed post, then the final hit; directly and after save and continue.
for (const saved of [false, true]) {
  const run = world(23);
  const r = JSON.parse(run(`(() => {
    const r = {};
    post.hp = 5;
    if (${saved}) { const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); post = G.byId.get(post.id); R = G.teams[0]; F = G.teams[1]; }
    const crew = crewOf(post), ids = crew.map((c) => c.id);
    r.crew = crew.length; r.hp0 = post.hp;
    const a = foe('rifle', 130); a.def = Object.assign({}, a.def, { weapon: null });
    let shots = 0; const sh = crew.map((c) => c.cd);
    for (let i = 0; i < 6 * 30; i++) { update(1 / 30); crew.forEach((c, k) => { if (c.cd > sh[k] + 0.01) shots++; sh[k] = c.cd; }); }
    r.shotsBeforeFinal = shots; r.hpBeforeFinal = post.hp; r.foeDown = !a.alive;
    const lost0 = R.stats.lost, killed0 = F.stats.killed;
    const b = foe('ltank', 200); b.def = Object.assign({}, b.def, { weapon: null });
    damage(post, 20, 'AP', b, b);
    r.postAlive = post.alive; r.crewAlive = ids.map((id) => G.byId.get(id)).filter((c) => c && c.alive).length;
    r.lost = R.stats.lost - lost0; r.killed = F.stats.killed - killed0;
    for (const id of ids) { const c = G.byId.get(id); if (c) damage(c, 50, 'HE', b, b); }
    for (let i = 0; i < 60; i++) update(1 / 30);
    r.lostAfter = R.stats.lost - lost0; r.killedAfter = F.stats.killed - killed0;
    r.inWorld = G.entities.filter((e) => ids.includes(e.id) && e.alive).length;
    return JSON.stringify(r);
  })()`));
  const tag = saved ? 'after save and continue' : 'direct';
  console.log(tag, JSON.stringify(r));
  ok(r.crew === 3 && r.hp0 === 5, `${tag}: the post at 5 HP with 3 crew`);
  ok(r.shotsBeforeFinal >= 2 && r.hpBeforeFinal === 5, `${tag}: the crew fired ${r.shotsBeforeFinal} times at 5 HP, the post still at ${r.hpBeforeFinal}`);
  ok(!r.postAlive && r.crewAlive === 0 && r.inWorld === 0, `${tag}: the final hit removes the post and all its crew`);
  ok(r.lost === 3 && r.lostAfter === 3 && r.killed === 3 && r.killedAfter === 3, `${tag}: counted once (lost ${r.lostAfter}, killed ${r.killedAfter})`);
}

// 4. Snapshots.
{
  const run = world(31);
  const r = JSON.parse(run(`(() => {
    const r = {}, ids = crewOf(post).map((c) => c.id);
    const foeP = NetCore.peer(1, true), ownP = NetCore.peer(0, true); foeP.all = false; ownP.all = false;
    G.fog[1].fill(1);
    const take = () => { const got = { 0: new Set(), 1: new Set() }; for (let i = 0; i < 3; i++) { update(1 / 30); NetCore.snapshots([foeP, ownP], (p, s) => { for (const id in s.e) if (s.e[id]) got[p.side].add(+id); }); } return got; };
    post.revealT = CAMO_REVEAL; let g = take();
    r.foeCrewBefore = ids.filter((id) => g[1].has(id)).length; r.ownCrewBefore = ids.filter((id) => g[0].has(id)).length;
    damage(post, 9999, 'AP', null, null); g = take();
    r.foeCrewAfter = ids.filter((id) => g[1].has(id)).length; r.ownCrewAfter = ids.filter((id) => g[0].has(id)).length;
    return JSON.stringify(r);
  })()`));
  console.log('snapshots', JSON.stringify(r));
  ok(r.foeCrewBefore === 0 && r.foeCrewAfter === 0, 'opponent snapshots never carry the crew');
  ok(r.ownCrewBefore === 3 && r.ownCrewAfter === 0, `owner snapshots: crew while it stands (${r.ownCrewBefore}), none after (${r.ownCrewAfter})`);
}
console.log(fails ? fails + ' FAILED' : 'PASS');
process.exit(fails ? 1 : 0);
