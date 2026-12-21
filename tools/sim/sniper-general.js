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
// 6 Phase 2.12 audit additions: every faction, exactly one point, the price paid, the cap across several Barracks, permanence, no Scout
// Marksman, and the computer's purchase order.
{
  // Allies only: the Soviets and the Rebels have no such choice and never get the unit, even at the top rank.
  for (const f of ['soviets', 'rebels']) {
    const run = load(); run(`newWorld('${f}', 'normal', 9); G.me = 0; ${base}`);
    ok(run(`genXp(G.teams[0], 1e6); !genNode(G.teams[0], 'sniper') && spendPoint(G.teams[0], 'sniper') !== null && !genHas(G.teams[0], 'sniper') && !available(G.teams[0], 'sniper') && startProduction(G.teams[0], 'sniper') === 'Not available'`),
      `${f} at the top rank: no Sniper Program in the tree, the spend refused, the Sniper not available`);
  }
  const run = load(); run(`newWorld('allies', 'normal', 9); G.me = 0; ${base}`);
  // Exactly one point, at rank 3 (no earlier), and only the buyer's side.
  const pts = JSON.parse(run(`(() => { const t = G.teams[0]; genXp(t, 80); const g = genOf(t), p0 = g.pts, r = spendPoint(t, 'sniper'); return JSON.stringify({ rank: g.rank, p0, p1: g.pts, r, node: genNode(t, 'sniper') && { rank: genNode(t, 'sniper').rank, cost: genNode(t, 'sniper').cost || 1 } }); })()`));
  ok(pts.r === null && pts.p0 - pts.p1 === 1 && pts.node.rank === 3, `one point: ${pts.p0} -> ${pts.p1} at rank ${pts.rank}; the node is rank ${pts.node.rank}`);
  ok(run(`(() => { const t = G.teams[0], again = spendPoint(t, 'sniper'); return again !== null && genOf(t).pts === ${pts.p1}; })()`), 'bought once: a second spend refused, no point taken');
  // $700 charged in full by training (credits, and what the queue item paid).
  const pay = JSON.parse(run(`(() => { const t = G.teams[0]; t.queues.infantry.length = 0; const c0 = t.credits; const made = []; const s0 = spawnUnit; spawnUnit = function (tm, ty, fr) { const u = s0(tm, ty, fr); if (u && ty === 'sniper') made.push(u); return u; };
    startProduction(t, 'sniper'); for (let i = 0; i < 30 * 120 && !made.length; i++) update(1 / 30); spawnUnit = s0; for (const u of made) u.alive = false; return JSON.stringify({ paid: Math.round(c0 - t.credits), made: made.length }); })()`));
  ok(pay.made === 1 && pay.paid === 700, `$700: one Sniper trained took ${pay.paid} credits`);
  // Several Barracks: one shared limit of 5 alive or queued, whichever Barracks they come out of.
  const mb = JSON.parse(run(`(() => { const t = G.teams[0]; t.queues.infantry.length = 0; for (const e of G.entities) if (e.type === 'sniper') e.alive = false;
    place(t, 'barracks'); place(t, 'barracks'); const bks = buildingsOf(0).filter((b) => b.type === 'barracks'); const out = { barracks: bks.length, from: [] };
    // The producing Barracks recorded directly (Phase 2.13; was the nearest Barracks, which can be the wrong one when two stand side by
    // side): world.js spawnOne picks the building p and hands that same p to scatterSpot(team, p) (rallySpot with a rally point), so the
    // two are wrapped for the duration of each spawnOne call. Test-only: nothing in the game changes.
    const one0 = spawnOne, sc0 = scatterSpot, rs0 = rallySpot; let cur = null;
    scatterSpot = function (team, near) { if (cur && cur.by === undefined && near && near.kind === 'bld') cur.by = near; return sc0.apply(this, arguments); };
    rallySpot = function () { if (cur && cur.by === undefined) cur.by = 'rally point'; return rs0.apply(this, arguments); };
    spawnOne = function (tm, ty, fr) { const rec = { by: fr || undefined }, prev = cur; cur = rec; try { const u = one0.apply(this, arguments); if (u && ty === 'sniper') out.from.push(bks.indexOf(rec.by)); return u; } finally { cur = prev; } };
    for (let k = 0; k < 3; k++) { setPrimary(bks[k]); startProduction(t, 'sniper'); for (let i = 0; i < 30 * 120 && unitsOf(0).filter((u) => u.type === 'sniper').length < k + 1; i++) update(1 / 30); }
    spawnOne = one0; scatterSpot = sc0; rallySpot = rs0;
    out.alive = unitsOf(0).filter((u) => u.type === 'sniper').length;
    out.q = [startProduction(t, 'sniper'), startProduction(t, 'sniper'), startProduction(t, 'sniper')];
    out.queued = t.queues.infantry.filter((i) => i.type === 'sniper').length;
    setPrimary(bks[0]); out.afterPrimary = startProduction(t, 'sniper');
    const dead = unitsOf(0).find((u) => u.type === 'sniper'); dead.alive = false; out.afterLoss = startProduction(t, 'sniper'); out.afterLoss2 = startProduction(t, 'sniper');
    return JSON.stringify(out); })()`));
  ok(mb.barracks === 3 && mb.from.length === 3 && mb.from.every((b, k) => b === k) && mb.alive === 3 && mb.q[0] === null && mb.q[1] === null && mb.q[2] === 'limit' && mb.queued === 2 && mb.afterPrimary === 'limit' && mb.afterLoss === null && mb.afterLoss2 === 'limit',
    `three Barracks: Snipers came out of Barracks ${mb.from.join(', ')}, each the primary in turn (the producer recorded in spawnOne; 3 alive), two more queued, a sixth refused (${mb.q.join()}), still refused after switching the primary Barracks (${mb.afterPrimary}); one lost: one more (${mb.afterLoss}), then refused again (${mb.afterLoss2})`);
  // Permanent for the buyer: no Snipers left, every Barracks lost and rebuilt, the point never given back; after a save too.
  const perm = JSON.parse(run(`(() => { const t = G.teams[0]; t.queues.infantry.length = 0; for (const e of G.entities) if (e.type === 'sniper') e.alive = false;
    const noBk = []; for (const b of buildingsOf(0).filter((b) => b.type === 'barracks')) { b.hp = 0; kill(b, null, 'AP'); } for (let i = 0; i < 30 * 3; i++) update(1 / 30);
    const r = { held: genHas(t, 'sniper'), noBarracks: available(t, 'sniper') };
    place(t, 'barracks'); updatePower(); r.rebuilt = genHas(t, 'sniper') && available(t, 'sniper') && startProduction(t, 'sniper') === null; t.queues.infantry.length = 0;
    for (const xp of [200, 500]) genXp(t, xp); r.later = genHas(t, 'sniper') && available(t, 'sniper');
    const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); r.saved = genHas(G.teams[0], 'sniper') && available(G.teams[0], 'sniper');
    return JSON.stringify(r); })()`));
  ok(perm.held && !perm.noBarracks && perm.rebuilt && perm.later && perm.saved, `permanent: with no Sniper and every Barracks lost the choice is still held (${perm.held}; not trainable without a Barracks: ${!perm.noBarracks}); a new Barracks trains them again (${perm.rebuilt}); still after more ranks (${perm.later}) and a save (${perm.saved})`);
  // Only the buyer: an Allied teammate (2 v 2) does not get it.
  const tm = load(); tm(`newWorld('allies', 'normal', 9, 0, false, undefined, [{ faction: 'allies', ally: 0, ai: false }, { faction: 'soviets', ally: 1, ai: false }, { faction: 'allies', ally: 0, ai: false }, { faction: 'soviets', ally: 1, ai: false }]); G.me = 0; ${base}`);
  ok(tm(`(() => { const [a, , b] = G.teams; genXp(a, 80); genXp(b, 80); return spendPoint(a, 'sniper') === null && genHas(a, 'sniper') && available(a, 'sniper') && !genHas(b, 'sniper') && !available(b, 'sniper') && startProduction(b, 'sniper') === 'Not available'; })()`),
    'only the buyer: an Allied teammate at the same rank has no Sniper until it buys the choice itself');
  // No Scout Marksman anywhere.
  ok(run(`!UNIT_DEFS.marksman && !Object.values(GEN_TREE).some((l) => l.some((n) => n.id === 'marksman' || n.unit === 'marksman')) && !Object.values(AI_GENERAL).some((l) => l.includes('marksman'))`), 'no Scout Marksman: no unit, no General Rank node, no computer plan names it');
  // The computer's purchase: Sniper Program is its fifth point (the fifth entry of AI_GENERAL.allies, and the fifth bought).
  const ai = load(); ai(`newWorld('allies', 'normal', 9); G.me = 1; ${base}; G.teams[0].isAI = true; 0`);
  const buys = JSON.parse(ai(`(() => { const t = G.teams[0]; for (const xp of [30, 75, 140, 230, 400]) { genXp(t, xp - genOf(t).xp); for (let i = 0; i < 6; i++) aiGeneral(t); } return JSON.stringify(genOf(t).log.filter((l) => l.id).map((l) => l.id)); })()`));
  ok(buys.indexOf('sniper') === 4 && ai(`AI_GENERAL.allies.indexOf('sniper')`) === 4, `the computer buys Sniper Program with its fifth point (${buys.slice(0, 6).join(', ')})`);
}
console.log(fails ? `FAIL (${fails})` : 'PASS'); process.exit(fails ? 1 : 0);
