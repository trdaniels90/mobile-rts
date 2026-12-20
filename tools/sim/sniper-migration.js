// Sniper saves across the two development histories (release candidate 2.10, owner 2026-12-20): the Sniper is the Allied General
// Rank III choice, $700, at most 5 alive or queued. Public 2026.12.18 had no limit, 2026.12.17.3 and before had the research and the
// Scout Marksman. A save made by each older game is loaded here: every Sniper (and Marksman, as a Sniper) is kept unaltered, queued
// ones still come out, new training is refused until alive and queued fall below 5. Then the other way: a save from this game loaded
// by each older game.
//   node tools/sim/sniper-migration.js <repo> [--from <name>=<older repo root> ...]
// With no --from it runs the built-in cases only (an older save is imitated in this game's code). With --from, the older game's own
// code makes the save (git worktree add <dir> origin/main; ... 39b221c5 for 2026.12.17.3; ... p2.9-checkpoint). Headless, PASS or FAIL.
const vm = require('vm'), path = require('path');
const root = path.resolve(process.argv[2]);
const from = []; for (let i = 3; i < process.argv.length; i++) if (process.argv[i] === '--from') { const [n, r] = process.argv[++i].split('='); from.push({ name: n, root: path.resolve(r) }); }
const load = (r) => { const ctx = require(r + '/server/headless.js').load(); return (s) => vm.runInContext(s, ctx); };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

// A battle with a Barracks and power for both sides (the same in every version of the game).
const BASE = `newWorld('allies', 'normal', 9); G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; t.credits = 50000; }
  var place = (team, type) => { const cy = buildingsOf(team.id).find((b) => b.type === 'cy'); for (let d = 3; d < 30; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (canPlace(team, type, cy.cx + dx, cy.cy + dy, 0)) { const b = addBuilding(type, team, cy.cx + dx, cy.cy + dy); b.buildT = 1; return b; } };
  for (const t of G.teams) for (const b of ['power', 'power', 'barracks', 'refinery', 'power']) place(t, b); updatePower();
  var A = G.teams[0], bk = buildingsOf(0).find((b) => b.type === 'barracks');
  var put = (type, n) => { for (let i = 0; i < n; i++) { const u = addUnit(type, A, bk.x - 80 + (i % 4) * 22, bk.y + 90 + Math.floor(i / 4) * 22); u.hp = Math.round(u.hp * (0.5 + 0.05 * i)); u.xp = i * 3; } };
  var queue = (type, n) => { for (let i = 0; i < n; i++) { const it = { type, progress: i ? 0 : 0.4, paid: i ? 0 : 280 }; (A.queues.infantry = A.queues.infantry || []).push(it); } };
  0`;
// What a save holds of its Allied soldiers: id, type, health, place, experience; and the infantry queue.
const PRINT = `JSON.stringify({ units: G.entities.filter((e) => e.alive && e.kind === 'unit' && e.team === 0 && ['sniper', 'marksman'].includes(e.type)).map((e) => [e.id, e.type, Math.round(e.hp), Math.round(e.x), Math.round(e.y), e.xp | 0]).sort((a, b) => a[0] - b[0]),
  queue: (G.teams[0].queues.infantry || []).map((q) => q.type) })`;
const save = (run) => run(`JSON.stringify({ st: SaveGame.freeze(G), size: MAP, v: typeof VERSION === 'string' ? VERSION : '?' })`);

// Load a save into this game and check the rule.
function check(name, json, expect) {
  const run = load(root);
  run(`var __s = ${json}; SaveGame.adopt(__s.st, __s.size); var A = G.teams[0]; 0`);
  const after = JSON.parse(run(PRINT));
  const snip = after.units.filter((u) => u[1] === 'sniper').length, q = after.queue.filter((t) => t === 'sniper').length;
  ok(after.units.length === expect.units.length && after.units.every((u, i) => u[0] === expect.units[i][0] && u[1] === 'sniper' && u[2] === expect.units[i][2] && u[3] === expect.units[i][3] && u[4] === expect.units[i][4] && u[5] === expect.units[i][5]),
    `${name}: all ${expect.units.length} kept, same ids, health, places and experience` + (expect.units.some((u) => u[1] === 'marksman') ? ' (Marksmen as Snipers)' : ''));
  ok(after.queue.join() === expect.queue.map((t) => (t === 'marksman' ? 'sniper' : t)).join(), `${name}: the queue kept (${after.queue.join() || 'empty'})`);
  ok(run(`genHas(A, 'sniper') && available(A, 'sniper') && !A.upgrades.sniper`), `${name}: the Sniper choice held (General Rank III), trainable in principle`);
  const total = snip + q;
  if (total >= 5) ok(run(`startProduction(A, 'sniper')`) === 'limit', `${name}: ${snip} alive + ${q} queued: new training refused (limit)`);
  else ok(run(`startProduction(A, 'sniper') === null && (A.queues.infantry.pop(), true)`), `${name}: ${snip} alive + ${q} queued, under 5: one more may be trained`);
  // The queue still delivers (the limit is checked only when an order is placed).
  if (q) {
    run(`A.credits = 50000; for (let i = 0; i < 400 && (A.queues.infantry || []).some((x) => x.type === 'sniper'); i++) update(0.25); 0`);
    const n = JSON.parse(run(PRINT)).units.length;
    ok(n === snip + q, `${name}: the ${q} queued Sniper(s) trained all the same (${n} alive)`);
  }
  // Losses bring it under 5 (down to 3, or as many as there are): training opens again, and only up to 5.
  const left = JSON.parse(run(`(() => { const s = G.entities.filter((e) => e.alive && e.team === 0 && e.type === 'sniper'); for (let i = 0; i < s.length - 3; i++) kill(s[i], null); update(0.05); A.queues.infantry.length = 0;
    const alive = G.entities.filter((e) => e.alive && e.team === 0 && e.type === 'sniper').length, r = []; for (let i = 0; i < 6 - alive; i++) r.push(startProduction(A, 'sniper')); return JSON.stringify({ alive, r }); })()`));
  const room = 5 - left.alive;
  ok(left.r.slice(0, room).every((x) => x === null) && left.r[room] === 'limit', `${name}: ${left.alive} left: ${room} more allowed, the next refused ${JSON.stringify(left.r)}`);
}

