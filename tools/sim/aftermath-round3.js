// Aftermath, Round 3: aging weapon scars (section 12), changing the effects setting in mid-battle (13), bridges, water,
// shores, cliffs and every map (14). Headless, PASS or FAIL.   node tools/sim/aftermath-round3.js <repo>
// (The game server never draws, so its marks stop at the HEADLESS switch; this test turns that switch off while it makes
// marks, so the browser's own path runs: art.js mark wrapper -> aftermath.js amScar / amMarkFull -> G.marks.)
const [root] = process.argv.slice(2); const world = require(root + '/tools/sim/lib/harness.js').make(root);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'BAD  ') + m); if (!c) fails++; };
const J = (run, s) => JSON.parse(run(`JSON.stringify((() => { ${s} })())`));
const LIB = `var kinds = () => { const o = {}; for (const a of G.aftermath || []) if (G.t < a.t0 + a.life && !a.retired) o[a.k] = (o[a.k] || 0) + 1; return o; };
  var rr = (() => { let s = 99; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })();
  var land = (() => { for (let c = 0; c < NCELLS; c++) { const x = c % MAP, y = Math.floor(c / MAP); let good = x > 14 && y > 14 && x < MAP - 14 && y < MAP - 14; for (let j = -7; j <= 7 && good; j++) for (let i = -7; i <= 7 && good; i++) { const k = (y + j) * MAP + x + i; if (G.terr[k] >= 4 || G.bld[k] || (G.cliff && G.cliff[k])) good = false; } if (good) return cellCenter(c); } return null; })();
  var tickTo = (t) => { while (G.t < t) { G.t = Math.min(t, G.t + 0.5); amTick(0.5); } };
  var capsOk = () => { const L = AM_LEVELS[amLevel], I = amIndex(), bad = []; for (const k in I.kind) if (I.kind[k].length > Math.max(1, Math.round(AM_CAP[k] * L.cap))) bad.push(k + ' ' + I.kind[k].length);
    for (const [key, q] of I.patch) { const k = key.split('|')[0]; if (q.length > Math.max(1, Math.round(AM_AREA[k] * L.cap))) bad.push('patch ' + key + ' ' + q.length); } return bad; };`;
let run, r;
// --- 12 Weapon scars ------------------------------------------------------------------------------------------------------
run = world({ map: 'bluffs' }); run(LIB);
r = J(run, `HEADLESS = false; amSetLevel('standard'); G.aftermath = []; G.marks = []; G.t = 100; const d0 = DRAWS; let peakS = 0, peakP = 0, peakHere = 0, bad = 0;
  // ten minutes of shells on one crossing (four a second, 80 px across) and over the map (two a second)
  for (let i = 0; i < 600 * 6; i++) { G.t += 1 / 6; amTick(1 / 6); const one = i % 3 < 2, x = one ? land.x + (rr() - 0.5) * 80 : CELL * 12 + rr() * (WORLD - CELL * 24), y = one ? land.y + (rr() - 0.5) * 80 : CELL * 12 + rr() * (WORLD - CELL * 24);
    scorch(G.tctx, x, y, i % 5 ? 6 : 12, (rr() * 1e6) | 0); crater(G.tctx, x + 3, y, i % 5 ? 3 : 4.5, (rr() * 1e6) | 0, 0);
    if (i % 30 === 0) { const k = kinds(); peakS = Math.max(peakS, k.scar || 0); peakP = Math.max(peakP, k.pit || 0); const c = amCount('scar', land.x, land.y); peakHere = Math.max(peakHere, c.here); bad += capsOk().length; } }
  const end = kinds(), marks = G.marks.length, list = G.aftermath.length; const made = 3600;
  // the fighting stops: what is left ages and goes
  const left = [60, 120, 180, 240, 300, 330].map((s) => { tickTo(G.t + (s === 60 ? 60 : s === 330 ? 30 : 60)); const k = kinds(); return (k.scar || 0) + (k.pit || 0); });
  HEADLESS = true; return { peakS, peakP, peakHere, bad, end, marks, list, made, left, draws: DRAWS - d0, caps: [AM_CAP.scar, AM_CAP.pit, AM_AREA.scar, AM_AREA.pit], hard: AM_HARD };`);
