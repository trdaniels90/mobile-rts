// Round 18: the depleted-ore bridge hold. Headless, SIMULATED (computer v computer, Hard), with harness-only conditions.
//   node tools/sim/bridge-hold-r18.js <repo> prep <outDir> [maps=bluffs,village] [pairs=rebels-allies,soviets-rebels,allies-soviets] [part i/n]
//   node tools/sim/bridge-hold-r18.js <repo> run <outDir> [settings=off,600,300] [minutes=10] [part i/n]
//   node tools/sim/bridge-hold-r18.js <repo> sum <outDir>
//
// prep: each pairing on each map, starts swapped (the first faction on start 0, then on start 1), seeded as income-ai.js, played
//   until the ore runs out: the map's ore below 10% of what it started with (it grows back slowly in a 1 v 1, so it never quite
//   reaches nothing), at most 24 minutes. There the rest of the ore and every gem are taken off the map and the battle is saved
//   (SaveGame.freeze) to <outDir>/<map>-<a>-<b>-s<start>.json, with who is ahead (army, defences and credits).
// run: every save under each setting for `minutes`, from the same state with the same random numbers, so armies, defences,
//   cash and orders match within a comparison and only the secondary income differs:
//     off  payouts x0 (the structures and Operators stay, earning nothing)
//     600  the game's rates ($600 a minute at full operation)
//     300  payouts x0.5: a HARNESS-ONLY half rate (incPay wrapped here; nothing in the game changes)
//   The ore stays gone (growOre and spreadOre switched off here: harness only). For each side over the window: credits earned
//   (secondary income and any ore still carried in), spending on defences (new defensive structures, replacements included)
//   and on the rest, crossings (units passing the middle of the map towards the enemy, and arriving deep in its half: on
//   Copper Bluffs also units onto the bridge deck from their own bank and units reaching the far bank), losses (units and
//   structures, by value), and a breakthrough (the enemy loses a Construction Yard, War Factory, Barracks or Refinery, or the
//   battle).
const vm = require('vm');
const fs = require('fs');
const [root, mode, outDir, ...rest] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
const mm = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const seedRand = (s) => `(() => { let t = ${s >>> 0}; Math.random = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })();`;
const VALUE = `
  var hArmyOf = (id) => unitsOf(id).filter((u) => u.alive && u.def.cost && u.type !== 'harv' && u.type !== 'mcv').reduce((s, u) => s + u.def.cost, 0);
  var hDefOf = (id) => buildingsOf(id).filter((b) => b.alive && b.buildT >= 1 && (b.def.defense || b.def.antiAir)).reduce((s, b) => s + b.def.cost, 0);
  var hOreLeft = () => { let s = 0; for (let c = 0; c < G.ore.length; c++) s += G.ore[c]; return s; };`;
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

