// General Rank timings, headless: computer against computer (Hard), every pairing of Allies, Soviets and Rebels, each played twice with
// the starts swapped, on each map given, up to 25 minutes. A measurement of the computer's play: no PASS or FAIL (except that nothing throws).
//   node tools/sim/generals-timing.js <repo> [maps=bridge,river] [variant=base] [seeds=1] [part=0/1]   -> one ROW line (JSON) per side
//   node tools/sim/generals-timing.js --sum <log>...                                                     -> the tables, from those ROW lines
// Variants (the trees and every other value stay as they are): base; early (lower early thresholds: ranks 2 and 3 at 20 and 50 XP);
// late (steeper late thresholds: ranks 4 and 5 at 180 and 320 XP); charge50 (rank-3 powers start half charged when bought; rank-1 and
// rank-5 powers unchanged, from empty); combo (late and charge50 together: 30/75/180/320 XP, rank-3 powers half charged at first purchase).
// Per side: first combat (the battle's first hostile damage, and this side's first hit), first armed vehicle (any armed vehicle but an Ore
// Truck or an aircraft) and first tank (TANKS), every promotion (ranks 2-5), and for every power the side ever has: when it was bought
// (null: free, outside the tree), when it was first ready (charged, with its building) and first used. Strikes (damaging powers: STRIKES)
// are reported apart from Electronic Suppression.
const fs = require('fs');
const STRIKES = ['bomb', 'cas', 'barrage', 'saturate'];
// (by faction: which powers are command strikes from the tree, legacy CAS, and the rank-3 and rank-5 powers)
const CMD = { allies: ['cas', 'bomb'], soviets: ['barrage', 'saturate', 'bomb'], rebels: [] }, LEGACY = { allies: [], soviets: ['cas'], rebels: [] };
const RANK3 = { allies: ['para', 'cas'], soviets: ['barrage', 'erepair'], rebels: ['tunnel'] }, RANK5 = { allies: ['bomb', 'suppress'], soviets: ['bomb', 'saturate'], rebels: ['fwdexit', 'screen'] };
const TANKS = ['ltank', 'mtank', 'htank', 'ttank', 'mammoth', 'scrapjaw', 'tdest'];
// (round 5: both bombing capstones fire the power 'bomb'; in every table it is named by its choice: the Allies' Heavy Bombing Run, the
// Soviets' Carpet Bombing)
const LABEL = { allies: { bomb: 'heavybomb', cas: 'airstrike' }, soviets: { bomb: 'carpet' } }, lab = (f, k) => (LABEL[f] && LABEL[f][k]) || k;
const LABEL_NOTE = 'heavybomb = Allied Heavy Bombing Run; carpet = Soviet Carpet Bombing (both the bomb power); airstrike = Allied Air Strike (the cas power)';
// (set as a pace, rank.js GEN_PACES: genWorld applies the picked pace at the start of each battle; combo is the in-game `candidate`)
const pace = (xp, sc) => `GEN_PACES.test = { xp: ${JSON.stringify(xp)}, startCharge: ${JSON.stringify(sc)} }; GEN_PACE.pick = 'test';`;
const VARIANTS = { base: "GEN_PACE.pick = 'control';", early: pace([20, 50, 140, 230], { 1: 0, 3: 0, 5: 0 }), late: pace([30, 75, 180, 320], { 1: 0, 3: 0, 5: 0 }),
  charge50: pace([30, 75, 140, 230], { 1: 0, 3: 0.5, 5: 0 }), combo: "GEN_PACE.pick = 'candidate';" };
const mmss = (t) => { if (t === null || t === undefined) return '-'; const a = Math.round(Math.abs(t)); return `${t < 0 ? '-' : ''}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`; };
const med = (a) => { const v = a.filter((x) => x !== null && x !== undefined).sort((p, q) => p - q); return v.length ? v[Math.floor((v.length - 1) / 2)] : null; };

