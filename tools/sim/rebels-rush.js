// Rebels: the earliest practical two-mortar push against the computer, from both starting positions (headless).
// node tools/sim/rebels-rush.js <repo> [seeds] [map]
// The Rebel side is played by a script standing in for a person (not the computer player): the fastest build to two
// Mortar Trucks (Ore Yard, Vehicle Works, Operations Compound at its own $900 / 21.6 s, a Barracks; Skirmishers while the
// Compound builds, then two Mortar Trucks), with Militia as escorts. Once both Mortar Trucks are out, the group goes for the
// enemy's nearest defended structure: the mortars stop to fire from range, the escorts keep beside them. Against the Normal
// computer (Allies, then Soviets), from start 1 and start 2 (the sides swapped), seeds times; up to 14 minutes each. Two
// variants: 'lean' sets out the moment the second mortar is out (2 Skirmishers, 4 Militia); 'escorted' first adds 2 Scrapjaw
// tanks, 2 more Skirmishers, 6 more Militia and 2 Rocket Crews.
// Per game: the build order with times, the first useful volley (the first mortar shell to hurt an enemy), the mortarPush
// events (world.js noteMortar: two escorted mortars firing within 8 s on a defended position; 'structure' straight at a defended
// structure, 'unit' at a unit in a defence's reach, each logged once), and for the structure one what the
// defender had in reach of the target (armed units within 12 cells, defences within their reach) as well as in all.
// Ends with a table; no PASS or FAIL (a measurement).
const vm = require('vm');
const [root, seedsArg = '2', map = 'bridge'] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');

