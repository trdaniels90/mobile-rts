// The Rebels' crewed Rocket Emplacement (round 11, world.js "Crewed posts"). Headless. node tools/sim/remp-crew.js <repo>
// 1. AA output: the old emplacement (22 FLAK every 0.35 s, air only) against the three-crew post, each against an unhurt
//    hovering helicopter (60 s) and a Strike Jet flown back and forth over it on a fixed line (90 s), damage summed. The
//    crew's `mul` is set so the three together stay near the old figure (not three times it).
// 2. Approaches, one at a time from about 420 px: a helicopter, a Strike Jet, a Light Tank, three Riflemen. For each: hidden from
//    the opponent before the first shot, who fired first and from how far, whether the attacker took aim at the post before it
//    fired, revealed on every tick while firing, hidden again CAMO_REVEAL s after the last shot, kill credit and ranks.
// 3. Ranks: waves until a crew member is promoted; each crew member's own kills and rank. Save and continue (freeze/adopt):
//    the same crew in the same post with their ranks, firing again after. Snapshots: the opponent never gets the crew, the
//    owner does. Destroyed: crew thrown out hurt; sold: walk out; captured: walk out on their own side.
const vm = require('vm');
const root = process.argv[2];
const headless = require(root + '/server/headless.js');
const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fails++; };
const world = (seed) => run(`newWorld('rebels', 'normal', ${seed}, 0, false, undefined, [{ faction: 'rebels', ally: 0, ai: false }, { faction: 'allies', ally: 1, ai: false }]);
  G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; }
  var R = G.teams[0], F = G.teams[1], cy = buildingsOf(0).find((b) => b.type === 'cy');
  var step = (s, f) => { for (let i = 0; i < Math.round(s * 30); i++) { update(1 / 30); if (f && f() === true) return true; } return false; };
  var spot = (() => { for (let d = 10; d < 70; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
    const cx = cy.cx + dx, cyy = cy.cy + dy; let ok = true;
    for (let k = -14; k <= 14 && ok; k++) for (let j = -2; j <= 2 && ok; j++) if (!inMap(cx + k, cyy + j) || G.block[idx(cx + k, cyy + j)] || G.bld[idx(cx + k, cyy + j)] || G.terr[idx(cx + k, cyy + j)] >= 4) ok = false;
    if (ok) return [cx, cyy]; } })();
  for (const e of G.entities) if (e.kind === 'unit') { e.alive = false; G.byId.delete(e.id); } G.entities = G.entities.filter((e) => e.alive);   // (no starting units: only the crew fight)
  var units0 = R.stats.units, post = addBuilding('remp', R, spot[0], spot[1]); post.buildT = 1; step(0.5); var dirX = post.x < WORLD / 2 ? 1 : -1; 0`);

// 1. AA output.
world(77);
const aa = JSON.parse(run(`(() => {
  const out = {}, oldDef = Object.assign({}, post.def, { camo: false, crew: null, weapon: { dmg: 22, rof: 0.35, range: 195, wh: 'FLAK', proj: 'rocket', air: true, ground: false, sound: 'redeye' } });
  for (const mode of ['old', 'crew']) {
    let crew = crewOf(post);
    if (mode === 'old') { for (const c of crew) { c.inHouse = null; c.alive = false; } post.def = oldDef; } else { post.def = BUILD_DEFS.remp; G.entities = G.entities.filter((e) => e.alive); manPost(post); crew = crewOf(post); }
    for (const kind of ['heli', 'jet']) {
      const T = kind === 'heli' ? 60 : 90, a = addUnit(kind, F, post.x + dirX * 140, post.y);
      a.alt = kind === 'heli' ? HELI_ALT : JET_ALT; a.as = 'fly'; a.def = Object.assign({}, a.def, { weapon: null, weapon2: null, gun: null }); setGuard(a, a.x, a.y);
      let dmg = 0, px = post.x - 420, dir = 1, hp = a.hp;
      for (let i = 0; i < T * 30; i++) {
        update(1 / 30);
        if (a.hp < hp) dmg += hp - a.hp; a.hp = hp = a.maxHp; a.alive = true; a.crash = null;
        if (kind === 'jet') { px += dir * a.def.speed / 30; if (Math.abs(px - post.x) > 420) dir = -dir; a.x = px; a.y = post.y + 40; a.face = dir > 0 ? 0 : Math.PI; a.alt = JET_ALT; a.as = 'fly'; }
        for (const c of crew) { c.hp = c.maxHp; c.rank = 0; c.killWorth = 0; }
      }
      out[mode + '_' + kind] = +(dmg / T).toFixed(1);
      a.alive = false; G.entities = G.entities.filter((e) => e !== a); G.byId.delete(a.id);
    }
  }
  out.mul = BUILD_DEFS.remp.crew.mul;
  return JSON.stringify(out);
})()`));
console.log('AA damage per second (rank 0):', JSON.stringify(aa));
const hr = aa.crew_heli / aa.old_heli, jr = aa.crew_jet / aa.old_jet;
ok(hr > 0.8 && hr < 1.25 && jr > 0.8 && jr < 1.25, `three crew at mul ${aa.mul}: ${hr.toFixed(2)}x the old emplacement against a helicopter, ${jr.toFixed(2)}x against a jet (not tripled)`);

