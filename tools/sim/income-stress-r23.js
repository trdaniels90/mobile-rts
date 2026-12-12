// Round 23 (PRIVATE): six-source income on Copper Bluffs. Headless, SIMULATED (computer v computer, Hard, from a private save).
//   node tools/sim/income-stress-r23.js <repo> <save.json> [minutes=15] [seeds=1,2] [part=0/1] [outDir]
// The save: the Round 18-21 Copper Bluffs bridge save (Soviets on the north-west bank, Rebels across the river, the map's ore run
// out; ore stays gone, secondary income at the game's rates). Matched variants from that one save:
//   control: nothing added; (SIDE=0 or SIDE=1 in the environment runs one side's variants only)
//   for each side (0 Soviets, 1 Rebels), N = 1, 3 or 6 of its income source (Soviets: N Signals Bureaus with 4 Operators each,
//   standing beside them; Rebels: N Trade Depots), placed finished at the load, either
//     defended: deep in its own base, behind the defences (the cells farthest from the bridge), or
//     exposed:  on its own bank in front of the defences, beside the bridge approach.
// Soviets: Power Plants for the added Bureaus too (the save's Soviets are at 1200/1200), in the up-front cost; only the added
// Operators' share of the signals income is counted (the save's own Bureau and four Operators keep earning).
// The sources are placed (not bought) so the variants stay matched; their price is the "up-front cost", and the other side is
// given the same sum in cash at the load so neither starts richer. Recorded over [minutes] from the load: income from the added
// sources, the time it took to pay back the up-front cost, army spending, defences built (replacements included) and lost,
// sources lost and Operators killed (income interrupted by raids), crossings, key structures lost and the result (breakthrough).
const vm = require('vm'), fs = require('fs');
const [root, saveFile, minArg = '15', seedArg = '1,2', part = '0/1', outDir = ''] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
const [pi, pn] = part.split('/').map(Number);
const MIN = +minArg;
const rec = JSON.parse(fs.readFileSync(saveFile, 'utf8'));
const seedRand = (s) => `(() => { let t = ${s >>> 0}; Math.random = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })();`;
const jobs = [];
for (const seed of seedArg.split(',').map(Number)) {
  jobs.push({ seed, side: -1, n: 0, site: 'control' });
  for (const side of [0, 1]) for (const n of [1, 3, 6]) for (const site of ['defended', 'exposed']) jobs.push({ seed, side, n, site });
}
const ONLY = process.env.SIDE === undefined ? null : +process.env.SIDE;
const rows = [];
jobs.filter((j) => ONLY === null || j.side === ONLY).forEach((j, ji) => {
  if (ji % pn !== pi) return;
  const ctx = headless.load(), run = (x) => vm.runInContext(x, ctx);
  ctx.__state = rec.state;
  const t0 = Date.now();
  const setup = JSON.parse(run(`
    clockFix = 0; SaveGame.adopt(__state, mapSize(${JSON.stringify(rec.meta.map)})); G.teams.forEach((t) => { t.isAI = true; t.auto = true; t.diffKey = 'hard'; });
    ${seedRand(9000 + j.seed * 101)}
    growOre = function () {}; spreadOre = function () {};
    var SRC = { rebels: 'tradedepot', soviets: 'sigbureau', allies: 'supplypad' };
    var PAY = []; { const ip = incPay; incPay = function (team, src, amt, at) {
      let share = 1;
      if (src === 'signals' && typeof OPS !== 'undefined' && OPS.length) { const on = sigOps(team).filter((u) => u.sig && u.sig.st === 'on'), mine = on.filter((u) => OPS.includes(u.id)).length; share = on.length ? mine / on.length : 0; }
      PAY.push({ t: G.t, team: team.id, amt, share, b: at ? at.id : null }); return ip.apply(this, arguments); }; }
    var b = G.bridges[0], bm = { x: (b.a.x + b.b.x) / 2, y: (b.a.y + b.b.y) / 2 };
    var ADDED = [], OPS = [], COST = 0, DIST = [], POWER = 0, SIGADD = 0;
    var side = ${j.side}, n = ${j.n}, site = '${j.site}';
    if (side >= 0) {
      const T = G.teams[side], type = SRC[T.faction], d = BUILD_DEFS[type];
      const mine = buildingsOf(side), own = mine.find((x) => x.type === 'cy') || mine[0];
      const ownSide = Math.sign(own.x - bm.x) || 1;   // which bank: west or east of the bridge
      const cands = [];
      for (let cy = 2; cy < MAP - 2 - d.h; cy++) for (let cx = 2; cx < MAP - 2 - d.w; cx++) {
        const x = (cx + d.w / 2) * CELL, y = (cy + d.h / 2) * CELL;
        if (Math.sign(x - bm.x) !== ownSide || Math.abs(x - bm.x) < 4 * CELL) continue;
        if (!canPlace(T, type, cx, cy, 1)) continue;
        const dBase = Math.min(...mine.map((m) => Math.hypot(m.x - x, m.y - y))), dBr = Math.hypot(x - bm.x, y - bm.y);
        if (dBase > 9 * CELL) continue;   // still beside the base (placement range)
        cands.push({ cx, cy, x, y, dBr, dBase });
      }
      cands.sort((p, q) => site === 'defended' ? q.dBr - p.dBr : p.dBr - q.dBr);
      for (const c of cands) {
        if (ADDED.length >= n) break;
        if (!canPlace(T, type, c.cx, c.cy, 1)) continue;
        const s = addBuilding(type, T, c.cx, c.cy); s.buildT = 1; ADDED.push(s.id); DIST.push(Math.round(c.dBr / CELL)); COST += d.cost;
        if (type === 'sigbureau') for (let k = 0; k < 4; k++) { const u = addUnit('sigop', T, s.x - 20 + k * 13, s.y + 34); OPS.push(u.id); COST += UNIT_DEFS.sigop.cost; }
      }
      // Power for what was added (a player builds it first): Power Plants deep in the base, in the up-front cost.
      updatePower();
      for (let k = 0; k < 12 && T.power.use > T.power.prod; k++) { const pd = BUILD_DEFS.power; const c2 = cands.slice().sort((p, q) => q.dBr - p.dBr).find((c) => canPlace(T, 'power', c.cx, c.cy, 1)); if (!c2) break; const pp = addBuilding('power', T, c2.cx, c2.cy); pp.buildT = 1; COST += pd.cost; POWER++; updatePower(); }
      G.teams[1 - side].credits += COST;   // matched: the other side gets the same sum in cash
    }
    var hStart = G.teams.map((t) => ({ x: (t.start.cx + 0.5) * CELL, y: (t.start.cy + 0.5) * CELL }));
    var hT0 = G.t, hIds0 = new Set(G.entities.map((e) => e.id)), hKEY = new Set(['cy', 'factory', 'barracks', 'refinery']);
    var hW = G.teams.map((t) => ({ cr0: Math.round(t.credits), defSpend: 0, defLost: 0, unitSpend: 0, otherBld: 0, farBank: 0, lostU: 0, lostKey: [], seenNew: new Set(), st: new Set(), alive: new Map() }));
    for (const e of G.entities) if (e.alive && hW[e.team]) hW[e.team].alive.set(e.id, e);
    var SRC_LOST = [], OPS_LOST = [], PAYBACK = null, INCSRC = 0;
    var hWatch = () => {
      for (const e of G.entities) {
        if (!e.alive || !hW[e.team]) continue;
        const r = hW[e.team];
        if (!r.alive.has(e.id)) r.alive.set(e.id, e);
        if (!hIds0.has(e.id) && !r.seenNew.has(e.id) && (e.kind === 'unit' || e.buildT >= 1)) {
          r.seenNew.add(e.id); const c = e.def.cost || 0;
          if (e.kind === 'bld') { if (e.def.defense || e.def.antiAir) r.defSpend += c; else r.otherBld += c; } else if (!e.gen && !e.flight && !e.def.harvester) r.unitSpend += c;
        }
        if (e.kind === 'unit' && !isAirborne(e) && e.def.cost && !e.def.harvester && !r.st.has(e.id)) {
          const own = Math.sign(hStart[e.team].x - bm.x);
          if (Math.sign(e.x - bm.x) === -own && Math.abs(e.x - bm.x) > 6 * CELL) { r.st.add(e.id); r.farBank++; }
        }
      }
      for (const r of hW) for (const [id, e] of r.alive) if (!e.alive) {
        r.alive.delete(id);
        if (e.kind === 'unit') { if (!e.gen && !e.flight) r.lostU += e.def.cost || 0; if (OPS.includes(id)) OPS_LOST.push(Math.round(G.t - hT0)); }
        else { if (e.def.defense || e.def.antiAir) r.defLost += e.def.cost || 0; if (hKEY.has(e.type)) r.lostKey.push([e.type, Math.round(G.t - hT0)]); if (ADDED.includes(id)) SRC_LOST.push(Math.round(G.t - hT0)); }
      }
      if (side >= 0) {
        const ids = new Set(ADDED);
        INCSRC = Math.round(PAY.filter((p) => p.team === side && p.t > hT0 && (p.b === null ? G.teams[side].faction === 'soviets' : ids.has(p.b))).reduce((s, p) => s + p.amt * (p.b === null ? p.share : 1), 0));
        if (PAYBACK === null && COST > 0 && INCSRC >= COST) PAYBACK = Math.round(G.t - hT0);
      }
    };
    JSON.stringify({ added: ADDED.length, power: POWER, cellsFromBridge: DIST, cost: COST, cr: G.teams.map((t) => Math.round(t.credits)) });`));
  for (let i = 0; i < 30 * 60 * MIN && !run('!!G.over'); i++) { ctx.get('update')(1 / 30); if (i % 15 === 0) run('hWatch()'); }
  run('hWatch()');
  const R = JSON.parse(run(`JSON.stringify({ t: Math.round(G.t - hT0), over: G.over ? G.teams.filter((t) => t.ally === G.over.winner).map((t) => t.id) : null,
    inc: INCSRC, payback: PAYBACK, srcLost: SRC_LOST, opsLost: OPS_LOST, srcLeft: ADDED.filter((id) => { const b = G.byId.get(id); return b && b.alive && b.team === ${j.side}; }).length,
    sides: G.teams.map((t) => { const r = hW[t.id]; return { f: t.faction, unitSpend: r.unitSpend, defSpend: r.defSpend, defLost: r.defLost, otherBld: r.otherBld, farBank: r.farBank, lostU: r.lostU, lostKey: r.lostKey, credits: Math.round(t.credits) }; }) })`));
  const row = { ...j, ...setup, ...R, secs: Math.round((Date.now() - t0) / 1000) };
  // breakthrough: a side destroyed an enemy key structure, or won
  row.sides.forEach((s, i) => { s.broke = row.sides[1 - i].lostKey.length > 0 || !!(row.over && row.over.includes(i)); });
  rows.push(row);
  console.log(JSON.stringify(row));
  if (outDir) fs.writeFileSync(`${outDir}/stress-${j.seed}-${j.side}-${j.n}-${j.site}.json`, JSON.stringify(row));
});
