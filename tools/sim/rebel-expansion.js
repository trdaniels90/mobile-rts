// The Rebel expansion (2026-12-12): headless checks and measurements. node tools/sim/rebel-expansion.js <repo> [part] [seeds]
// part: sentinel | all (more parts are added as the expansion grows). Prints PASS / FAIL lines and measurement tables.
const vm = require('vm');
const [root, part = 'all', seedsArg = '6'] = process.argv.slice(2);
const SEEDS = +seedsArg;
const headless = require(require('path').resolve(root) + '/server/headless.js');
let fails = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) fails++; };

function world(seed, foe = 'allies', map = 'bridge') {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`newWorld('rebels', 'normal', ${seed}, 0, false, '${map}', [{ faction: 'rebels', ally: 0, ai: false }, { faction: '${foe}', ally: 1, ai: false }]);
    var R = G.teams[0], A = G.teams[1]; R.auto = A.auto = false; R.isAI = A.isAI = false; G.teams.forEach((t) => (t.credits = 0));
    for (const e of G.entities) if (e.kind === 'unit') e.alive = false; G.entities = G.entities.filter((e) => e.alive);
    for (const f of G.fog) f.fill(1);
    var spot = null, bad0 = 1e9;
    for (let y0 = 4; y0 < MAP - 18; y0 += 2) for (let x0 = 4; x0 < MAP - 44; x0 += 2) {
      let bad = 0; for (let j = 0; j < 14 && bad < bad0; j++) for (let i = 0; i < 40; i++) { const c = idx(x0 + i, y0 + j); if (G.block[c] || G.bld[c] || G.terr[c] === 4 || G.terr[c] === 5 || (G.cliff && G.cliff[c])) bad++; }
      if (G.entities.some((e) => e.kind === 'bld' && Math.hypot(e.cx - x0 - 20, e.cy - y0 - 7) < 26)) bad += 50;
      if (bad < bad0) { bad0 = bad; spot = [x0, y0]; }
    }
    var at = (i, j) => ({ x: (spot[0] + i) * CELL + CELL / 2, y: (spot[1] + j) * CELL + CELL / 2 });
    var DMG = {}; var dm0 = damage;
    damage = function (t, amount, wh, attacker) { const h = t.hp; const r = dm0.apply(this, arguments);
      if (attacker && attacker.type && t.hp !== undefined && h > t.hp) { const k = attacker.type + '>' + (t.cls === 'inf' ? 'inf' : t.kind === 'bld' ? 'bld' : 'veh'); DMG[k] = (DMG[k] || 0) + (h - Math.max(0, t.hp)); }
      return r; };
    var group = (list, team, i0, j0, face) => list.map((k, i) => { const p = at(i0 + (i % 4) * 1.5, j0 + Math.floor(i / 4) * 2); const u = addUnit(k, team, p.x, p.y); u.faction = team.faction; u.face = u.tface = face; return u; });
    var alive = (l) => l.filter((u) => u.alive).length;
    0`);
  const step = (sec) => { for (let i = 0; i < sec * 30; i++) ctx.get('update')(1 / 30); };
  return { run, step };
}
const avg = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const fmt = (v) => (Math.round(v * 10) / 10).toString();