if (mode === 'prep') {
  const [mapsArg = 'bluffs,village', pairsArg = 'rebels-allies,soviets-rebels,allies-soviets', part = '0/1'] = rest;
  const [pi, pn] = part.split('/').map(Number);
  const jobs = [];
  for (const map of mapsArg.split(',')) for (const pr of pairsArg.split(',')) for (const st of [0, 1]) { const [a, b] = pr.split('-'); jobs.push({ map, a, b, st }); }
  const CASH = +(process.env.CASH || 2000);
  jobs.forEach((j, ji) => {
    if (ji % pn !== pi) return;
    for (let attempt = 0; attempt < 4; attempt++) if (prepOne(j, ji, attempt)) break;
  });
  function prepOne(j, ji, attempt) {
    const sd = ji + attempt * 1000;
    const ctx = headless.load(), run = (x) => vm.runInContext(x, ctx);
    run(`clockFix = 0; ${seedRand(1800 * 7919 + sd * 104729)}
      RESEARCH_TEST.pstart = ${j.st};
      newWorld('${j.a}', 'hard', 1800 + ${sd}, 0, false, '${j.map}', [{ faction: '${j.a}', ally: 0, ai: true, diff: 'hard' }, { faction: '${j.b}', ally: 1, ai: true, diff: 'hard' }]);
      G.teams.forEach((t) => { t.isAI = true; t.auto = true; }); ${VALUE}
      var ore0 = hOreLeft(); 0`);
    const t0 = Date.now();
    let depT = null;
    for (let i = 0; i < 30 * 60 * 24 && !run('!!G.over'); i++) {
      ctx.get('update')(1 / 30);
      if (i % 150 === 0 && run('hOreLeft() < 0.1 * ore0')) { depT = run('G.t'); break; }
    }
    if (run('!!G.over')) { console.log(`${j.map} ${j.a} v ${j.b} start ${j.st} seed ${1800 + sd}: battle over before the ore ran out (${mm(run('G.t'))}), trying another seed`); return false; }
    const info = JSON.parse(run(`(() => {
      const left = hOreLeft(); for (let c = 0; c < G.ore.length; c++) { G.ore[c] = 0; if (G.gem) G.gem[c] = 0; }
      const sides = G.teams.map((t) => ({ f: t.faction, start: [t.start.cx, t.start.cy], army: hArmyOf(t.id), def: hDefOf(t.id), credits: Math.round(t.credits),
        blds: buildingsOf(t.id).filter((b) => b.alive).length, inc: t.stats.income ? t.stats.income.supply + t.stats.income.signals + t.stats.income.trade : 0,
        incSrc: buildingsOf(t.id).some((b) => b.alive && b.def.income && b.buildT >= 1), ops: unitsOf(t.id).filter((u) => u.type === 'sigop').length }));
      // The same cash for both (the Hard computer banks tens of thousands by then, which would hide the income): CASH each.
      for (const t of G.teams) t.credits = ${CASH};
      const score = sides.map((s) => s.army + s.def);
      return JSON.stringify({ t: G.t, left, ore0, sides, ahead: score[0] >= score[1] ? 0 : 1, margin: Math.round(Math.abs(score[0] - score[1])) });
    })()`));
    info.depleted = depT !== null; info.map = j.map; info.pair = `${j.a}-${j.b}`; info.st = j.st; info.seed = 1800 + sd; info.cash = CASH;
    const name = `${j.map}-${j.a}-${j.b}-s${j.st}`;
    const state = run('SaveGame.freeze(G)');
    fs.writeFileSync(`${outDir}/${name}.json`, JSON.stringify({ info, state }));
    // For the human A/B (the package's loader): the same battle with a person in either seat (the other side stays Hard).
    fs.mkdirSync(`${outDir}/human`, { recursive: true });
    for (const h of [0, 1]) {
      const hs = run(`(() => { const keep = G.teams.map((t) => [t.isAI, t.auto]); setViewer(${h}); G.teams[${h}].isAI = false; G.teams[${h}].auto = false;
        const s = SaveGame.freeze(G); G.teams.forEach((t, i) => { t.isAI = keep[i][0]; t.auto = keep[i][1]; }); setViewer(0); return s; })()`);
      const side = info.sides[h];
      const meta = { at: 0, t: info.t, faction: side.f, foe: info.sides[1 - h].f, diffKey: 'hard', version: run('VERSION'), map: j.map, size: run(`mapSize('${j.map}')`), hbase: 1, match: null, slot: '1', gid: `r18-${name}-p${h}` };
      fs.writeFileSync(`${outDir}/human/${name}-you${h}.json`, JSON.stringify({ meta, state: hs, cam: { x: (side.start[0] + 0.5) * 24 - 320, y: (side.start[1] + 0.5) * 24 - 200, z: 1, view: 0 }, ahead: info.ahead === h }));
    }
    console.log(`${name}: saved at ${mm(info.t)} (${info.depleted ? 'ore under 10%' : 'cap'}; ${Math.round(info.left)} of ${Math.round(info.ore0)} left, removed), ahead: ${info.sides[info.ahead].f} by $${info.margin}; ` +
      info.sides.map((s) => `${s.f}@${s.start} army $${s.army} def $${s.def} cash $${s.credits} income-src ${s.incSrc}${s.ops ? ' ops ' + s.ops : ''}`).join('; ') + `; cash set to $${CASH} each (seed ${info.seed}, ${Math.round((Date.now() - t0) / 1000)} s)`);
    return true;
  }
}

