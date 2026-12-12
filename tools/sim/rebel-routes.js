// The Rebel computer's Hidden Routes in ordinary matches (round 4), headless: computer against computer (Hard), the Rebels against the
// Allies and the Soviets, each played with the starts swapped, on each map given, up to `min` minutes. Nothing is staged: no posts, no
// XP, no money. A measurement (no PASS or FAIL, except that nothing throws and every post the computer places is legal).
//   node tools/sim/rebel-routes.js <repo> [maps=bridge,river] [min=20] [part=0/1]   -> one RROW line (JSON) per Rebel side
//   node tools/sim/rebel-routes.js --sum <log>...                                     -> the table
// Per Rebel side: each Route Post placed (time, cell, distance from its base and share of the way to the enemy's, and the legality
// checks made at that moment: every footprint cell uncovered by the side, and no enemy structure within ROUTE.clear cells unless the
// post is in its own build radius), when the pair was first linked, each transfer (time, units in, units out at the far end), Tunnel
// Reinforcements and Forward Exit (bought, first used, uses), the posts lost, and the result.
const fs = require('fs');
const mmss = (t) => (t === null || t === undefined ? '-' : `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`);
if (process.argv[2] === '--sum') {
  const rows = [];
  for (const f of process.argv.slice(3)) for (const l of fs.readFileSync(f, 'utf8').split('\n')) if (l.startsWith('RROW ')) rows.push(JSON.parse(l.slice(5)));
  const n = rows.length, has = (f) => rows.filter(f).length, med = (a) => { const v = a.filter((x) => x != null).sort((p, q) => p - q); return v.length ? v[Math.floor((v.length - 1) / 2)] : null; };
  console.log(`${n} Rebel sides (${[...new Set(rows.map((r) => r.map))].join(', ')}; against ${[...new Set(rows.map((r) => r.foe))].join(', ')})`);
  console.log(`home post built: ${has((r) => r.posts.length >= 1)}/${n}, median ${mmss(med(rows.map((r) => r.posts[0] && r.posts[0].t)))}`);
  console.log(`forward post built: ${has((r) => r.posts.length >= 2)}/${n}, median ${mmss(med(rows.map((r) => r.posts[1] && r.posts[1].t)))}; median share of the way to the enemy ${med(rows.map((r) => r.posts[1] && r.posts[1].way))}`);
  console.log(`every post legal when placed: ${rows.every((r) => r.posts.every((p) => p.legal))} (${rows.reduce((s, r) => s + r.posts.length, 0)} posts)`);
  console.log(`pair linked: ${has((r) => r.linked !== null)}/${n}, median ${mmss(med(rows.map((r) => r.linked)))}`);
  console.log(`a transfer made (units out at the far end): ${has((r) => r.transfers.some((x) => x.out > 0))}/${n}; transfers per side median ${med(rows.map((r) => r.transfers.length))}, total ${rows.reduce((s, r) => s + r.transfers.length, 0)}; first median ${mmss(med(rows.map((r) => r.transfers[0] && r.transfers[0].t)))}`);
  for (const k of ['tunnel', 'fwdexit']) console.log(`${k}: bought ${has((r) => r.pw[k].buy !== null)}/${n}, used ${has((r) => r.pw[k].uses > 0)}/${n} (uses ${rows.reduce((s, r) => s + r.pw[k].uses, 0)}), first use median ${mmss(med(rows.map((r) => r.pw[k].act)))}`);
  console.log(`tunnel or forward exit used: ${has((r) => r.pw.tunnel.uses + r.pw.fwdexit.uses > 0)}/${n}; posts lost ${rows.reduce((s, r) => s + r.lost, 0)}`);
  const T = rows.flatMap((r) => r.transfers), sum = (f) => T.reduce((a, x) => a + (f(x) || 0), 0);
  console.log(`successful transfers (all that went in came out): ${T.filter((x) => x.out > 0 && x.out === x.in).length}/${T.length}; units through ${sum((x) => x.out)}`);
  console.log(`after emerging (non-generated units, first 90 s): on the attack (hunt order 5 s out) ${sum((x) => x.hunt)}/${sum((x) => x.out)}; hit an enemy ${sum((x) => x.engaged)}/${sum((x) => x.out)}; transfers that did damage ${T.filter((x) => x.dmg > 0).length}/${T.length}, with a kill ${T.filter((x) => x.kills > 0).length}; damage ${Math.round(sum((x) => x.dmg))}, kills ${sum((x) => x.kills)}`);
  const L = rows.flatMap((r) => r.lostAt || []);
  console.log(`posts lost: ${L.length} (${['destroyed', 'captured', 'sold'].map((h) => `${h} ${L.filter((x) => x.how === h).length}`).join(', ')}) in ${has((r) => (r.lostAt || []).length)}/${n} sides (share of the way where they fell: ${L.map((x) => x.way).join(', ') || '-'}); rebuilt after a loss: ${has((r) => (r.lostAt || []).some((x) => r.posts.some((p) => p.t > x.t)))}/${has((r) => (r.lostAt || []).length)}`);
  // (round 5) home posts lost and rebuilt: the gap, and whether its base was under attack when the new one went down
  const HL = rows.flatMap((r) => (r.lostAt || []).filter((x) => x.atHome).map((x) => { const nx = r.posts.find((p) => p.atHome && p.t > x.t); return { r, x, nx }; }));
  const gaps = HL.filter((h) => h.nx).map((h) => h.nx.t - h.x.t);
  console.log(`home posts lost: ${HL.length} in ${new Set(HL.map((h) => h.r.game)).size} sides; rebuilt ${HL.filter((h) => h.nx).length} (loss to new post: ${gaps.map((g) => mmss(g)).join(', ') || '-'}; shortest ${gaps.length ? mmss(Math.min(...gaps)) : '-'}); placed while its base was under attack: ${HL.filter((h) => h.nx && h.nx.defending).length}; not rebuilt by the end: ${HL.filter((h) => !h.nx).length}`);
  for (const h of HL) { const d = (h.r.def || []).filter(([t]) => t >= h.x.t && (!h.nx || t <= h.nx.t)); console.log(`    ${h.r.game}: home post lost ${mmss(h.x.t)} (${h.x.how}); attack ${d.map(([t, on]) => `${on ? 'on' : 'off'} ${mmss(t)}`).join(', ') || 'no change'}; new home post ${h.nx ? mmss(h.nx.t) + (h.nx.defending ? ' UNDER ATTACK' : '') : 'none'}`); }
  // (round 8, maps with bridges) the far bank: scouting, a forward post there, and what transfers out there did when the bridge was contested
  const BR = rows.filter((r) => r.banks);
  if (BR.length) {
    console.log(`far bank (${BR.length} sides): a Rebel ground unit on it ${BR.filter((r) => r.scout.onFar !== null).length}/${BR.length}, median ${mmss(med(BR.map((r) => r.scout.onFar)))} (${BR.map((r) => r.scout.onFarHow || '-').join(', ')}); share uncovered at 5/10/15/20 min (median) ${[5, 10, 15, 20].map((m) => med(BR.map((r) => r.scout.at[m]))).join(' / ')}`);
    const FP = BR.flatMap((r) => r.posts.filter((p) => p.bank === 'far'));
    console.log(`Route Posts on the far bank: ${FP.length} in ${BR.filter((r) => r.posts.some((p) => p.bank === 'far')).length}/${BR.length} sides, all legal ${FP.every((p) => p.legal)}; first at ${BR.map((r) => mmss((r.posts.find((p) => p.bank === 'far') || {}).t)).join(', ')}`);
    const TT = BR.flatMap((r) => r.transfers.filter((x) => x.out > 0)), FT = TT.filter((x) => x.exitBank === 'far'), CT = FT.filter((x) => x.contested);
    console.log(`transfers out on the far bank: ${FT.length}/${TT.length}; with the bridge contested ${CT.length}: on the attack ${CT.reduce((a, x) => a + (x.hunt || 0), 0)}/${CT.reduce((a, x) => a + x.out, 0)} units, did damage ${CT.filter((x) => x.dmg > 0).length}/${CT.length}, with a kill ${CT.filter((x) => x.kills > 0).length}/${CT.length}`);
  }
  for (const r of rows) console.log(`  ${r.game}: posts ${r.posts.map((p) => `${mmss(p.t)} way ${p.way}`).join(', ') || 'none'}; linked ${mmss(r.linked)}; transfers ${r.transfers.map((x) => `${mmss(x.t)} ${x.in}->${x.out}${x.out ? ` (hunt ${x.hunt || 0}, hit ${x.engaged || 0})` : ''}`).join(', ') || 'none'}; ${(r.lostAt || []).length ? 'lost ' + r.lostAt.map((x) => `${mmss(x.t)} ${x.how || ''} way ${x.way}`).join(', ') + '; ' : ''}tunnel ${r.pw.tunnel.uses}, fwdexit ${r.pw.fwdexit.uses}; rank ${r.rank}; ${r.end}`);
  process.exit(0);
}
const [root, mapsArg = 'bridge,river', minArg = '20', part = '0/1'] = process.argv.slice(2);
const vm = require('vm'), headless = require(root + '/server/headless.js');
const [pi, pn] = part.split('/').map(Number);
const games = [];
// FOES=soviets (round 8): only those opponents; SEEDS=n: each game n times with different seeds (the first is the seed used before).
for (const map of mapsArg.split(',')) for (const foe of (process.env.FOES || 'allies,soviets').split(',')) for (let k = 0; k < (+process.env.SEEDS || 1); k++) for (const swap of [false, true]) games.push({ map, a: swap ? foe : 'rebels', b: swap ? 'rebels' : foe, foe, seed: 4100 + k * 1000, k });
let thrown = 0, illegal = 0;
games.forEach((g, gi) => {
  if (gi % pn !== pi) return;
  const ctx = headless.load(), run = (x) => vm.runInContext(x, ctx);
  // (round 5: seeded randomness and the clock held for path finding, world.js clockFix: each game plays the same every run; RAND=0: not)
  if (process.env.RAND !== '0') run(`clockFix = 0; (() => { let t = ${(g.seed * 7919 + gi * 104729) >>> 0}; Math.random = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })(); 0`);
  run(`newWorld('${g.a}', 'hard', ${g.seed}, 0, false, '${g.map}', [{ faction: '${g.a}', ally: 0, ai: true, diff: 'hard' }, { faction: '${g.b}', ally: 1, ai: true, diff: 'hard' }]);
    G.teams.forEach((t) => { t.isAI = true; t.auto = true; });
    var RB = G.teams.find((t) => t.faction === 'rebels'), FO = G.teams.find((t) => t !== RB);
    var X = { posts: [], linked: null, transfers: [], pw: { tunnel: { buy: null, act: null, uses: 0 }, fwdexit: { buy: null, act: null, uses: 0 } }, lost: 0 };
    // (round 8) The river's banks on a map with bridges: regions of open ground with every bridge deck closed. The Rebels' home bank
    // is the one their start is on, the far bank the biggest other one. Scouting: the share of far-bank cells the Rebels have
    // uncovered, and when a Rebel ground unit first stood on the far bank. A transfer's exit is 'contested' when, as its first unit
    // comes out, an enemy ground unit is in a bridge's zone (rank.js ptInZone) or there was a hit in that zone in the 20 s before.
    var BANK = null, HOMEB = -1, FARB = -1, FARN = 0;
    if (G.bridges && G.bridges.length) {
      const deck = new Uint8Array(NCELLS); for (let c = 0; c < NCELLS; c++) if (G.terr[c] === 5 && G.bridges.some((b) => ptInZone(b, cellX(c) * CELL + CELL / 2, cellY(c) * CELL + CELL / 2))) deck[c] = 1;
      BANK = new Int16Array(NCELLS).fill(-1); const size = []; let n = 0;
      for (let c0 = 0; c0 < NCELLS; c0++) { if (BANK[c0] >= 0 || G.block[c0] || deck[c0]) continue; const q = [c0]; BANK[c0] = n; let k = 0;
        while (q.length) { const c = q.pop(); k++; const x = cellX(c), y = cellY(c); for (let i = 0; i < 4; i++) { const nx = x + DIRS8[i][0], ny = y + DIRS8[i][1]; if (!inMap(nx, ny)) continue; const m = idx(nx, ny); if (BANK[m] >= 0 || G.block[m] || deck[m]) continue; BANK[m] = n; q.push(m); } }
        size.push(k); n++; }
      HOMEB = BANK[idx(RB.start.cx, RB.start.cy + 3)] >= 0 ? BANK[idx(RB.start.cx, RB.start.cy + 3)] : BANK[nearestFreeCell(idx(RB.start.cx, RB.start.cy), 6)];
      FARB = size.map((k, i) => [k, i]).filter(([, i]) => i !== HOMEB).sort((a, b) => b[0] - a[0])[0][1]; FARN = size[FARB];
      X.banks = { home: size[HOMEB], far: FARN, foeOnFar: BANK[nearestFreeCell(idx(FO.start.cx, FO.start.cy), 6)] === FARB };
    }
    var bankOf = (cx, cy) => (!BANK ? null : BANK[idx(cx, cy)] === HOMEB ? 'home' : BANK[idx(cx, cy)] === FARB ? 'far' : 'other');
    var bridgeHitT = -1e9, zoneFoes = () => !G.bridges ? 0 : G.entities.filter((e) => e.alive && e.kind === 'unit' && !isAirborne(e) && e.team === FO.id && G.bridges.some((b) => ptInZone(b, e.x, e.y))).length;
    X.scout = { at: {}, onFar: null, onFarHow: null };
    var ab = addBuilding; addBuilding = function (type, team, cx, cy) {
      if (type === 'route' && team === RB) {
        const d = BUILD_DEFS.route, fog = G.fog[RB.id]; let unc = true;
        for (let y = cy; y < cy + d.h; y++) for (let x = cx; x < cx + d.w; x++) if (!fog[idx(x, y)]) unc = false;
        const clear = routeSpotOk(RB, cx, cy, d), ok = canPlace(RB, 'route', cx, cy, 0);
        const near = buildingsOf(RB.id).some((b) => !b.fwd && b.type !== 'route' && cx <= b.cx + b.w + (b.def.buildRadius || BUILD_RANGE) && cx + d.w >= b.cx - (b.def.buildRadius || BUILD_RANGE) && cy <= b.cy + b.h + (b.def.buildRadius || BUILD_RANGE) && cy + d.h >= b.cy - (b.def.buildRadius || BUILD_RANGE));
        const st = RB.start, fs = FO.start, far = Math.hypot(fs.cx - st.cx, fs.cy - st.cy);
        X.posts.push({ t: Math.round(G.t), cx, cy, home: +Math.hypot(cx - st.cx, cy - st.cy).toFixed(1), way: +(1 - Math.hypot(fs.cx - cx, fs.cy - cy) / far).toFixed(2), uncovered: unc, clear, near, legal: ok && (near || (unc && clear)), bank: bankOf(cx, cy), atHome: Math.hypot(cx - st.cx, cy - st.cy) < AI_ROUTE.gap, defending: !!RB.defending });
      }
      const b = ab.apply(this, arguments);
      if (type === 'route' && team === RB && b) b.rrWatch = true;
      if (type === 'route' && team === RB && b) setTimeout0.push(b);
      return b;
    };
    var re = routeEmerge; routeEmerge = function (team, b, r, c) { const u = re.apply(this, arguments); if (team === RB && !r.gen) { const l = X.transfers[X.transfers.length - 1]; if (l && G.t >= l.t) { if (!l.out) { l.exitBank = bankOf(b.cx, b.cy); l.zoneFoes = zoneFoes(); l.zoneHit = Math.round(G.t - bridgeHitT); l.contested = l.zoneFoes > 0 || G.t - bridgeHitT < 20; } l.out++; if (u) { u.rrT = l; u.rrAt = G.t; (l.ids || (l.ids = [])).push(u.id); l.hunt = l.hunt || 0; l.engaged = l.engaged || 0; l.dmg = l.dmg || 0; l.kills = l.kills || 0; } } } return u; };
    var dm = damage; damage = function (t, amount, wh, attacker) { const hp = t && t.hp; const r = dm.apply(this, arguments); if (t && attacker && t.kind === 'unit' && G.bridges && G.bridges.some((b) => ptInZone(b, t.x, t.y))) bridgeHitT = G.t; if (attacker && attacker.rrT && G.t - attacker.rrAt < 90 && t && hostile(t.team, RB.id)) { attacker.rrT.dmg += Math.max(0, hp - Math.max(0, t.hp)); if (!attacker.rrEng) { attacker.rrEng = true; attacker.rrT.engaged++; } } return r; };
    var X_watch = () => { for (const l of X.transfers) for (const id of l.ids || []) { const u = G.byId.get(id); if (!u || u.rrDone) continue; const age = G.t - u.rrAt;
      if (!u.rrH && age >= 5) { u.rrH = true; if (u.alive && u.order && u.order.type === 'hunt') l.hunt++; }
      if (age >= 90 || !u.alive) u.rrDone = true; } };
    var rn = routeEnter; routeEnter = function (team, u, p, q) { const had = routeOf(team).gather, r = rn.apply(this, arguments); if (r && team === RB) { if (!had) X.transfers.push({ t: Math.round(G.t), in: 0, out: 0 }); X.transfers[X.transfers.length - 1].in++; } return r; };
    var lp = launchPower; launchPower = function (team, key) { const r = lp.apply(this, arguments); if (r && team === RB && X.pw[key]) { X.pw[key].uses++; if (X.pw[key].act === null) X.pw[key].act = Math.round(G.t); } return r; };
    var kl = kill; kill = function (e, by) { if (e && e.rrWatch && e.alive && !e.fwd && e.team === RB.id) { X.lost++; const st = RB.start, fs = FO.start, far = Math.hypot(fs.cx - st.cx, fs.cy - st.cy); (X.lostAt || (X.lostAt = [])).push({ t: Math.round(G.t), how: e.sellT > 0 ? 'sold' : 'destroyed', atHome: Math.hypot(e.cx - RB.start.cx, e.cy - RB.start.cy) < AI_ROUTE.gap, way: +(1 - Math.hypot(fs.cx - e.cx, fs.cy - e.cy) / far).toFixed(2) }); } if (e && e.kind === 'unit' && hostile(e.team, RB.id) && by && by.rrT && G.t - by.rrAt < 90) by.rrT.kills++; return kl.apply(this, arguments); };
    var setTimeout0 = [];   // (a Forward Exit is a Route Post made by the power, marked fwd just after addBuilding: moved out of the posts)
    var sample = () => {
      for (const b of setTimeout0.splice(0)) if (b.fwd) { const i = X.posts.findIndex((p) => p.cx === b.cx && p.cy === b.cy && !p.exit); if (i >= 0) { X.exits = (X.exits || 0) + 1; X.posts.splice(i, 1); } b.rrWatch = false; }
      const posts = buildingsOf(RB.id).filter((b) => b.def.route && !b.fwd && b.buildT >= 1);
      if (X.linked === null && posts.length >= 2 && routePartner(RB, posts[0])) X.linked = Math.round(G.t);
      X_watch();
      if (BANK) { const m = Math.floor(G.t / 60); if (m % 5 === 0 && m > 0 && X.scout.at[m] === undefined) { const fog = G.fog[RB.id]; let k = 0; for (let c = 0; c < NCELLS; c++) if (BANK[c] === FARB && fog[c]) k++; X.scout.at[m] = +(k / FARN).toFixed(2); }
        if (X.scout.onFar === null) for (const u of unitsOf(RB.id)) if (!isAirborne(u) && BANK[cellOfPos(u.x, u.y)] === FARB) { X.scout.onFar = Math.round(G.t); X.scout.onFarHow = u.routeOut ? 'out of a Route Post' : u.type; break; } }
      if (!!RB.defending !== !!X.defNow) { X.defNow = !!RB.defending; (X.def || (X.def = [])).push([Math.round(G.t), X.defNow ? 1 : 0]); }
      for (const b of G.entities) if (b.rrWatch && b.alive && b.kind === 'bld' && b.team !== RB.id && !b.rrTaken) { b.rrTaken = true; X.lost++; const st = RB.start, fs = FO.start, far = Math.hypot(fs.cx - st.cx, fs.cy - st.cy); (X.lostAt || (X.lostAt = [])).push({ t: Math.round(G.t), how: 'captured', atHome: Math.hypot(b.cx - RB.start.cx, b.cy - RB.start.cy) < AI_ROUTE.gap, way: +(1 - Math.hypot(fs.cx - b.cx, fs.cy - b.cy) / far).toFixed(2) }); }
      for (const k of ['tunnel', 'fwdexit']) { const l = genOf(RB).log.find((x) => x.id === k); if (l && X.pw[k].buy === null) X.pw[k].buy = l.t; }
    };
    0`);
  let err = null;
  const t0 = Date.now();
  try {
    for (let i = 0; i < 30 * 60 * +minArg && !run('!!G.over'); i++) { ctx.get('update')(1 / 30); if (i % 15 === 0) run('sample()'); }
  } catch (e) { err = e.message; thrown++; }
  const end = run(`G.over ? 'won by ' + G.teams.filter((t) => t.ally === G.over.winner).map((t) => t.faction).join('+') + ' at ' + Math.round(G.over.t) + ' s' : 'no result at ' + Math.round(G.t) + ' s'`);
  const id = `${g.a} v ${g.b} on ${g.map}${g.k ? ` seed ${g.k + 1}` : ''}`;
  const row = JSON.parse(run(`(X.transfers.forEach((l) => delete l.ids), JSON.stringify(Object.assign(X, { rank: genOf(RB).rank, sent: (RB.routeAi || {}).sent || 0 })))`));
  illegal += row.posts.filter((p) => !p.legal).length;
  console.log(`${id}: ${end}${err ? ' ERROR ' + err : ''} (${Math.round((Date.now() - t0) / 1000)} s)`);
  console.log('RROW ' + JSON.stringify(Object.assign(row, { map: g.map, foe: g.foe, game: id, end })));
});
console.log(thrown || illegal ? `ERRORS: ${thrown} thrown, ${illegal} illegal posts` : 'no errors; every post legal');
process.exitCode = thrown || illegal ? 1 : 0;