if (process.argv[2] === '--sum') {
  const rows = [];
  for (const f of process.argv.slice(3)) for (const l of fs.readFileSync(f, 'utf8').split('\n')) if (l.startsWith('ROW ')) rows.push(JSON.parse(l.slice(4)));
  // (a power used within the 0.5 s between samples was never seen ready: it was ready by the time it was used at the latest)
  for (const r of rows) for (const p of Object.values(r.pw)) if (p.act !== null && (p.ready === null || p.act < p.ready)) p.ready = p.act;
  for (const v of [...new Set(rows.map((r) => r.variant))]) {
    const R = rows.filter((r) => r.variant === v);
    console.log(`\n=== ${v}: ${R.length / 2} battles (${[...new Set(R.map((r) => r.map))].join(', ')}), medians in game time; n = sides that got there ===`);
    console.log('faction   combat  1st hit  armed veh  1st tank  rank 2  rank 3  rank 4  rank 5  r2->r5  1st strike (kind)          suppression  capstone bought');
    for (const f of ['allies', 'soviets', 'rebels']) {
      const S = R.filter((r) => r.f === f);
      if (!S.length) continue;
      const c = (a) => `${mmss(med(a))}${a.filter((x) => x !== null && x !== undefined).length < S.length ? `(${a.filter((x) => x !== null && x !== undefined).length})` : ''}`;
      const kinds = {}; for (const r of S) if (r.strike) kinds[lab(f, r.strike[1])] = (kinds[lab(f, r.strike[1])] || 0) + 1;
      console.log(`${f.padEnd(9)} ${c(S.map((r) => r.combat)).padEnd(7)} ${c(S.map((r) => r.hit)).padEnd(8)} ${c(S.map((r) => r.armed && r.armed[0])).padEnd(10)} ${c(S.map((r) => r.tank && r.tank[0])).padEnd(9)} ${[2, 3, 4, 5].map((k) => c(S.map((r) => r.promo[k])).padEnd(7)).join(' ')} ${c(S.map((r) => (r.promo[5] != null && r.promo[2] != null ? r.promo[5] - r.promo[2] : null))).padEnd(7)} ${(c(S.map((r) => r.strike && r.strike[0])) + ' ' + JSON.stringify(kinds)).padEnd(26)} ${c(S.map((r) => r.pw.suppress && r.pw.suppress.act)).padEnd(12)} ${c(S.map((r) => r.capstone && r.capstone[0]))}`);
    }
    console.log('per power (median: bought / first ready / first used; n used of sides that had it); ' + LABEL_NOTE);
    for (const f of ['allies', 'soviets', 'rebels']) {
      const S = R.filter((r) => r.f === f), keys = [...new Set(S.flatMap((r) => Object.keys(r.pw)))];
      for (const k of keys) {
        const P = S.map((r) => r.pw[k]).filter(Boolean);
        console.log(`  ${f.padEnd(8)} ${lab(f, k).padEnd(10)} ${mmss(med(P.map((p) => p.buy))).padEnd(6)} / ${mmss(med(P.map((p) => p.ready))).padEnd(6)} / ${mmss(med(P.map((p) => p.act))).padEnd(6)}  used ${P.filter((p) => p.act !== null).length}/${P.length}${P.some((p) => p.buy === null) ? ' (free)' : ''}`);
      }
    }
    // Round 3: command strikes (tree powers that damage) apart from legacy Close Air Support (the Soviets' research-bought cas), and the
    // first use of any rank-3 power against the first use of any rank-5 power, per side (medians over the sides that used one; n).
    console.log('command strikes v legacy CAS; rank-3 v rank-5 powers (median first use; n sides; r3 first = sides that used a rank-3 power before any rank-5 one)');
    for (const f of ['allies', 'soviets', 'rebels']) {
      const S = R.filter((r) => r.f === f);
      if (!S.length) continue;
      const first = (r, keys) => { const t = keys.map((k) => r.pw[k] && r.pw[k].act).filter((x) => x !== null && x !== undefined); return t.length ? Math.min(...t) : null; };
      const col = (keys) => { const a = S.map((r) => first(r, keys)); const n = a.filter((x) => x !== null).length; return `${mmss(med(a))} (${n}/${S.length})`; };
      const r3 = S.map((r) => first(r, RANK3[f])), r5 = S.map((r) => first(r, RANK5[f]));
      const order = S.filter((r, i) => r3[i] !== null && (r5[i] === null || r3[i] < r5[i])).length, gap = S.map((r, i) => (r3[i] !== null && r5[i] !== null ? r5[i] - r3[i] : null));
      console.log(`  ${f.padEnd(8)} command strike ${col(CMD[f]).padEnd(12)} legacy CAS ${(LEGACY[f].length ? col(LEGACY[f]) : 'n/a').padEnd(12)} rank-3 power ${col(RANK3[f]).padEnd(12)} rank-5 power ${col(RANK5[f]).padEnd(12)} r3 first ${order}/${S.length}, r5 - r3 ${mmss(med(gap))}`);
    }
    const ends = [...new Set(R.map((r) => r.game))].map((g) => R.find((r) => r.game === g).end);
    console.log('results: ' + ends.join('; '));
  }
  process.exit(0);
}

