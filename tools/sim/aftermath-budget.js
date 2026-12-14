// Battlefield aftermath (aftermath.js): the hard budgets and where items may lie, headless.
//   node tools/sim/aftermath-budget.js <repo>
// 1 Sustained destruction in one place and over the map, at every setting: thousands of candidates a kind, faster than any
//   battle (40 a second for 3 minutes), every roll a pass. After every candidate: the kind's live items <= its cap, its patch's
//   <= the patch cap, those fading <= the fade allowance, the whole list <= AM_HARD. Prints the peaks and the cost a candidate.
// 2 A setting lowered mid-battle: the next candidates bring the kind back under the new cap.
// 3 Surfaces (Copper Bluffs): a bridge's deck takes blood, scorch and debris, and a wreck now and then; open water, a ford and
//   a structure's cells take nothing; an item on a span goes when the span is shot down; no item blocks a cell (G.block the same).
// 4 The game's random stream is not drawn on by any of it.
const vm = require('vm');
const root = process.argv[2];
const headless = require(root + '/server/headless.js');
let ok = true; const out = {};
const check = (good, msg) => { ok = ok && !!good; console.log(`${good ? 'ok  ' : 'BAD '} ${msg}`); };
const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
run(`var draws = 0; (() => { let s = 4242; Math.random = () => { draws++; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  newWorld('allies', 'normal', 5, 0, false, 'bluffs'); for (const t of G.teams) { t.isAI = false; t.auto = false; }
  var land = null; for (let c = 0; c < NCELLS && !land; c++) { const x = c % MAP, y = Math.floor(c / MAP); let good = x > 12 && y > 12 && x < MAP - 12 && y < MAP - 12; for (let j = -6; j <= 6 && good; j++) for (let i = -6; i <= 6 && good; i++) { const k = c + j * MAP + i; if (G.terr[k] >= 4 || G.bld[k]) good = false; } if (good) land = { x: (x + 0.5) * CELL, y: (y + 0.5) * CELL }; }
  var KINDS = ['body', 'blood', 'gib', 'gear', 'wreck', 'turret', 'scorch', 'debris'];
  var seedR = 99; var rr = () => { seedR = (seedR * 1103515245 + 12345) & 0x7fffffff; return seedR / 0x7fffffff; };
  var data = (k) => k === 'wreck' ? { p: 1, life: 200, ty: 'mtank', f: 'allies', face: 0, tface: 0, s: 1, burn: 0 } : { p: 1, lr: 0.5 };`);
for (const level of ['low', 'standard', 'high']) {
  const r = run(`(() => { amSetLevel('${level}'); G.aftermath = []; G.t = 100; const d0 = draws;
    const L = AM_LEVELS[amLevel], peak = {}, bad = []; let n = 0, ms = 0, listPeak = 0;
    for (let step = 0; step < 180 * 20; step++) {
      G.t += 0.05; amTick(0.05);
      for (let q = 0; q < 2; q++) for (const k of KINDS) {
        const one = step % 2 === 0, x = one ? land.x + (rr() - 0.5) * 40 : CELL * 10 + rr() * (WORLD - CELL * 20), y = one ? land.y + (rr() - 0.5) * 40 : CELL * 10 + rr() * (WORLD - CELL * 20);
        amSpawn(k, x, y, G.t, 0, data(k)); n++;
        const c = amCount(k, land.x, land.y), capG = Math.max(1, Math.round(AM_CAP[k] * L.cap)), capA = Math.max(1, Math.round(AM_AREA[k] * L.cap));
        const live = G.aftermath.filter((a) => a.k === k && !a.retired && G.t < a.t0 + a.life).length, fad = G.aftermath.filter((a) => a.k === k && a.retired && G.t < a.t0 + a.life).length;
        const P = peak[k] || (peak[k] = { live: 0, here: 0, fading: 0, capG, capA, fadeCap: amFadeCap(k) });
        P.live = Math.max(P.live, live); P.here = Math.max(P.here, c.here); P.fading = Math.max(P.fading, fad);
        if (live > capG || c.here > capA || fad > amFadeCap(k) || live !== c.all) bad.push([k, live, c.all, c.here, fad].join(' '));
        listPeak = Math.max(listPeak, G.aftermath.length);
      }
    }
    return { peak, bad: bad.slice(0, 5), nBad: bad.length, n, listPeak, hard: AM_HARD, draws: draws - d0 };
  })()`);
  out[level] = r;
  check(!r.nBad && r.listPeak <= r.hard, `${level}: ${r.n} candidates in 3 minutes, every budget held (list peak ${r.listPeak} of ${r.hard} allowed; ${Object.entries(r.peak).map(([k, p]) => `${k} ${p.live}/${p.capG} patch ${p.here}/${p.capA} fading ${p.fading}/${p.fadeCap}`).join(', ')})` + (r.nBad ? ' BAD: ' + r.bad.join(' | ') : ''));
  check(r.draws === 0, `${level}: the game's random stream untouched (${r.draws} draws)`);
}
{ // The cost of a candidate with the list full (High): 20,000 of them, nothing else in the loop.
  run(`amSetLevel('high'); G.t = 300;`); const t0 = process.hrtime.bigint();
  run(`for (let i = 0; i < 20000; i++) { G.t += 0.002; if (i % 250 === 0) amTick(0.5); const k = KINDS[i % 8]; amSpawn(k, i % 2 ? land.x + (rr() - 0.5) * 40 : CELL * 10 + rr() * (WORLD - CELL * 20), i % 2 ? land.y + (rr() - 0.5) * 40 : CELL * 10 + rr() * (WORLD - CELL * 20), G.t, 0, data(k)); }`);
  out.usEach = +(Number(process.hrtime.bigint() - t0) / 1e3 / 20000).toFixed(2);
  check(out.usEach < 50, `a candidate with the list full costs ${out.usEach} microseconds (20,000 of them; a vehicle's death is about 8)`);
}
const lower = run(`(() => { amSetLevel('high'); G.aftermath = []; G.t = 500; for (let i = 0; i < 2000; i++) { G.t += 0.01; amSpawn('debris', CELL * 10 + rr() * (WORLD - CELL * 20), CELL * 10 + rr() * (WORLD - CELL * 20), G.t, 0, data('debris')); }
  const before = amCount('debris', 0, 0).all; amSetLevel('low'); let n = 0;
  while (amCount('debris', 0, 0).all > Math.round(AM_CAP.debris * AM_LEVELS.low.cap) && n < 400) { G.t += 0.05; amTick(0.05); amSpawn('debris', CELL * 10 + rr() * (WORLD - CELL * 20), CELL * 10 + rr() * (WORLD - CELL * 20), G.t, 0, data('debris')); n++; }
  return { before, after: amCount('debris', 0, 0).all, cap: Math.round(AM_CAP.debris * AM_LEVELS.low.cap), n }; })()`);
