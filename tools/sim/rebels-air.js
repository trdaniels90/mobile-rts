// Rebels: the Rocket Emplacement under a live air raid, against the Allied AA Gun as the baseline (headless, no browser).
// node tools/sim/rebels-air.js <repo> [seeds]
// For each defence (the Rebels' Rocket Emplacement, no power; the Allies' AA Gun, powered; the AA Gun on low power) and each
// raider (a Hind helicopter, a MiG jet with an Airfield to rearm at), seeds times: the raider is sent at a structure beside
// the defence. Measured over 60 s: the damage the defence did to aircraft (and per second while the raider was in its
// reach), shots, whether the raider died and when. An enemy Heavy Tank stands in the defence's reach the whole time: an
// air-only defence must never fire at it. Flare decoys of its rockets are counted. Ends PASS or FAIL.
const vm = require('vm');
const [root, seedsArg = '3'] = process.argv.slice(2);
const headless = require(root + '/server/headless.js');
let fails = 0;
const ok = (c, msg) => { console.log((c ? '  ok   ' : '  FAIL ') + msg); if (!c) fails++; };

function raid(def, raider, seed, lowPower) {
  const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
  const fac = def === 'remp' ? 'rebels' : 'allies';
  run(`newWorld('${fac}', 'normal', ${seed}, 0, false, 'bridge', [{ faction: '${fac}', ally: 0, ai: false }, { faction: 'soviets', ally: 1, ai: false }]);
    G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; }
    var D = G.teams[0], S = G.teams[1], cy = buildingsOf(0)[0], scy = buildingsOf(1)[0];
    var free = (x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = idx(x + i, y + j); if (!inMap(x + i, y + j) || G.block[c] || G.bld[c] || G.ore[c] || G.terr[c] === 4 || G.terr[c] === 5) return false; } return true; };
    var spot = (x0, y0, w, h) => { for (let r = 0; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (free(x0 + dx, y0 + dy, w, h)) return [x0 + dx, y0 + dy]; };
    var dir = [Math.sign(MID - cy.cx) || 1, Math.sign(MID - cy.cy) || 1];
    var p = spot(cy.cx + dir[0] * 7, cy.cy + dir[1] * 7, 1, 1), DEF = addBuilding('${def}', D, p[0], p[1]); DEF.buildT = 1;
    var q = spot(p[0] + 2, p[1], 2, 2), TGT = addBuilding('barracks', D, q[0], q[1]); TGT.buildT = 1;
    ${def === 'aagun' && !lowPower ? "addBuilding('apower', D, ...spot(cy.cx - dir[0] * 5, cy.cy - dir[1] * 5, 3, 3)).buildT = 1;" : ''}
    ${def === 'aagun' && lowPower ? "for (let i = 0; i < 3; i++) addBuilding('dome', D, ...spot(cy.cx - dir[0] * 6 + i * 3, cy.cy - dir[1] * 6, 2, 2)).buildT = 1;" : ''}
    addBuilding('airfield', S, ...spot(scy.cx + 4, scy.cy + 4, 4, 3)).buildT = 1;
    updatePower();
    var tk = spot(p[0] - dir[0] * 3, p[1] - dir[1] * 3, 1, 1), TANK = addUnit('htank', S, (tk[0] + 0.5) * CELL, (tk[1] + 0.5) * CELL);
    TANK.order = { type: 'guard', x: TANK.x, y: TANK.y }; TANK.weaponOff = true; TANK.fireT = 0;
    var A = addUnit('${raider}', S, DEF.x + dir[0] * 26 * CELL, DEF.y + dir[1] * 26 * CELL);
    var hp0 = A.hp, log = { shotsAir: 0, shotsGround: 0, dmg: 0, inReach: 0, died: null, decoyed: 0, burnt: 0, seen: new Set() };
    var fw = fireWeapon; fireWeapon = function (src, w, t, f) { if (src === DEF && t) { if (t.cls === 'air') log.shotsAir++; else log.shotsGround++; } return fw.apply(this, arguments); };
    var dm = damage; damage = function (t, amount) { const h = t.hp; const r = dm.apply(this, arguments); if (t === A) log.dmg += Math.max(0, h - Math.max(0, t.hp)); return r; };
    commandAttack([A], TGT);
    0`);
  for (let i = 0; i < 60 * 30; i++) {
    ctx.get('update')(1 / 30);
    run(`if (A.alive && Math.hypot(A.x - DEF.x, A.y - DEF.y) <= DEF.def.weapon.range) log.inReach += 1 / 30; if (!A.alive && log.died === null) log.died = Math.round(G.t * 10) / 10; if (TANK.alive) { TANK.target = null; } for (const q of G.projectiles) if (q.from === DEF && !log.seen.has(q)) { if (q.decoy) { log.decoyed++; log.seen.add(q); } else if (q.dead && q.aa && q.fuel <= 0) { log.burnt++; log.seen.add(q); } } 0`);
  }
  return run(`({ low: D.low, power: D.power, dps: log.inReach > 0 ? Math.round(log.dmg / log.inReach * 10) / 10 : 0, dmg: Math.round(log.dmg), inReach: Math.round(log.inReach * 10) / 10, shotsAir: log.shotsAir, shotsGround: log.shotsGround, died: log.died, decoyed: log.decoyed, burnt: log.burnt, hp0, tankHp: Math.round(TANK.hp) })`);
}