function game(foe, start, seed, variant) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  const me = start - 1, sides = [null, null];
  sides[me] = { faction: 'rebels', ally: me, ai: false };
  sides[1 - me] = { faction: foe, ally: 1 - me, ai: true, diff: 'normal' };
  run(`newWorld('rebels', 'normal', ${seed}, ${me}, false, '${map}', ${JSON.stringify(sides)});
    var ME = G.teams[${me}], EN = G.teams[${1 - me}]; ME.isAI = false; ME.auto = false; EN.auto = true;
    var HQ = buildingsOf(ME.id).find((b) => b.type === 'cy'), ECY = buildingsOf(EN.id).find((b) => b.type === 'cy');
    var toward = [Math.sign(ECY.cx - HQ.cx) || 1, Math.sign(ECY.cy - HQ.cy) || 1];
    var LOG = { order: [], volley: null, push: null, done: false };
    var note = (what) => LOG.order.push([Math.round(G.t), what]);
    var place = (type) => { const off = { refinery: [-5, -1], factory: [toward[0] * 5, toward[1] * 2], ops: [-toward[0] * 3, toward[1] * 5], barracks: [toward[0] * 2, -toward[1] * 5] }[type] || [0, 6];
      for (let r = 0; r < 16; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const x = HQ.cx + off[0] + i, y = HQ.cy + off[1] + j; if (canPlace(ME, type, x, y, 1) && placeStructure(ME, type, x, y)) { note('placed ' + type); return true; } }
      return false; };
    var heavy = '${variant}' === 'escorted';
    var BUILD = ['refinery', 'factory', 'ops', 'barracks'], VEH = heavy ? ['skirm', 'skirm', 'mortar', 'mortar', 'scrapjaw', 'scrapjaw', 'skirm', 'skirm'] : ['skirm', 'skirm', 'mortar', 'mortar'];
    var INF = heavy ? ['militia', 'militia', 'militia', 'militia', 'rcrew', 'militia', 'militia', 'rcrew', 'militia', 'militia'] : ['militia', 'militia', 'militia', 'militia'];
    var army = () => { const units = unitsOf(EN.id).filter((u) => u.def.weapon && !u.def.harvester).length, defs = buildingsOf(EN.id).filter((b) => b.def.defense && b.buildT >= 1).length; return units + ' armed units, ' + defs + ' defences'; };
    var mortars = [], escorts = [];
    var dm = damage; damage = function (t, amount, wh, attacker) { const h = t.hp; const r = dm.apply(this, arguments);
      if (LOG.volley === null && attacker && attacker.type === 'mortar' && attacker.team === ME.id && t.team === EN.id && h > t.hp) LOG.volley = { t: Math.round(G.t), at: t.type, foe: army() };
      return r; };
    var known = (b) => b.alive && G.fog[ME.id][cellOfPos(b.x, b.y)];
    var reachOf = (t) => {   // what the defender has near the target: armed units within 12 cells, defences that reach it
      const units = {}, defs = {};
      for (const u of unitsOf(EN.id)) if (u.def.weapon && !u.def.harvester && Math.hypot(u.x - t.x, u.y - t.y) <= 12 * CELL) units[u.type] = (units[u.type] || 0) + 1;
      for (const b of buildingsOf(EN.id)) if (b.def.defense && b.def.weapon && b.buildT >= 1 && Math.hypot(b.x - t.x, b.y - t.y) <= b.def.weapon.range + CELL) defs[b.type] = (defs[b.type] || 0) + 1;
      return { units, defs };
    };
    var tick = () => {
      // structures, in order, as soon as each can start; placed when ready
      const sq = ME.queues.structure;
      if (sq && sq.ready) place(sq.type);
      else if (!sq && BUILD.length && available(ME, BUILD[0])) { startProduction(ME, BUILD[0]); note('start ' + BUILD.shift()); }
      const vq = ME.queues.vehicle;
      if (VEH.length && vq.length === 0 && available(ME, VEH[0])) { startProduction(ME, VEH[0]); note('start ' + VEH.shift()); }
      const iq = ME.queues.infantry;
      if (INF.length && iq.length === 0 && available(ME, INF[0])) { startProduction(ME, INF[0]); INF.shift(); }
      for (const u of unitsOf(ME.id)) if (!u.seen) { u.seen = true; if (G.t > 1) note('out ' + u.type); if (u.type === 'mortar') mortars.push(u); else if (u.def.weapon && !u.def.harvester && !u.def.radar) escorts.push(u); }
      const ms = mortars.filter((u) => u.alive);
      for (const m of mortars) if (!m.alive && !m.deadNoted) { m.deadNoted = true; note('mortar lost'); }
      if ((ms.length < 2 || VEH.length || INF.length || vq.length || iq.length) && !LOG.go) return;
      if (!LOG.go) { LOG.go = Math.round(G.t); LOG.goArmy = army(); LOG.goMine = escorts.filter((u) => u.alive).length; note('push sets out'); }
      // the nearest enemy defence (or, none known, building) to the lead mortar: known ones first, else the enemy's base
      const lead = ms[0] || escorts.find((u) => u.alive); if (!lead) return;
      const cand = buildingsOf(EN.id).filter((b) => b.alive && b.buildT >= 1);
      const kn = cand.filter(known), pool = kn.length ? kn : [ECY];
      const goal = pool.filter((b) => b.def.defense).sort((a, b) => Math.hypot(a.x - lead.x, a.y - lead.y) - Math.hypot(b.x - lead.x, b.y - lead.y))[0]
        || pool.sort((a, b) => Math.hypot(a.x - lead.x, a.y - lead.y) - Math.hypot(b.x - lead.x, b.y - lead.y))[0];
      if (!goal) return;
      LOG.goal = goal.type;
      for (const m of ms) { const d = Math.hypot(goal.x - m.x, goal.y - m.y); if (known(goal) && d <= m.def.weapon.range - 6) { if (m.order.type !== 'attack' || m.target !== goal) commandAttack([m], goal); } else commandAttackMove([m], goal.x, goal.y); }
      const at = ms.length ? ms : [lead];
      escorts.filter((u) => u.alive).forEach((u, i) => { const m = at[i % at.length]; const ex = m.x + (goal.x - m.x) * 0.15, ey = m.y + (goal.y - m.y) * 0.15; if (Math.hypot(u.x - ex, u.y - ey) > 3 * CELL) commandAttackMove([u], ex, ey); });
    };
    0`);
  for (let i = 0; i < 14 * 60 * 15; i++) {
    for (let k = 0; k < 2; k++) ctx.get('update')(1 / 30);
    // Each kind of mortarPush (world.js noteMortar: 'unit', at a unit in a defence's reach; 'structure', straight at a defended
    // structure) as it is logged, with what the defender had in reach of the target then.
    const stop = run(`tick(); LOG.pushes = LOG.pushes || {}; for (const e of G.log.events) if (e.kind === 'mortarPush' && e.team === ME.id && !LOG.pushes[e.on]) { const t = buildingsOf(EN.id).concat(unitsOf(EN.id)).filter((x) => x.type === e.at).sort((a, b) => Math.min(...mortars.map((m) => Math.hypot(m.x - a.x, m.y - a.y))) - Math.min(...mortars.map((m) => Math.hypot(m.x - b.x, m.y - b.y))))[0]; LOG.pushes[e.on] = { t: e.t, at: e.at, inReach: t ? reachOf(t) : null, all: { units: e.units, defences: e.defences } }; }
      LOG.push = LOG.pushes.structure || LOG.pushes.unit || null; (LOG.pushes.structure && G.t > LOG.pushes.structure.t + 20) || (mortars.length >= 2 && !mortars.some((m) => m.alive) && G.t > (LOG.go || 0) + 30) || G.over`);
    if (stop) break;
  }
  return run(`({ variant: '${variant}', foe: EN.faction, start: ${start}, seed: ${seed}, order: LOG.order, setOut: LOG.go || null, setOutFoe: LOG.goArmy || null, escortsAtSetOut: LOG.goMine || 0, volley: LOG.volley, push: LOG.push, pushes: LOG.pushes || {}, goal: LOG.goal, mortarsAlive: mortars.filter((u) => u.alive).length, escortsAlive: escorts.filter((u) => u.alive).length, end: Math.round(G.t), over: G.over })`);
}