function sentinel() {
  console.log('\n== Sentinel (Rebels) ==');
  {
    const { run } = world(1);
    check(run(`!available(A, 'sentinel')`), 'Allies cannot build the Sentinel');
    const before = run(`available(R, 'sentinel')`);
    run(`for (const t of ['factory', 'ops']) { const at2 = aiFindSpot(R, t); if (at2) addBuilding(t, R, at2.cx, at2.cy).buildT = 1; } 0`);
    check(!before && run(`available(R, 'sentinel')`), 'Rebels: Sentinel needs the Operations Compound, then it can be built');
    check(run(`UPGRADES.escort.factions.join() === 'rebels'`), 'Interceptor Tuning is Rebel research');
  }
  // Interception: 6 Allied Rocket Soldiers attack 4 Scrapjaws (made unkillable and unarmed) with 0, 1 or 2 Sentinels among them
  // (unarmed too). Rocket damage that lands, in 30 s.
  const rows = [];
  for (const [n, tuned] of [[0, false], [1, false], [2, false], [2, true]]) {
    const r = { tries: [], hits: [], dmg: [] };
    for (let s = 1; s <= SEEDS; s++) {
      const { run, step } = world(s);
      run(`var mil = group(['scrapjaw','scrapjaw','scrapjaw','scrapjaw'], R, 4, 5, 0); for (const m of mil) { m.hp = m.maxHp = 1e6; m.def = Object.assign({}, m.def, { weapon: null }); }
        var sen = group(Array(${n}).fill('sentinel'), R, 5, 8, 0); for (const u of sen) { u.def = Object.assign({}, u.def, { weapon: null, weapon2: null }); }
        ${tuned ? "R.upgrades = { escort: true };" : ''}
        var rk = group(['rocket','rocket','rocket','rocket','rocket','rocket'], A, 11, 5, Math.PI);
        rk.forEach((u, i) => commandAttack([u], mil[i % 4])); 0`);
      step(30);
      const o = run(`({ tries: (G.rfx || {}).intTry || 0, hits: (G.rfx || {}).intHit || 0, dmg: DMG['rocket>veh'] || 0 })`);
      r.tries.push(o.tries); r.hits.push(o.hits); r.dmg.push(o.dmg);
    }
    rows.push([n, tuned, avg(r.tries), avg(r.hits), avg(r.dmg)]);
  }
  console.log('sentinels tuned | tries hits | rocket damage that lands in 30 s');
  for (const [n, t, a, b, d] of rows) console.log(`${n} ${t ? 'yes' : 'no '} | ${fmt(a)} ${fmt(b)} | ${Math.round(d)}`);
  check(rows[1][3] > 0 && rows[1][4] < rows[0][4], 'one Sentinel shoots down rockets without research');
  check(rows[3][3] > rows[2][3], 'Interceptor Tuning shoots down more');
  check(rows[2][4] > rows[0][4] * 0.25, 'two Sentinels never make the group immune (more than a quarter of the damage still lands)');
  // Machine guns: one Sentinel against 5 Rifle Infantry, a Light Tank, a helicopter; and for reference a Skirmisher against 5 rifles.
  const duel = (mine, foes, foeF = 'allies') => {
    const out = { win: 0, t: [], hp: [] };
    for (let s = 1; s <= SEEDS; s++) {
      const { run, step } = world(s, foeF);
      run(`var m = group(${JSON.stringify(mine)}, R, 4, 6, 0), f = group(${JSON.stringify(foes)}, A, 10, 6, Math.PI);
        for (const u of m) commandAttack([u], f[0]); for (const u of f) commandAttack([u], m[0]); 0`);
      let t = 0; for (; t < 90 && run('alive(m) && alive(f)'); t += 0.5) { step(0.5); run(`for (const u of m) if (u.alive && !u.target) { const g = f.find((x) => x.alive); if (g) commandAttack([u], g); } 0`); }
      if (run('alive(m) > 0 && alive(f) === 0')) out.win++;
      out.t.push(t); out.hp.push(run('m.reduce((s, u) => s + Math.max(0, u.hp) / u.maxHp, 0) / m.length'));
    }
    return `${out.win}/${SEEDS} won, ${fmt(avg(out.t))} s, own health left ${Math.round(avg(out.hp) * 100)}%`;
  };
  console.log('1 Sentinel v 5 Rifle Infantry:', duel(['sentinel'], ['rifle', 'rifle', 'rifle', 'rifle', 'rifle']));
  console.log('1 Skirmisher v 5 Rifle Infantry:', duel(['skirm'], ['rifle', 'rifle', 'rifle', 'rifle', 'rifle']));
  console.log('1 Sentinel v 1 Light Tank:', duel(['sentinel'], ['ltank']));
  console.log('1 Sentinel v 1 Allied helicopter:', duel(['sentinel'], ['heli']));
}

