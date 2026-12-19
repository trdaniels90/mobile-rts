// The Sniper as a General Rank choice (Phase 2.6/2.7, owner): single player and online alike, the computer's purchase, the limit of 5
// (queued ones count), old saves, no Barracks research left. Headless, PASS or FAIL.   node tools/sim/sniper-general.js <repo>
const vm = require('vm'), fs = require('fs'), path = require('path'); const root = path.resolve(process.argv[2]);
const load = () => { const ctx = require(root + '/server/headless.js').load(); return (s) => vm.runInContext(s, ctx); };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const base = `for (const t of G.teams) { t.isAI = false; t.auto = false; t.credits = 50000; }
  var place = (team, type) => { const cy = buildingsOf(team.id).find((b) => b.type === 'cy'); for (let d = 3; d < 30; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (canPlace(team, type, cy.cx + dx, cy.cy + dy, 0)) { const b = addBuilding(type, team, cy.cx + dx, cy.cy + dy); b.buildT = 1; return b; } };
  for (const t of G.teams) for (const b of ['power', 'power', 'barracks', 'refinery', 'power']) place(t, b); updatePower(); 0`;
// 1 Single player
{
  const run = load(); run(`newWorld('allies', 'normal', 9); G.me = 0; ${base}`);
  ok(run(`!available(G.teams[0], 'sniper') && startProduction(G.teams[0], 'sniper') === 'Not available'`), 'single player: no Sniper before the choice');
  ok(run(`spendPoint(G.teams[0], 'sniper') === 'Needs rank 3'`), 'single player: the choice needs General rank 3');
  ok(run(`genXp(G.teams[0], 80); genOf(G.teams[0]).rank === 3 && spendPoint(G.teams[0], 'sniper') === null && available(G.teams[0], 'sniper')`), 'single player: rank 3, one point spent: the Sniper can be trained');
  ok(run(`UNIT_DEFS.sniper.cost === 700 && UNIT_DEFS.sniper.max === 5 && UNIT_DEFS.sniper.producer === 'barracks'`), '$700, at most 5, at the Barracks');
  ok(run(`(() => { const t = G.teams[0], r = []; for (let i = 0; i < 6; i++) r.push(startProduction(t, 'sniper')); return r.slice(0, 5).every((x) => x === null) && r[5] === 'limit'; })()`), 'five queued; a sixth refused (limit)');
  ok(run(`(() => { const t = G.teams[0]; t.queues.infantry.length = 0; const c = buildingsOf(0)[0]; for (let i = 0; i < 3; i++) addUnit('sniper', t, c.x + 60 + i * 20, c.y + 120); const r = [startProduction(t, 'sniper'), startProduction(t, 'sniper'), startProduction(t, 'sniper')]; return r[0] === null && r[1] === null && r[2] === 'limit'; })()`), 'three alive and two queued: a sixth refused (alive and queued count together)');
  ok(run(`!genNode(G.teams[1], 'sniper') && spendPoint(G.teams[1], 'sniper') !== null && !available(G.teams[1], 'sniper')`), 'Soviets: no Sniper choice, no Sniper');
}
// 2 Online: the guest's order goes through the host's command contract (netcore applyCommand), the same function, the same checks
{
  const run = load(); run(`newWorld('soviets', 'normal', 9); G.me = 0; G.teams[1].faction = 'allies'; ${base}`);
  ok(run(`NetCore.applyCommand(1, { f: 'spendPoint', a: [{ $t: 1 }, 'sniper'] }) === true && !genHas(G.teams[1], 'sniper') && !available(G.teams[1], 'sniper')`), 'online guest at rank 1: the order passes the contract, the host refuses the spend itself (Needs rank 3)');
  ok(run(`(() => { const p0 = genOf(G.teams[0]).pts; NetCore.applyCommand(1, { f: 'spendPoint', a: [{ $t: 0 }, 'sniper'] }); return genOf(G.teams[0]).pts === p0 && !Object.keys(genOf(G.teams[0]).spent).length; })()`), 'online guest: an order naming another side acts only on the sender\'s own side (netcore team contract)');
  run(`genXp(G.teams[1], 80); 0`);
  const r = run(`JSON.stringify({ ok: NetCore.applyCommand(1, { f: 'spendPoint', a: [{ $t: 1 }, 'sniper'] }), has: genHas(G.teams[1], 'sniper'), av: available(G.teams[1], 'sniper') })`);
  const o = JSON.parse(r); ok(o.has && o.av, `online guest at rank 3: spendPoint through the host: unlocked and trainable, as in single player ${r}`);
  ok(run(`(() => { const t = G.teams[1], r = []; for (let i = 0; i < 6; i++) r.push(startProduction(t, 'sniper')); return r[5] === 'limit'; })()`), 'online guest: the same limit of 5');
  ok(run(`NetCore.CMD.spendPoint && NetCore.COMMANDS.includes('spendPoint') && !NetCore.COMMANDS.includes('startResearchSniper')`), 'spendPoint is a remote command with a contract (no separate Sniper path)');
}
// 3 The computer buys it (its fifth point, rank 5) and trains Snipers
{
  const run = load(); run(`newWorld('allies', 'normal', 9); G.me = 1; ${base}; G.teams[0].isAI = true; 0`);
  const order = run(`(() => { const t = G.teams[0], got = []; for (const xp of [30, 75, 140, 230]) { genXp(t, xp - genOf(t).xp); for (let i = 0; i < 4; i++) aiGeneral(t); } return JSON.stringify(genOf(t).log.filter((l) => l.id).map((l) => l.id + '@' + l.rank)); })()`);
  ok(/sniper@5/.test(order), `the computer takes Sniper Program at rank 5 ${order}`);
  ok(run(`available(G.teams[0], 'sniper')`), 'and can then train Snipers');
  ok(run(`!AI_RESEARCH.allies.includes('sniper') && AI_GENERAL.allies.includes('sniper')`), 'no Sniper research in its research plan');
}
// 4 Saves
{
  const run = load(); run(`newWorld('allies', 'normal', 9); G.me = 0; ${base}`);
  run(`G.teams[0].upgrades = { sniper: true }; delete G.teams[0].gen; var st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); 0`);
  ok(run(`genHas(G.teams[0], 'sniper') && !G.teams[0].upgrades.sniper && genOf(G.teams[0]).pts === 1 && available(G.teams[0], 'sniper')`), 'an old save that had researched it: the choice, free (the point kept), Sniper trainable');
  run(`var b = buildingsOf(0).find((x) => x.type === 'barracks'); G.teams[0].gen = undefined; G.teams[0].upgrades = {}; G.teams[0].labs = { [b.id]: { id: 'sniper', at: 'barracks', progress: 0.5, spent: 750 } }; var c0 = G.teams[0].credits; st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); 0`);
  ok(run(`!Object.keys(labsOf(G.teams[0])).length && Math.round(G.teams[0].credits - c0) === 750 && !genHas(G.teams[0], 'sniper')`), 'an old save with the research under way: refunded ($750), no choice given');
  run(`genXp(G.teams[0], 80); spendPoint(G.teams[0], 'sniper'); st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); 0`);
  ok(run(`genHas(G.teams[0], 'sniper') && available(G.teams[0], 'sniper')`), 'a new save: the choice kept');
}
// 5 No Barracks research left anywhere
{
  const run = load();
  ok(run(`!UPGRADES.sniper && !Object.values(UPGRADES).some((u) => u.unlocks === 'sniper') && !UNIT_DEFS.sniper.upgrade && UNIT_DEFS.sniper.gen === 'sniper'`), 'data: no Sniper program research; the unit says gen: sniper');
  const src = ['data.js', 'ai.js', 'manual.js', 'ui.js', 'world.js', 'rank.js'].map((f) => fs.readFileSync(path.join(root, 'src', f), 'utf8')).join('\n');
  ok(!/Sniper program at the|startResearch\([^)]*'sniper'|'sniper', 'comanche'/.test(src), 'source: no Sniper program research references left in the game scripts');
}
console.log(fails ? `FAIL (${fails})` : 'PASS'); process.exit(fails ? 1 : 0);
