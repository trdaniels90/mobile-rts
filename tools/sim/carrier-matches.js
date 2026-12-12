// Round 14 (private): the Soviet computer's Command Carrier in ordinary computer battles (Normal, both sides computer players, no
// scripting). Sampled once a second: does it follow a useful infantry group, set up where it can heal them, pack up when they move?
// The healing it actually gave (world.js c.healed) and when Command Relay was researched. Headless.
// node tools/sim/carrier-matches.js <repo> [minutes] [maps comma-separated] [seeds]   (PAIRS=soviets:allies,... to choose opponents)
const vm = require('vm');
const [root, mins = '25', mapsArg = 'bridge,lakes,bluffs', seedsArg = '2'] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
const pairs = (process.env.PAIRS || 'soviets:allies,soviets:rebels,allies:soviets').split(',').map((p) => p.split(':'));
let fails = 0;
const ok = (c, msg) => { console.log((c ? '  ok   ' : '  FAIL ') + msg); if (!c) fails++; };
const all = [];
function match(a, b, map, seed) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  run(`newWorld('${a}', 'normal', ${seed}, 0, false, '${map}', [{ faction: '${a}', ally: 0, ai: true, diff: 'normal' }, { faction: '${b}', ally: 1, ai: true, diff: 'normal' }]);
    for (const t of G.teams) t.auto = true; G.me = -1;
    var SOV = G.teams.find((t) => t.faction === 'soviets');
    var S = { built: 0, lost: 0, alive: 0, deployedS: 0, deployedUseful: 0, deployedEmpty: 0, packedS: 0, noGroupS: 0, followDist: [], infInRange: [],
      moveEpisodes: 0, packLag: [], stayedWhileMoving: 0, healed: 0, healedDead: 0, relayStart: null, relayDone: null, firstCar: null, deployedFirst: null, seen: new Set(), inf: 0, lastMove: null };
    var sample = () => {
      const car = unitsOf(SOV.id).find((u) => u.type === 'ccar');
      S.inf = Math.max(S.inf, unitsOf(SOV.id).filter((u) => u.cls === 'inf').length);
      const L = labOf(SOV, 'relay'); if (L && S.relayStart === null) S.relayStart = Math.round(G.t);
      if (hasUpgrade(SOV, 'relay') && S.relayDone === null) S.relayDone = Math.round(G.t);
      if (!car) { S.lastMove = null; return; }
      if (!S.seen.has(car.id)) { S.seen.add(car.id); S.built++; if (S.firstCar === null) S.firstCar = Math.round(G.t); }
      S.alive++;
      const R = carrierRadius(car), grp = (car.aiGrp || []).map((id) => G.byId.get(id)).filter((u) => u && u.alive);
      const near = unitsOf(SOV.id).filter((u) => u.cls === 'inf' && !u.inHouse && Math.hypot(u.x - car.x, u.y - car.y) <= R);   // (as the aura: not in a house)
      const set = car.setup >= 1;
      if (set) { S.deployedS++; S.infInRange.push(near.length); if (near.length >= 3) S.deployedUseful++; if (!near.length) S.deployedEmpty++; if (S.deployedFirst === null) S.deployedFirst = Math.round(G.t); }
      else S.packedS++;
      if (!grp.length) { S.noGroupS++; S.lastMove = null; return; }
      const cx = grp.reduce((s, u) => s + u.x, 0) / grp.length, cy = grp.reduce((s, u) => s + u.y, 0) / grp.length;
      S.followDist.push(Math.hypot(car.x - cx, car.y - cy) / CELL);
      const moving = grp.filter((u) => u.dest || u.needPath).length >= grp.length / 2;
      if (moving && S.lastMove === null && (car.setup > 0 || car.depWant)) { S.lastMove = G.t; S.moveEpisodes++; }
      if (S.lastMove !== null && car.setup <= 0 && !car.depWant) { S.packLag.push(+(G.t - S.lastMove).toFixed(1)); S.lastMove = null; }
      else if (S.lastMove !== null && G.t - S.lastMove > 8) { S.stayedWhileMoving++; S.lastMove = null; }
      S.healed = Math.max(S.healed, 0);
    };
    var heal0 = new Map(); 0`);
  const t0 = Date.now();
  let err = null, prev = run(`0`);
  try {
    for (let i = 0; i < +mins * 60 * 30 && !run('G.over'); i++) {
      ctx.get('update')(1 / 30);
      if (process.env.TRACE && i % 1800 === 0) console.log('  T ' + run(`(() => { const inf = unitsOf(SOV.id).filter((u) => u.cls === 'inf'), car = unitsOf(SOV.id).find((u) => u.type === 'ccar');
        return JSON.stringify({ t: Math.round(G.t), inf: inf.length, out: inf.filter((u) => !inBase(SOV, u)).length, hurt: inf.filter((u) => u.hp < u.maxHp * 0.9).length, staged: inf.filter((u) => u.staged).length,
          hunt: inf.filter((u) => u.order.type === 'hunt').length, car: car ? { set: +car.setup.toFixed(1), home: inBase(SOV, car), grp: (car.aiGrp || []).length, sw: car.aiSwitch || 0, healed: Math.round(car.healed || 0) } : null,
          lost: SOV.stats.lost, killed: SOV.stats.killed }); })()`));
      if (i % 30 === 0) run(`sample(); for (const e of G.entities) if (e.type === 'ccar' && e.team === SOV.id) heal0.set(e.id, e.healed || 0); 0`);
    }
  } catch (e) { err = e.stack.split('\n').slice(0, 3).join(' | '); }
  const r = JSON.parse(run(`(() => {
    let healed = 0; for (const v of heal0.values()) healed += v;
    const avg = (a) => a.length ? +(a.reduce((s, x) => s + x, 0) / a.length).toFixed(1) : null;
    const lost = S.built - unitsOf(SOV.id).filter((u) => u.type === 'ccar').length;
    return JSON.stringify({ map: '${map}', pair: '${a} v ${b}', seed: ${seed}, t: Math.round(G.t / 6) / 10, winner: G.over ? G.teams.filter((t) => t.ally === G.over.winner).map((t) => t.faction).join() : 'none',
      maxInf: S.inf, carriers: S.built, carriersLost: lost, firstCarrier: S.firstCar, firstSetUp: S.deployedFirst, aliveS: S.alive, deployedS: S.deployedS,
      deployedWith3: S.deployedUseful, deployedEmpty: S.deployedEmpty, avgInfInRange: avg(S.infInRange), avgFollowCells: avg(S.followDist), noGroupS: S.noGroupS,
      groupMoves: S.moveEpisodes, packLagAvg: avg(S.packLag), packLagMax: S.packLag.length ? Math.max(...S.packLag) : null, stayedWhileMoving: S.stayedWhileMoving,
      healedHp: Math.round(healed), relayStart: S.relayStart, relayDone: S.relayDone, tech: buildingsOf(SOV.id).some((b) => b.type === 'tech'), research: Object.keys(SOV.upgrades || {}).filter((k) => UPGRADES[k]).join(' ') });
  })()`));
  return Object.assign(r, { cpu: Math.round((Date.now() - t0) / 1000), err });
}
console.log(`Soviet computer Command Carrier in computer battles (Normal, up to ${mins} min)`);
for (const map of mapsArg.split(',')) for (let s = 0; s < +seedsArg; s++) for (const [a, b] of pairs) {
  const r = match(a, b, map, 1400 + s * 7919);
  all.push(r);
  console.log('M ' + JSON.stringify(r));
  ok(!r.err, `${map} ${a} v ${b}: no errors`);
}
const got = all.filter((r) => r.carriers > 0);
const sum = (k) => got.reduce((s, r) => s + (r[k] || 0), 0);
console.log('M summary ' + JSON.stringify({ matches: all.length, withCarrier: got.length, deployedS: sum('deployedS'), deployedWith3: sum('deployedWith3'), deployedEmpty: sum('deployedEmpty'),
  groupMoves: sum('groupMoves'), stayedWhileMoving: sum('stayedWhileMoving'), healedHp: sum('healedHp'), relayResearched: all.filter((r) => r.relayDone !== null).length,
  relayBeforeCarrier: all.filter((r) => r.relayStart !== null && (r.firstCarrier === null || r.relayStart < r.firstCarrier)).length }));
ok(all.filter((r) => r.relayStart !== null && (r.firstCarrier === null || r.relayStart < r.firstCarrier)).length === 0, 'Command Relay never started before the side had a carrier');
console.log(fails ? `${fails} FAILED` : 'PASS');
process.exit(fails ? 1 : 0);