// 1 Built-in cases, made in this game's code by hand (what the older games left in G).
{
  // Public 2026.12.18: the choice, 8 alive and 3 queued (no limit then).
  const run = load(root); run(BASE); run(`genXp(A, 80); spendPoint(A, 'sniper'); put('sniper', 8); queue('sniper', 3); 0`);
  check('imitated 2026.12.18 (8 alive, 3 queued)', save(run), JSON.parse(run(PRINT)));
  // 2026.12.17.3 and before: the research finished, 2 Snipers and 5 Scout Marksmen; one Marksman queued. GONE turns them into Snipers.
  const r2 = load(root); r2(BASE); r2(`A.upgrades.sniper = true; delete A.gen; put('sniper', 2); 0`);
  const j = JSON.parse(save(r2)), exp = JSON.parse(r2(PRINT));
  // Turn one saved Sniper into a Scout Marksman in the encoded state (its type and its UNIT_DEFS reference), as a 2026.12.17.3 save holds it.
  const nodes = JSON.parse(j.st); let n = 0;
  for (const o of nodes) if (o && !Array.isArray(o) && o.type === 'sniper' && o.kind === 'unit' && n < 1) {
    o.type = 'marksman'; for (const k in o) if (o[k] && o[k].$s && o[k].$s[0] === 'UNIT_DEFS' && o[k].$s[1] === 'sniper') o[k] = { $s: ['UNIT_DEFS', 'marksman'].concat(o[k].$s.slice(2)) };
    n++;
  }
  j.st = JSON.stringify(nodes);
  ok(n === 1, 'imitated 2026.12.17.3: a Marksman written into the save');
  check('imitated 2026.12.17.3 (research, a Marksman)', JSON.stringify(j), exp);
}

// 2 Saves made by the older games' own code.
for (const f of from) {
  const run = load(f.root); run(BASE);
  const research = run(`!!(UPGRADES.sniper)`), marks = run(`!!UNIT_DEFS.marksman`), cap = run(`UNIT_DEFS.sniper.max || 0`);
  if (research) run(`A.upgrades.sniper = true; 0`); else run(`genXp(A, 80); spendPoint(A, 'sniper'); 0`);
  if (marks) run(`genXp(A, 80); spendPoint(A, 'marksman'); put('marksman', 4); 0`);
  if (cap) { run(`put('sniper', ${cap - 1}); 0`); run(`startProduction(A, 'sniper'); 0`); }
  else { run(`put('sniper', 8); 0`); for (let i = 0; i < 3; i++) run(`startProduction(A, 'sniper')`); }
  const exp = JSON.parse(run(PRINT)), v = run(`VERSION`);
  console.log(`-- ${f.name} (${v}): research ${research}, Marksman ${marks}, limit ${cap || 'none'}; ${exp.units.length} soldiers, queue ${exp.queue.join() || 'empty'}`);
  check(`${f.name} save`, save(run), exp);
}

// 3 The other way: a save from this game loaded by each older game (a player who goes back after an update is rolled back).
for (const f of from) {
  const run = load(root); run(BASE); run(`genXp(A, 80); spendPoint(A, 'sniper'); put('sniper', 4); startProduction(A, 'sniper'); 0`);
  const exp = JSON.parse(run(PRINT)), json = save(run);
  const old = load(f.root);
  let err = null; try { old(`var __s = ${json}; SaveGame.adopt(__s.st, __s.size); 0`); } catch (e) { err = String(e).slice(0, 160); }
  ok(!err, `this game's save loads in ${f.name}${err ? ': ' + err : ''}`);
  if (err) continue;
  const got = JSON.parse(old(PRINT));
  ok(got.units.length === exp.units.length && got.units.every((u, i) => u[0] === exp.units[i][0] && u[2] === exp.units[i][2]), `${f.name}: the ${exp.units.length} Snipers kept`);
  ok(got.queue.join() === exp.queue.join(), `${f.name}: the queue kept (${got.queue.join()})`);
  const research = old(`!!(UPGRADES.sniper)`);
  if (research) ok(old(`!available(G.teams[0], 'sniper')`), `${f.name}: (expected there) the Sniper is research again, so it is not trainable until researched; existing ones kept`);
  else ok(old(`available(G.teams[0], 'sniper')`), `${f.name}: the Sniper choice held and trainable`);
  old(`for (let i = 0; i < 300; i++) update(0.25); 0`);
  ok(old(`G.entities.filter((e) => e.alive && e.team === 0 && e.type === 'sniper').length`) >= exp.units.length, `${f.name}: it plays on for 75 s`);
}
console.log(fails ? `FAIL (${fails})` : 'PASS'); process.exit(fails ? 1 : 0);
