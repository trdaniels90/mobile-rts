// Strikes at the Copper Bluffs bridge, SCRIPTED (round 9, PRIVATE: local branch rebels-art). Headless, no computer players.
// The Soviets strike an Allied column crossing the one bridge with Close Air Support or an Artillery Barrage, both bought at tier I
// the ordinary way (Barrage I with General Rank points: 12 shells; CAS by its research, cas1: 1 plane); strike values as in data.js, unchanged.
// Columns: infantry (8 Riflemen), armour (4 Medium Tanks), mixed (4 Riflemen, 2 Medium Tanks). Each is ordered across from its own
// bank and the strike is timed to land as the column's lead reaches the deck (CAS: its flight time measured first). At the warning
// the defender's order is given: continue (the crossing order stands) or retreat (back to where it set out). The Barrage's warning is
// its ring (3 s before the shells); CAS has no ring: the warning is the first plane coming within sight of the column. Round 10 adds
// cas+warn: the same CAS with POWERS.cas.warn = 3 (a ring over all it can hit, 3 s before its first shot); the order is given at the ring.
// Also recorded: the fresh squad's health lost, CAS's passes, and how far from the centre each hit landed (against the ring).
// Tracked for 60 s from the warning: the original units (alive, across, back on their own bank, on the bridge, health lost), and the
// time until a fresh squad of the same make-up, ordered across when the strike lands, has its first and last unit on the far bank,
// against the same squad crossing with no strike (baseline). Both starts (the Allies on either bank).
// node tools/sim/bridge-strikes.js <repo> [--json]
const vm = require('vm');
const root = require('path').resolve(process.argv[2] || '.');
const headless = require(root + '/server/headless.js');
const COLS = { infantry: ['rifle', 'rifle', 'rifle', 'rifle', 'rifle', 'rifle', 'rifle', 'rifle'], armour: ['mtank', 'mtank', 'mtank', 'mtank'], mixed: ['rifle', 'rifle', 'rifle', 'rifle', 'mtank', 'mtank'] };
const rand = `(() => { let t = 4242; Math.random = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })();`;

function world(alliesSide) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  const f = alliesSide ? ['soviets', 'allies'] : ['allies', 'soviets'];
  run(`clockFix = 0; ${rand} newWorld('${f[0]}', 'normal', 7, 0, false, 'bluffs', [{ faction: '${f[0]}', ally: 0, ai: false }, { faction: '${f[1]}', ally: 1, ai: false }]);
    for (const t of G.teams) { t.isAI = false; t.auto = false; } for (const fg of G.fog) fg.fill(1);
    var AL = G.teams[${alliesSide}], SO = G.teams[${1 - alliesSide}], b = G.bridges[0];
    var place = (team, type) => { const cy = buildingsOf(team.id).find((x) => x.type === 'cy'); for (let d = 3; d < 40; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      if (canPlace(team, type, cy.cx + dx, cy.cy + dy, 1)) { const x = addBuilding(type, team, cy.cx + dx, cy.cy + dy); x.buildT = 1; updatePower(); return x; } } return null; };
    for (const t of ['power', 'power', 'power', 'refinery', 'barracks', 'factory', 'dome', 'power', 'power', 'airfield']) place(SO, t);
    SO.credits = 20000; step0(5);
    genXp(SO, 75); spendPoint(SO, 'siege'); spendPoint(SO, 'barrage'); (SO.upgrades || (SO.upgrades = {})).cas1 = true;   // (the Soviets' Close Air Support: the old research, cas1, not a rank point)
    // The banks (deck closed), which end is the Allies'.
    var BBANK = new Int16Array(NCELLS).fill(-1); { let n = 0; for (let c0 = 0; c0 < NCELLS; c0++) { if (BBANK[c0] >= 0 || G.block[c0] || G.terr[c0] === 5) continue; const q = [c0]; BBANK[c0] = n;
      while (q.length) { const c = q.pop(); for (let i = 0; i < 4; i++) { const nx = cellX(c) + DIRS8[i][0], ny = cellY(c) + DIRS8[i][1]; if (!inMap(nx, ny)) continue; const m = idx(nx, ny); if (BBANK[m] >= 0 || G.block[m] || G.terr[m] === 5) continue; BBANK[m] = n; q.push(m); } } n++; } }
    var mine = Math.hypot(b.a.x - (AL.start.cx + 0.5) * CELL, b.a.y - (AL.start.cy + 0.5) * CELL) < Math.hypot(b.b.x - (AL.start.cx + 0.5) * CELL, b.b.y - (AL.start.cy + 0.5) * CELL) ? b.a : b.b;
    var other = mine === b.a ? b.b : b.a, ux = (other.x - mine.x) / Math.hypot(other.x - mine.x, other.y - mine.y), uy = (other.y - mine.y) / Math.hypot(other.x - mine.x, other.y - mine.y);
    var cellNear = (x, y) => cellCenter(nearestFreeCell(cellOfPos(x, y), 6));
    var BFROM = cellNear(mine.x - ux * 7 * CELL, mine.y - uy * 7 * CELL), BTO = cellNear(other.x + ux * 7 * CELL, other.y + uy * 7 * CELL);
    var BHOME = BBANK[cellOfPos(BFROM.x, BFROM.y)], BFAR = BBANK[cellOfPos(BTO.x, BTO.y)], BMID = { x: (b.a.x + b.b.x) / 2, y: (b.a.y + b.b.y) / 2 };
    var where = (u) => { const c = cellOfPos(u.x, u.y); return G.terr[c] === 5 ? 'deck' : BBANK[c] === BFAR ? 'far' : BBANK[c] === BHOME ? 'home' : 'other'; };
    // A column: two abreast, behind BFROM (away from the bridge).
    var column = (types) => { const taken = new Set(); return types.map((t, i) => { const back = Math.floor(i / 2) * 1.2, side = (i % 2 ? 1 : -1) * 0.6;
      const c = nearestFreeCell(cellOfPos(BFROM.x - ux * back * CELL - uy * side * CELL, BFROM.y - uy * back * CELL + ux * side * CELL), 6, taken); taken.add(c); const p = cellCenter(c);
      const u = addUnit(t, AL, p.x, p.y); setGuard(u, u.x, u.y); return u; }); };
    var hp = (us) => us.reduce((s, u) => s + (u.alive ? u.hp : 0), 0);
    0`.replace('step0(5)', 'for (let i = 0; i < 150; i++) update(1 / 30)'));
  return { run, J: (s) => JSON.parse(run(`JSON.stringify(${s})`)) };
}