ok(r.marks === 0 && r.peakS <= r.caps[0] && r.peakP <= r.caps[1] && r.peakHere <= r.caps[2] && !r.bad && r.left[5] === 0 && r.left[0] > 0 && r.draws === 0,
  `scars: ${r.made} shell scorches and ${r.made} small craters in ten minutes (two thirds of them on one 80 px crossing): nothing is painted into the ground for good (G.marks ${r.marks}; Round 2 kept every one a patch could hold); at most ${r.peakS} scorches (cap ${r.caps[0]}) and ${r.peakP} craters (cap ${r.caps[1]}) lie at once, ${r.peakHere} scorches in the crossing's patch (cap ${r.caps[2]}); every budget held at each of 120 checks; after the fighting stops ${r.left.join(' -> ')} remain at 1, 2, 3, 4, 5 and 5.5 minutes; no draw from the game's random generator`);
r = J(run, `HEADLESS = false; amSetLevel('standard'); const make = () => { G.aftermath = []; G.t = 500; for (let i = 0; i < 300; i++) { G.t += 0.2; amTick(0.2); scorch(G.tctx, land.x + (i * 37) % 200, land.y + (i * 53) % 160, 5 + i % 9, i * 7919); crater(G.tctx, land.x + (i * 41) % 200, land.y + (i * 59) % 160, 2 + i % 3, i * 104729, 0); } return JSON.stringify(G.aftermath); };
  const a = make(), b = make(); const big = JSON.parse(a).filter((x) => x.k === 'scar' && x.r >= 11), small = JSON.parse(a).filter((x) => x.k === 'scar' && x.r < 11); const avg = (L) => Math.round(L.reduce((s, x) => s + x.life, 0) / L.length);
  HEADLESS = true; return { same: a === b, n: JSON.parse(a).length, big: avg(big), small: avg(small) };`);
ok(r.same && r.n > 50 && r.big > r.small * 1.3, `scars: the same marks make the same items on every copy (two lists from one sequence of ${600} marks are identical, ${r.n} items): the rolls come from the mark's own numbers. A big blast's scorch lasts longer (${r.big} s on average) than a small one's (${r.small} s)`);
r = J(run, `HEADLESS = false; G.marks = []; G.aftermath = []; const p = { x: land.x + 300, y: land.y }; const c = cellOfPos(p.x, p.y); const h0 = G.dig ? G.dig[c] : 0; const depth = [];
  for (let i = 0; i < 200; i++) { craterAt(p.x + (rr() - 0.5) * 30, p.y + (rr() - 0.5) * 30, 9); if (i === 0 || i === 4 || i === 199) depth.push(+G.dig[c].toFixed(2)); }
  const pics = G.marks.filter((m) => m[1] === 'crater').length, pits = (G.aftermath || []).filter((a) => a.k === 'pit').length;
  scorch(G.tctx, p.x, p.y, 14, 5, 1); const kept = G.marks.filter((m) => m[1] === 'scorch').length; let min = 0; for (let i = 0; i < NCELLS; i++) min = Math.min(min, G.dig[i]);
  HEADLESS = true; return { depth, pics, pits, kept, min: +min.toFixed(2), max: -DIG_MAX };`);
ok(r.depth[0] < 0 && r.depth[2] <= r.depth[1] && r.min >= r.max && r.pics > 0 && r.pics <= 12 && r.pits === 0 && r.kept === 1,
  `terrain is not touched by any of this: 200 heavy shells on one spot still dig the ground every time (depth at the centre ${r.depth.join(' -> ')} px after 1, 5 and 200; the game's own limit is ${r.max}); their craters stay for good, never as fading items (${r.pits}), but only ${r.pics} pictures of them are painted there (3 a patch of ground; Round 2 painted all 200). A ruin's or burnt tree's scorch is still kept for good (${r.kept})`);
// --- 13 Changing the setting ----------------------------------------------------------------------------------------------
const FILL = `var fill = () => { G.aftermath = []; G.t = 1000; const data = (k) => (k === 'wreck' ? { p: 1, life: 900, ty: 'mtank', f: 'allies', face: 0, tface: 0, s: 1, burn: 0 } : { p: 1, life: 900 });
    for (let i = 0; i < 9000; i++) { const k = Object.keys(AM_CAP)[i % 10], near = i % 2; amPut(k, near ? land.x + (rr() - 0.5) * 100 : CELL * 12 + rr() * (WORLD - CELL * 24), near ? land.y + (rr() - 0.5) * 100 : CELL * 12 + rr() * (WORLD - CELL * 24), G.t, 0, data(k)); }
    G.t += 3; amTick(0.5); return (G.aftermath || []).filter((a) => !a.retired).length; };
  var settle = (to, spawn) => { const c0 = canon(); amSetLevel(to); const out = { n0: (G.aftermath || []).filter((a) => !a.retired).length, steps: [], worstGo: 0, hard: 0, done: -1 };
    for (let s = 0; s < 80; s++) { const before = (G.aftermath || []).filter((a) => !a.retired).length; G.t += 0.5; if (spawn) for (let q = 0; q < 6; q++) amPut(['blood', 'debris', 'scar'][q % 3], land.x + (rr() - 0.5) * 100, land.y + (rr() - 0.5) * 100, G.t, 0, { p: 1, life: 900 }); amTick(0.5);
      const live = (G.aftermath || []).filter((a) => !a.retired).length; out.worstGo = Math.max(out.worstGo, before - live); out.hard = Math.max(out.hard, G.aftermath.length); if (s % 4 === 3) out.steps.push(live); if (out.done < 0 && !capsOk().length) out.done = (s + 1) / 2; }
    out.n1 = (G.aftermath || []).filter((a) => !a.retired).length; out.bad = capsOk(); out.state = canonDiff(c0, canon()).join(); return out; };`;
