// Structures only on level ground (docs/NOTES.md "Structures only on level ground"). Headless, every map at full team size:
//  1. rules: every spot canPlace allows side 0 for a
//     Power Plant is level (levelSite), and some spots in reach are refused only for their slope (where the map has any);
//     an MCV unpacks only onto level ground (deploySpot);
//  2. the computer: a Hard computer-only battle of [minutes] (default 10): no structure on a slope, every side builds a base.
// node tools/sim/level-ground.js <repo> [minutes=10] [maps,comma-separated]. Ends PASS or FAIL.
const vm = require('vm');
const [root, mins = '10', only] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
const maps = only ? only.split(',') : vm.runInContext('Object.keys(MAPS).filter((k) => !MAPS[k].hidden)', headless.load());
const F = ['allies', 'soviets', 'rebels'];
let fail = 0;
for (const map of maps) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  const n = 2 * run(`MAPS['${map}'].teamSize || 1`);
  const sides = JSON.stringify([...Array(n)].map((_, i) => ({ faction: F[i % 3], ally: i % 2, ai: true, diff: 'hard' })));
  run(`newWorld('allies', 'hard', 4242, 0, false, '${map}', ${sides}); for (const t of G.teams) t.auto = true; G.me = -1; G.__wait = G.teams.map(() => 0); 0`);
  // 1. Rules, before anything is built beyond the yards: every spot in reach of side 0's yard.
  const rules = JSON.parse(run(`(() => {
    const t = G.teams[0], d = BUILD_DEFS.power; let ok = 0, bad = 0, slopeOnly = 0;
    const real = levelSite;
    for (let cy = 1; cy < MAP - 4; cy++) for (let cx = 1; cx < MAP - 4; cx++) {
      const a = canPlace(t, 'power', cx, cy, 0);
      if (a) { ok++; if (!real(cx, cy, d.w, d.h)) bad++; continue; }
      levelSite = () => true; const b = canPlace(t, 'power', cx, cy, 0); levelSite = real;
      if (b) slopeOnly++;
    }
    // an MCV on a slope (if the map has one near side 0): it unpacks onto level ground or not at all
    let mcv = 'no slope near', y0 = G.entities.find((e) => e.kind === 'bld' && e.team === 0);
    for (let r = 8; r < 30 && mcv === 'no slope near'; r++) for (let k = 0; k < 32; k++) {
      const x = (y0.cx + 1.5 + Math.cos(k / 5.1) * r) * CELL, y = (y0.cy + 1.5 + Math.sin(k / 5.1) * r) * CELL, c = cellOfPos(x, y);
      if (!inMap(cellX(c), cellY(c)) || G.block[c] || levelSite(cellX(c) - 1, cellY(c) - 1, 3, 3)) continue;
      const u = addUnit('mcv', t, x, y), s = deploySpot(u); u.alive = false;
      mcv = !s ? 'refused' : levelSite(s.cx, s.cy, BUILD_DEFS.cy.w, BUILD_DEFS.cy.h) ? 'level spot' : 'SLOPE'; break;
    }
    return JSON.stringify({ ok, bad, slopeOnly, mcv });
  })()`));
  // 2. The computer builds.
  let err = null;
  try {
    for (let i = 0; i < +mins * 60 * 30 && !run('G.over'); i++) {
      ctx.get('update')(1 / 30);
      if (i % 30 === 0) run(`G.teams.forEach((t, k) => { const q = t.queues.structure; if (q && q.ready) G.__wait[k]++; })`);
    }
  } catch (e) { err = e.stack.split('\n').slice(0, 3).join(' | '); }
  const sidesR = JSON.parse(run(`JSON.stringify(G.teams.map((t, k) => { const bs = G.entities.filter((e) => e.alive && e.kind === 'bld' && e.team === k && !e.def.water); return { f: t.faction, b: bs.length, slope: bs.filter((b) => !levelSite(b.cx, b.cy, b.w, b.h)).length, waitS: G.__wait[k] }; }))`));
  const bad = err || rules.bad || rules.mcv === 'SLOPE' || sidesR.some((s) => s.slope || s.b < 8);
  if (bad) fail++;
  console.log((bad ? 'FAIL ' : 'ok   ') + map, n + ' sides', JSON.stringify(rules), JSON.stringify(sidesR), err || '');
}
console.log(fail ? `FAIL (${fail} maps)` : 'PASS');
process.exit(fail ? 1 : 0);