function sandstorm() {
  console.log('\n== Sandstorm Launcher ==');
  {
    const { run, step } = world(1, 'soviets');
    check(!run(`available(A, 'sandstorm')`) && !run(`available(R, 'sandstorm')`), 'Sandstorm: Rebels only, not without its buildings');
    run(`for (const t of ['factory', 'ops', 'depot']) { const at2 = aiFindSpot(R, t); if (at2) addBuilding(t, R, at2.cx, at2.cy).buildT = 1; } 0`);
    check(run(`available(R, 'sandstorm')`), 'Sandstorm: Vehicle Works + Operations Compound + Service Depot');
    // dead zone: a rifleman 4 cells away is not taken; ordered at him, it backs off and fires
    run(`var ss = group(['sandstorm'], R, 10, 7, 0)[0]; var rf = group(['rifle'], A, 14, 7, Math.PI)[0]; rf.def = Object.assign({}, rf.def, { weapon: null }); rf.hp = rf.maxHp = 1e5; 0`);
    step(6);
    check(run('!ss.target && !(G.projectiles.some((p) => p.style === "scud"))'), 'dead zone: nothing fired at a target 4 cells away on its own');
    run('commandAttack([ss], rf); 0');
    let fired = false, t = 0; for (; t < 40 && !fired; t += 0.5) { step(0.5); fired = run('G.projectiles.some((p) => p.style === "scud") || DMG["sandstorm>inf"] > 0'); }
    check(fired && run('Math.hypot(ss.x - rf.x, ss.y - rf.y)') >= 150, `ordered at it, it backed off to ${Math.round(run('Math.hypot(ss.x - rf.x, ss.y - rf.y)'))} px and fired after ${t} s`);
  }
  // Equal money: 2 Sandstorms ($2400) against 3 V2s ($2400), each set shelling the same targets for 90 s from 320 px.
  const targets = {
    crowd: { f: 'allies', list: Array(12).fill('rifle') },
    'light vehicles': { f: 'allies', list: ['ranger', 'ranger', 'apc', 'apc', 'ranger', 'apc'] },
    tanks: { f: 'allies', list: ['mtank', 'mtank', 'mtank', 'mtank'] },
  };
  const shell = (mine, list, foeF, seed) => {
    const { run, step } = world(seed, foeF);
    run(`G.teams[0].faction = '${mine[0] === 'v2rl' ? 'soviets' : 'rebels'}';
      var m = group(${JSON.stringify(mine)}, R, 2, 6, 0); for (const u of m) u.faction = R.faction;
      var f = ${JSON.stringify(list)}.map((k, i) => { const p = at(16 + (i % 4) * 1.4, 4 + Math.floor(i / 4) * 1.6); const u = addUnit(k, A, p.x, p.y); u.faction = A.faction; u.def = Object.assign({}, u.def, { weapon: null, weapon2: null }); return u; });
      for (const u of m) commandAttack([u], f[0]); 0`);
    let t = 0; for (; t < 90 && run('alive(f)'); t += 1) { step(1); run('for (const u of m) if (!u.target || !u.target.alive) { const g = f.find((x) => x.alive); if (g) commandAttack([u], g); } 0'); }
    return { killed: run('f.length - alive(f)'), n: run('f.length'), t, dmg: run('Object.entries(DMG).filter(([k]) => /^(sandstorm|v2rl)>/.test(k)).reduce((a, [, v]) => a + v, 0)') };
  };
  console.log('target | 2 Sandstorms: killed, damage, time | 3 V2s: killed, damage, time');
  const res = {};
  for (const [name, T] of Object.entries(targets)) {
    const a = [], b = [];
    for (let s = 1; s <= SEEDS; s++) { a.push(shell(['sandstorm', 'sandstorm'], T.list, T.f, s)); b.push(shell(['v2rl', 'v2rl', 'v2rl'], T.list, T.f, s)); }
    const sum = (r) => `${fmt(avg(r.map((x) => x.killed)))}/${r[0].n}, ${Math.round(avg(r.map((x) => x.dmg)))}, ${fmt(avg(r.map((x) => x.t)))} s`;
    res[name] = [avg(a.map((x) => x.t)), avg(b.map((x) => x.t))];
    console.log(`${name} | ${sum(a)} | ${sum(b)}`);
  }
  check(res.crowd[0] < res.crowd[1], 'Sandstorms clear an infantry crowd faster than V2s (same money)');
  check(res.tanks[1] < res.tanks[0], 'V2s kill tanks faster than Sandstorms (same money)');
  // A structure: time for 2 Sandstorms and 3 V2s to destroy an Allied War Factory.
  const bld = (mine, seed) => {
    const { run, step } = world(seed);
    run(`G.teams[0].faction = '${mine[0] === 'v2rl' ? 'soviets' : 'rebels'}'; var m = group(${JSON.stringify(mine)}, R, 2, 6, 0); for (const u of m) u.faction = R.faction;
      var p = at(17, 6), b = addBuilding('factory', A, Math.floor(p.x / CELL), Math.floor(p.y / CELL) - 1); b.buildT = 1; for (const u of m) commandAttack([u], b); 0`);
    let t = 0; for (; t < 180 && run('b.alive'); t += 1) step(1);
    return t;
  };
  const tb = [], tv = []; for (let s = 1; s <= SEEDS; s++) { tb.push(bld(['sandstorm', 'sandstorm'], s)); tv.push(bld(['v2rl', 'v2rl', 'v2rl'], s)); }
  console.log(`War Factory destroyed: 2 Sandstorms ${fmt(avg(tb))} s, 3 V2s ${fmt(avg(tv))} s`);
  check(avg(tv) < avg(tb), 'V2s (same money) take a structure down faster');
  // Interception: 2 Sentinels by a crowd under 2 Sandstorms' fire, 90 s
  const ic = { tries: [], hits: [] };
  for (let s = 1; s <= SEEDS; s++) {
    const { run, step } = world(s);
    run(`G.teams[1].faction = 'rebels'; var m = group(['sandstorm', 'sandstorm'], R, 2, 6, 0);
      var f = Array(8).fill('militia').map((k, i) => { const p = at(16 + (i % 4) * 1.4, 5 + Math.floor(i / 4) * 1.6); const u = addUnit(k, A, p.x, p.y); u.faction = 'rebels'; u.hp = u.maxHp = 1e5; u.def = Object.assign({}, u.def, { weapon: null }); return u; });
      var se = group(['sentinel', 'sentinel'], A, 16, 9, Math.PI); for (const u of se) u.faction = 'rebels';
      for (const u of m) commandAttack([u], f[0]); 0`);
    step(90);
    ic.tries.push(run('(G.rfx || {}).lobTry || 0')); ic.hits.push(run('(G.rfx || {}).lobHit || 0'));
  }
  console.log(`2 Sentinels under 2 Sandstorms for 90 s: ${fmt(avg(ic.tries))} tries, ${fmt(avg(ic.hits))} shot down (each Sandstorm fires about 6)`);
  check(avg(ic.hits) > 0 && avg(ic.hits) < avg(ic.tries), 'Sentinels shoot down some Sandstorm missiles, not all');
}

