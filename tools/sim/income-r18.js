// Round 18: what secondary income really costs, and what counterplay takes from it. Headless.
//   node tools/sim/income-r18.js <repo> staged [factions=allies,soviets,rebels] [starts=0,1]
//   node tools/sim/income-r18.js <repo> ai [maps=bluffs,village] [pairs=allies-soviets,soviets-rebels,rebels-allies] [minutes=30] [part i/n]
//
// staged (SCRIPTED): Copper Bluffs, the side tested on start 0 (north-west) or 1 (south-east), no computer on either side. Its
// prerequisites stand (placed at once, with power); the timer starts when it queues its income structure through the ordinary
// build queue (and, for the Soviets, four Operators through the Barracks, walked to a spot and left standing). Credits are topped
// up so money never holds production back; every cost is counted from the tables. Twelve minutes from the queue, by cases:
//   Allies:  base; a Mobile SAM on the plane's approach line behind the pad from 3:00 to 7:00 (cleared then); the same SAM on the
//            enemy side of the pad (front) for the same window.
//   Soviets: base; at 3:00 the four Operators are moved 5 cells (packed up) once; moved every 60 s from 3:00 to 7:00; two killed at
//            3:00 and two more queued at once.
//   Rebels:  base; the Trade Depot destroyed at 3:00, another queued at once and placed when ready.
// For each: income by minute, the payouts missed against the base case, and the recovery time (from the attack, or from the AA
// cleared, to the source back at full rate).
//
// ai (SIMULATED): computer v computer (Hard), the battles of income-ai.js (same seeds), with the timings the report needs: tech
// access (all the structure's prerequisites standing), construction start, finished, first payout, payback (income against the
// direct spend so far), income by 15, 20 and 30 minutes, and interruptions (low power, planes shot down, operators down or packed
// up, the source destroyed). Counterplay counted as it happens in these battles, not staged.
const vm = require('vm');
const [root, mode = 'staged', ...rest] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
const mm = (t) => (t === null || t === undefined ? '-' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
const SRC = { allies: 'supplypad', soviets: 'sigbureau', rebels: 'tradedepot' };
const PRE = { allies: ['tech', 'airfield'], soviets: ['tech'], rebels: ['ops', 'depot'] };

if (mode === 'staged') {
  const [facArg = 'allies,soviets,rebels', startArg = '0,1'] = rest;
  const CASES = { allies: (process.env.AACASES || 'base,aa1-behind,aa3-behind,aa3-pad,aa3-front').split(','), soviets: ['base', 'move-once', 'move-4x', 'kill-2'], rebels: ['base', 'depot-lost'] };
  const FOE = { allies: 'soviets', soviets: 'allies', rebels: 'allies' };
  const rows = [];
  for (const fac of facArg.split(',')) for (const ps of startArg.split(',').map(Number)) for (const cs of CASES[fac]) {
    const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
    const r = JSON.parse(run(`(() => {
      RESEARCH_TEST.pstart = ${ps};
      newWorld('${fac}', 'normal', 1800, 0, false, 'bluffs', [{ faction: '${fac}', ally: 0, ai: false }, { faction: '${FOE[fac]}', ally: 1, ai: false }]);
      G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; }
      const T = G.teams[0], F = G.teams[1], cy = buildingsOf(0).find((b) => b.type === 'cy');
      for (const e of G.entities) if (e.kind === 'unit') { e.alive = false; G.byId.delete(e.id); } G.entities = G.entities.filter((e) => e.alive);
      const free = (type, from) => { for (let d = from || 3; d < 30; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
        const cx = cy.cx + dx, cyy = cy.cy + dy; if (canPlace(T, type, cx, cyy, 1)) return [cx, cyy]; } return null; };
      const put = (type) => { const p = free(type, 3); if (!p) return null; const b = addBuilding(type, T, p[0], p[1]); b.buildT = 1; return b; };
      if ('${fac}' !== 'rebels') for (let i = 0; i < 5; i++) put('power');
      for (const k of ['barracks', 'refinery', 'factory', 'dome', 'tech', 'airfield', 'ops', 'depot']) if (BUILD_DEFS[k].factions.includes('${fac}') && !buildingsOf(0).some((b) => b.type === k) && available(T, k)) put(k);
      for (const k of ['barracks', 'refinery', 'factory', 'dome', 'tech', 'airfield', 'ops', 'depot']) if (BUILD_DEFS[k].factions.includes('${fac}') && !buildingsOf(0).some((b) => b.type === k) && available(T, k)) put(k);
      updatePower();
      const pre = ${JSON.stringify(PRE)}['${fac}'].every((k) => buildingsOf(0).some((b) => b.type === k));
      for (const u of unitsOf(0).slice()) { u.alive = false; G.byId.delete(u.id); } G.entities = G.entities.filter((e) => e.alive);
      const step = (s, f) => { for (let i = 0; i < Math.round(s * 30); i++) { if (T.credits < 5000) T.credits = 20000; update(1 / 30); if (f && f() === true) return true; } return false; };
      const inc = () => { const s = T.stats.income; return s ? s.supply + s.signals + s.trade : 0; };
      const src = '${SRC[fac]}', R = { fac: '${fac}', start: ${ps}, cell: [T.start.cx, T.start.cy], case: '${cs}', pre, byMin: [], ev: [] };
      T.credits = 20000; const t0 = G.t;
      const rel = () => Math.round((G.t - t0) * 10) / 10;
      const placeWhenReady = (type) => { const q = T.queues.structure; if (q && q.type === type && q.ready) { const p = free(type, 4); if (p && placeStructure(T, type, p[0], p[1])) { R.ev.push([rel(), 'placed ' + type]); return true; } } return false; };
      startProduction(T, src); R.ev.push([0, 'queued ' + src]);
      let spot = null, opsQueued = 0;
      const opSpot = () => { if (!spot) { const b = buildingsOf(0).find((x) => x.type === 'sigbureau') || cy; spot = { x: b.x + 4 * CELL, y: b.y + 3 * CELL }; } return spot; };
      const sendOps = (list, dx) => list.forEach((u, i) => commandMove([u], opSpot().x + (dx || 0) + (i % 2) * 30, opSpot().y + Math.floor(i / 2) * 30));
      const ops = () => unitsOf(0).filter((u) => u.type === 'sigop' && u.alive);
      const seenOps = new Set();
      let sam = null, srcB = null, lastPay = null, built = null, attackAt = null, clearAt = null, recover = null, fullAt = null;
      const payT = [];
      const watch = () => {
        placeWhenReady(src);
        const b = buildingsOf(0).find((x) => x.type === src && x.buildT >= 1); if (b && built === null) { built = rel(); R.ev.push([built, 'finished']); }
        if (b) srcB = b;
        if ('${fac}' === 'soviets' && b) {
          while (opsQueued < 4) { startProduction(T, 'sigop'); opsQueued++; }
          for (const u of ops()) if (!seenOps.has(u.id)) { seenOps.add(u.id); sendOps([u], (seenOps.size - 1) * 0); u.slot = seenOps.size - 1; commandMove([u], opSpot().x + (u.slot % 2) * 30, opSpot().y + (Math.floor(u.slot / 2) % 2) * 30); }
          const on = ops().filter((u) => u.sig && u.sig.st === 'on').length;
          if (on === 4 && fullAt === null) { fullAt = rel(); R.ev.push([fullAt, 'four operators on the air']); }
          if (attackAt !== null && recover === null && on === 4 && rel() > attackAt + 0.5) recover = rel() - attackAt;
        }
        const now = inc(); if (lastPay === null || now > lastPay) { if (lastPay !== null && now > lastPay) payT.push(rel()); lastPay = now; }
      };
      let m = 0, moves = 0;
      for (let s = 0; s < 12 * 60; s++) {
        step(1); watch();
        const t = s + 1;
        // the cases
        if ('${cs}'.startsWith('aa') && t === 180 && srcB) {
          const e = incEnemyAt(T); let vx = srcB.x - e.x, vy = srcB.y - e.y; const l = Math.hypot(vx, vy); vx /= l; vy /= l;
          const where = '${cs}'.split('-')[1], n = +'${cs}'[2], k = where === 'behind' ? 8 : where === 'pad' ? 3 : -8;
          sam = []; for (let j = 0; j < n; j++) { const s = addUnit('msam', F, srcB.x + vx * k * CELL - vy * (j - (n - 1) / 2) * 1.5 * CELL, srcB.y + vy * k * CELL + vx * (j - (n - 1) / 2) * 1.5 * CELL); s.order = { type: 'guard', x: s.x, y: s.y }; sam.push(s); }
          attackAt = t; R.ev.push([t, n + ' Mobile SAM placed ' + where + ' (' + k + ' cells)']);
        }
        if (sam) for (const u of unitsOf(0)) if (u.flight && u.flight.key === 'supply' && u.alive) { R.planeHit = R.planeHit || {}; R.planeHit[u.id] = Math.min(R.planeHit[u.id] || 1, u.hp / u.maxHp); }
        if (sam && t === 420) { for (const s of sam) if (s.alive) { s.alive = false; kill(s); } clearAt = t; R.ev.push([t, 'SAMs cleared']); sam = null; }
        if ('${cs}' === 'move-once' && t === 180) { attackAt = t; sendOps(ops(), 5 * CELL); moves++; }
        if ('${cs}' === 'move-4x' && t >= 180 && t <= 360 && (t - 180) % 60 === 0) { attackAt = t; recover = null; sendOps(ops(), (moves % 2 ? 0 : 5 * CELL)); moves++; }
        if ('${cs}' === 'kill-2' && t === 180) { attackAt = t; const l = ops(); for (const u of l.slice(0, 2)) { u.hp = 1; damage(u, 50, 'SA', null, null); } opsQueued -= 2; R.ev.push([t, 'two operators killed']); }
        if ('${cs}' === 'depot-lost' && t === 180 && srcB) { attackAt = t; srcB.hp = 1; damage(srcB, 5000, 'HE', null, null); if (srcB.alive) kill(srcB); R.ev.push([t, 'Trade Depot destroyed']); srcB = null; startProduction(T, src); }
        if (t % 60 === 0) R.byMin.push(inc());
      }
      const s = T.stats.income || {};
      R.built = built; R.first = payT.length ? payT[0] : null; R.fullAt = fullAt; R.total = inc(); R.payT = payT; R.moves = moves;
      R.planes = { n: s.supplyN || 0, lost: s.supplyLost || 0 };
      R.opsBought = seenOps.size; R.attackAt = attackAt; R.clearAt = clearAt;
      // recovery: from the attack (or the AA cleared) to the next payout (Supply, Trade) or to four on the air again (Signals)
      const from = clearAt !== null ? clearAt : attackAt;
      if ('${fac}' !== 'soviets' && from !== null) { const n = payT.find((x) => x > from); R.recover = n !== undefined ? Math.round(n - from) : null; }
      else R.recover = recover !== null ? Math.round(recover) : null;
      R.err = null; R.planeHit = R.planeHit ? Object.values(R.planeHit).map((v) => Math.round(v * 100)) : null;
      return JSON.stringify(R);
    })()`));
    rows.push(r);
    console.log(`${r.fac} start ${r.start} (${r.cell}) ${r.case}: prereqs ${r.pre}, finished ${r.built}s, first payout ${r.first}s${r.fullAt !== null ? `, 4 on the air ${r.fullAt}s` : ''}, total $${r.total}; by minute ${r.byMin.join(' ')}; planes ${r.planes.n} paid ${r.planes.lost} lost; recovery ${r.recover}s;${r.planeHit ? ' plane hp% left ' + r.planeHit.join(',') + ';' : ''} ${r.ev.map((e) => e[0] + 's ' + e[1]).join('; ')}`);
  }
  // missed against the base case of the same faction and start
  for (const r of rows) {
    const b = rows.find((x) => x.fac === r.fac && x.start === r.start && x.case === 'base');
    r.missed = b.total - r.total;
  }
  console.log('STAGEDROWS ' + JSON.stringify(rows.map((r) => ({ fac: r.fac, start: r.start, case: r.case, built: r.built, first: r.first, fullAt: r.fullAt, total: r.total, missed: r.missed, recover: r.recover, planes: r.planes, byMin: r.byMin, opsBought: r.opsBought }))));
}

if (mode === 'ai') {
  const [mapsArg = 'bluffs,village', pairsArg = 'allies-soviets,soviets-rebels,rebels-allies', minArg = '30', part = '0/1'] = rest;
  const [pi, pn] = part.split('/').map(Number);
  const games = [];
  for (let sd = 0; sd < +(process.env.SEEDS || 1); sd++) for (const map of mapsArg.split(',')) for (const pr of pairsArg.split(',')) for (const swap of [false, true]) { const [a, b] = pr.split('-'); games.push({ map, a: swap ? b : a, b: swap ? a : b, swap, sd }); }
  games.forEach((g, gi0) => {
    if (gi0 % pn !== pi) return;
    // (seed 0: the battles of income-ai.js, same numbers; more seeds with SEEDS=n. TRADEUP=1: the round 19 Trade Depot start-up)
    const gi = g.sd ? 1000 * g.sd + gi0 : gi0;
    const ctx = headless.load(), run = (x) => vm.runInContext(x, ctx);
    const rs = (1700 * 7919 + gi * 104729) >>> 0;
    run(`clockFix = 0; (() => { let t = ${rs}; Math.random = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })();
      RESEARCH_TEST.tradeUp = ${process.env.TRADEUP === '1'};
      newWorld('${g.a}', 'hard', 1700 + ${g.sd * 13}, 0, false, '${g.map}', [{ faction: '${g.a}', ally: 0, ai: true, diff: 'hard' }, { faction: '${g.b}', ally: 1, ai: true, diff: 'hard' }]);
      G.teams.forEach((t) => { t.isAI = true; t.auto = true; });
      var SRC = ${JSON.stringify(SRC)}, PRE = ${JSON.stringify(PRE)};
      var W = G.teams.map((t) => ({ techAt: null, queued: null, built: null, first: null, payback: null, invest: 0, incAt: {}, seenB: new Set(), seenOps: new Set(), opsDied: 0,
        packs: 0, lowSec: 0, downSec: 0, opOffSec: 0, lost: 0, lastOn: new Map() }));
      var ore0 = 0; for (let c = 0; c < G.ore.length; c++) ore0 += G.ore[c]; var oreOut = null;
      var incOf = (t) => { const s = t.stats.income; return s ? s.supply + s.signals + s.trade : 0; };
      var incWatch = () => {
        if (oreOut === null) { let o = 0; for (let c = 0; c < G.ore.length; c++) o += G.ore[c]; if (o < 0.1 * ore0) oreOut = G.t; }
        for (const t of G.teams) {
          const r = W[t.id], f = t.faction, src = SRC[f];
          if (r.techAt === null && PRE[f].every((k) => buildingsOf(t.id).some((b) => b.type === k && b.buildT >= 1))) r.techAt = G.t;
          const q = t.queues.structure; if (q && q.type === src && r.queued === null) r.queued = G.t;
          const bs = buildingsOf(t.id).filter((b) => b.type === src && b.buildT >= 1);
          for (const b of bs) if (!r.seenB.has(b.id)) { r.seenB.add(b.id); r.invest += BUILD_DEFS[src].cost; if (r.built === null) r.built = G.t; }
          for (const id of r.seenB) { const b = G.byId.get(id); if ((!b || !b.alive || b.team !== t.id) && !r['gone' + id]) { r['gone' + id] = 1; r.lost++; } }
          const ops = unitsOf(t.id).filter((u) => u.type === 'sigop');
          for (const u of ops) if (!r.seenOps.has(u.id)) { r.seenOps.add(u.id); r.invest += UNIT_DEFS.sigop.cost; }
          for (const id of r.seenOps) { const u = G.byId.get(id); if ((!u || !u.alive) && !r['dead' + id]) { r['dead' + id] = 1; r.opsDied++; } }
          for (const u of ops) { const on = u.sig && u.sig.st === 'on'; if (r.lastOn.get(u.id) && !on && u.alive) r.packs++; r.lastOn.set(u.id, on); }
          if (r.built !== null) {
            if (!bs.length) r.downSec++;
            else if (f !== 'rebels' && t.low) r.lowSec++;
            if (f === 'soviets' && bs.length) r.opOffSec += (4 - ops.filter((u) => u.sig && u.sig.st === 'on').length) / 4;
          }
          const inc = incOf(t);
          if (inc > 0 && r.first === null) r.first = G.t;
          if (r.payback === null && r.invest > 0 && inc >= r.invest) r.payback = G.t;
          for (const m of [15, 20, 30]) if (G.t >= m * 60 && r.incAt[m] === undefined) { r.incAt[m] = inc; r.invAt = r.invAt || {}; r.invAt[m] = r.invest; }
          if (oreOut !== null && r.incAtOre === undefined) r.incAtOre = inc;
        }
      };
      0`);
    const t0 = Date.now();
    for (let i = 0; i < 30 * 60 * +minArg && !run('!!G.over'); i++) { ctx.get('update')(1 / 30); if (i % 30 === 0) run('incWatch()'); }
    const R = JSON.parse(run(`JSON.stringify({ t: G.t, over: G.over ? { t: G.over.t, w: G.teams.filter((t) => t.ally === G.over.winner).map((t) => t.faction).join('+') } : null,
      sides: G.teams.map((t) => { const r = W[t.id], s = t.stats.income || {}; return { f: t.faction, start: [t.start.cx, t.start.cy], harvested: Math.round(t.stats.harvested), inc: incOf(t), techAt: r.techAt, queued: r.queued, built: r.built, first: r.first,
        payback: r.payback, invest: r.invest, nBuilt: r.seenB.size, ops: r.seenOps.size, opsDied: r.opsDied, packs: r.packs, lowSec: r.lowSec, downSec: r.downSec, opOffSec: Math.round(r.opOffSec), lost: r.lost,
        incAt: r.incAt, invAt: r.invAt || {}, oreOut, incAtOre: r.incAtOre, tradeUp: !!G.tradeUp, planes: s.supplyN || 0, planesLost: s.supplyLost || 0 }; }) })`));
    const name = `${g.a} v ${g.b} on ${g.map}${g.swap ? ' (swapped)' : ''}`;
    const end = R.over ? `won by ${R.over.w} at ${mm(R.over.t)}` : `no result at ${mm(R.t)}`;
    console.log(`\n${name}: ${end} (${Math.round((Date.now() - t0) / 1000)} s)`);
    for (const s of R.sides) console.log(`  ${s.f} @${s.start}: tech ${mm(s.techAt)}, queued ${mm(s.queued)}, built ${mm(s.built)}, first ${mm(s.first)}, payback ${mm(s.payback)} (spent $${s.invest}), income 15/20/30: ${[15, 20, 30].map((m) => s.incAt[m] === undefined ? '-' : s.incAt[m]).join('/')}, total $${s.inc} v ore $${s.harvested}; planes ${s.planes}+${s.planesLost} lost; ops ${s.ops} (${s.opsDied} died, ${s.packs} pack-ups, ${s.opOffSec} slot-s off); low ${s.lowSec}s, down ${s.downSec}s, lost ${s.lost}`);
    console.log('R18AI ' + JSON.stringify({ name, map: g.map, swap: g.swap, end, R }));
  });
}