out.lowered = lower;
check(lower.after <= lower.cap, `High to Low mid-battle: debris ${lower.before} -> ${lower.after} (cap ${lower.cap}) within ${lower.n} more candidates`);
const surf = run(`(() => { amSetLevel('standard'); G.aftermath = []; G.t = 900;
  const deck = [], water = [], ford = []; for (let c = 0; c < NCELLS; c++) { if (G.terr[c] === 5 && !(G.ford && G.ford[c])) deck.push(c); else if (G.terr[c] === 4) water.push(c); else if (G.terr[c] === 5) ford.push(c); }
  const at = (c) => [(c % MAP + 0.5) * CELL, (Math.floor(c / MAP) + 0.5) * CELL];
  const block0 = Array.from(G.block).join('');
  const res = { deckCells: deck.length, waterCells: water.length, fordCells: ford.length, deck: {}, water: 0, ford: 0, bld: 0 };
  for (const k of ['blood', 'scorch', 'debris', 'gib', 'gear']) { const [x, y] = at(deck[(deck.length / 2) | 0]); res.deck[k] = !!amSpawn(k, x, y, G.t, 0, data(k)); }
  let w = 0, w2 = 0; for (let i = 0; i < 400; i++) { const [x, y] = at(deck[i % deck.length]); if (amSpawn('wreck', x, y, G.t, i % 100 / 100, { p: 0.5, life: 200, ty: 'mtank', f: 'allies', face: 0, tface: 0, s: i, burn: 0 })) w++; G.aftermath = G.aftermath.filter((a) => a.k !== 'wreck'); }
  for (let i = 0; i < 400; i++) { if (amSpawn('wreck', land.x, land.y, G.t, i % 100 / 100, { p: 0.5, life: 200, ty: 'mtank', f: 'allies', face: 0, tface: 0, s: i, burn: 0 })) w2++; G.aftermath = G.aftermath.filter((a) => a.k !== 'wreck'); }
  res.deckWreck = w; res.landWreck = w2;
  for (const k of KINDS) { for (let i = 0; i < 50; i++) { const [x, y] = at(water[(i * 97) % water.length]); if (amSpawn(k, x, y, G.t, 0, data(k))) res.water++; } for (let i = 0; i < Math.min(50, ford.length); i++) { const [x, y] = at(ford[i]); if (amSpawn(k, x, y, G.t, 0, data(k))) res.ford++; }
    const b = G.entities.find((e) => e.kind === 'bld'); if (amSpawn(k, b.x, b.y, G.t, 0, data(k))) res.bld++; }
  res.blockSame = Array.from(G.block).join('') === block0;
  const sp = (G.spans || [])[0];
  if (sp) { const onSpan = G.aftermath.filter((a) => sp.cells.includes(cellOfPos(a.x, a.y))).length; const [x, y] = at(sp.cells[0]); amSpawn('scorch', x, y, G.t, 0, data('scorch')); const n1 = G.aftermath.filter((a) => sp.cells.includes(cellOfPos(a.x, a.y))).length;
    setSpan(sp, false); G.t += 0.6; amTick(0.6); res.span = { before: n1, afterBreak: G.aftermath.filter((a) => sp.cells.includes(cellOfPos(a.x, a.y))).length }; setSpan(sp, true); }
  return res; })()`);
out.surfaces = surf;
check(surf.deckCells > 0 && Object.values(surf.deck).every(Boolean), `bridge deck (${surf.deckCells} cells on Copper Bluffs): blood, scorch, debris, scraps and gear all lie on it`);
check(surf.deckWreck > 0 && surf.deckWreck < surf.landWreck * 0.6, `wrecks on the deck now and then: ${surf.deckWreck} of 400 candidates, against ${surf.landWreck} on land`);
check(surf.water === 0 && surf.ford === 0 && surf.bld === 0, `nothing on open water (${surf.waterCells} cells), in a ford (${surf.fordCells} cells) or under a structure: ${surf.water} / ${surf.ford} / ${surf.bld}`);
check(surf.blockSame, 'no item blocks a cell (G.block unchanged)');
if (surf.span) check(surf.span.before > 0 && surf.span.afterBreak === 0, `a span shot down takes what lay on it: ${surf.span.before} -> ${surf.span.afterBreak}`); else console.log('    (Copper Bluffs has no breakable span: skipped)');
console.log(JSON.stringify(out));
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