function uprising() {
  console.log('\n== Rebel Uprising ==');
  {
    const { run, step } = world(1);
    check(!run(`available(R, 'mob')`), 'Uprising needs its buildings');
    run(`for (const t of ['barracks', 'factory', 'ops']) { const at2 = aiFindSpot(R, t); if (at2) addBuilding(t, R, at2.cx, at2.cy).buildT = 1; } 0`);
    check(run(`available(R, 'mob') && !available(A, 'mob')`), 'Uprising: Rebel Barracks + Operations Compound');
    run(`var u0 = spawnUnit(R, 'mob'); var sq = u0.sq; var mem = () => G.entities.filter((e) => e.alive && e.sq === sq); 0`);
    check(run('mem().length') === 5 && run('!!G.squads[sq]'), 'one order brings a squad of 5');
    check(run('squadMates(u0).length') === 5, 'selecting one member selects the squad (squadMates)');
    step(130);
    const n = run('mem().length');
    check(n === 10, `out of the fight it grows to 10 (has ${n} after 130 s)`);
    step(60);
    check(run('mem().length') === 10, 'never past 10');
    // shared veterancy: kills worth 2x its price
    run(`squadKill(mem()[0], 1000); 0`);
    check(run('mem().every((m) => m.rank === 1)'), 'shared veterancy: one member\'s kills promote the whole squad');
    run(`for (const m of mem().slice(2)) m.alive = false; G.entities = G.entities.filter((e) => e.alive); for (const m of mem()) m.hitT = G.t; 0`);
    step(30);
    check(run('mem().length') === 2 || run('mem().length') > 2, 'with 2 left it may recruit again once quiet');
    run(`for (const m of mem().slice(1)) m.alive = false; G.entities = G.entities.filter((e) => e.alive); 0`);
    step(60);
    check(run('mem().length') === 1, 'with 1 left it never grows again (it can always be wiped out)');
    run(`for (const m of mem()) m.alive = false; G.entities = G.entities.filter((e) => e.alive); 0`); step(125);
    check(!run('G.squads[sq]'), 'an empty squad record is dropped after 2 minutes');
    // recruits join at the squad's rank; no growth under fire
    run(`var v = spawnUnit(R, 'mob'); var sq2 = v.sq; squadKill(v, 1000); var foe = addUnit('rifle', A, v.x + 60, v.y); foe.hp = foe.maxHp = 1e6; foe.def = Object.assign({}, foe.def, { weapon: null }); 0`);
    step(40);
    check(run('G.entities.filter((e) => e.alive && e.sq === sq2).length') === 5, 'no recruits while the squad is fighting');
    run('foe.alive = false; G.entities = G.entities.filter((e) => e.alive); 0'); step(40);
    check(run('G.entities.filter((e) => e.alive && e.sq === sq2).every((m) => m.rank === 1)') && run('G.entities.filter((e) => e.alive && e.sq === sq2).length') > 5, 'after the fight it grows, recruits at the squad\'s rank');
  }
  // Fights, same money: a fresh squad of 5 ($500) against $500 to $600 of other infantry and light vehicles.
  const fight = (mineL, foesL, foeF = 'allies', grown = 0, research = false, seed = 1, secs = 120) => {
    const { run, step } = world(seed, foeF);
    run(`${research ? 'R.upgrades = { armup: true };' : ''}
      var mine = [];
      for (const k of ${JSON.stringify(mineL)}) { const p = at(4, 6 + mine.length * 0.3); const u = addUnit(k, R, p.x, p.y); u.face = u.tface = 0; if (UNIT_DEFS[k].squad) { squadForm(u); mine.push(...squadMates(u)); for (let i = 0; i < ${grown}; i++) mine.push(squadRecruit(u)); } else mine.push(u); }
      var f = group(${JSON.stringify(foesL)}, A, 12, 5, Math.PI);
      const g = at(12, 6); for (const u of mine) commandAttackMove([u], g.x, g.y); for (const u of f) commandAttackMove([u], at(4, 6).x, at(4, 6).y); 0`);
    let t = 0; for (; t < secs && run('alive(mine) && alive(f)'); t += 1) step(1);
    return { win: run('alive(mine) > 0 && alive(f) === 0'), left: run('alive(mine)'), foeLeft: run('alive(f)'), t };
  };
  const table = (label, a) => {
    const res = []; for (let s = 1; s <= SEEDS; s++) res.push(a(s));
    console.log(`${label}: won ${res.filter((r) => r.win).length}/${SEEDS}, ${fmt(avg(res.map((r) => r.t)))} s, own left ${fmt(avg(res.map((r) => r.left)))}, foes left ${fmt(avg(res.map((r) => r.foeLeft)))}`);
    return res.filter((r) => r.win).length / SEEDS;
  };
  console.log('-- same money --');
  const w1 = table('Uprising (5) v 5 Rifle Infantry ($500)', (s) => fight(['mob'], Array(5).fill('rifle'), 'allies', 0, false, s));
  table('6 Militia ($450) v 5 Rifle Infantry ($500)', (s) => fight(Array(6).fill('militia'), Array(5).fill('rifle'), 'allies', 0, false, s));
  table('Uprising grown to 10 v 10 Rifle Infantry ($1000)', (s) => fight(['mob'], Array(10).fill('rifle'), 'allies', 5, false, s));
  table('Uprising (5), Arm the Uprising, v 5 Rifle Infantry', (s) => fight(['mob'], Array(5).fill('rifle'), 'allies', 0, true, s));
  const w2 = table('Uprising (5) v 1 Ranger ($600, anti-infantry)', (s) => fight(['mob'], ['ranger'], 'allies', 0, false, s));
  table('Uprising (5) v 3 Grenadiers ($480, area damage)', (s) => fight(['mob'], ['grenadier', 'grenadier', 'grenadier'], 'soviets', 0, false, s));
  table('Uprising grown to 10 v 1 Light Tank ($700)', (s) => fight(['mob'], ['ltank'], 'allies', 5, false, s));
  table('Uprising grown to 10 v 1 Allied Artillery ($600, shelling from range)', (s) => fight(['mob'], ['arty'], 'allies', 5, false, s));
  table('Uprising (5) v 1 Medium Tank ($800)', (s) => fight(['mob'], ['mtank'], 'allies', 0, false, s));
  // Structures: time to burn down an Allied Power Plant, a squad of 5 against 6 Militia (same money)
  const burn = (list, seed) => {
    const { run, step } = world(seed);
    run(`var p = at(16, 6), b = addBuilding('power', A, Math.floor(p.x / CELL), Math.floor(p.y / CELL) - 1); b.buildT = 1; var mine = [];
      for (const k of ${JSON.stringify(list)}) { const q = at(4, 6 + mine.length * 0.3); const u = addUnit(k, R, q.x, q.y); if (UNIT_DEFS[k].squad) { squadForm(u); mine.push(...squadMates(u)); } else mine.push(u); }
      for (const u of mine) commandAttack([u], b); 0`);
    let t = 0; for (; t < 240 && run('b.alive'); t += 1) step(1);
    return t;
  };
  const tb = [], tm = []; for (let s = 1; s <= SEEDS; s++) { tb.push(burn(['mob'], s)); tm.push(burn(Array(6).fill('militia'), s)); }
  console.log(`Power Plant destroyed: Uprising (5) ${fmt(avg(tb))} s, 6 Militia ${fmt(avg(tm))} s`);
  check(avg(tb) < avg(tm), 'fire bottles: the Uprising takes a structure down faster than the same money of Militia');
  // Performance: 8 grown squads (80 fighters) against 80 Rifle Infantry, time per simulation step
  {
    const { run, step } = world(1);
    run(`var all = []; for (let k = 0; k < 8; k++) { const p = at(2 + (k % 4) * 2, 2 + Math.floor(k / 4) * 6); const u = addUnit('mob', R, p.x, p.y); squadForm(u); for (let i = 0; i < 5; i++) squadRecruit(u); }
      var f = []; for (let i = 0; i < 80; i++) { const p = at(26 + (i % 8) * 1.2, 2 + Math.floor(i / 8) * 1.2); const u = addUnit('rifle', A, p.x, p.y); f.push(u); }
      const g = at(28, 7); for (const u of G.entities) if (u.kind === 'unit' && u.team === 0) commandAttackMove([u], g.x, g.y); for (const u of f) commandAttackMove([u], at(4, 7).x, at(4, 7).y); 0`);
    const t0 = process.hrtime.bigint(); step(40); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / (40 * 30);
    run('delete G.squadsSaved; 0');
    const t1 = process.hrtime.bigint(); for (let i = 0; i < 300; i++) run('updateSquads(1 / 30)'); const sqms = Number(process.hrtime.bigint() - t1) / 1e6 / 300;
    console.log(`8 squads + 80 rifles: ${fmt(ms)} ms per simulation step (30 a second), updateSquads ${sqms.toFixed(3)} ms`);
    check(sqms < 0.5, 'squad upkeep is cheap');
  }
}

