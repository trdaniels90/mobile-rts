// Smart Area Attack responsiveness (Round 4 PC feedback #1): how soon a direct area-attack order turns into shooting.
// Twelve scenes with the same start and the same order; for each: time from the order to the first shot, to half the
// eligible units firing, how far units walk before their first shot (all of them, and those already in reach), the time a
// unit takes to fire at a new target once its own is destroyed, the order's own cost, and crowding at the end.
//   node tools/sim/saa-engage.js <repo> [--json out.json]
// Run it on two checkouts (the old candidate and the new one) to compare: the scenes and the generator's seed are identical.
// Scene 12 is an ordinary Auto Dispatch (hunt) wave: its whole run is fingerprinted, to show it is untouched.
const [root, ...rest] = process.argv.slice(2);
const out = rest.includes('--json') ? rest[rest.indexOf('--json') + 1] : null;
const world = require(root + '/tools/sim/lib/harness.js').make(root);
const J = (run, s) => JSON.parse(run(`JSON.stringify((() => { ${s} })())`));
const LIB = `
var seed = (s) => { Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
var still = (us) => { for (const x of us) { x.order.hold = true; x.cstance = 'holdfire'; } return us; };
// Watch an order: every simulation step, who has fired, how far each walked before its first shot, retargeting delays.
var watch = (army, secs, opt) => {
  opt = opt || {};
  const st = army.map((u) => ({ u, s0: u.shots || 0, x: u.x, y: u.y, walk: 0, first: null, inReach: false, tgt: null, lost: null, re: [] }));
  for (const s of st) { const t = s.u.order && s.u.order.target; s.need = 0; if (t) { const w = s.u.def.weapon; s.inReach = !!w && distTo(s.u, t) <= wRange(s.u, w); s.need = w ? Math.max(0, distTo(s.u, t) - wRange(s.u, w)) : 0; } }
  const t0 = G.t; let tFirst = null, tHalf = null; const elig = st.filter((s) => s.u.order && s.u.order.type === 'attack').length;
  for (let i = 0; i < Math.round(secs * 30); i++) {
    update(1 / 30);
    let fired = 0;
    for (const s of st) {
      const u = s.u;
      if (!u.alive) continue;
      if (s.first === null) { s.walk += Math.hypot(u.x - s.x, u.y - s.y); if ((u.shots || 0) !== s.s0) { s.first = G.t - t0; if (tFirst === null) tFirst = s.first; } }
      s.x = u.x; s.y = u.y;
      if (s.first !== null) fired++;
      const t = u.order && u.order.type === 'attack' ? u.order.target : null;
      if (s.tgt && !s.tgt.alive && s.lost === null) { s.lost = G.t; s.lostShots = u.shots || 0; }
      if (s.lost !== null && (u.shots || 0) !== s.lostShots) { s.re.push(G.t - s.lost); s.lost = null; }
      s.tgt = t && t.alive ? t : s.lost !== null ? s.tgt : t;
    }
    if (tHalf === null && elig && fired * 2 >= elig) tHalf = G.t - t0;
  }
  const r2 = (v) => (v === null ? null : +v.toFixed(2)), avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const walks = st.map((s) => s.walk / CELL), extra = st.filter((s) => s.first !== null).map((s) => Math.max(0, s.walk - s.need) / CELL), walksIn = st.filter((s) => s.inReach).map((s) => s.walk / CELL), re = [].concat(...st.map((s) => s.re));
  const alive = army.filter((u) => u.alive && u.kind === 'unit' && u.cls !== 'air'); let overlap = 0;
  for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) if (Math.hypot(alive[i].x - alive[j].x, alive[i].y - alive[j].y) < (alive[i].def.r + alive[j].def.r) * 0.5) overlap++;
  return { units: army.length, eligible: elig, inReachAtOrder: walksIn.length, firstShot: r2(tFirst), halfEngaged: r2(tHalf), neverFired: st.filter((s) => s.first === null).length,
    walkBeforeFirst: r2(avg(walks)), walkBeforeFirstInReach: r2(avg(walksIn)), extraWalk: r2(avg(extra)), retargetN: re.length, retargetAvg: r2(avg(re)), retargetMax: re.length ? r2(Math.max(...re)) : null, overlapEnd: overlap };
};
var order = (army, targets) => { const t = performance.now(); const res = commandAreaAttack(army, targets); return { ms: +(performance.now() - t).toFixed(2), assigned: res.assigned }; };
var at = (p, dx, dy) => ({ x: p.x + dx, y: p.y + (dy || 0) });
`;
const SCENES = [
  ['1 infantry already in reach', { }, `const p = spot(0.4), a = mk('rifle', 0, 8, p, 18), e = tough(still(mk('rifle', 1, 6, at(p, 95), 18)));`],
  ['2 tanks already in reach', { }, `const p = spot(0.4), a = mk('mtank', 0, 6, p, 34), e = tough(still(mk('htank', 1, 4, at(p, 150), 34)));`],
  ['3 mixed army approaching', { }, `const p = spot(0.35), a = mk('mtank', 0, 4, p, 34).concat(mk('rifle', 0, 8, at(p, 0, 80), 18), mk('rocket', 0, 4, at(p, 0, 130), 18)), e = tough(still(mk('htank', 1, 3, at(p, 380), 34).concat(mk('rifle', 1, 6, at(p, 380, 80), 18))));`],
  ['4 light vehicles (turrets)', { faction: 'rebels' }, `const p = spot(0.4), a = mk('skirm', 0, 6, p, 30), e = tough(still(mk('rifle', 1, 6, at(p, 260), 18)));`],
  ['5 fixed guns (stationary fire)', { faction: 'rebels' }, `const p = spot(0.4), a = mk('mortar', 0, 4, p, 34), e = tough(still(mk('rifle', 1, 6, at(p, 420), 18)));`],
  ['6 artillery and launchers', { faction: 'rebels' }, `const p = spot(0.38), a = mk('sandstorm', 0, 3, p, 40).concat(mk('arty', 0, 3, at(p, 0, 90), 40)), e = tough(still(mk('htank', 1, 4, at(p, 560), 34)));`],
  ['7 crowded bridge (Copper Bluffs)', { map: 'bluffs' }, `const deck = []; for (let c = 0; c < NCELLS; c++) if (G.terr[c] === 5 && !(G.ford && G.ford[c])) deck.push(c);
    const mid = cellCenter(deck[Math.floor(deck.length / 2)]), p = cellCenter(nearestFreeCell(cellOfPos(mid.x - 230, mid.y), 10));
    const a = mk('mtank', 0, 6, p, 32).concat(mk('rifle', 0, 8, at(p, -60, 0), 16)), e = tough(still(mk('htank', 1, 3, at(mid, 160), 32).concat(mk('rifle', 1, 6, at(mid, 200, 40), 16))));`],
  ['8 retargeting after kills', { }, `const p = spot(0.4), a = mk('mtank', 0, 6, p, 34), e = still(mk('rifle', 1, 10, at(p, 170), 20)).concat(still(mk('ltank', 1, 3, at(p, 230, 60), 34)));`],
  ['9 many on one target', { }, `const p = spot(0.4), a = mk('rifle', 0, 12, p, 18).concat(mk('mtank', 0, 4, at(p, 0, 90), 34)), e = tough(still(mk('htank', 1, 1, at(p, 200))));`],
  ['10 friends in the way', { }, `const p = spot(0.4), block = mk('mtank', 0, 6, at(p, 70), 30); for (const b of block) { b.order.hold = true; }
    const a = mk('rifle', 0, 8, p, 18).concat(mk('mtank', 0, 3, at(p, -50), 34)), e = tough(still(mk('rifle', 1, 6, at(p, 230), 18)));`],
  ['11 large order (60 on 30)', { }, `const p = spot(0.33), a = mk('mtank', 0, 20, p, 32).concat(mk('rifle', 0, 28, at(p, 0, 140), 16), mk('rocket', 0, 12, at(p, 0, 220), 16)), e = tough(still(mk('htank', 1, 10, at(p, 420), 32).concat(mk('rifle', 1, 20, at(p, 420, 140), 16))));`],
];
const R = { root, scenes: {} };
for (const [name, opt, set] of SCENES) {
  const run = world(opt); run(LIB);
  const r = J(run, `seed(4242); ${set} const o = order(a, e); const res = watch(a, ${name.startsWith('6') ? 40 : name.startsWith('11') ? 30 : 25}); res.orderMs = o.ms; res.assigned = o.assigned; return res;`);
  R.scenes[name] = r;
  console.log(name.padEnd(34), JSON.stringify(r));
}
// 12 An Auto Dispatch (hunt) wave: fingerprint of its whole run (positions every second), and lanes dealt as before.
{
  const run = world({}); run(LIB);
  const r = J(run, `seed(99); const p = spot(0.3), a = mk('mtank', 0, 6, p, 32).concat(mk('rifle', 0, 8, at(p, 0, 70), 18)); const e = still(mk('rifle', 1, 6, spot(0.62), 18));
    commandHunt(a); const lanes = a.filter((u) => u.lane).length; let h = 0; for (let s = 0; s < 40; s++) { for (let i = 0; i < 30; i++) update(1 / 30); for (const u of a) h = (h * 31 + Math.round(u.x) * 7 + Math.round(u.y)) % 1000000007; }
    return { lanes, fingerprint: h, killed: e.filter((x) => !x.alive).length };`);
  R.scenes['12 Auto Dispatch wave'] = r;
  console.log('12 Auto Dispatch wave'.padEnd(34), JSON.stringify(r));
}
if (out) require('fs').writeFileSync(out, JSON.stringify(R, null, 1));