// 2. Approaches.
const approaches = [];
for (const [kind, seed] of [['heli', 81], ['jet', 82], ['ltank', 83], ['rifle', 84]]) {
  world(seed);
  const r = JSON.parse(run(`(() => {
    const r = { kind: '${kind}' }, crew = crewOf(post);
    r.crew = crew.length; r.unitsCounted = R.stats.units - units0; const k0 = R.stats.killed;
    if ('${kind}' === 'jet') {   // (a jet with no Airfield leaves the battle: give it one at its own base)
      const fc = buildingsOf(1).find((b) => b.type === 'cy');
      done: for (let d = 3; d < 20; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (canPlace(F, 'airfield', fc.cx + dx, fc.cy + dy, 1)) { addBuilding('airfield', F, fc.cx + dx, fc.cy + dy).buildT = 1; break done; }
    }
    const n = '${kind}' === 'rifle' ? 3 : 1, foes = [];
    for (let i = 0; i < n; i++) {
      const a = addUnit('${kind}', F, post.x + dirX * 420, post.y + (i - 1) * 14);
      if (a.cls === 'air') { if (a.def.fly === 'jet') { a.alt = JET_ALT - 1; a.as = 'takeoff'; a.speedCur = a.def.speed; a.face = dirX > 0 ? Math.PI : 0; } else { a.alt = HELI_ALT; a.as = 'fly'; } }   // (a jet put straight into 'fly' at no speed goes to NaN)
      foes.push(a);
    }
    // The attacker heads for a Rebel soldier standing past the post (it cannot be told about a post it has not seen).
    const bait = addUnit('militia', R, post.x - dirX * 90, post.y + 10); bait.def = Object.assign({}, bait.def, { weapon: null }); bait.maxHp = bait.hp = 1e6; setGuard(bait, bait.x, bait.y);
    G.fog[1].fill(1);   // (the attacker has the ground uncovered: only the camouflage hides the post)
    commandAttack(foes, bait); for (const a of foes) if (a.cls !== 'air') goTo(a, bait.x, bait.y);
    let first = null, aimedBefore = false, aimedAfter = false, hiddenBefore = true, revealGaps = 0, lastShot = -1, shots = 0, foeShots = 0;
    const s0 = crew.map((c) => c.shots || 0);
    let prevCd = crew.map((c) => c.cd), prevCd2 = crew.map((c) => c.cd2);
    const fired = () => { let f = false; crew.forEach((c, i) => { if (c.alive && (c.cd > prevCd[i] + 0.01 || c.cd2 > prevCd2[i] + 0.31)) f = true; prevCd[i] = c.cd; prevCd2[i] = c.cd2; }); return f; };
    const t0 = G.t;
    for (let i = 0; i < 90 * 30; i++) {
      update(1 / 30);
      const f = fired();
      if (f) { shots++; lastShot = G.t; if (first === null) { first = G.t - t0; r.firstDist = Math.round(Math.min(...foes.filter((a) => a.alive).map((a) => Math.hypot(a.x - post.x, a.y - post.y)).concat([9999]))); } }
      if (first === null && !camoHidden(post, 1)) hiddenBefore = false;
      if (lastShot >= 0 && G.t - lastShot < CAMO_REVEAL - 0.05 && camoHidden(post, 1)) revealGaps++;
      for (const a of foes) if (a.alive && (a.target === post || (a.order && a.order.target === post))) { if (first === null) aimedBefore = true; else aimedAfter = true; }
      if (first === null && foes.some((a) => a.alive && a.cd > 0 && a.target === post)) foeShots++;
      if (foes.every((a) => !a.alive) && lastShot >= 0 && G.t - lastShot > CAMO_REVEAL + 1) break;
    }
    const after = G.t - lastShot;
    r.firstShotS = first === null ? null : +first.toFixed(1);
    r.hiddenBeforeFirstShot = hiddenBefore; r.attackerAimedBeforeReveal = aimedBefore; r.attackerAimedAfterReveal = aimedAfter;
    r.revealedWhileFiring = revealGaps === 0; r.crewShots = shots;
    r.hiddenAgain = camoHidden(post, 1) && after >= CAMO_REVEAL;
    r.foesDown = foes.filter((a) => !a.alive).length + '/' + foes.length;
    r.postHp = Math.round(post.hp) + '/' + post.maxHp;
    r.crewKills = crew.map((c) => c.kills || 0).join(','); r.crewRanks = crew.map((c) => c.rank || 0).join(',');
    r.enemyDeaths = R.stats.killed - k0; r.credited = r.enemyDeaths > 0 && r.enemyDeaths === crew.reduce((s, c) => s + (c.kills || 0), 0);
    r.stillThere = crewOf(post).length;
    return JSON.stringify(r);
  })()`));
  approaches.push(r);
  console.log(JSON.stringify(r));
  ok(r.crew === 3 && r.unitsCounted === 0, `${kind}: post finished with 3 Rocket Crews stationed, not counted as trained units`);
  ok(r.hiddenBeforeFirstShot && !r.attackerAimedBeforeReveal, `${kind}: hidden from the opponent and not aimed at before the first shot`);
  ok(r.firstShotS !== null, `${kind}: crew fired first at ${r.firstDist} px`);
  ok(r.revealedWhileFiring, `${kind}: revealed on every tick while firing (${r.crewShots} volleys)`);
  ok(r.hiddenAgain, `${kind}: hidden again ${4} s after the last shot`);
  ok(r.credited, `${kind}: every enemy death (${r.enemyDeaths}, pilots included) credited to a crew member (${r.crewKills}), ranks ${r.crewRanks}`);
}