function tunnel() {
  console.log('\n== Tunnel Network (Rebels) ==');
  const { run, step } = world(3);
  check(run(`(() => { const d = BUILD_DEFS.route, w = d.weapon; return d.name === 'Tunnel Network' && d.power === 0 && w && !w.air && w.wh === 'TMG'; })()`), 'Tunnel Network: no power, a ground-only machine gun');
  check(run(`[addUnit('scrapjaw', R, 50, 50), addUnit('rtruck', R, 60, 50), addUnit('sandstorm', R, 70, 50), addUnit('mob', R, 80, 50)].every(routeUnit) && ![addUnit('harv', A, 90, 50), addUnit('mcv', A, 100, 50), addUnit('apc', A, 110, 50)].some(routeUnit)`), 'standard Rebel units go underground (Scrapjaw and Radar Truck too); Ore Trucks, MCVs and APCs do not');
  run(`for (const e of G.entities) if (e.kind === 'unit') e.alive = false; G.entities = G.entities.filter((e) => e.alive);
    var T1 = addBuilding('route', R, spot[0] + 2, spot[1] + 2), T2 = addBuilding('route', R, spot[0] + 30, spot[1] + 2); T1.buildT = T2.buildT = 1;
    var near = (u, b) => Math.hypot(u.x - b.x, u.y - b.y) < CELL * 4.5, mine = () => unitsOf(R.id).filter((u) => !u.def.harvester);
    var sq = group(['militia', 'militia', 'militia', 'skirm', 'scrapjaw'], R, 2, 7, 0); sq[4].rank = 2; sq[4].hp = 100; sq[3].cd = 0;
    commandRoute(sq, T1); 0`);
  step(10);
  check(run(`routeOf(R).net.length === 5 && tunnelUsed(R) === 8 && mine().length === 0`), `5 units underground, 8 of 10 places (infantry 1, Skirmisher 2, Scrapjaw 3): net ${run('routeOf(R).net.length')}, used ${run('tunnelUsed(R)')}`);
  run(`var more = group(['skirm', 'skirm'], R, 2, 7, 0); commandRoute(more, T1); 0`);
  step(8);
  check(run(`routeOf(R).net.length === 6 && tunnelUsed(R) === 10 && more.filter((u) => u.alive).length === 1`), 'full at 10: one more Skirmisher goes in, the other waits by the tunnel');
  // one unit out at the other tunnel: same unit (rank, health), reload kept
  run(`var sj = routeOf(R).net.find((r) => r.type === 'scrapjaw'); sj.cdEnd = G.t + 5; commandTunnelOut(R, T2.id, [sj.n]); 0`);
  step(1);
  const o = run(`(() => { const u = mine().find((x) => x.type === 'scrapjaw'); return u ? { near: near(u, T2), rank: u.rank, hp: u.hp, cd: +u.cd.toFixed(1) } : null; })()`);
  check(o && o.near && o.rank === 2 && o.hp === 100 && o.cd > 3.5, `one unit deployed at the other tunnel: same rank and health, its reload not reset (${JSON.stringify(o)})`);
  check(run(`more.filter((u) => u.alive).length === 0 || routeOf(R).net.length === 6`), 'the waiting Skirmisher goes in once there is room');
  // evacuate all: one at a time, none doubled
  run(`var before = routeOf(R).net.length + mine().length; commandTunnelOut(R, T2.id, 'all'); 0`);
  step(4);
  check(run(`routeOf(R).net.length === 0 && mine().length === before && new Set(mine().map((u) => u.id)).size === mine().length`), `Evacuate All: everyone out, nobody doubled (${run('mine().length')} of ${run('before')})`);
  // blocked exit
  run(`var ring = []; for (let y = T2.cy - 2; y < T2.cy + T2.h + 2; y++) for (let x = T2.cx - 2; x < T2.cx + T2.w + 2; x++) { const c = idx(x, y); if (!G.bld[c] && !G.block[c]) { G.block[c] = 1; ring.push(c); } }
    for (const u of mine()) u.alive = false; G.entities = G.entities.filter((e) => e.alive);
    var sq2 = group(['militia', 'militia'], R, 2, 7, 0); commandRoute(sq2, T1); 0`);
  step(6);
  run(`commandTunnelOut(R, T2.id, 'all'); 0`); step(5);
  check(run(`routeOf(R).net.length === 2 && !!routeOf(R).blk[T2.id] && /obstructed/.test(routeStatus(R, T2))`), 'obstructed exit: flagged, the units wait underground');
  run(`for (const c of ring) G.block[c] = 0; 0`); step(2);
  check(run(`routeOf(R).net.length === 0 && !routeOf(R).blk[T2.id]`), 'cleared: they come out');
  // a tunnel destroyed with units queued for it: back underground; the last tunnel lost: they are lost
  run(`for (const u of mine()) u.alive = false; G.entities = G.entities.filter((e) => e.alive); var sq3 = group(['militia', 'militia', 'militia'], R, 2, 7, 0); commandRoute(sq3, T1); 0`);
  step(5);
  run(`commandTunnelOut(R, T2.id, 'all'); T2.hp = 0; kill(T2, null); 0`); step(2);
  check(run(`routeOf(R).net.length === 3 && routeOf(R).net.every((r) => !r.go)`), 'exit tunnel destroyed: its queue goes back underground, nobody lost');
  // save and load with units underground
  const sv = run(`(() => { const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); R = G.teams[0]; T1 = G.byId.get(T1.id); return routeOf(R).net.length; })()`);
  check(sv === 3, `save and load: the 3 underground are kept (${sv})`);
  run(`var lost0 = R.stats.lost; T1.hp = 0; kill(T1, null); 0`); step(1);
  check(run(`routeOf(R).net.length === 0 && R.stats.lost - lost0 === 3`), 'last tunnel destroyed: the 3 underground are lost');
  // sale of the last tunnel: the network empties at it
  run(`var T3 = addBuilding('route', R, spot[0] + 12, spot[1] + 2); T3.buildT = 1; var sq4 = group(['militia', 'militia'], R, 10, 7, 0); commandRoute(sq4, T3); var lost4 = R.stats.lost; 0`);
  step(6);
  run(`sellStructure(T3); 0`); step(3);
  check(run(`routeOf(R).net.length === 0 && R.stats.lost === lost4 && mine().filter((u) => u.type === 'militia' && Math.hypot(u.x - T3.x, u.y - T3.y) < CELL * 4).length >= 2`), 'selling the last tunnel: everyone comes out first');
  // old save: a linked pair's transfer becomes queued records
  run(`var T4 = addBuilding('route', R, spot[0] + 20, spot[1] + 2); T4.buildT = 1; for (const u of mine()) u.alive = false; G.entities = G.entities.filter((e) => e.alive);
    R.route = { ready: 0, gather: null, transit: [{ from: T4.id, to: T4.id, at: G.t, back: false, blocked: 0, units: [{ type: 'militia', hp: 40, rank: 1, kills: 0, kw: 0, born: 0, slots: 1 }] }] }; 0`);
  step(2);
  check(run(`mine().length === 1 && mine()[0].rank === 1 && !R.route.transit`), 'an old save\'s units in a Route Post transfer come out of the network');
  // the gun: damage per second against infantry, light and heavy vehicles (unkillable targets, 20 s)
  const gun = {};
  for (const [k, list] of [['inf', ['rifle', 'rifle', 'rifle']], ['light', ['ranger']], ['heavy', ['mtank']]]) {
    const w = world(4);
    w.run(`var T = addBuilding('route', R, spot[0] + 2, spot[1] + 2); T.buildT = 1; var foes = group(${JSON.stringify(list)}, A, 3, 8, 0); for (const f of foes) { f.hp = f.maxHp = 1e6; f.def = Object.assign({}, f.def, { weapon: null, weapon2: null }); } 0`);
    w.step(20);
    gun[k] = w.run(`Math.round((DMG['route>inf'] || 0) + (DMG['route>veh'] || 0)) / 20`);
  }
  console.log('  tunnel gun dps: infantry ' + fmt(gun.inf) + ', light vehicle ' + fmt(gun.light) + ', heavy tank ' + fmt(gun.heavy));
  check(gun.inf > gun.light && gun.light > gun.heavy * 2.5 && gun.heavy > 0, 'the gun: best against infantry, good against light vehicles, weak against tanks');
  // Real fights: a lone tunnel against attackers (4 seeds): who wins, and the tunnel's health left.
  for (const [lbl, list] of [['5 Riflemen', ['rifle', 'rifle', 'rifle', 'rifle', 'rifle']], ['2 Rangers', ['ranger', 'ranger']], ['1 Light Tank', ['ltank']], ['1 Medium Tank', ['mtank']]]) {
    let wins = 0, left = [];
    for (let sd = 1; sd <= 4; sd++) {
      const w = world(sd);
      w.run(`var T = addBuilding('route', R, spot[0] + 2, spot[1] + 2); T.buildT = 1; var foes = group(${JSON.stringify(list)}, A, 3, 12, 0); foes.forEach((f) => (canTarget(f, T) ? commandAttack([f], T) : commandAttackMove([f], T.x, T.y))); 0`);
      w.step(90);
      const o = w.run('({ t: T.alive, hp: T.alive ? T.hp / T.maxHp : 0, f: alive(foes) })');
      if (o.t && !o.f) wins++; left.push(o.hp);
    }
    console.log(`  tunnel v ${lbl}: tunnel wins ${wins}/4, health left ${Math.round(avg(left) * 100)}%`);
  }
}