// --pair <control logs> -- <candidate logs>: the same battles side by side (round 5): per side, matched by battle and slot; times of day and
// times from that battle's first combat; per power its purchase, readiness and first use from first combat; the Allied Air Strike per match.
if (process.argv[2] === '--pair') {
  const args = process.argv.slice(3), k = args.indexOf('--');
  const read = (fl) => fl.flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.startsWith('ROW ')).map((l) => JSON.parse(l.slice(4))));
  const Bs = read(args.slice(0, k)), Cs = read(args.slice(k + 1));
  for (const r of [...Bs, ...Cs]) for (const p of Object.values(r.pw)) if (p.act != null && (p.ready == null || p.ready > p.act)) p.ready = p.act;
  const key = (r) => r.game + '|' + r.slot, sgn = (d) => (d == null ? '-' : (d < 0 ? '-' : '+') + mmss(Math.abs(d)));
  const pairs = Bs.map((b) => [b, Cs.find((c) => key(c) === key(b))]).filter(([, c]) => c);
  const fc = (r, t) => (t == null || r.combat == null ? null : t - r.combat);
  const firstPw = (r) => { const e = Object.entries(r.pw).filter(([, p]) => p.act != null).sort((a, b) => a[1].act - b[1].act)[0]; return e ? [e[1].act, e[0]] : null; };
  console.log(`paired sides: ${pairs.length} (control ${Bs.length}, candidate ${Cs.length}; ${Bs.every((r) => r.seeded != null) && Cs.every((r) => r.seeded != null) ? 'seeded randomness, the same stream in each pair' : 'NOT all seeded'})`);
  console.log(LABEL_NOTE);
  console.log('\nbattle results (control | candidate):');
  for (const g of [...new Set(Bs.map((r) => r.game))]) { const b = Bs.find((r) => r.game === g), c = Cs.find((r) => r.game === g); console.log(`  ${g}: ${b.end} | ${c ? c.end : '-'}`); }
  const line = (nm, P, fn) => { const both = P.filter(([b, c]) => fn(b) != null && fn(c) != null);
    return `    ${nm.padEnd(40)} ${mmss(med(P.map(([b]) => fn(b)))).padEnd(6)} / ${mmss(med(P.map(([, c]) => fn(c)))).padEnd(6)} / ${sgn(med(both.map(([b, c]) => fn(c) - fn(b)))).padEnd(7)} (reached ${P.filter(([b]) => fn(b) != null).length} / ${P.filter(([, c]) => fn(c) != null).length} of ${P.length})`; };
  console.log('\nper faction, medians: control / candidate / median paired difference');
  for (const f of ['allies', 'soviets', 'rebels']) {
    const P = pairs.filter(([b]) => b.f === f);
    if (!P.length) continue;
    console.log(`  ${f} (${P.length} sides)`);
    console.log(line('first combat (time of day)', P, (r) => r.combat));
    for (const [nm, fn] of [['rank 3', (r) => r.promo[3]], ['rank 5', (r) => r.promo[5]], ['first power fired', (r) => (firstPw(r) || [])[0]], ['first command strike', (r) => r.strike && r.strike[0]], ['capstone bought', (r) => r.capstone && r.capstone[0]]])
      console.log(line(nm + ', from first combat', P, (r) => fc(r, fn(r))));
    console.log(line('rank 3 to rank 5', P, (r) => (r.promo[5] != null && r.promo[3] != null ? r.promo[5] - r.promo[3] : null)));
    const keys = [...new Set(P.flatMap(([b, c]) => [...Object.keys(b.pw), ...Object.keys(c.pw)]))];
    for (const kk of keys) {
      console.log(`    ${lab(f, kk)}, from first combat (bought / ready / first used):`);
      for (const [nm, x] of [['bought', 'buy'], ['ready', 'ready'], ['first used', 'act']]) console.log('  ' + line(nm, P, (r) => fc(r, r.pw[kk] && r.pw[kk][x])));
    }
  }
  const cnt = (R, fn) => { const o = {}; for (const r of R) { const x = fn(r); if (x) o[x] = (o[x] || 0) + 1; } return JSON.stringify(o); };
  const AP = pairs.filter(([b]) => b.f === 'allies');
  console.log('\nAllies, per match, from first combat: Air Strike bought / ready / first used; first command strike; first power fired');
  for (const [b, c] of AP) {
    const one = (r) => { const p = r.pw.cas || {}, fp = firstPw(r); return `combat ${mmss(r.combat)}; Air Strike ${mmss(fc(r, p.buy))} / ${mmss(fc(r, p.ready))} / ${mmss(fc(r, p.act))}; strike ${r.strike ? mmss(fc(r, r.strike[0])) + ' ' + lab('allies', r.strike[1]) : '-'}; first power ${fp ? mmss(fc(r, fp[0])) + ' ' + lab('allies', fp[1]) : '-'}`; };
    console.log(`  ${b.game} (slot ${b.slot})\n    control:   ${one(b)}\n    candidate: ${one(c)}`);
  }
  console.log(`  first power fired: control ${cnt(AP.map(([b]) => b), (r) => firstPw(r) && lab('allies', firstPw(r)[1]))}, candidate ${cnt(AP.map(([, c]) => c), (r) => firstPw(r) && lab('allies', firstPw(r)[1]))}`);
  console.log(`  first command strike: control ${cnt(AP.map(([b]) => b), (r) => r.strike && lab('allies', r.strike[1]))}, candidate ${cnt(AP.map(([, c]) => c), (r) => r.strike && lab('allies', r.strike[1]))}`);
  process.exit(0);
}