// 3. Ranks, save and continue, snapshots, destroyed / sold / captured.
world(91);
const rk = JSON.parse(run(`(() => {
  const r = {}, crew = crewOf(post).sort((p, q) => p.id - q.id), log = [];
  let wave = 0;
  while (wave < 15 && !(crew.every((c) => (c.rank || 0) >= 1) || crew.some((c) => (c.rank || 0) >= VET.at.length))) {
    wave++;
    const kind = wave % 3 === 0 ? 'ltank' : wave % 3 === 1 ? 'rifle' : 'heli', n = kind === 'rifle' ? 3 : 1, foes = [];
    for (let i = 0; i < n; i++) { const a = addUnit(kind, F, post.x + dirX * 170, post.y + (i - 1) * 12); a.def = Object.assign({}, a.def, { weapon: null, weapon2: null, speed: 0 }); if (a.cls === 'air') { a.alt = HELI_ALT; a.as = 'fly'; } setGuard(a, a.x, a.y); foes.push(a); }
    step(25, () => foes.every((a) => !a.alive));
    for (const a of foes) if (a.alive) a.alive = false;
    log.push(wave + ':' + kind + ' ' + crew.map((c) => (c.kills || 0) + '/' + (c.rank || 0)).join(' '));
    for (const c of crew) c.hp = c.maxHp; post.hp = post.maxHp;
  }
  r.waves = wave; r.log = log;
  r.kills = crew.map((c) => c.kills || 0); r.ranks = crew.map((c) => c.rank || 0); r.worth = crew.map((c) => Math.round(c.killWorth || 0));
  r.reloadScaled = crew.map((c) => VET.reload[c.rank || 0]);
  // Save and continue.
  const ids = crew.map((c) => c.id), st = SaveGame.freeze(G); SaveGame.adopt(st, MAP);
  const p2 = G.byId.get(post.id), c2 = ids.map((id) => G.byId.get(id));
  r.saveSamePost = c2.every((c) => c && c.alive && c.inHouse === p2 && c.order.type === 'post');
  r.saveRanks = c2.map((c) => c.rank || 0).join(',') === r.ranks.join(',');
  r.saveManned = !!p2.manned && crewOf(p2).length === 3;
  const a = addUnit('rifle', G.teams[1], p2.x + dirX * 120, p2.y); a.def = Object.assign({}, a.def, { weapon: null, speed: 0 }); setGuard(a, a.x, a.y);
  for (let i = 0; i < 15 * 30 && a.alive; i++) update(1 / 30);
  r.firesAfterLoad = !a.alive;
  // Snapshots: an opponent peer and the owner's.
  const foeP = NetCore.peer(1, true), ownP = NetCore.peer(0, true); foeP.all = false; ownP.all = false;
  G.fog[1].fill(1);   // (the opponent has the whole map uncovered: the crew still never go to them)
  const got = { 0: new Set(), 1: new Set() };
  p2.revealT = CAMO_REVEAL;
  for (let i = 0; i < 3; i++) { update(1 / 30); NetCore.snapshots([foeP, ownP], (p, s) => { for (const id in s.e) got[p.side].add(+id); }); }
  r.snapFoeCrew = ids.filter((id) => got[1].has(id)).length; r.snapFoePost = got[1].has(p2.id);
  r.snapOwnCrew = ids.filter((id) => got[0].has(id)).length;
  return JSON.stringify(r);
})()`));
console.log(JSON.stringify(rk));
ok(rk.ranks.some((x) => x >= 1) && new Set(rk.kills).size >= 1, `each crew member keeps their own kills (${rk.kills}) and rank (${rk.ranks}) after ${rk.waves} waves`);
ok(rk.saveSamePost && rk.saveRanks && rk.saveManned, 'save and continue: the same three crew in the same post, ranks kept, not manned twice');
ok(rk.firesAfterLoad, 'the crew fire again after continuing');
ok(rk.snapFoeCrew === 0 && rk.snapFoePost && rk.snapOwnCrew === 3, `snapshots: opponent gets the revealed post but none of its crew; owner gets all ${rk.snapOwnCrew}`);