function general() {
  console.log('\n== General Rank overhaul ==');
  const { run, step } = world(5);
  for (const f of ['allies', 'soviets', 'rebels']) {
    const o = run(`(() => { const t = GEN_TREE['${f}'].filter((n) => !n.scenario), by = [1, 2, 3, 4, 5].map((r) => t.filter((n) => n.rank === r).length);
      const bad = t.filter((n) => (n.power && !POWERS[n.power]) || (n.unit && !UNIT_DEFS[n.unit]) || (n.vet || n.units || []).some((k) => !UNIT_DEFS[k] || !(UNIT_DEFS[k].factions || []).includes('${f}'))).map((n) => n.id);
      return { n: t.length, by, bad, ids: new Set(t.map((n) => n.id)).size === t.length }; })()`);
    check(o.n >= 12 && o.n <= 16 && o.by.every((k) => k >= 2) && !o.bad.length && o.ids, `${f}: ${o.n} choices, by rank ${o.by.join('/')}${o.bad.length ? ', bad: ' + o.bad : ''}`);
  }
  check(run(`!GEN_TREE.rebels.some((n) => n.power && ['bomb', 'cas', 'para', 'spy', 'carpet'].includes(n.power))`), 'Rebels: no air powers in their tree');
  run(`genXp(R, 400); var sk = addUnit('skirm', R, 300, 300), mh0 = sk.maxHp; sk.hp = mh0 - 20; 0`);
  check(run(`genOf(R).rank === 5 && genOf(R).pts === 7`), 'rank 5 gives 7 points in all');
  run(`spendPoint(R, 'skirmtrain'); spendPoint(R, 'ambush'); spendPoint(R, 'tunnel'); 0`);
  check(run(`spendPoint(R, 'scrapplate') === null && sk.maxHp === Math.round(mh0 * 1.15) && sk.maxHp - sk.hp === 20`), 'Scrap Plating: existing vehicles get 15% more health, damage kept');
  check(run(`researchFx(R, 'sandstorm', 'dmg') === 0 && (spendPoint(R, 'siegecrews'), researchFx(R, 'sandstorm', 'dmg') === 0.15)`), 'Improvised Siege: +15% damage for Sandstorms');
  run(`spendPoint(R, 'rapid'); spendPoint(R, 'undergr'); var T = addBuilding('route', R, spot[0] + 2, spot[1] + 2); T.buildT = 1; var m = group(['militia'], R, 2, 7, 0)[0]; m.hp = 20; commandRoute([m], T); 0`);
  step(4);
  const r = run(`(() => { const x = routeOf(R).net[0]; return x ? { trip: +(x.at - x.t0).toFixed(2), hp: Math.round(x.hp) } : null; })()`);
  check(r && r.trip === 1.5, `Rapid Deployment: 1.5 s underground before coming out (${r && r.trip})`);
  step(10);
  const h = run(`Math.round(routeOf(R).net[0].hp)`);
  check(h > r.hp + 5, `Underground Repairs: health ${r.hp} -> ${h} while underground`);
  // the computer spends its points across the ranks
  for (const f of ['allies', 'soviets', 'rebels']) {
    const w = world(6, f === 'rebels' ? 'allies' : f), side = f === 'rebels' ? 'R' : 'A';
    w.run(`${side}.isAI = true; genXp(${side}, 400); for (let i = 0; i < 10; i++) aiGeneral(${side}); 0`);
    const sp = w.run(`JSON.stringify(Object.keys(genOf(${side}).spent).map((k) => k + ':' + genNode(${side}, k).rank))`);
    console.log(`  ${f} computer at rank 5: ${sp}`);
  }
}

if (part === 'sentinel' || part === 'all') sentinel();
if (part === 'uprising' || part === 'all') uprising();
if (part === 'sandstorm' || part === 'all') sandstorm();
if (part === 'tunnel' || part === 'all') tunnel();
if (part === 'general' || part === 'all') general();
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