const [root, mapsArg = 'bridge,river', variant = 'base', seedsArg = '1', part = '0/1'] = process.argv.slice(2);
const vm = require('vm'), headless = require(root + '/server/headless.js');
if (!(variant in VARIANTS)) throw new Error('variant: ' + Object.keys(VARIANTS).join(', '));
const [pi, pn] = part.split('/').map(Number);
const games = [];
for (const map of mapsArg.split(',')) for (const [a, b] of [['allies', 'soviets'], ['allies', 'rebels'], ['soviets', 'rebels']]) for (const swap of [false, true]) for (let s = 0; s < +seedsArg; s++) games.push({ map, a: swap ? b : a, b: swap ? a : b, swap, seed: 4100 + s * 61 });
let thrown = 0;
games.forEach((g, gi) => {
  if (gi % pn !== pi || gi < +(process.env.FROM || 0)) return;   // (FROM=n: start at game n, to finish a run that was cut short)
  const ctx = headless.load(), run = (x) => vm.runInContext(x, ctx);
  // (round 5: the computer's randomness seeded per battle, the same stream whatever the variant, and the clock held for path finding's time
  // budget (world.js clockFix, as the motion test does), so a battle plays the same every time and control and candidate battles are the
  // same battle until the pace makes them differ; RAND=0 for the old way)
  const rs = (g.seed * 7919 + gi * 104729) >>> 0;
  if (process.env.RAND !== '0') run(`clockFix = 0; (() => { let t = ${rs}; Math.random = () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; })(); 0`);
  run(VARIANTS[variant] + `
    newWorld('${g.a}', 'hard', ${g.seed}, 0, false, '${g.map}', [{ faction: '${g.a}', ally: 0, ai: true, diff: 'hard' }, { faction: '${g.b}', ally: 1, ai: true, diff: 'hard' }]);
    G.teams.forEach((t) => { t.isAI = true; t.auto = true; });
    var T = G.teams.map(() => ({ hit: null, armed: null, tank: null, pw: {} })), FIRST = { combat: null };
    var pwOf = (i, k) => T[i].pw[k] || (T[i].pw[k] = { buy: null, ready: null, act: null });
    var dm = damage; damage = function (t, amount, wh, attacker) {
      if (attacker && attacker.team !== undefined && t && t.team !== undefined && t.team >= 0 && attacker.team !== t.team && amount > 0 && t.alive && hostile(attacker.team, t.team)) {
        if (FIRST.combat === null) FIRST.combat = G.t;
        if (T[attacker.team] && T[attacker.team].hit === null) T[attacker.team].hit = G.t;
      }
      return dm.apply(this, arguments);
    };
    var lp = launchPower; launchPower = function (team, key) { const r = lp.apply(this, arguments); if (r) { const p = pwOf(team.id, key); if (p.act === null) p.act = G.t; } return r; };
    var au = addUnit; addUnit = function (type, team) { const u = au.apply(this, arguments); const d = UNIT_DEFS[type], X = T[team.id];
      if (X && d && G.t > 1 && d.cls === 'veh' && !d.harvester && type !== 'harv' && !d.scripted && (d.weapon || d.weapon2)) { if (!X.armed) X.armed = [G.t, type]; if (!X.tank && ${JSON.stringify(TANKS)}.includes(type)) X.tank = [G.t, type]; }
      return u; };
    var sample = () => { for (const t of G.teams) for (const k of Object.keys(POWERS)) {
      if (!hasPower(t, k)) continue;
      const p = pwOf(t.id, k), n = genPowerNode(t, k);
      if (p.buy === null && n) { const l = genOf(t).log.find((x) => x.id === n.id); if (l) p.buy = l.t; }
      if (p.ready === null && powerReady(t, k)) p.ready = G.t;
    } };
    0`);
  let err = null;
  const t0 = Date.now();
  try {
    for (let i = 0; i < 30 * 60 * 25 && !run('!!G.over'); i++) { ctx.get('update')(1 / 30); run('sample()'); }
  } catch (e) { err = e.message; thrown++; }
  const end = run(`G.over ? 'won by ' + G.teams.filter((t) => t.ally === G.over.winner).map((t) => t.faction).join('+') + ' at ' + Math.round(G.over.t) + ' s' : 'no result at ' + Math.round(G.t) + ' s'`);
  const id = `${g.a} v ${g.b} on ${g.map}${g.swap ? ' (swapped)' : ''} seed ${g.seed}`;
  const rows = JSON.parse(run(`JSON.stringify(G.teams.map((t, i) => { const g = genOf(t), promo = {}; for (const l of g.log) if (!l.id && promo[l.rank] === undefined) promo[l.rank] = l.t;
    const cap = g.log.find((l) => l.id && genNode(t, l.id).rank === 5), X = T[i], st = Object.entries(X.pw).filter(([k, p]) => ${JSON.stringify(STRIKES)}.includes(k) && p.act !== null).sort((a, b) => a[1].act - b[1].act)[0];
    return { f: t.faction, slot: i, combat: FIRST.combat, hit: X.hit, armed: X.armed, tank: X.tank, promo, strike: st ? [st[1].act, st[0]] : null, capstone: cap ? [cap.t, cap.id] : null,
      pw: X.pw, rank: g.rank, xp: Math.round(g.xp), pk: g.pk, spent: g.spent }; }))`));
  console.log(`${id}: ${end}${err ? ' ERROR ' + err : ''} (${Math.round((Date.now() - t0) / 1000)} s)`);
  for (const r of rows) console.log('ROW ' + JSON.stringify(Object.assign(r, { variant, map: g.map, game: id, end, seeded: process.env.RAND !== '0' ? rs : null })));
});
console.log(thrown ? `ERRORS: ${thrown}` : 'no errors');
process.exitCode = thrown ? 1 : 0;
