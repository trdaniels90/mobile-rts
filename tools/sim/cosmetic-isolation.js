// Cosmetic effects must not change the battle (review Round 2, blocker 2): the same seeded battle run with the Battlefield
// Effects setting off, Low, Standard and High must be the same battle, step for step.
//   node tools/sim/cosmetic-isolation.js <repo> [scenarios,comma] [seconds]
// In the browser (Playwright), because the trees and the ground only exist there. One fresh page per setting; in it each
// scenario is one synchronous run (no frame is drawn inside a run): Math.random seeded and counted, the cosmetic generators
// reset, the world made, units staged, orders given, then `seconds` of update(1/30), a checksum every second.
//
// What is compared (Round 3, section 6): the WHOLE canonical gameplay state of tools/sim/lib/canon.js, exact, every second:
// every key of G that is not listed there as cosmetic (with the reason), every field of every entity (one hash per field, so
// a difference names the field), the trees, and the game's random generator (how many draws, and its internal state).
// Settings: off, Low, Standard, High, and "cycle" (the setting changed every 6 s in mid-battle: High, Low, Standard, off...).
// The wall clock is stood still for the run (world.js clockFix, the game's own switch for "the same battle on every machine"):
// path finding stops for the step once it has used PATH_MS of real time, so on a busy machine two runs of one battle can
// differ whatever the effects setting. That budget is upstream's and is not changed here.
// The end-of-battle screen (hooks.gameOver) is switched off in the page: a scenario that wipes a side out would start it.
// Prints, per scenario: agreement, deaths, what was left at each setting; on a difference, the second and the sections.
const { chromium } = require('playwright');
const root = process.argv[2], only = (process.argv[3] || '').split(',').filter(Boolean), SEC = +(process.argv[4] || 75);
const LEVELS = ['off', 'low', 'standard', 'high', 'cycle'], CYCLE = ['high', 'low', 'standard', 'off'];
const { CANON_SRC } = require(root + '/tools/sim/lib/canon.js');
const PAGE = () => {
  window.__iso = {};
  const I = window.__iso;
  I.sum = () => { const c = canon(); c.rng = I.draws + ':' + I.rngState(); return c; };
  I.seed = (s) => { clockFix = 0;   /* path finding's time budget is by the wall clock (world.js PATH_MS): stood still, a busy machine cannot move a path to a later step */ I.draws = 0; I.rngState = () => s; Math.random = () => { I.draws++; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  I.world = (map, faction, sides) => {
    newWorld(faction || 'allies', 'normal', 5, 0, false, map || 'lake', sides || null);
    for (const t of G.teams) { t.isAI = false; t.auto = false; }
    for (const f of G.fog) f.fill(1);
    for (const u of G.entities) if (u.kind === 'unit') u.alive = false;
    G.entities = G.entities.filter((e) => e.alive);
  };
  I.clear = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!passableAt(x + i * CELL, y + j * CELL)) return false; return true; };
  I.field = () => { const a = buildingsOf(0)[0], b = buildingsOf(1)[0];
    for (let k = 0.3; k < 0.7; k += 0.01) for (let s = -12; s <= 12; s += 2) { const L = Math.hypot(b.x - a.x, b.y - a.y), x = a.x + (b.x - a.x) * k - (b.y - a.y) / L * s * CELL, y = a.y + (b.y - a.y) * k + (b.x - a.x) / L * s * CELL; if (I.clear(x, y, 7)) return { x, y }; }
    return { x: a.x, y: a.y }; };
  // Open ground with trees close by: a clear 5-cell square with the most trees within 5 cells of it.
  I.byTrees = () => { const T = G.ground.trees; let best = null, bn = 0;
    for (let i = 0; i < T.length; i += 5) for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) { const x = T[i].x + dx * CELL, y = T[i].y + dy * CELL; if (x < CELL * 8 || y < CELL * 8 || x > WORLD - CELL * 8 || y > WORLD - CELL * 8 || !I.clear(x, y, 3)) continue;
      let n = 0; for (const t of T) if (Math.hypot(t.x - x, t.y - y) < CELL * 5) n++; if (n > bn) { bn = n; best = { x, y, trees: n }; } }
    return best; };
  I.put = (type, side, n, at, dx, dy) => { const out = []; for (let i = 0; i < n; i++) { const u = addUnit(type, G.teams[side], at.x + dx + (i % 6) * 13, at.y + dy + Math.floor(i / 6) * 13); setGuard(u, u.x, u.y); out.push(u); } return out; };
  I.SC = {
    infantry: () => { I.world(); const f = I.field(); const a = I.put('rifle', 0, 24, f, -110, -20).concat(I.put('grenadier', 0, 6, f, -110, 40)), b = I.put('rifle', 1, 24, f, 70, -20).concat(I.put('flamer', 1, 6, f, 70, 40)); commandAttackMove(a, f.x + 80, f.y); commandAttackMove(b, f.x - 80, f.y); },
    vehicles: () => { I.world(); const f = I.field(); const a = I.put('mtank', 0, 14, f, -120, -20).concat(I.put('ltank', 0, 6, f, -120, 30)), b = I.put('htank', 1, 10, f, 70, -20).concat(I.put('btr', 1, 6, f, 70, 30)); commandAttackMove(a, f.x + 80, f.y); commandAttackMove(b, f.x - 80, f.y); },
    trees: () => { I.world(); const f = I.byTrees(); const T = G.ground.trees, b = [];
      // The defenders parked right beside trees, so the blasts that kill them reach the wood.
      for (const t of T) { if (b.length >= 8 || Math.hypot(t.x - f.x, t.y - f.y) > CELL * 6) continue; for (const [dx, dy] of [[14, 0], [-14, 0], [0, 14], [0, -14]]) if (passableAt(t.x + dx, t.y + dy) && !b.some((u) => Math.hypot(u.x - t.x - dx, u.y - t.y - dy) < 12)) { const u = addUnit('ltank', G.teams[1], t.x + dx, t.y + dy); setGuard(u, u.x, u.y); u.hp = Math.min(u.hp, 120); b.push(u); break; } }
      I.note = 'trees within 5 cells: ' + f.trees + ', defenders beside trees: ' + b.length; const a = I.put('mtank', 0, 10, f, -30, -15); commandAreaAttack(a, b); },
    artillery: () => { I.world(); const f = I.field(); const a = I.put('arty', 0, 6, f, -150, 0).concat(I.put('rifle', 0, 8, f, -90, 0)), b = I.put('rifle', 1, 18, f, 60, -10).concat(I.put('v2rl', 1, 4, f, 130, 0)); commandAttackMove(a, f.x - 40, f.y); commandAttackMove(b, f.x - 60, f.y); },
    buildings: () => { I.world(); const e = buildingsOf(1); for (const b of e) b.hp = Math.min(b.hp, 400); const cy = e[0]; let at = null; for (let r = 5; r < 14 && !at; r++) for (let k = 0; k < 16 && !at; k++) { const x = cy.x + Math.cos(k / 16 * 6.283) * r * CELL, y = cy.y + Math.sin(k / 16 * 6.283) * r * CELL; if (I.clear(x, y, 2)) at = { x, y }; }
      const a = I.put('mtank', 0, 12, at, 0, 0); commandAttack(a, cy); I.put('rifle', 1, 8, at, 40, 40); },
    mixed: () => { I.world(); const f = I.field(); const a = I.put('mtank', 0, 12, f, -150, -50).concat(I.put('rifle', 0, 24, f, -130, 0), I.put('rocket', 0, 10, f, -130, 60), I.put('arty', 0, 4, f, -200, 0), I.put('heli', 0, 4, f, -200, 60));
      const b = I.put('htank', 1, 10, f, 80, -50).concat(I.put('rifle', 1, 24, f, 70, 0), I.put('flamer', 1, 8, f, 70, 60), I.put('v2rl', 1, 3, f, 150, 0), I.put('hind', 1, 4, f, 150, 60));
      for (const u of a.concat(b)) if (u.cls === 'air') { u.as = 'air'; u.alt = 40; }
      commandAreaAttack(a.filter((u) => u.cls !== 'air'), b); commandAttackMove(a.filter((u) => u.cls === 'air'), f.x + 80, f.y); commandAttackMove(b, f.x - 100, f.y); },
    // Vehicles destroyed at point-blank range, many at once: kept wrecks, some burning (smoke and fire effects on them).
    wrecks: () => { I.world(); const f = I.field(); const a = I.put('mtank', 0, 18, f, -70, -20), b = I.put('htank', 1, 14, f, 30, -20).concat(I.put('btr', 1, 6, f, 30, 30), I.put('v2rl', 1, 4, f, 60, 60)); for (const u of a.concat(b)) u.hp = Math.round(u.maxHp * 0.35); commandAttackMove(a, f.x + 60, f.y); commandAttackMove(b, f.x - 60, f.y); },
    // A battle fed for the whole run: every 5 s six more units a side walk into the same place (the ground there fills up).
    reinforce: () => { I.world(); const f = I.field(); const wave = (k) => { const a = I.put(k % 2 ? 'mtank' : 'rifle', 0, 6, f, -190, -30 + (k % 3) * 26).concat(I.put('arty', 0, 1, f, -230, 0)), b = I.put(k % 2 ? 'htank' : 'flamer', 1, 6, f, 150, -30 + (k % 3) * 26).concat(I.put('v2rl', 1, 1, f, 200, 0)); commandAttackMove(a, f.x + 20, f.y); commandAttackMove(b, f.x - 20, f.y); };
      wave(0); wave(1); I.tick = (sec) => { if (sec % 5 === 0) wave(sec / 5 + 2); }; },
    rebels: () => { I.world('lake', 'rebels', [{ faction: 'rebels', ally: 0 }, { faction: 'soviets', ally: 1 }]); const f = I.field(); const a = I.put('militia', 0, 20, f, -110, -20).concat(I.put('scrapjaw', 0, 6, f, -120, 40), I.put('mortar', 0, 4, f, -160, 0)), b = I.put('rifle', 1, 16, f, 70, -20).concat(I.put('htank', 1, 6, f, 80, 40)); commandAttackMove(a, f.x + 80, f.y); commandAttackMove(b, f.x - 80, f.y); },
  };
  I.run = (name, level, sec) => {
    // (a scenario can end the battle: one side wiped out. The game's end-of-battle screen is not part of what is measured, and its
    // delayed part ran after the next scenario had reset the world and threw. The battle itself is still compared to its last second.)
    hooks.gameOver = () => {};
    const sp = document.getElementById('splash'); if (sp) sp.remove();
    document.getElementById('menu').hidden = true;
    amSetLevel(level === 'cycle' ? CYCLE[0] : level); if (typeof cosReset === 'function') cosReset();
    I.seed(987654321); I.note = ''; I.tick = null; const cyc = level === 'cycle';
    I.SC[name]();
    let fxMax = 0; const sums = [], n0 = [G.teams[0].stats.lost, G.teams[1].stats.lost];
    for (let s = 0; s < sec; s++) { if (cyc && s % 6 === 0) amSetLevel(CYCLE[(s / 6) % 4]); if (I.tick) I.tick(s); for (let i = 0; i < 30; i++) update(1 / 30); sums.push(I.sum()); fxMax = Math.max(fxMax, G.effects.length); }
    const am = {}; for (const a of G.aftermath || []) am[a.k] = (am[a.k] || 0) + 1;
    const out = { sums, draws: I.draws, lost: [G.teams[0].stats.lost - n0[0], G.teams[1].stats.lost - n0[1]], aftermath: (G.aftermath || []).length, am, fx: fxMax, marks: G.marks.length, treesBurnt: Object.keys(G.treeFire || {}).length, note: I.note };
    G.paused = true;
    return out;
  };
};
(async () => {
  const b = await chromium.launch();
  const res = {};
  let names = null;
  for (const level of LEVELS) {
    const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
    const errs = []; p.on('pageerror', (e) => errs.push(e.message + ' ' + String(e.stack).split('\n').slice(1, 4).join(' ')));
    await p.goto('file://' + root + '/index.html');
    await p.waitForFunction(() => window.__ps && __ps.startGame, null, { timeout: 60000 });
    await p.addScriptTag({ content: CANON_SRC.replace(/\n0$/, '\n') + ';var CYCLE = ' + JSON.stringify(CYCLE) + ';' });
    await p.evaluate(PAGE);
    names = (await p.evaluate(() => Object.keys(__iso.SC))).filter((n) => !only.length || only.includes(n));
    for (const n of names) { (res[n] = res[n] || {})[level] = await p.evaluate(({ n, level, SEC }) => __iso.run(n, level, SEC), { n, level, SEC }); if (errs.length) res[n][level].errs = errs.splice(0); }
    await p.close();
  }
  await b.close();
  let ok = true;
  const diffOf = (a, b) => Object.keys(Object.assign({}, a, b)).filter((k) => a[k] !== b[k]).sort();
  let sections = 0;
  for (const n of names) {
    const ref = res[n].off, bad = [];
    sections = Math.max(sections, Object.keys(ref.sums[SEC - 1]).length);
    for (const level of LEVELS.slice(1)) {
      const s = res[n][level].sums; let at = -1, d = [];
      for (let k = 0; k < SEC && at < 0; k++) { d = diffOf(ref.sums[k], s[k]); if (d.length) at = k; }
      if (at >= 0) bad.push(`${level} differs from second ${at + 1} in: ${d.slice(0, 12).join(', ')}${d.length > 12 ? ' (+' + (d.length - 12) + ')' : ''}`);
    }
    const good = !bad.length && LEVELS.every((l) => !res[n][l].errs);
    ok = ok && good;
    console.log(`${good ? 'ok  ' : 'BAD '} ${n}: ${SEC} checkpoints x ${Object.keys(ref.sums[SEC - 1]).length} sections of state ${good ? 'identical at off, low, standard, high and cycling' : 'DIFFER'}; lost ${ref.lost.join(' + ')}; game draws ${ref.draws}; aftermath items ${LEVELS.map((l) => res[n][l].aftermath).join(' / ')}; effects at most ${LEVELS.map((l) => res[n][l].fx).join(' / ')}; marks ${LEVELS.map((l) => res[n][l].marks).join(' / ')}; trees burnt ${ref.treesBurnt}${ref.note ? '; ' + ref.note : ''}`);
    for (const b of bad) console.log('     ' + b);
    for (const l of LEVELS) if (res[n][l].errs) console.log('     errors at ' + l + ': ' + res[n][l].errs.slice(0, 2).join(' | ').slice(0, 900));
  }
  console.log('sections compared: ' + Object.keys(res[names[0]].off.sums[SEC - 1]).sort().join(' '));
  console.log(JSON.stringify(Object.fromEntries(names.map((n) => [n, Object.fromEntries(LEVELS.map((l) => [l, { last: Object.values(res[n][l].sums[SEC - 1]).join('').length, draws: res[n][l].draws, lost: res[n][l].lost, am: res[n][l].am, marks: res[n][l].marks }]))]))));
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