const out = [];
module.exports = { world };
if (require.main !== module) return;   // (cas-ring.js uses world())
for (const side of [0, 1]) {
  // Calibration (once per start): the column's walk from BFROM to the deck; CAS's flight from launch to its first hit on the deck.
  const cal = world(side).J(`(() => { const r = {};
    for (const [k, t] of Object.entries(${JSON.stringify(COLS)})) { const us = column(t); commandMove(us, BTO.x, BTO.y); let i = 0; for (; i < 60 * 30 && !us.some((u) => where(u) === 'deck'); i++) update(1 / 30); r[k] = +(i / 30).toFixed(1); for (const u of us) { u.alive = false; } }
    const dummy = [0, 1, 2].map((i) => { const u = addUnit('mtank', AL, BMID.x + (i - 1) * 20, BMID.y); setGuard(u, u.x, u.y); u.order.hold = true; u.maxHp = u.hp = 1e6; return u; });
    SO.powers.cas = POWERS.cas.charge; const t0 = G.t; launchPower(SO, 'cas', BMID.x, BMID.y); let i = 0; for (; i < 90 * 30 && dummy.every((u) => u.hp >= 1e6); i++) update(1 / 30); r.cas = +(i / 30).toFixed(1);
    return r; })()`);
  console.log(`Allies on side ${side + 1}: walk to the deck ${JSON.stringify(cal)} s (CAS: launch to first hit)`);
  for (const [col, types] of Object.entries(COLS)) {
    // Baseline: the squad crossing, no strike.
    const base = world(side).J(`(() => { const us = column(${JSON.stringify(types)}); commandMove(us, BTO.x, BTO.y); let first = -1, i = 0;
      for (; i < 120 * 30 && !us.every((u) => !u.alive || where(u) === 'far'); i++) { update(1 / 30); if (first < 0 && us.some((u) => where(u) === 'far')) first = i / 30; } return { first: +first.toFixed(1), all: +(i / 30).toFixed(1) }; })()`);
    for (const kv of ['cas', 'cas+warn', 'barrage']) for (const resp of ['continue', 'retreat']) {
      const key = kv === 'barrage' ? 'barrage' : 'cas', ring = kv === 'cas+warn';
      const r = world(side).J(`(() => { const us = column(${JSON.stringify(types)}), types = ${JSON.stringify(types)}, hp0 = hp(us); commandMove(us, BTO.x, BTO.y);
        // launch so it lands as the lead reaches the deck: the Barrage 3 s ahead (its warning), CAS its flight time ahead
        const lead = ${key === 'cas' ? cal.cas : 3}, walk = ${cal[col]}; let t = 0; for (; t < (walk - lead) * 30; t++) update(1 / 30);
        POWERS.cas.warn = ${ring ? 3 : 0}; SO.powers['${key}'] = POWERS['${key}'].charge; const tL = G.t; const went = launchPower(SO, '${key}', BMID.x, BMID.y);
        // the warning: the ring at once (Barrage); CAS: the first plane within sight of a unit of the column
        let tW = ${key === 'barrage' ? 'G.t' : 'null'}, tHit = null, tImp = null, fresh = null, fFirst = null, fAll = null, fhp0 = 0; const dmg0 = new Map(us.map((u) => [u, u.hp]));
        const planes = () => unitsOf(SO.id).filter((u) => u.cls === 'air' || isAirborne(u));
        // every hit on a unit of the column or the fresh squad: how far from the strike's centre (the ring's)
        const prev = new Map(us.map((u) => [u, u.hp])), hits = []; let S = null, passes = 0, shotT = null;
        if (!globalThis._dmg0) globalThis._dmg0 = damage;   // (hits by the planes only)
        damage = function (e, dmg, wh, src) { if ((us.includes(e) || (fresh && fresh.includes(e))) && src && src.flight && src.flight.key === 'cas') hits.push(Math.round(Math.hypot(e.x - BMID.x, e.y - BMID.y))); return _dmg0.apply(this, arguments); };
        const track = () => {
          for (const p of planes()) if (p.flight && p.flight.strike) { S = p.flight.strike; passes = Math.max(passes, p.flight.pass); } };
        if (tW !== null && '${resp}' === 'retreat') commandMove(us, BFROM.x, BFROM.y);
        for (let i = 0; i < 150 * 30; i++) { update(1 / 30);
          track();
          if (tW === null && (${ring} ? S && S.warnT : planes().some((p) => us.some((u) => u.alive && Math.hypot(p.x - u.x, p.y - u.y) <= u.def.sight * CELL)))) { tW = G.t; if ('${resp}' === 'retreat') commandMove(us.filter((u) => u.alive), BFROM.x, BFROM.y); }
          if (tHit === null && us.some((u) => !u.alive || u.hp < dmg0.get(u))) tHit = G.t;
          // the strike lands: the Barrage's first shell (its warning, 3 s), CAS's first shot (a missile or its gun); a fresh squad sets off then
          // (with the ring a retreating column may give the planes nothing to shoot: then it lands when the first plane is over its part of the area)
          if (tImp === null && (${key === 'barrage' ? 'G.t - tL >= POWERS.barrage.warn' : "planes().some((p) => p.flight && (p.flight.fired > 0 || p.flight.gunDone || p.strafe || p.flight.pass > 0 || (p.x - p.flight.ax) * Math.cos(p.face) + (p.y - p.flight.ay) * Math.sin(p.face) >= 0))"} || tHit !== null)) { tImp = G.t; fresh = column(types); fhp0 = hp(fresh); for (const u of fresh) prev.set(u, u.hp); commandMove(fresh, BTO.x, BTO.y); }
          if (fresh) { if (fFirst === null && fresh.some((u) => u.alive && where(u) === 'far')) fFirst = G.t - tImp; if (fAll === null && fresh.every((u) => !u.alive || where(u) === 'far')) fAll = G.t - tImp; }
          if (tW !== null && G.t - tW >= 60 && (!fresh || fAll !== null)) break; }
        const at = {}; for (const u of us) { const k = u.alive ? where(u) : 'dead'; at[k] = (at[k] || 0) + 1; }
        return { went, lead: tW === null ? null : +((tImp === null ? NaN : tImp - tW)).toFixed(1), hitCol: tHit !== null, warnAfterLaunch: tW === null ? null : +(tW - tL).toFixed(1), at, hpLost: Math.round(100 * (1 - hp(us) / hp0)),
          freshFirst: fFirst === null ? null : +fFirst.toFixed(1), freshAll: fAll === null ? null : +fAll.toFixed(1), freshAlive: fresh ? fresh.filter((u) => u.alive).length + '/' + fresh.length : null,
          bridge: G.bridges.map((x) => x.down ? 'down' : 'up').join(','), freshLost: fresh ? Math.round(100 * (1 - hp(fresh) / fhp0)) : null,
          passes: ${key === 'cas'} ? passes : null, ringR: S && S.warnT ? S.wr : null, ringLead: S && S.warnT && S.shotT ? +(S.shotT - S.warnT).toFixed(1) : null,
          hits: hits.length, hitMax: hits.length ? Math.max(...hits) : null }; })()`);
      const row = { side: side + 1, col, key: kv, resp, base, ...r };
      out.push(row);
      console.log(`  side ${side + 1} ${col.padEnd(8)} ${kv.padEnd(8)} ${resp.padEnd(8)}: went ${r.went}; warning ${r.lead === null ? 'never seen' : r.lead + ' s before it landed'}${r.hitCol ? '' : ' (column not hit)'}; originals after 60 s ${JSON.stringify(r.at)}, health lost ${r.hpLost}%; fresh squad lost ${r.freshLost}%, first across ${r.freshFirst} s, all ${r.freshAll} s after it landed (alive ${r.freshAlive}; no strike: first ${base.first} s, all ${base.all} s from the order)` +
        (key === 'cas' ? `; passes ${r.passes}; ${r.hits} hits, farthest ${r.hitMax} px from the centre${r.ringR ? `, ring ${r.ringR} px, ${r.ringLead} s before the first shot` : ''}` : ''));
    }
  }
}
if (process.argv.includes('--json')) console.log('JSON ' + JSON.stringify(out));