const rows = [];
for (const variant of ['lean', 'escorted']) for (const foe of ['allies', 'soviets']) for (const start of [1, 2]) for (let s = 0; s < +seedsArg; s++) {
  const r = game(foe, start, 3100 + s * 211, variant);
  rows.push(r);
  console.log(JSON.stringify(r));
}
const mmss = (t) => (t == null ? '-' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
console.log('\nvariant  foe      start seed  Compound up  2nd mortar out  set out (escorts; defender)               first useful volley        mortars lost   push on a unit by a defence    push on a structure: defender in reach then');
for (const r of rows) {
  const at = (w) => (r.order.find((o) => o[1] === w) || [null])[0];
  const outs = r.order.filter((o) => o[1] === 'out mortar');
  const reachTxt = (p) => (p && p.inReach ? Object.entries(p.inReach.units).map(([k, v]) => `${v} ${k}`).concat(Object.entries(p.inReach.defs).map(([k, v]) => `${v} ${k}`)).join(', ') || 'nothing' : '-');
  const pu = r.pushes.unit, ps = r.pushes.structure;
  const lost = r.order.filter((o) => o[1] === 'mortar lost').map((o) => mmss(o[0])).join(' ') || 'none';
  console.log(`${r.variant.padEnd(8)} ${r.foe.padEnd(8)} ${String(r.start).padEnd(5)} ${String(r.seed).padEnd(5)} ${mmss(at('placed ops')).padEnd(12)} ${mmss(outs[1] && outs[1][0]).padEnd(15)} ${(mmss(r.setOut) + ' (' + r.escortsAtSetOut + '; ' + (r.setOutFoe || '-') + ')').padEnd(41)} ${(r.volley ? mmss(r.volley.t) + ' on ' + r.volley.at : '-').padEnd(26)} ${lost.padEnd(14)} ${(pu ? mmss(pu.t) + ' on ' + pu.at : 'none').padEnd(30)} ${ps ? mmss(ps.t) + ' on ' + ps.at + ': ' + reachTxt(ps) : 'none'}`);
}