const ends = {};
for (const how of ['destroyed', 'sold', 'captured']) {
  world(95);
  ends[how] = JSON.parse(run(`(() => {
    const crew = crewOf(post), hp0 = crew.map((c) => c.hp);
    if ('${how}' === 'destroyed') damage(post, 1e6, 'HE', null);
    else if ('${how}' === 'sold') { sellStructure(post); step(2); }
    else captureBuilding(post, F);
    step(0.5);
    return JSON.stringify({ out: crew.filter((c) => c.alive && !c.inHouse).length, dead: crew.filter((c) => !c.alive).length, hurt: crew.filter((c, i) => c.alive && c.hp < hp0[i]).length,
      side: crew.filter((c) => c.alive).map((c) => c.team).join(''), order: crew.filter((c) => c.alive).map((c) => c.order.type).join(','), left: crewOf(post).length, postTeam: post.team, manned: !!post.manned });
  })()`));
  console.log(how, JSON.stringify(ends[how]));
}
ok(ends.destroyed.out + ends.destroyed.dead === 3 && ends.destroyed.hurt === ends.destroyed.out, 'destroyed: the crew are thrown out hurt');
ok(ends.sold.out === 3 && ends.sold.hurt === 0, 'sold: the crew walk out unhurt');
ok(ends.captured.out === 3 && ends.captured.side === '000' && ends.captured.left === 0 && ends.captured.postTeam === 1, 'captured: the crew walk out on their own side; the captor gets an empty post');
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exit(fails ? 1 : 0);