const seeds = +seedsArg, rows = {};
for (const raider of ['hind', 'mig']) for (const [def, low] of [['remp', false], ['aagun', false], ['aagun', true]]) {
  const key = `${def}${low ? ' (low power)' : ''} v ${raider}`;
  rows[key] = [];
  for (let s = 0; s < seeds; s++) { const r = raid(def, raider, 500 + s * 131, low); rows[key].push(r); console.log('  ' + key + ' ' + JSON.stringify(r)); }
}
const avg = (k, f) => rows[k].reduce((a, r) => a + f(r), 0) / rows[k].length;
for (const raider of ['hind', 'mig']) {
  const R = `remp v ${raider}`, Aa = `aagun v ${raider}`, L = `aagun (low power) v ${raider}`;
  console.log(`${raider}: Rocket Emplacement ${avg(R, (r) => r.dps).toFixed(1)} dmg/s in reach, AA Gun ${avg(Aa, (r) => r.dps).toFixed(1)}, AA Gun on low power ${avg(L, (r) => r.dps).toFixed(1)}`);
  ok(rows[R].every((r) => r.shotsGround === 0), `${raider}: the Rocket Emplacement never fired at the tank in its reach`);
  ok(rows[R].every((r) => r.shotsAir > 0 && !r.low && r.power.use === 0), `${raider}: the Rocket Emplacement fired with no power`);
  ok(rows[L].every((r) => r.low && r.shotsAir === 0), `${raider}: baseline check, the AA Gun on low power does not fire`);
  const a = avg(R, (r) => r.dps), b = avg(Aa, (r) => r.dps);
  // A helicopter: the same damage as the AA Gun. A jet drops flares that pull about a quarter of the rockets aside (flak
  // cannot be decoyed), and rockets are slower in flight, so the jet takes longer; it must still be shot down every raid.
  if (raider === 'hind') ok(b > 0 && a >= b * 0.75 && a <= b * 1.25, `${raider}: Rocket Emplacement damage within 25% of the AA Gun's (${a.toFixed(1)} v ${b.toFixed(1)} dmg/s)`);
  else ok(rows[R].every((r) => r.died !== null), `${raider}: the Rocket Emplacement shot it down in every raid (${a.toFixed(1)} v the AA Gun's ${b.toFixed(1)} dmg/s; ${rows[R].reduce((n, r) => n + r.decoyed, 0)} rockets pulled aside by flares)`);
}
console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exit(fails ? 1 : 0);