run = world({ map: 'bluffs' }); run(LIB); run(FILL);
const T = {};
for (const [from, to, spawn] of [['high', 'standard', 0], ['high', 'low', 0], ['standard', 'low', 0], ['low', 'high', 0], ['high', 'low', 1], ['standard', 'off', 0]]) {
  T[from + '>' + to + (spawn ? '+' : '')] = J(run, `amSetLevel('${from}'); const full = fill(); const r = settle('${to}', ${spawn}); r.full = full; r.hardCap = AM_HARD; return r;`);
}
const down = (k) => { const x = T[k]; return x.done >= 0 && !x.bad.length && x.n1 < x.n0 && x.hard <= x.hardCap && x.state === 'G.t'; };
const tell = (k) => { const x = T[k]; return `${x.n0} -> ${x.n1} items, within the new caps after ${x.done} s, at most ${x.worstGo} starting to fade in any half second, list never above ${x.hard} (limit ${x.hardCap})`; };
ok(down('high>standard') && T['high>standard'].worstGo < T['high>standard'].n0 * 0.2, `High to Standard, no more deaths: ${tell('high>standard')}`);
ok(down('high>low') && T['high>low'].worstGo < T['high>low'].n0 * 0.2, `High to Low, no more deaths: ${tell('high>low')} (every 2 s: ${T['high>low'].steps.slice(0, 8).join(', ')}...)`);
ok(down('standard>low'), `Standard to Low, no more deaths: ${tell('standard>low')}`);
ok(T['low>high'].n1 === T['low>high'].n0 && !T['low>high'].bad.length && T['low>high'].state === 'G.t', `Low to High: nothing is taken away (${T['low>high'].n0} -> ${T['low>high'].n1}); the higher caps fill as the battle goes on`);
ok(T['high>low+'].done >= 0 && !T['high>low+'].bad.length && T['high>low+'].hard <= T['high>low+'].hardCap && T['high>low+'].state === 'G.t', `High to Low while the fighting goes on (twelve new candidates a second in one place): ${tell('high>low+')}`);
ok(T['standard>off'].n1 === 0, `Standard to off (tests only): everything goes (${T['standard>off'].n0} -> ${T['standard>off'].n1})`);
ok(Object.values(T).every((x) => x.state === 'G.t'), 'none of the six transitions changes anything in the canonical gameplay state but the clock the test itself advanced (the full battles at changing settings are in cosmetic-isolation.js, "cycle")');
// --- 14 Surfaces ----------------------------------------------------------------------------------------------------------
const SURF = `var surf = () => { amSetLevel('high'); G.aftermath = []; G.t = 50; const cells = { deck: [], water: [], shoreLand: [], shoreWater: [], cliff: [], high: [], bld: [], ford: [] };
    for (let c = 0; c < NCELLS; c++) { const x = c % MAP, y = Math.floor(c / MAP), t = G.terr[c], ford = !!(G.ford && G.ford[c]); if (x < 2 || y < 2 || x > MAP - 3 || y > MAP - 3) continue;
      const nb = [c - 1, c + 1, c - MAP, c + MAP], wet = (k) => G.terr[k] >= 4 && !(G.terr[k] === 5 && !(G.ford && G.ford[k]));
      if (G.bld[c]) cells.bld.push(c); else if (ford) cells.ford.push(c); else if (t === 5) cells.deck.push(c); else if (t >= 4) { cells.water.push(c); if (nb.some((k) => !wet(k) && !G.bld[k])) cells.shoreWater.push(c); }
      else if (G.cliff && G.cliff[c]) cells.cliff.push(c); else { if (nb.some(wet)) cells.shoreLand.push(c); if (G.hgt && G.hgt[c] > 6) cells.high.push(c); } }
    const tryAt = (list, n, edge) => { let got = 0, tried = 0; for (let i = 0; i < list.length && tried < n; i += Math.max(1, Math.floor(list.length / n))) { const p = cellCenter(list[i]); tried++;
        for (const [dx, dy] of edge ? [[-11, -11], [11, -11], [-11, 11], [11, 11]] : [[0, 0]]) for (const k of ['blood', 'debris', 'scorch', 'scar', 'wreck']) if (amPut(k, p.x + dx, p.y + dy, G.t, 0, k === 'wreck' ? { p: 1, life: 200, ty: 'mtank', f: 'allies', face: 0, tface: 0, s: 1, burn: 0 } : { p: 1, life: 200 })) got++; G.aftermath = []; amIdx = null; } return [got, tried]; };
    const out = { n: {} }; for (const k in cells) { out.n[k] = cells[k].length; out[k] = tryAt(cells[k], 40, k === 'deck' || k === 'shoreLand'); } return out; };`;
