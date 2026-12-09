// Close Air Support's A/B warning ring (round 10, PRIVATE: local branch rebels-art; SCRIPTED, headless). Does the ring show where the
// strike can actually hit? Copper Bluffs, world() from bridge-strikes.js, the Soviets striking. POWERS.cas.warn = 3 (the ring on).
// Aim points: the bridge's middle and a spot on each bank. Around each, Allied targets on every second free cell out to 420 px (Medium
// Tanks and Riflemen in turn, made too tough to die, so every pass finds them). CAS I, II and III (1, 2 and 3 planes), both starts.
// Recorded: the ring's radius, how long before the first shot it went down, every hit by the planes (missile, its blast, or gun round)
// and how far from the aim point, and the passes. Checks: no hit outside the ring; the ring at least 2.9 s before the first shot (or at launch, when the flight is shorter);
// 2 passes; and with the ring off, the same hits (damage unchanged).
// node tools/sim/cas-ring.js <repo>
const root = require('path').resolve(process.argv[2] || '.');
process.argv[2] = root;
const { world } = require('./bridge-strikes.js');
let passed = 0, failed = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (c) passed++; else failed++; };
const RUN = (aim, tier, warn) => `(() => {
  POWERS.cas.warn = ${warn}; const up = SO.upgrades; up.cas1 = true; up.cas2 = ${tier >= 2}; up.cas3 = ${tier >= 3};
  const A = ${aim}, us = [], taken = new Set(); let k = 0;
  for (let r = 0; r <= 420; r += CELL * 2) for (let a = 0, n = Math.max(1, Math.round(2 * Math.PI * r / (CELL * 2))); a < n; a++) {
    const c = cellOfPos(A.x + Math.cos(a * 2 * Math.PI / n) * r, A.y + Math.sin(a * 2 * Math.PI / n) * r);
    if (c < 0 || c >= NCELLS || taken.has(c) || !freeCell(c)) continue; taken.add(c);
    const p = cellCenter(c), u = addUnit(k++ % 2 ? 'rifle' : 'mtank', AL, p.x, p.y); u.maxHp = u.hp = 1e6; u.order = { type: 'hold' }; us.push(u); }
  // (only damage from the planes: the Soviets' own starting Riflemen shoot targets near their base)
  const hits = [], mine = new Set(us); let S = null, passes = 0, planes = 0;
  if (!globalThis._dmg0) globalThis._dmg0 = damage;
  damage = function (e, dmg, wh, src) { if (mine.has(e) && src && src.flight && src.flight.key === 'cas') hits.push(Math.round(Math.hypot(e.x - A.x, e.y - A.y))); return _dmg0.apply(this, arguments); };
  SO.powers.cas = POWERS.cas.charge; const tL = G.t; launchPower(SO, 'cas', A.x, A.y);
  for (let i = 0; i < 45 * 30; i++) { update(1 / 30);
    const ps = unitsOf(SO.id).filter((p) => p.flight && p.flight.key === 'cas'); planes = Math.max(planes, ps.length);
    for (const p of ps) { S = p.flight.strike; passes = Math.max(passes, p.flight.pass); } }
  return { targets: us.length, planes, passes, ringR: S && S.warnT ? S.wr : null, lead: S && S.warnT && S.shotT ? +(S.shotT - S.warnT).toFixed(2) : null, eta: S && S.warnLead != null ? +S.warnLead.toFixed(2) : null, atLaunch: !!(S && S.warnT && S.warnT - tL < 0.1),
    hits: hits.length, hitMax: hits.length ? Math.max(...hits) : null, sig: hits.join(',') };
})()`;
for (const side of [0, 1]) for (const [an, aim] of [['bridge', 'BMID'], ['near bank', 'BFROM'], ['far bank', 'BTO']]) for (const tier of [1, 2, 3]) {
  const on = world(side).J(RUN(aim, tier, 3)), off = world(side).J(RUN(aim, tier, 0));
  const s = `Allies side ${side + 1}, ${an}, CAS ${'I'.repeat(tier)} (${on.planes} planes):`;
  console.log(`${s} ring ${on.ringR} px, ${on.lead} s before the first shot (planned ${on.eta} s); ${on.hits} hits on ${on.targets} targets, farthest ${on.hitMax} px; passes ${on.passes}; ring off: ${off.hits} hits, farthest ${off.hitMax} px`);
  ok(on.ringR && on.hitMax !== null && on.hitMax <= on.ringR, `${s} every hit inside the ring (${on.hitMax} <= ${on.ringR})`);
  ok(on.lead !== null && (on.lead >= 2.9 || on.atLaunch), `${s} ring ${on.lead} s before the first shot${on.atLaunch ? ' (put down at launch: the flight is shorter than 3 s)' : ''}`);
  ok(on.passes === 2 && off.passes === 2 && on.sig === off.sig, `${s} 2 passes and the same hits with the ring off (damage unchanged)`);
}
console.log(`${passed} ok, ${failed} failed: ${failed ? 'FAIL' : 'PASS'}`);
process.exit(failed ? 1 : 0);
