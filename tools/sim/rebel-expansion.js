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

if (part === 'sentinel' || part === 'all') sentinel();
if (part === 'sandstorm' || part === 'all') sandstorm();
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