const maps = JSON.parse(world()('JSON.stringify(Object.keys(MAPS))'));
const rows = [];
for (const m of maps) { run = world({ map: m }); run(LIB); run(SURF); const x = J(run, 'return surf();'); x.map = m; rows.push(x); }
const wet = rows.every((x) => x.water[0] === 0 && x.shoreWater[0] === 0 && x.bld[0] === 0 && x.ford[0] === 0 && x.cliff[0] === 0);
const dry = rows.every((x) => (x.n.deck === 0 || x.deck[0] > 0) && (x.n.shoreLand === 0 || x.shoreLand[0] > 0) && (x.n.high === 0 || x.high[0] > 0));
ok(wet && dry, `surfaces on all ${maps.length} maps (${maps.join(', ')}): nothing is ever kept on open water, on the water cell against a shore, under a structure, in a ford or on a cliff's face (0 of ${rows.reduce((s, x) => s + (x.water[1] + x.shoreWater[1] + x.bld[1] + x.ford[1] + x.cliff[1]) * 5, 0)} candidates); bridge decks (tried at the centre and at all four corners of each deck cell), the last land cell before the water and raised ground take them`);
const cb = rows.find((x) => x.map === 'bluffs');
console.log(`     Copper Bluffs: deck cells ${cb.n.deck} (kept ${cb.deck[0]}), water ${cb.n.water} (${cb.water[0]}), shore land ${cb.n.shoreLand} (${cb.shoreLand[0]}), shore water ${cb.n.shoreWater} (${cb.shoreWater[0]}), cliff face ${cb.n.cliff} (${cb.cliff[0]}), raised ground ${cb.n.high} (${cb.high[0]})`);
// A span shot down: what lay on it goes, nothing new is kept there, the water under it takes nothing.
let span = null;
for (const m of maps) { run = world({ map: m }); run(LIB); const n = J(run, 'return (G.spans || []).filter((s) => s.alive).length;'); if (n) { span = m; break; } }
if (span) {
  r = J(run, `amSetLevel('high'); G.aftermath = []; G.t = 50; const s = G.spans.find((x) => x.alive), pts = s.cells.map(cellCenter); const deckBefore = s.cells.every((c) => G.terr[c] === 5);
    for (const p of pts) for (const k of ['blood', 'debris', 'scar', 'scorch', 'wreck']) amPut(k, p.x, p.y, G.t, 0, k === 'wreck' ? { p: 1, life: 400, ty: 'mtank', f: 'allies', face: 0, tface: 0, s: 1, burn: 0 } : { p: 1, life: 400 });
    const on = G.aftermath.length; breakSpan(s, null); G.t += 1; amTick(0.5); const after = G.aftermath.filter((a) => pts.some((p) => Math.hypot(a.x - p.x, a.y - p.y) < 2)).length;
    let again = 0; for (const p of pts) for (const k of ['blood', 'debris', 'scar', 'wreck']) if (amPut(k, p.x, p.y, G.t, 0, k === 'wreck' ? { p: 1, life: 400, ty: 'mtank', f: 'allies', face: 0, tface: 0, s: 1, burn: 0 } : { p: 1, life: 400 })) again++;
    return { on, after, again, deckBefore, cells: s.cells.length, terrAfter: [...new Set(s.cells.map((c) => G.terr[c]))].join() };`);
  ok(r.on > 0 && r.after === 0 && r.again === 0, `a bridge span shot down (map "${span}", ${r.cells} cells): the ${r.on} items lying on it go with it at the next sweep (${r.after} left), and nothing new is kept over the gap (${r.again}): no wreck or blood hangs over a missing span`);
} else console.log('     (no map on this branch has a span that can be shot down: skipped)');
console.log(fails ? 'FAIL' : 'PASS'); process.exit(fails ? 1 : 0);