if (mode === 'run') {
  const [setArg = 'off,600,300', minArg = '10', part = '0/1'] = rest;
  const [pi, pn] = part.split('/').map(Number);
  const saves = fs.readdirSync(outDir).filter((f) => /^[a-z]+-[a-z]+-[a-z]+-s[01]\.json$/.test(f)).sort();
  const jobs = []; for (const f of saves) for (const s of setArg.split(',')) jobs.push({ f, s });
  jobs.forEach((j, ji) => {
    if (ji % pn !== pi) return;
    const { info, state } = JSON.parse(fs.readFileSync(`${outDir}/${j.f}`, 'utf8'));
    const k = j.s === 'off' ? 0 : j.s === '300' ? 0.5 : 1;
    const ctx = headless.load(), run = (x) => vm.runInContext(x, ctx);
    ctx.__state = state;
    run(`clockFix = 0; SaveGame.adopt(__state, mapSize(${JSON.stringify(info.map)})); G.teams.forEach((t) => { t.isAI = true; t.auto = true; });
      ${seedRand(4242 + saves.indexOf(j.f) * 31)}
      growOre = function () {}; spreadOre = function () {};
      var hK = ${k}; var hIncPay = incPay;
      incPay = function (team, src, amt, at) { team._k = (team._k || 0) + amt * hK; const n = Math.floor(team._k + 1e-9); team._k -= n; if (n > 0) hIncPay(team, src, n, at); else if (at && at.inc) at.inc.paid = null; };
      ${VALUE}
      var hStart = G.teams.map((t) => ({ x: (t.start.cx + 0.5) * CELL, y: (t.start.cy + 0.5) * CELL }));
      var hProj = (u, side) => { const a = hStart[side], b = hStart[1 - side], dx = b.x - a.x, dy = b.y - a.y; return ((u.x - a.x) * dx + (u.y - a.y) * dy) / (dx * dx + dy * dy); };
      var hDeck = new Set(); var hBmid = null;
      if (G.bridges && G.bridges.length && ${JSON.stringify(info.map)} === 'bluffs') { const b = G.bridges[0]; hBmid = { x: (b.a.x + b.b.x) / 2, y: (b.a.y + b.b.y) / 2 };
        const bx0 = Math.floor(Math.min(b.a.x, b.b.x) / CELL), bx1 = Math.floor(Math.max(b.a.x, b.b.x) / CELL), by = Math.floor(b.a.y / CELL);
        for (let c = 0; c < NCELLS; c++) if (G.terr[c] === 5 && !G.block[c] && cellX(c) >= bx0 - 1 && cellX(c) <= bx1 + 1 && Math.abs(cellY(c) - by) <= 3) hDeck.add(c);
        var hbx0 = bx0, hbx1 = bx1; }
      var hT0 = G.t, hIds0 = new Set(G.entities.map((e) => e.id));
      var hW = G.teams.map((t) => ({ inc0: t.stats.income ? t.stats.income.supply + t.stats.income.signals + t.stats.income.trade : 0, harv0: t.stats.harvested || 0,
        defSpend: 0, otherBld: 0, unitSpend: 0, mid: 0, deep: 0, deckIn: 0, farBank: 0, lostU: 0, lostB: 0, lostKey: [], seenNew: new Set(), st: new Map(), alive: new Map() }));
      for (const e of G.entities) if (e.alive) hW[e.team] && hW[e.team].alive.set(e.id, e);
      var hKEY = new Set(['cy', 'factory', 'barracks', 'refinery']);
      var hWatch = () => {
        for (const e of G.entities) {
          if (!e.alive || !hW[e.team]) continue;
          const r = hW[e.team];
          if (!r.alive.has(e.id)) r.alive.set(e.id, e);
          if (!hIds0.has(e.id) && !r.seenNew.has(e.id) && (e.kind === 'unit' || e.buildT >= 1)) {
            r.seenNew.add(e.id); const c = e.def.cost || 0;
            if (e.kind === 'bld') { if (e.def.defense || e.def.antiAir) r.defSpend += c; else r.otherBld += c; } else if (!e.gen && !e.flight) r.unitSpend += c;
          }
          if (e.kind === 'unit' && !isAirborne(e) && e.type !== 'harv' && e.def.cost) {
            const p = hProj(e, e.team), s = r.st.get(e.id) || { mid: false, deep: false, hDeck: false, far: false, bank0: null };
            if (!s.mid && p > 0.55) { s.mid = true; r.mid++; }
            if (!s.deep && p > 0.8) { s.deep = true; r.deep++; }
            if (hBmid) {
              const c = cellOfPos(e.x, e.y), own = hStart[e.team].x < hBmid.x ? -1 : 1, side = e.x < hBmid.x ? -1 : 1;
              if (hDeck.has(c) && !s.deck) { s.deck = true; r.deckIn++; }
              if (!hDeck.has(c) && side !== own && Math.abs(e.x - hBmid.x) > ((hbx1 - hbx0) / 2 + 3) * CELL && !s.far) { s.far = true; r.farBank++; }
            }
            r.st.set(e.id, s);
          }
        }
        for (const r of hW) for (const [id, e] of r.alive) if (!e.alive) {
          r.alive.delete(id);
          if (e.kind === 'unit') { if (!e.gen && !e.flight) r.lostU += e.def.cost || 0; } else { r.lostB += e.def.cost || 0; if (hKEY.has(e.type)) r.lostKey.push([e.type, Math.round(G.t - hT0)]); }
        }
      };
      0`);
    const t0 = Date.now();
    for (let i = 0; i < 30 * 60 * +minArg && !run('!!G.over'); i++) { ctx.get('update')(1 / 30); if (i % 15 === 0) run('hWatch()'); }
    run('hWatch()');
    const R = JSON.parse(run(`JSON.stringify({ t: G.t - hT0, over: G.over ? G.teams.filter((t) => t.ally === G.over.winner).map((t) => t.id) : null,
      sides: G.teams.map((t) => { const r = hW[t.id], inc = (t.stats.income ? t.stats.income.supply + t.stats.income.signals + t.stats.income.trade : 0) - r.inc0;
        return { f: t.faction, inc, ore: Math.round((t.stats.harvested || 0) - r.harv0), defSpend: r.defSpend, otherBld: r.otherBld, unitSpend: r.unitSpend, mid: r.mid, deep: r.deep, deckIn: r.deckIn, farBank: r.farBank,
          lostU: r.lostU, lostB: r.lostB, lostKey: r.lostKey, army: hArmyOf(t.id), def: hDefOf(t.id), credits: Math.round(t.credits) }; }) })`));
    R.sides.forEach((s, i) => { const foe = R.sides[1 - i]; s.breakthrough = foe.lostKey.length > 0 || (R.over && R.over.includes(i)); s.ahead = info.ahead === i; });
    const row = { save: j.f.replace('.json', ''), map: info.map, st: info.st, setting: j.s, at: info.t, R };
    fs.writeFileSync(`${outDir}/run-${row.save}-${j.s}.json`, JSON.stringify(row));
    console.log(`${row.save} [${j.s}] ${Math.round((Date.now() - t0) / 1000)} s: ` + R.sides.map((s) => `${s.f}${s.ahead ? '(ahead)' : '(behind)'} earned $${s.inc + s.ore} (inc ${s.inc}), def $${s.defSpend}, units $${s.unitSpend}, mid ${s.mid}, deep ${s.deep}${info.map === 'bluffs' ? `, hDeck ${s.deckIn}, far bank ${s.farBank}` : ''}, lost $${s.lostU}+$${s.lostB}, break ${s.breakthrough ? 'YES ' + JSON.stringify(foeKey(R, s)) : 'no'}`).join(' | ') + (R.over ? ' | OVER' : ''));
  });
  function foeKey(R, s) { const i = R.sides.indexOf(s); return R.sides[1 - i].lostKey; }
}

if (mode === 'sum') {
  const rows = fs.readdirSync(outDir).filter((f) => f.startsWith('run-')).map((f) => JSON.parse(fs.readFileSync(`${outDir}/${f}`, 'utf8')));
  console.log(JSON.stringify(rows));
}
