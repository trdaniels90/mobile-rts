// A save made by the game before research and General Rank (an older checkout), loaded by this one. Headless, PASS or FAIL.
//   node tools/sim/old-save.js <repo> <old checkout> [faction]
// In the old checkout: an Allied battle with the Comanche research under way at the Tech Center (one research per side, team.research)
// and some units; frozen with its SaveGame.freeze. Here: thawed and adopted, then played on for 70 s: the research moves to the
// Helicopter Base's queue with its progress and money spent kept, and finishes; General Rank starts at rank 1 with 1 point; no errors.
const vm = require('vm');
const [root, old] = process.argv.slice(2);
let fails = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
const prep = `
  for (const t of G.teams) { t.isAI = false; t.auto = false; } var A = G.teams[0];
  var place = (team, type) => { const cy = buildingsOf(team.id).find((b) => b.type === 'cy');
    for (let d = 3; d < 40; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) { const x = cy.cx + dx, y = cy.cy + dy;
      if (canPlace(team, type, x, y, 0)) { const b = addBuilding(type, team, x, y); b.buildT = 1; updatePower(); return b; } } return null; };
  var step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); };`;
const O = require(old + '/server/headless.js').load(), orun = (x) => vm.runInContext(x, O);
orun(`newWorld('allies', 'normal', 7, 0, false, 'bridge', [{ faction: 'allies', ally: 0, ai: false }, { faction: 'soviets', ally: 1, ai: false }]); ${prep}
  for (const t of ['power', 'power', 'power', 'refinery', 'factory', 'dome', 'tech', 'helipad']) place(A, t);
  A.credits = 20000; for (const u of G.entities.filter((e) => e.kind === 'unit' && e.cls === 'air')) u.alive = false;
  var r0 = startResearch(A, 'comanche'); step(20); 0`);
const before = JSON.parse(orun(`JSON.stringify({ r0, research: A.research, labs: A.labs || null, gen: A.gen || null, credits: Math.round(A.credits), t: G.t })`));
console.log('  old game: ' + JSON.stringify(before));
ok(before.r0 === null && before.research && before.research.id === 'comanche' && before.research.progress > 0.1 && !before.labs && !before.gen, 'the old checkout: Comanche under way in team.research, no labs, no General Rank');
const state = orun('SaveGame.freeze(G)');
const N = require(root + '/server/headless.js').load(), run = (x) => vm.runInContext(x, N);
N.__state = state;
run(`newWorld('allies', 'normal', 7, 0, false, 'bridge'); SaveGame.adopt(__state, MAP); 0`);
const r = JSON.parse(run(`${prep}
  var L = labsOf(A), e = Object.entries(L)[0], b = e && G.byId.get(+e[0]);
  JSON.stringify({ n: Object.keys(L).length, key: e && e[0], at: b && b.type, lab: e && e[1], research: A.research, gen: genOf(A), credits: Math.round(A.credits) })`));
console.log('  loaded here: ' + JSON.stringify(r));
ok(r.n === 1 && r.at === 'helipad' && r.lab.id === 'comanche' && Math.abs(r.lab.progress - before.research.progress) < 1e-9 && Math.abs(r.lab.spent - before.research.spent) < 1e-6 && !r.research,
  'loaded: the research moved to the Helicopter Base\'s queue (by building), progress and money spent kept');
ok(r.gen.rank === 1 && r.gen.pts === 1 && r.gen.xp === 0, 'General Rank starts at rank 1 with 1 point');
ok(run(`G.pace === 'control' && GEN.xp.join() === '30,75,140,230'`), 'pacing: an old save plays at control (30/75/140/230 XP)');
let err = null;
try { run('step(70); 0'); } catch (e) { err = e.message; }
ok(!err && run(`hasUpgrade(A, 'comanche') && Object.keys(labsOf(A)).length === 0`), `played on 70 s: the Comanche research finished${err ? ' ERROR ' + err : ''}`);
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exitCode = fails ? 1 : 0;
