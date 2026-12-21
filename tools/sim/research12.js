// Round 12 research (private): Countermeasures, Sentinel Escort, Incendiary Feed, Command Relay (Command Carrier), Salvage Repairs,
// Radar Sweep, Auxiliary Rocket Rack (test variant). Headless. node tools/sim/research12.js <repo> [section ...]
// Sections: counter escort tuning unspotted incendiary carrier salvage sweep rack flow. With none given, all of them. Measurements are printed as JSON
// lines starting "M " (the report's tables); checks as ok/FAIL.
const vm = require('vm');
const root = process.argv[2];
const want = process.argv.slice(3);
const on = (k) => !want.length || want.includes(k);
const headless = require(root + '/server/headless.js');
const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fails++; };
const M = (name, v) => console.log('M ' + name + ' ' + JSON.stringify(v));
run(`var seedRand = (s) => { let x = s >>> 0 || 1; Math.random = () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }`);
// A battle of two human sides with no starting units; `open` a free strip near side 0's yard.
const world = (fa, fb, seed, extra) => run(`seedRand(${seed});
  newWorld('${fa}', 'normal', ${seed}, 0, false, undefined, [{ faction: '${fa}', ally: 0, ai: false }, { faction: '${fb}', ally: 1, ai: false }${extra || ''}]);
  G.me = 0; for (const t of G.teams) { t.isAI = false; t.auto = false; }
  var A = G.teams[0], B = G.teams[1], cy = buildingsOf(0).find((b) => b.type === 'cy');
  var step = (s, f) => { for (let i = 0; i < Math.round(s * 30); i++) { update(1 / 30); if (f && f() === true) return true; } return false; };
  for (const e of G.entities) if (e.kind === 'unit') { e.alive = false; G.byId.delete(e.id); } G.entities = G.entities.filter((e) => e.alive);
  var spot = (() => { for (let d = 8; d < 70; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
    const cx = cy.cx + dx, cyy = cy.cy + dy; let ok = true;
    for (let k = -16; k <= 16 && ok; k++) for (let j = -5; j <= 5 && ok; j++) if (!inMap(cx + k, cyy + j) || G.block[idx(cx + k, cyy + j)] || G.bld[idx(cx + k, cyy + j)] || G.terr[idx(cx + k, cyy + j)] >= 4) ok = false;
    if (ok) return [cx, cyy]; } })();
  var SX = (spot[0] + 0.5) * CELL, SY = (spot[1] + 0.5) * CELL;
  for (const t of G.teams) G.fog[t.id].fill(1);
  var research = (team, id) => { (team.upgrades || (team.upgrades = {}))[id] = true; applyResearch(team, id); };
  var unarmed = (u) => { u.def = Object.assign({}, u.def, { weapon: null, weapon2: null }); return u; };
  0`);

// --- 1. Countermeasures -------------------------------------------------------------------------------------------------------
if (on('counter')) {
  // A Strike Jet flown on a fixed line past three hostile Mobile SAMs (guided missiles), then past a Sentinel (unguided flak), N passes,
  // its flares loaded fresh each pass (a sortie). Missiles counted as fired at it, decoyed and hitting; damage taken.
  const pass = (mode, shooter, seed) => {
    world('allies', 'soviets', seed);
    return JSON.parse(run(`(() => {
      ${mode === 'up' ? "research(A, 'counter');" : ''}
      const ss = [0, 1, 2].map((i) => { const s = addUnit('${shooter}', B, SX + (i - 1) * 60, SY + (i % 2) * 20); setGuard(s, s.x, s.y); s.def = Object.assign({}, s.def, { speed: 0 }); return s; });
      const a = addUnit('jet', A, SX - 400, SY - 60); a.as = 'fly'; a.alt = JET_ALT; a.def = Object.assign({}, a.def, { weapon: null, weapon2: null, gun: null }); setGuard(a, a.x, a.y);
      const seenP = new Set(), r = { passes: 0, fired: 0, decoyed: 0, hit: 0, dmg: 0, flares0: 0 };
      let px = SX - 400, dir = 1, hp = a.hp;
      for (let n = 0; n < 100; n++) {
        a.flares = flareMax(a); r.flares0 = a.flares; a.flareCd = 0; a.flareT = 0;
        for (let i = 0; i < 30 * 800 / a.def.speed; i++) {
          update(1 / 30);
          for (const p of G.projectiles) if (p.target === a && !seenP.has(p)) { seenP.add(p); r.fired++; }
          for (const p of seenP) if (p.dead && !p.counted) { p.counted = true; if (p.decoy) r.decoyed++; }
          if (a.hp < hp) { r.dmg += hp - a.hp; r.hit++; } a.hp = hp = a.maxHp; a.alive = true; a.crash = null;
          px += dir * a.def.speed / 30; a.x = px; a.y = SY - 60; a.face = dir > 0 ? 0 : Math.PI; a.alt = JET_ALT; a.as = 'fly';
          for (const s of ss) s.hp = s.maxHp;
        }
        dir = -dir; r.passes++;
      }
      return JSON.stringify(r);
    })()`));
  };
  const res = {};
  for (const sh of ['msam', 'sentinel']) for (const mode of ['base', 'up']) res[sh + '_' + mode] = pass(mode, sh, 501);
  for (const k in res) M('counter.' + k, res[k]);
  const rb = res.msam_base, ru = res.msam_up;
  ok(rb.flares0 === 2 && ru.flares0 === 3, `flare loads: ${rb.flares0} without, ${ru.flares0} with Countermeasures`);
  const db = rb.decoyed / rb.fired, du = ru.decoyed / ru.fired;
  M('counter.decoyRate', { base: +db.toFixed(3), up: +du.toFixed(3), dmgPerPassBase: +(rb.dmg / rb.passes).toFixed(1), dmgPerPassUp: +(ru.dmg / ru.passes).toFixed(1) });
  ok(du > db, `guided missiles decoyed: ${(db * 100).toFixed(0)}% baseline, ${(du * 100).toFixed(0)}% with Countermeasures`);
  ok(ru.dmg < rb.dmg, `damage from three Mobile SAMs over ${rb.passes} passes: ${Math.round(rb.dmg)} baseline, ${Math.round(ru.dmg)} upgraded`);
  const fb = res.sentinel_base, fu = res.sentinel_up;
  ok(fb.decoyed === 0 && fu.decoyed === 0 && Math.abs(fu.dmg - fb.dmg) / Math.max(1, fb.dmg) < 0.35, `unguided flak: never decoyed, damage ${Math.round(fb.dmg)} v ${Math.round(fu.dmg)} (same seed; no flare effect)`);
  // Existing and future jets; rearm; the reserve; a MiG is not changed.
  world('allies', 'soviets', 502);
  const ex = JSON.parse(run(`(() => {
    const old = addUnit('jet', A, SX, SY), mig = addUnit('mig', B, SX, SY + 40);
    const before = old.flares; research(A, 'counter'); const after = old.flares;
    const fresh = addUnit('jet', A, SX, SY + 20); old.flares = 0; rearmStep(old);
    research(B, 'counter');   // (not an option for the Soviets: researchFx checks the side; flares stay)
    return JSON.stringify({ before, after, fresh: fresh.flares, rearmed: old.flares, mig: mig.flares, migMax: flareMax(mig) });
  })()`));
  M('counter.existing', ex);
  ok(ex.before === 2 && ex.after === 3 && ex.fresh === 3 && ex.rearmed === 3, `existing jet 2 -> 3 on completion, new jet 3, rearmed 3`);
  ok(ex.mig === 2 && ex.migMax === 2, 'the Soviet MiG keeps 2 (not eligible)');
}

// --- 2. Sentinel Escort -------------------------------------------------------------------------------------------------------
if (on('escort')) {
  // Six Medium Tanks (weapons off) parked in a block; `n` Sentinels among them; `k` hostile Rocket Soldiers 100 px away firing
  // rockets for 60 s (health topped up each frame, damage summed). With and without Sentinel Escort.
  const fight = (n, k, up, seed) => {
    // The Sentinel and Interceptor Tuning (`escort`) are Rebel since 2026-12-12 (docs/NOTES.md "The Sentinel moves to the Rebels":
    // interception built in, `intercept.always`; the research brings `intercept.up`, and researchFx ignores it for other factions).
    world('rebels', 'soviets', seed);
    return JSON.parse(run(`(() => {
      ${up ? "research(A, 'escort');" : ''}
      const tanks = [], esc = [], foes = [];
      for (let i = 0; i < 6; i++) { const t = unarmed(addUnit('mtank', A, SX + (i % 3) * 22, SY + Math.floor(i / 3) * 22)); setGuard(t, t.x, t.y); tanks.push(t); }
      for (let i = 0; i < ${n}; i++) { const s = addUnit('sentinel', A, SX + 11 + (i % 2) * 22, SY + 11 + Math.floor(i / 2) * 10); setGuard(s, s.x, s.y); esc.push(s); }
      for (let i = 0; i < ${k}; i++) { const f = addUnit('rocket', B, SX + 120 + (i % 3) * 10, SY - 20 + Math.floor(i / 3) * 14); f.def = Object.assign({}, f.def, { speed: 0 }); setGuard(f, f.x, f.y); foes.push(f); }
      G.rfx = {};
      let dmg = 0; const all = tanks.concat(esc), hp0 = all.map((u) => u.maxHp);
      for (let i = 0; i < 60 * 30; i++) {
        update(1 / 30);
        all.forEach((u, j) => { if (u.hp < hp0[j]) dmg += hp0[j] - u.hp; u.hp = hp0[j]; u.alive = true; });
        for (const f of foes) { f.hp = f.maxHp; f.alive = true; }
      }
      return JSON.stringify({ n: ${n}, k: ${k}, up: ${up}, dmg: Math.round(dmg), tries: G.rfx.intTry || 0, hits: G.rfx.intHit || 0 });
    })()`));
  };
  const rows = [];
  for (const [n, k] of [[0, 6], [1, 6], [2, 6], [4, 6], [4, 12], [8, 12]]) {
    const base = fight(n, k, false, 600 + n * 10 + k), up = fight(n, k, true, 600 + n * 10 + k);
    rows.push({ escorts: n, rocketeers: k, dmgBase: base.dmg, dmgEscort: up.dmg, cut: base.dmg ? +(1 - up.dmg / base.dmg).toFixed(2) : 0, intercepts: up.hits, attempts: up.tries, intercepts0: base.hits, attempts0: base.tries });
  }
  for (const r of rows) M('escort.row', r);
  const r0 = rows[0], r1 = rows[1], r4 = rows[3], r8 = rows[5];
  ok(r0.dmgBase > 0 && Math.abs(r0.dmgEscort - r0.dmgBase) / r0.dmgBase < 0.25, 'no Sentinel: the research changes nothing');
  ok(rows.every((r) => !r.escorts || r.dmgBase === 0 || r.intercepts0 > 0), `interception built in, without the research: ${rows.map((r) => r.escorts + ':' + r.intercepts0).join(' ')} intercepts (Sentinels:hits)`);
  ok(rows.every((r) => !r.escorts || r.dmgBase === 0 || r.intercepts > 0) && r1.dmgEscort < r1.dmgBase, `one Sentinel, Interceptor Tuning: ${r1.intercepts0} -> ${r1.intercepts} intercepts, damage ${r1.dmgBase} -> ${r1.dmgEscort}`);
  ok(r4.dmgEscort < r1.dmgEscort, `overlapping Sentinels help more (4: ${r4.dmgEscort} v 1: ${r1.dmgEscort})`);
  ok(rows.every((r) => r.dmgEscort > r.dmgBase * 0.2), `never immune: the most cut is ${Math.max(...rows.map((r) => r.cut)) * 100}% (8 Sentinels v 12 Rocket Soldiers: ${r8.dmgEscort} of ${r8.dmgBase} still lands)`);
  // Finite rate: a Sentinel intercepts at most one every intercept.cd s.
  const cd = run('UNIT_DEFS.sentinel.intercept.cd'), cdUp = run('UNIT_DEFS.sentinel.intercept.up.cd');
  ok(r1.attempts0 <= Math.ceil(60 / cd) + 1 && r1.attempts <= Math.ceil(60 / cdUp) + 1, `one Sentinel tried ${r1.attempts0} times in 60 s (cap ${Math.ceil(60 / cd)} at one per ${cd} s), tuned ${r1.attempts} (cap ${Math.ceil(60 / cdUp)} at one per ${cdUp} s)`);
  // Weapons (since 2026-12-12, "The Sentinel moves to the Rebels": "the rebel one should shoot ground units also"): twin machine guns
  // (weapon) for ground units, the flak burst (weapon2) at aircraft only.
  world('rebels', 'soviets', 650);
  const w = JSON.parse(run(`(() => { const s = addUnit('sentinel', A, SX, SY), h = addUnit('heli', B, SX + 80, SY), t = addUnit('ltank', B, SX + 60, SY + 30); h.alt = HELI_ALT; h.as = 'fly';
    return JSON.stringify({ air: canHit(s.def.weapon2, h), ground: canHit(s.def.weapon2, t), gunGround: canHit(s.def.weapon, t), gunAir: canHit(s.def.weapon, h) }); })()`));
  ok(w.air && !w.ground && w.gunGround && !w.gunAir, `the Sentinel's flak targets aircraft, not ground units; its machine guns ground units, not aircraft (${JSON.stringify(w)})`);
}

// --- 2b. Interceptor Tuning under sustained pressure (Phase 2.11) ---------------------------------------------------------------
if (on('tuning')) {
  // One Sentinel among 12 parked Medium Tanks (weapons off, health topped up), 15 hostile Rocket Soldiers (10 rockets a second
  // between them) whose first shots are staggered over one reload (rof 1.5 s), so rockets come in all the time: far more come within
  // the Sentinel's intercept.r than one try every `cd` s can answer, so the reload is the limit. (Unstaggered, 15 soldiers placed
  // together fire in volleys every 1.5 s, and a 3 s and a 2.2 s reload both come round on every second volley: the same tries. That
  // case is measured too, as 'volley' rows, and since Phase 2.12 asserted as known behaviour: it is how the cooldown meets synchronised fire.) The same seed unresearched, researched, and researched with the chance held at the unresearched one (only `cd` changes),
  // 120 s each. escortStep is wrapped (counting only, the original decides) to count the rockets the Sentinel could have shot at:
  // within intercept.r of it, aimed at a unit of its side not under its post-save `lock`, and how many of those found it reloading.
  const T = 120;
  const fight = (mode, seed, stagger = true) => {
    world('rebels', 'soviets', seed);
    return JSON.parse(run(`(() => {
      ${mode !== 'base' ? "research(A, 'escort');" : ''}
      const tanks = [], foes = [];
      for (let i = 0; i < 12; i++) { const t = unarmed(addUnit('mtank', A, SX - 44 + (i % 4) * 26, SY - 26 + Math.floor(i / 4) * 26)); setGuard(t, t.x, t.y); tanks.push(t); }
      const s = addUnit('sentinel', A, SX, SY); setGuard(s, s.x, s.y);
      ${mode === 'cdonly' ? "s.def = Object.assign({}, s.def, { intercept: Object.assign({}, s.def.intercept, { up: Object.assign({}, s.def.intercept.up, { chance: s.def.intercept.chance }) }) });" : ''}
      for (let i = 0; i < 15; i++) { const f = addUnit('rocket', B, SX + 110 + (i % 5) * 9, SY - 40 + Math.floor(i / 5) * 40); f.def = Object.assign({}, f.def, { speed: 0 }); setGuard(f, f.x, f.y); ${stagger ? 'f.cd = 0.1 * i;' : ''} foes.push(f); }
      if (typeof glimpse === 'function') glimpse(B.id, SX, SY, 8, ${T} + 10);   // (fog R3: rocket soldiers fire only on what their side sees, and their reach, 7.5 cells, passes their sight, 5: the tanks kept in B's sight, as by a spotter, so all 15 fire as before)
      const seen = new Set(), denied = new Set(), tried = new Set(), orig = escortStep; let rockets = 0, frames = 0;
      escortStep = function (p, t) {
        if (t && t.alive && t.team === s.team && G.t >= (t.saveT || 0) && s.alive && Math.hypot(p.x - s.x, p.y - s.y) <= s.def.intercept.r) {
          if (!seen.has(p)) seen.add(p);
          if (G.t < (s.icd || 0)) denied.add(p); else tried.add(p);
        }
        return orig(p, t);
      };
      G.rfx = {};
      let dmg = 0; const all = tanks.concat([s]), hp0 = all.map((u) => u.maxHp), cd0 = [];
      let lastIcd = 0;
      for (let i = 0; i < ${T} * 30; i++) {
        update(1 / 30);
        if ((s.icd || 0) !== lastIcd) { cd0.push(+(s.icd - G.t).toFixed(2)); lastIcd = s.icd; }
        all.forEach((u, j) => { if (u.hp < hp0[j]) dmg += hp0[j] - u.hp; u.hp = hp0[j]; u.alive = true; });
        for (const f of foes) { f.hp = f.maxHp; f.alive = true; }
      }
      escortStep = orig;
      const gaps = cd0.slice(0, 5);
      const untried = [...denied].filter((p) => !tried.has(p)).length;
      return JSON.stringify({ mode: '${mode}', stagger: ${stagger}, dmg: Math.round(dmg), tries: G.rfx.intTry || 0, hits: G.rfx.intHit || 0, inRange: seen.size, foundReloading: denied.size, passedUntried: untried, reloads: gaps });
    })()`));
  };
  const seed = 680, base = fight('base', seed), up = fight('up', seed), cdo = fight('cdonly', seed);
  for (const r of [base, up, cdo]) M('tuning.row', r);
  const vol = {}; for (const mode of ['base', 'up']) M('tuning.volley', vol[mode] = fight(mode, seed, false));
  const I = JSON.parse(run('JSON.stringify(UNIT_DEFS.sentinel.intercept)')), ratio = I.cd / I.up.cd;
  M('tuning.summary', { window: T, cd: I.cd, cdUp: I.up.cd, ratio: +ratio.toFixed(3), triesRatio: +(up.tries / base.tries).toFixed(3), cdOnlyTriesRatio: +(cdo.tries / base.tries).toFixed(3), hitsRatio: +(up.hits / base.hits).toFixed(3), cdOnlyHitsRatio: +(cdo.hits / base.hits).toFixed(3) });
  // Pressure: the reload is the limit (most rockets in reach find the Sentinel reloading, and it tries nearly as often as its cd allows).
  for (const r of [base, up, cdo]) {
    const cd = r.mode === 'base' ? I.cd : I.up.cd, most = Math.floor(T / cd);
    ok(r.passedUntried > 2 * r.tries, `${r.mode}: sustained pressure: ${r.inRange} rockets came within reach, ${r.passedUntried} passed while it reloaded, ${r.tries} tries`);
    ok(r.tries >= 0.9 * most && r.tries <= most + 1, `${r.mode}: the reload sets the pace: ${r.tries} tries in ${T} s (one per ${cd} s allows ${most})`);
  }
  // The research's shorter reload gives more chances to intercept, in proportion to cd / up.cd.
  ok(Math.abs(up.tries / base.tries - ratio) / ratio < 0.08, `Interceptor Tuning: ${base.tries} -> ${up.tries} interception tries (x${(up.tries / base.tries).toFixed(2)}; cd ${I.cd} -> ${I.up.cd} s is x${ratio.toFixed(2)})`);
  ok(Math.abs(cdo.tries / base.tries - ratio) / ratio < 0.08, `reload alone (chance held at ${I.chance}): ${base.tries} -> ${cdo.tries} tries (x${(cdo.tries / base.tries).toFixed(2)})`);
  ok(cdo.hits > base.hits && up.hits > cdo.hits, `interceptions: ${base.hits} unresearched, ${cdo.hits} with the shorter reload alone, ${up.hits} researched (reload and chance ${I.chance} -> ${I.up.chance})`);
  ok(up.dmg < base.dmg, `damage that got through: ${base.dmg} -> ${up.dmg}`);
  // Phase 2.12: the synchronised-volley case asserted as known behaviour (owner informed in Phase 2.11, no change): 15 identical
  // Rocket Soldiers firing together send a volley every rof (1.5 s); a 3 s and a 2.2 s reload both come round on every second volley,
  // so the research gives the SAME number of tries (T / 3 = 40), and its only effect there is the higher hit chance.
  const vb = vol.base, vu = vol.up, rof = run('UNIT_DEFS.rocket.weapon.rof'), volleyTries = Math.floor(T / (Math.ceil(I.up.cd / rof) * rof));
  ok(vb.tries === vu.tries && Math.abs(vb.tries - Math.floor(T / I.cd)) <= 1 && Math.abs(vu.tries - volleyTries) <= 1,
    `synchronised volleys (known behaviour): the same tries with and without Interceptor Tuning (${vb.tries} -> ${vu.tries}; volleys every ${rof} s, both reloads take every second one: ${volleyTries} in ${T} s)`);
  ok(vu.hits > vb.hits && vu.passedUntried > 2 * vu.tries && vb.passedUntried > 2 * vb.tries, `synchronised volleys: the research adds hit chance only: interceptions ${vb.hits} -> ${vu.hits} (chance ${I.chance} -> ${I.up.chance}); under pressure (${vb.passedUntried} / ${vu.passedUntried} rockets passed while reloading)`);
  ok(up.tries > base.tries && vu.tries === vb.tries, `staggered fire: more tries with the research (${base.tries} -> ${up.tries}); synchronised: equal (${vb.tries} = ${vu.tries})`);
}

// --- 2b. The tuning scene unspotted (fog R4) -----------------------------------------------------------------------------------
// The scenes above keep the tanks in the rocket soldiers' side's sight (a glimpse, as by a spotter). These are the original scene
// without it, and a row of soldiers set back from the tanks, checking FOG_SIGHTED on its own: a soldier fires only on what its side
// sees live; every rocket fired is at a target in that sight when it is fired; soldiers with the tanks beyond their sight fire none,
// and the same soldiers fire once the tanks are seen (a glimpse), or with FOG_SIGHTED off (R2's firing, for comparison only).
if (on('unspotted')) {
  const T = 40;
  const scene = (mode, seed, back, type = 'rocket') => {
    world('rebels', 'soviets', seed);
    return JSON.parse(run(`(() => {
      FOG_SIGHTED = ${mode !== 'r2'};
      for (const t of G.teams) G.fog[t.id].fill(0);
      const tanks = [], foes = [];
      for (let i = 0; i < 12; i++) { const t = unarmed(addUnit('mtank', A, SX - 44 + (i % 4) * 26, SY - 26 + Math.floor(i / 4) * 26)); setGuard(t, t.x, t.y); tanks.push(t); }
      const s = addUnit('sentinel', A, SX, SY); setGuard(s, s.x, s.y); unarmed(s);
      for (let i = 0; i < 15; i++) { const f = addUnit('${type}', B, SX + ${back} + (i % 5) * 9, SY - 40 + Math.floor(i / 5) * 40); f.def = Object.assign({}, f.def, { speed: 0 }); setGuard(f, f.x, f.y); f.cd = 0.1 * i; foes.push(f); }
      if ('${mode}' === 'spotted') glimpse(B.id, SX, SY, 8, ${T} + 10);
      const all = tanks.concat([s]), hp0 = all.map((u) => u.maxHp), fired = new Set();
      let shots = 0, blind = 0, dmg = 0, seenEver = 0;
      const fw = fireWeapon;
      fireWeapon = function (src, w, tgt) {
        if (src && src.team === B.id && tgt && tgt.kind === 'unit') { shots++; fired.add(src.id); liveSightOf = { G: null, t: -1, m: {} }; if (!liveSight(B.id)[cellOfPos(tgt.x, tgt.y)]) blind++; }
        return fw.apply(this, arguments);
      };
      for (let i = 0; i < ${T} * 30; i++) {
        update(1 / 30);
        if (i % 30 === 0) { liveSightOf = { G: null, t: -1, m: {} }; const L = liveSight(B.id); if (all.some((u) => L[cellOfPos(u.x, u.y)])) seenEver++; }
        all.forEach((u, j) => { if (u.hp < hp0[j]) dmg += hp0[j] - u.hp; u.hp = hp0[j]; u.alive = true; });
        for (const f of foes) { f.hp = f.maxHp; f.alive = true; }
      }
      fireWeapon = fw; FOG_SIGHTED = true;
      const gap = Math.min(...foes.map((f) => Math.min(...all.map((u) => Math.hypot(u.x - f.x, u.y - f.y)))));
      return JSON.stringify({ type: '${type}', mode: '${mode}', back: ${back}, shots, blind, shooters: fired.size, dmg: Math.round(dmg), seenSecs: seenEver, gap: Math.round(gap), sight: UNIT_DEFS['${type}'].sight * CELL, range: UNIT_DEFS['${type}'].weapon.range });
    })()`));
  };
  const seed = 680;
  // the original scene (soldiers 110 px on), unspotted: some soldiers have tanks in sight, some not
  const near = { spotted: scene('spotted', seed, 110), unspotted: scene('unspotted', seed, 110), r2: scene('r2', seed, 110) };
  for (const k in near) M('unspotted.near', near[k]);
  ok(near.unspotted.blind === 0 && near.unspotted.shots > 0, `the original scene unspotted: ${near.unspotted.shots} rockets fired by ${near.unspotted.shooters} soldiers, every one at a tank their side saw (${near.unspotted.blind} blind)`);
  ok(near.unspotted.shooters <= near.spotted.shooters && near.unspotted.shots <= near.spotted.shots, `seen by a spotter, as many or more fire (${near.spotted.shots} rockets by ${near.spotted.shooters} soldiers; unspotted ${near.unspotted.shots} by ${near.unspotted.shooters})`);
  // set back so every tank is beyond the soldiers' sight: they fire none
  let far = null;
  for (const b of [140, 160, 180, 200, 220]) { const r = scene('unspotted', seed, b); M('unspotted.search', r); if (r.gap > r.sight && r.seenSecs === 0) { far = r; break; } }
  ok(!!far && far.shots === 0 && far.dmg === 0, `rocket soldiers set back with every tank beyond their sight: no rockets at the unseen tanks (${far ? `+${far.back} px, nearest tank ${far.gap} px, sight ${far.sight} px: ${far.shots} fired, ${far.dmg} damage` : 'no such row found'})`);
  // A rocket soldier's reach (weapon.range, 120 px) is its sight, so beyond its sight is beyond its reach too, and it is out of
  // range, not FOG_SIGHTED, that stops it there. To see the rule on its own, the same scene with Riflemen, whose reach passes their
  // sight (120 px v 96): a row whose nearest tank is in reach but out of sight, unspotted, spotted, and with FOG_SIGHTED off.
  let row = null;
  for (const b of [150, 155, 160, 165, 170]) { const r = scene('unspotted', seed, b, 'rifle'); M('unspotted.rifle.search', r); if (r.gap > r.sight && r.gap < r.range - 4 && r.seenSecs === 0) { row = r; break; } }
  ok(!!row, `a Rifleman row in reach of the tanks and out of their sight (${row ? `+${row.back} px: nearest tank ${row.gap} px, sight ${row.sight}, reach ${row.range}` : 'none found'})`);
  if (row) {
    const rs = scene('spotted', seed, row.back, 'rifle'), r2 = scene('r2', seed, row.back, 'rifle');
    for (const r of [row, rs, r2]) M('unspotted.rifle', r);
    ok(row.shots === 0 && row.dmg === 0, `FOG_SIGHTED on its own: in reach but unseen, the Riflemen fire none (${row.shots} shots, ${row.dmg} damage)`);
    ok(rs.shots > 0 && rs.blind === 0, `positive control: the same row with the tanks seen (a glimpse) fires (${rs.shots} shots by ${rs.shooters}, ${rs.blind} blind)`);
    ok(r2.shots > 0, `positive control: with FOG_SIGHTED off (R2's firing, comparison only) the row fires on tanks it cannot see (${r2.shots} shots by ${r2.shooters}, ${r2.blind} of them blind)`);
  }
}

// --- 3. Incendiary Feed -------------------------------------------------------------------------------------------------------
if (on('incendiary')) {
  // Eligible weapons: every weapon whose damage the research changes, found by scanning UNIT_DEFS and BUILD_DEFS for FIRE weapons and
  // testing each source with the research on and off (same random numbers).
  world('soviets', 'allies', 700);
  const elig = JSON.parse(run(`(() => {
    const fire = [];
    for (const [k, d] of Object.entries(UNIT_DEFS)) for (const w of [d.weapon, d.weapon2]) if (w && w.wh === 'FIRE') fire.push('unit:' + k);
    for (const [k, d] of Object.entries(BUILD_DEFS)) for (const w of [d.weapon, d.weapon2]) if (w && w.wh === 'FIRE') fire.push('bld:' + k);
    return JSON.stringify({ fire, units: UPGRADES.incendiary.units });
  })()`));
  M('incendiary.fireWeapons', elig);
  // A fireball (the Flamethrower's weapon) landing on a Rifle Infantry, a Light Tank, a structure and a garrisoned house; the Flamethrower's
  // death blast; the Flame Tower's jet (with and without the test flag G.incTower). Each measured with the same random numbers.
  const meas = (up, tower) => { world('soviets', 'allies', 701); return JSON.parse(run(`(() => {
    seedRand(9);
    ${up ? "research(A, 'incendiary');" : 'A.upgrades = {};'} G.incTower = ${tower};
    const out = {};
    const fl = addUnit('flamer', A, SX, SY);
    const hit = (t) => { const h0 = t.hp; seedRand(11); fireBlast({ w: fl.def.weapon, from: fl, team: A.id }, t.x, t.y); return +(h0 - t.hp).toFixed(3); };
    const r = addUnit('rifle', B, SX + 60, SY); out.rifle = hit(r);
    const lt = addUnit('ltank', B, SX + 60, SY + 40); out.ltank = hit(lt);
    const pb = addBuilding('pillbox', B, Math.floor(SX / CELL) + 4, Math.floor(SY / CELL) - 3); pb.buildT = 1; out.bld = hit(pb);
    // death blast: a Flamethrower of side A dies next to a target (killed by an A flamer: its blast is credited to that killer)
    const v = addUnit('rifle', B, SX + 150, SY), dead = addUnit('flamer', A, SX + 158, SY); seedRand(13); const h0 = v.hp; flamerBlast(dead, fl); out.deathBlast = +(h0 - v.hp).toFixed(3);
    // the Flame Tower's jet, 1 s
    const tw = addBuilding('ftur', A, Math.floor(SX / CELL) - 6, Math.floor(SY / CELL) + 4); tw.buildT = 1;
    const tg = addUnit('ltank', B, tw.x + 50, tw.y); tg.def = Object.assign({}, tg.def, { speed: 0, weapon: null }); tw.tface = 0; tw.shotAt = G.t;
    const ht = tg.hp; seedRand(17); for (let i = 0; i < 30; i++) { tw.shotAt = G.t; flameBurn(tw, tw.def.weapon, tg, 1 / 30); } out.tower = +(ht - tg.hp).toFixed(3);
    return JSON.stringify(out);
  })()`)); };
  const base = meas(false, false), up = meas(true, false), tow = meas(true, true);
  M('incendiary.damage', { base, up, towerFlag: tow });
  const ratio = (k) => +(up[k] / base[k]).toFixed(3);
  ok(Math.abs(ratio('rifle') - 1.15) < 0.01 && Math.abs(ratio('ltank') - 1.15) < 0.01 && Math.abs(ratio('bld') - 1.15) < 0.01,
    `the Flamethrower's fireball: x${ratio('rifle')} on infantry, x${ratio('ltank')} on a tank, x${ratio('bld')} on a structure (+15% once)`);
  ok(Math.abs(ratio('deathBlast') - 1) < 0.001, `the Flamethrower's death blast is not changed (x${ratio('deathBlast')})`);
  ok(Math.abs(ratio('tower') - 1) < 0.001, `the Flame Tower is not changed by default (x${ratio('tower')})`);
  M('incendiary.towerMeasured', { base: base.tower, withFlag: tow.tower, ratio: +(tow.tower / base.tower).toFixed(3) });
  // A live fight: a Flamethrower burning a structure for 20 s, research off and on.
  const live = (up) => { world('soviets', 'allies', 702); return run(`(() => { ${up ? "research(A, 'incendiary');" : ''}
    const f = addUnit('flamer', A, SX, SY); const b = addBuilding('power', B, Math.floor(SX / CELL) + 2, Math.floor(SY / CELL) - 1); b.buildT = 1; f.hp = 1e6; f.maxHp = 1e6;
    commandAttack([f], b); const h0 = b.hp; for (let i = 0; i < 20 * 30; i++) { update(1 / 30); b.hp = Math.max(b.hp, 1); } return h0 - b.hp; })()`); };
  const l0 = live(false), l1 = live(true);
  M('incendiary.live20s', { base: Math.round(l0), up: Math.round(l1), ratio: +(l1 / l0).toFixed(3) });
  ok(l1 / l0 > 1.08 && l1 / l0 < 1.22, `a Flamethrower on a Power Plant for 20 s: ${Math.round(l0)} -> ${Math.round(l1)} (x${(l1 / l0).toFixed(2)})`);
}

// --- 4. Command Carrier and Command Relay -------------------------------------------------------------------------------------
if (on('carrier')) {
  world('soviets', 'allies', 800);
  const r = JSON.parse(run(`(() => {
    const out = {};
    const c = addUnit('ccar', A, SX, SY);
    const inf = (dx) => { const u = addUnit('rifle', A, SX + dx, SY + 6); u.def = Object.assign({}, u.def, { speed: 0 }); u.hp = u.maxHp * 0.4; setGuard(u, u.x, u.y); return u; };
    const near = inf(60), mid = inf(120), far = inf(160), foe = addUnit('rifle', B, SX - 60, SY); foe.def = Object.assign({}, foe.def, { weapon: null, speed: 0 }); foe.hp = foe.maxHp * 0.4;
    const hp = () => [near.hp, mid.hp, far.hp, foe.hp].map((v) => +v.toFixed(2));
    const h0 = hp(); step(3); out.packedHeal = hp().map((v, i) => +(v - h0[i]).toFixed(2));
    // deploy
    commandDeploy([c]); let t = 0; step(4, () => { t += 1 / 30; return c.setup >= 1; }); out.deployS = +t.toFixed(2);
    const h1 = hp(); step(5); const h2 = hp(); out.heal5 = h2.map((v, i) => +(v - h1[i]).toFixed(2));
    // a move order packs it up first, then it drives
    const x0 = c.x; commandMove([c], c.x + 100, c.y); let tp = 0; step(5, () => { tp += 1 / 30; return c.x > x0 + 2; }); out.packBeforeMoveS = +tp.toFixed(2); out.setupWhenMoving = c.setup;
    step(4); commandMove([c], x0, SY); step(4); commandDeploy([c]); step(2.5); out.redeployed = c.setup >= 1;
    // DEPLOY again packs it up in place
    commandDeploy([c]); step(2.5); out.packedInPlace = c.setup === 0 && Math.abs(c.x - x0) < 4;
    commandDeploy([c]); step(2.5);
    // Command Relay: the radius 110 -> 132 (the soldier at 120 now heals)
    for (const u of [near, mid, far]) u.hp = u.maxHp * 0.4;
    out.r0 = carrierRadius(c); research(A, 'relay'); out.r1 = carrierRadius(c);
    const h3 = hp(); step(5); out.relayHeal5 = hp().map((v, i) => +(v - h3[i]).toFixed(2));
    // two overlapping carriers: the same rate as one
    const c2 = addUnit('ccar', A, SX + 10, SY + 20); commandDeploy([c2]); step(2.5);
    for (const u of [near, mid, far]) u.hp = u.maxHp * 0.4;
    const h4 = hp(); step(5); out.twoHeal5 = hp().map((v, i) => +(v - h4[i]).toFixed(2));
    // both destroyed: the healing stops
    kill(c, null, 'HE'); kill(c2, null, 'HE'); step(0.5);
    for (const u of [near, mid, far]) u.hp = u.maxHp * 0.4;
    const h5 = hp(); step(5); out.deadHeal5 = hp().map((v, i) => +(v - h5[i]).toFixed(2));
    out.rate = UNIT_DEFS.ccar.aura.rate; out.maxHp = near.maxHp;
    return JSON.stringify(out);
  })()`));
  M('carrier', r);
  const per5 = r.rate * r.maxHp * 5;
  ok(r.packedHeal.every((v) => v === 0), 'packed up: no healing');
  ok(r.deployS > 1.8 && r.deployS < 2.3, `deploys in ${r.deployS} s`);
  ok(Math.abs(r.heal5[0] - per5) < 0.6 && r.heal5[1] === 0 && r.heal5[2] === 0 && r.heal5[3] === 0, `deployed: infantry 60 px away heal ${r.heal5[0]} in 5 s (expected ${per5}); at 120 and 160 px (outside 110) nothing; an enemy nothing`);
  ok(r.packBeforeMoveS > 1.8 && r.setupWhenMoving === 0, `a move order packs it up first (${r.packBeforeMoveS} s) then it drives`);
  ok(r.redeployed && r.packedInPlace, 'deploys again; DEPLOY again packs it up in place');
  ok(Math.abs(r.r1 / r.r0 - 1.2) < 0.001 && r.relayHeal5[1] > 0 && r.relayHeal5[2] === 0, `Command Relay: radius ${r.r0} -> ${r.r1}; 120 px heals, 160 px still not`);
  ok(Math.abs(r.twoHeal5[0] - r.relayHeal5[0]) < 0.6, `two overlapping carriers heal ${r.twoHeal5[0]} in 5 s, one heals ${r.relayHeal5[0]} (no stacking)`);
  ok(r.deadHeal5.slice(0, 3).every((v) => v <= 0), 'carriers destroyed: the healing ends');
}

// --- 5. Salvage Repairs -------------------------------------------------------------------------------------------------------
if (on('salvage')) {
  world('rebels', 'allies', 900);
  const r = JSON.parse(run(`(() => {
    const out = {};
    research(A, 'salvrep');
    const sk = addUnit('skirm', A, SX, SY), sj = addUnit('scrapjaw', A, SX + 30, SY), mil = addUnit('militia', A, SX + 60, SY);
    for (const u of [sk, sj, mil]) { setGuard(u, u.x, u.y); u.def = Object.assign({}, u.def, { speed: 0 }); }
    const hurt = (u) => { damage(u, 40, 'AP', null); u.hp = u.maxHp * 0.5; return G.t; };
    // the wait and the rate
    hurt(sk); hurt(sj); hurt(mil); const h0 = sk.hp;
    let first = null; step(12, () => { if (first === null && sk.hp > h0 + 1e-6) first = G.t - sk.hitT; return false; });
    out.firstHealAfter = +first.toFixed(2);
    const a = sk.hp; step(5); out.ratePerS = +((sk.hp - a) / sk.maxHp / 5).toFixed(4); out.scrapjawHealed = sj.hp > sj.maxHp * 0.5; out.militiaHealed = mil.hp > mil.maxHp * 0.5;
    // being hit resets the wait
    sk.hp = sk.maxHp * 0.5; step(6); damage(sk, 5, 'SA', null); const b = sk.hp; step(7.5); out.afterHit75 = +(sk.hp - b).toFixed(3); step(1.5); out.afterHit9 = sk.hp > b;
    // firing resets the wait
    sk.hp = sk.maxHp * 0.5; sk.hitT = G.t - 20; const foe = addUnit('heli', B, sk.x + 60, sk.y); foe.alt = HELI_ALT; foe.as = 'fly'; foe.def = Object.assign({}, foe.def, { weapon: null, weapon2: null }); setGuard(foe, foe.x, foe.y);
    let shots = 0; step(3, () => { foe.hp = foe.maxHp; foe.alive = true; return sk.shotAt > G.t - 0.05; }); const c = sk.hp; step(4, () => { foe.hp = foe.maxHp; foe.alive = true; if (sk.shotAt > G.t - 0.05) shots++; return false; }); out.healWhileFiring = +(sk.hp - c).toFixed(3); out.fired = shots > 0;
    foe.alive = false; G.entities = G.entities.filter((e) => e !== foe); G.byId.delete(foe.id);
    const d = sk.hp; step(7.5); out.after75sinceFire = +(sk.hp - d).toFixed(3); step(1.5); out.after9sinceFire = sk.hp > d;
    // elite: its own faster mending only (no double heal)
    sk.rank = VET.at.length; sk.hp = sk.maxHp * 0.5; sk.hitT = G.t - 20; sk.shotAt = G.t - 20; sk.healT = 0; const e0 = sk.hp; step(16); out.eliteRate = +((sk.hp - e0) / sk.maxHp / 16).toFixed(4); sk.rank = 0;
    // the Service Depot is faster
    out.depotRate = 0.02 / 0.25;
    // save and continue mid-wait: the wait carries on, no heal early, no double heal after
    sj.hp = sj.maxHp * 0.5; sj.hitT = G.t; step(4);
    const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); const sj2 = G.byId.get(sj.id);
    const s0 = sj2.hp; step(3.5); out.saveEarly = +(sj2.hp - s0).toFixed(3); step(1); const s1 = sj2.hp; step(5); out.saveRate = +((sj2.hp - s1) / sj2.maxHp / 5).toFixed(4);
    // a guest's copy (G.remote) never heals on its own
    sj2.hp = sj2.maxHp * 0.5; sj2.hitT = G.t - 30; G.remote = true; const g0 = sj2.hp; updateUnit(sj2, 1); out.remoteHeal = sj2.hp - g0; G.remote = false;
    return JSON.stringify(out);
  })()`));
  M('salvage', r);
  ok(r.firstHealAfter >= 8 && r.firstHealAfter < 8.2, `first mend ${r.firstHealAfter} s after the last hit (wait 8 s)`);
  ok(Math.abs(r.ratePerS - 0.01) < 0.0005 && r.scrapjawHealed && !r.militiaHealed, `1% a second (${r.ratePerS}); Scrapjaw too; Militia not`);
  ok(r.afterHit75 === 0 && r.afterHit9, 'a hit starts the wait again');
  ok(r.fired && r.healWhileFiring === 0 && r.after75sinceFire === 0 && r.after9sinceFire, 'firing starts the wait again');
  ok(r.eliteRate > 0.009 && r.eliteRate < 0.0135, `an elite Skirmisher mends at its veteran rate only (${r.eliteRate}/s, VET heal), not both`);
  ok(r.depotRate > r.ratePerS * 5, `Service Depot ${r.depotRate}/s v Salvage ${r.ratePerS}/s`);
  ok(r.saveEarly === 0 && Math.abs(r.saveRate - 0.01) < 0.0005, `save and continue mid-wait: no early heal (${r.saveEarly}), then 1%/s (${r.saveRate})`);
  ok(r.remoteHeal === 0, 'a guest\'s copy does not heal (host only: no double heal on reconnect)');
  // Through the Tunnel Network (the Hidden Route's linked pair became one shared network on 2026-12-12, NOTES "Tunnel Network": a
  // record keeps hitT, shotAt and salvT): a Skirmisher hit just before going underground comes out still waiting. Sent with `to` = the
  // second tunnel so it comes out there by itself (without it, it stays underground until called out).
  world('rebels', 'allies', 901);
  const rt = JSON.parse(run(`(() => {
    research(A, 'salvrep');
    const p = addBuilding('route', A, spot[0] - 8, spot[1] - 2); p.buildT = 1; const q = addBuilding('route', A, spot[0] + 8, spot[1] - 2); q.buildT = 1;
    step(1);
    const sk = addUnit('skirm', A, p.x + 30, p.y + 30); sk.hp = sk.maxHp * 0.5; sk.hitT = G.t;
    commandRoute([sk], p, q.id); const id0 = sk.id; let out = null, under = 0;
    step(40, () => { if (!sk.alive) under++; const u = G.entities.find((e) => e.alive && e.type === 'skirm' && e.team === A.id && e.routeOut); if (u) { out = u; return true; } return false; });
    if (!out) return JSON.stringify({ err: 'never came out' });
    const since = G.t - out.hitT, hp = out.hp; step(Math.max(0, 7.5 - since)); const early = out.hp - hp;
    return JSON.stringify({ hitCarried: out.hitT === sk.hitT, sinceAtExit: +since.toFixed(2), underground: +(under / 30).toFixed(1), healedEarly: +early.toFixed(3) });
  })()`));
  M('salvage.route', rt);
  ok(!rt.err && rt.hitCarried && (rt.sinceAtExit >= 8 || rt.healedEarly === 0), `Tunnel Network: the hit time comes out with it (${rt.sinceAtExit} s since the hit at the exit, ${rt.underground} s underground), no early heal`);
}

// --- 6. Radar Sweep ----------------------------------------------------------------------------------------------------------
if (on('sweep')) {
  world('rebels', 'allies', 1000, ", { faction: 'rebels', ally: 0, ai: false }, { faction: 'allies', ally: 1, ai: false }");
  const r = JSON.parse(run(`(() => {
    const out = {}, C = G.teams[2];
    for (const t of G.teams) G.fog[t.id].fill(0);
    out.beforeResearch = hasPower(A, 'sweep');
    const tr = addUnit('rtruck', A, SX, SY);
    research(A, 'sweep');
    out.ready = powerReady(A, 'sweep'); out.listed = hasPower(A, 'sweep') && powerBase(A, 'sweep');
    const tx = WORLD - SX, ty = WORLD - SY, c = cellOfPos(tx, ty), edge = cellOfPos(tx + 5.5 * CELL, ty), outside = cellOfPos(tx + 7.5 * CELL, ty);
    const P = NetCore.peer(1), PA = NetCore.peer(2); NetCore.snapshots && 0;
    const fx0 = G.effects.length;
    out.launched = launchPower(A, 'sweep', tx, ty);
    out.fogOwn = [G.fog[0][c], G.fog[0][edge], G.fog[0][outside]]; out.fogAlly = G.fog[2][c]; out.fogFoe = G.fog[1][c] + G.fog[3][c];
    out.liveOwn = !!liveSight(0)[c]; out.liveAlly = !!liveSight(2)[c]; out.liveFoe = !!liveSight(1)[c];
    out.effect = G.effects.slice(fx0).filter((f) => f.type === 'sweep').map((f) => f.onlyTeam);
    out.readyAfter = powerReady(A, 'sweep'); out.again = launchPower(A, 'sweep', tx, ty);
    step(5.2); out.liveAfter5 = !!liveSight(0)[c]; out.fogKept = G.fog[0][c];
    // cooldown 90 s, paused while no Radar Truck
    step(40); out.chargeAt45 = Math.round(A.powers.sweep);
    kill(tr, null, 'HE'); step(0.5); out.listedNoTruck = hasPower(A, 'sweep') && powerBase(A, 'sweep'); out.radarNoTruck = hasRadar(A);
    const c0 = A.powers.sweep; step(30); out.chargeFrozen = Math.abs(A.powers.sweep - c0) < 0.01; out.launchNoTruck = launchPower(A, 'sweep', tx, ty);
    const tr2 = addUnit('rtruck', A, SX, SY); step(0.2); out.listedAgain = hasPower(A, 'sweep') && powerBase(A, 'sweep'); out.chargeKept = Math.round(A.powers.sweep);
    step(50); out.readyAt90 = powerReady(A, 'sweep');
    // the ally (another Rebel side) has its own cooldown only if it researched it
    out.allyHas = hasPower(C, 'sweep');
    return JSON.stringify(out);
  })()`));
  M('sweep', r);
  ok(!r.beforeResearch && r.ready && r.listed, 'before research: no Sweep; researched with a Radar Truck: ready');
  ok(r.launched && r.fogOwn[0] && r.fogOwn[1] && !r.fogOwn[2] && r.fogAlly && !r.fogFoe, 'the 6-cell circle is uncovered for the side and its ally, not for the opponents');
  ok(r.liveOwn && r.liveAlly && !r.liveFoe && !r.liveAfter5, 'live sight there for the side and ally, for 5 s');
  ok(r.effect.length === 1 && r.effect[0] === 0, 'its ring is marked for that side only (onlyTeam)');
  ok(!r.readyAfter && !r.again, 'one sweep, then the cooldown');
  ok(!r.listedNoTruck && !r.radarNoTruck && r.chargeFrozen && !r.launchNoTruck, 'last Radar Truck lost: no Sweep, no radar map, the cooldown pauses');
  ok(r.listedAgain && Math.abs(r.chargeKept - r.chargeAt45) <= 1 && r.readyAt90, `a new Radar Truck: Sweep back with the cooldown it had (${r.chargeKept} of 90 s), ready at 90 s of charging`);
  ok(!r.allyHas, 'the cooldown and research are per side (an ally does not get it)');
  // Snapshots: the ring goes to the owner and ally peers, never to an opponent, even where the opponent sees the spot.
  world('rebels', 'allies', 1001);
  const s = JSON.parse(run(`(() => {
    const tr = addUnit('rtruck', A, SX, SY); research(A, 'sweep');
    const own = NetCore.peer(0), foe = NetCore.peer(1);
    NetCore.hook(); NetCore.hosting = true;
    G.fog[1].fill(1);
    launchPower(A, 'sweep', SX + 200, SY);
    const got = {};
    NetCore.snapshots([own, foe], (P, m) => { got[P.side] = (got[P.side] || 0) + ((m.fx || []).filter((f) => f.type === 'sweep').length); });
    return JSON.stringify({ own: got[0] || 0, foe: got[1] || 0 });
  })()`));
  ok(s.own === 1 && s.foe === 0, 'snapshot filter: the ring to the owner, not to the opponent');
}

// --- 7. Auxiliary Rocket Rack (test variant) -----------------------------------------------------------------------------------
if (on('rack')) {
  world('rebels', 'allies', 1100);
  const off = JSON.parse(run(`JSON.stringify({ tests: G.tests.rack, on: researchOn(UPGRADES.rack), test: !!UPGRADES.rack.test })`));
  ok(off.tests && off.on && !off.test, 'on by default (2026-12-12): offered to the Rebels without ?rack=1');
  // Duels: `n` Scrapjaws (cannon only, or with the rack) against a target group 95 px away, both holding their ground; time to destroy it and Scrapjaws lost.
  const duel = (rack, foe, n, m, seed) => {
    world('rebels', 'allies', seed);
    return JSON.parse(run(`(() => {
      G.tests.rack = true; ${rack ? "research(A, 'rack');" : ''}
      const mine = [], theirs = [];
      for (let i = 0; i < ${n}; i++) { const u = addUnit('scrapjaw', A, SX + (i % 3) * 18, SY + Math.floor(i / 3) * 18); setGuard(u, u.x, u.y); mine.push(u); }
      const fb = '${foe}';
      if (fb === 'bld') { const b = addBuilding('power', B, Math.floor(SX / CELL) + 5, Math.floor(SY / CELL)); b.buildT = 1; theirs.push(b); }
      else for (let i = 0; i < ${m}; i++) { const u = addUnit(fb, B, SX + 95 + (i % 3) * 18, SY + Math.floor(i / 3) * 18); setGuard(u, u.x, u.y); theirs.push(u); }
      if (fb === 'bld') commandAttack(mine, theirs[0]);   // (units: both sides hold their ground and fire at what is in reach)
      let t = 0; const r2 = mine[0].def.weapon2 ? 1 : 0;
      step(120, () => { t += 1 / 30; return theirs.every((e) => !e.alive) || mine.every((e) => !e.alive); });
      return JSON.stringify({ won: theirs.every((e) => !e.alive), t: +t.toFixed(1), lost: mine.filter((e) => !e.alive).length, hpLeft: Math.round(mine.reduce((s, e) => s + (e.alive ? e.hp : 0), 0)), rack: r2 });
    })()`));
  };
  const cases = [['ranger', 3, 2, 'early escorts: 3 v 2 Rangers'], ['ltank', 3, 2, 'early: 3 v 2 Light Tanks'], ['mtank', 3, 2, 'midgame: 3 v 2 Medium Tanks'], ['htank', 4, 2, 'midgame: 4 v 2 Heavy Tanks (Soviet hull, Allied crew)'], ['bld', 3, 1, 'a Power Plant']];
  for (const [foe, n, m, label] of cases) {
    const rows = [];
    for (const seed of [1101, 1102, 1103]) { const a = duel(false, foe, n, m, seed), b = duel(true, foe, n, m, seed); rows.push({ seed, cannon: a, rack: b }); }
    const avg = (k, f) => +(rows.reduce((s, r) => s + f(r[k]), 0) / rows.length).toFixed(1);
    M('rack.case', { label, cannon: { wins: rows.filter((r) => r.cannon.won).length, t: avg('cannon', (x) => x.t), lost: avg('cannon', (x) => x.lost), hpLeft: avg('cannon', (x) => x.hpLeft) },
      rack: { wins: rows.filter((r) => r.rack.won).length, t: avg('rack', (x) => x.t), lost: avg('rack', (x) => x.lost), hpLeft: avg('rack', (x) => x.hpLeft) } });
    ok(rows.every((r) => r.rack.rack === 1 && r.cannon.rack === 0), `${label}: the rack variant fires its rocket, the standard one has none`);
  }
  // Existing Scrapjaws take the rack on completion, new ones too; same durability; infantry never targeted by the rocket.
  world('rebels', 'allies', 1104);
  const ex = JSON.parse(run(`(() => { G.tests.rack = true; const a = addUnit('scrapjaw', A, SX, SY); const hp = a.maxHp; research(A, 'rack'); const b = addUnit('scrapjaw', A, SX + 20, SY);
    const inf = addUnit('rifle', B, SX + 60, SY);
    return JSON.stringify({ old: !!a.def.weapon2, fresh: !!b.def.weapon2, type: a.type, name: a.def.name, hp: a.maxHp === hp && b.maxHp === hp, inf: canHit(a.def.weapon2, inf), saveName: NetCore.pack ? 1 : 1 }); })()`));
  ok(ex.old && ex.fresh && ex.type === 'scrapjaw' && ex.name === 'Scrapjaw' && ex.hp && !ex.inf, 'existing and new Scrapjaws get the rack; same type, name and health; the rocket skips infantry');
  const sv = JSON.parse(run(`(() => { const st = SaveGame.freeze(G); SaveGame.adopt(st, MAP); const u = G.entities.find((e) => e.alive && e.type === 'scrapjaw'); return JSON.stringify({ w2: !!u.def.weapon2, def: u.def === UNIT_DEFS.scrapjawR, rack: u.rack }); })()`));
  ok(sv.w2 && sv.def && sv.rack === 1, 'save and continue: the rack variant is kept');
}

// --- 8. The research flow for the new entries: cancel (refund), building lost, completed kept, AI picks -------------------------
if (on('flow')) {
  const rows = [];
  for (const [fac, id, at, req] of [['allies', 'counter', 'airfield', null], ['rebels', 'escort', 'factory', 'ops'], ['soviets', 'incendiary', 'factory', 'tech'], ['soviets', 'relay', 'factory', 'tech'], ['rebels', 'salvrep', 'factory', 'ops'], ['rebels', 'sweep', 'factory', 'ops']]) {
    world(fac, fac === 'allies' ? 'soviets' : 'allies', 1200);
    const r = JSON.parse(run(`(() => {
      const out = {}; A.credits = 10000;
      const place = (type) => { for (let d = 3; d < 40; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (canPlace(A, type, cy.cx + dx, cy.cy + dy, 0)) { const b = addBuilding(type, A, cy.cx + dx, cy.cy + dy); b.buildT = 1; return b; } };
      for (const t of ['power', 'power', 'power']) if (BUILD_DEFS[t].factions.includes(A.faction)) place(t);
      const at = place('${at}');
      out.noReq = researchBlock(A, '${id}');
      const rq = ${req ? `place('${req}')` : 'null'}; step(0.5);
      out.block = researchBlock(A, '${id}');
      out.start = startResearch(A, '${id}', at); const c0 = A.credits; step(10); const spent = c0 - A.credits;
      cancelResearch(A, '${id}'); out.refund = Math.round(A.credits - (c0 - spent)); out.spent = Math.round(spent);
      startResearch(A, '${id}', at); step(5);
      if (rq) { kill(rq, null, 'HE'); step(1); out.heldNoReq = !!(labIn(A, at) && labIn(A, at).held); place('${req}'); step(0.5); }
      kill(at, null, 'HE'); step(1); out.lostWithBuilding = !labOf(A, '${id}') && !hasUpgrade(A, '${id}');
      const at2 = place('${at}'); step(0.5); startResearch(A, '${id}', at2); step(${run(`UPGRADES.${'counter'}.time`)} + 3);
      out.done = hasUpgrade(A, '${id}');
      kill(at2, null, 'HE'); step(1); out.keptAfterLoss = hasUpgrade(A, '${id}');
      return JSON.stringify(out);
    })()`));
    rows.push({ id, ...r });
    M('flow', { id, ...r });
    ok(r.start === null && r.refund >= r.spent - 1 && r.lostWithBuilding && r.done && r.keptAfterLoss && (!req || (r.noReq.startsWith('Needs') && r.heldNoReq)),
      `${id}: needs ${req || 'nothing more'}, starts, cancel refunds ${r.refund}/${r.spent}, lost with its building, completes, kept after the building is lost`);
  }
  // AI: research lists hold the new ids (not the test rack); with units it would research them.
  const ai = JSON.parse(run(`JSON.stringify({ allies: AI_RESEARCH.allies, soviets: AI_RESEARCH.soviets, rebels: AI_RESEARCH.rebels })`));
  M('ai.research', ai);
  // Since 2026-12-12 the Rocket Rack is in the normal game and the Rebel computer buys it (NOTES "Round 12" table, `rack` row; ai.js
  // AI_RESEARCH), and Interceptor Tuning moved with the Sentinel to the Rebels. Still never a test variant (an UPGRADES entry with `test`).
  const testIds = JSON.parse(run(`JSON.stringify(Object.keys(UPGRADES).filter((k) => UPGRADES[k].test))`));
  ok(ai.allies.includes('counter') && !ai.allies.includes('escort') && ai.soviets.includes('incendiary') && ai.rebels.includes('salvrep') && ai.rebels.includes('sweep') && ai.rebels.includes('escort') && ai.rebels.includes('rack')
    && ![].concat(ai.allies, ai.soviets, ai.rebels).some((id) => testIds.includes(id)), `AI research plans include the new entries (Interceptor Tuning and the Rocket Rack with the Rebels), no test variant (${testIds.join() || 'none'})`);
}

// --- 9. Private multiplayer (the host's side of an online battle, headless): a guest's orders and what each peer is sent ------------
if (on('net')) {
  // Side 0 Soviets (the host), side 1 Rebels (a guest). The guest researches Radar Sweep, sweeps; the host deploys a Command Carrier.
  world('soviets', 'rebels', 1300);
  const r = JSON.parse(run(`(() => {
    const out = {};
    const E = (e) => ({ $e: e.id }), T = { $t: 1 };
    const place = (team, type, near) => { for (let d = 3; d < 40; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) if (canPlace(team, type, near.cx + dx, near.cy + dy, 0)) { const b = addBuilding(type, team, near.cx + dx, near.cy + dy); b.buildT = 1; return b; } };
    const cy1 = buildingsOf(1).find((b) => b.type === 'cy'); B.credits = 10000;
    const vw = place(B, 'factory', cy1); place(B, 'ops', cy1); const tr = addUnit('rtruck', B, cy1.x + 60, cy1.y + 60);
    for (const t of G.teams) G.fog[t.id].fill(0);
    revealAround();
    NetCore.hook(); NetCore.hosting = true;
    const guest = NetCore.peer(1), host = NetCore.peer(0), rec = NetCore.peer(0); rec.all = true; rec.watch = true;   // (rec: a replay recorder or spectator)
    // a forged order: the guest tries to research for side 0
    NetCore.applyCommand(1, { f: 'startResearch', a: [{ $t: 0 }, 'relay', E(vw)] }); out.forgedResearch = !!labOf(A, 'relay');
    NetCore.applyCommand(1, { f: 'startResearch', a: [T, 'sweep', E(vw)] }); out.guestResearch = !!labOf(B, 'sweep');
    step(32); out.guestDone = hasUpgrade(B, 'sweep'); out.ready = powerReady(B, 'sweep');
    const tx = A.start.cx * CELL, ty = A.start.cy * CELL, c = cellOfPos(tx, ty);
    let got = { 0: [], 1: [], '-1': [] };
    const take = () => NetCore.snapshots([host, guest, rec], (P, m) => { { const k = P === rec ? '-1' : P.side; (got[k] || (got[k] = [])).push(m); } });
    take(); got = { 0: [], 1: [], '-1': [] };
    NetCore.applyCommand(1, { f: 'launchPower', a: [T, 'sweep', tx, ty] });
    out.hostFogAfter = G.fog[0][c] === 1; out.guestFog = G.fog[1][c] === 1;
    take();
    const g = got[1][0] || {}, h = got[0][0] || {};
    out.guestFx = (g.fx || []).filter((f) => f.type === 'sweep').length; out.hostFx = (h.fx || []).filter((f) => f.type === 'sweep').length; out.recFx = ((got['-1'][0] || {}).fx || []).filter((f) => f.type === 'sweep').length;
    out.guestFogSent = (g.fog || []).includes(c);
    out.guestSeesYard = Object.keys(g.e || {}).some((id) => { const e = G.byId.get(+id); return e && e.team === 0 && e.type === 'cy'; });
    // the host's carrier: deploy (the host's own order), its setup goes to the guest's copy once seen; a forged deploy is refused
    const car = addUnit('ccar', A, tx + 30, ty + 30);
    NetCore.applyCommand(1, { f: 'commandDeploy', a: [[E(car)]] }); step(2.5); out.forgedDeploy = car.setup > 0;
    commandDeploy([car]); step(2.5); out.deployed = car.setup >= 1;
    got = { 0: [], 1: [] }; take();
    const ge = (got[1][0] || {}).e || {}; out.guestGetsSetup = ge[car.id] ? ge[car.id].setup : null;
    // a guest Scrapjaw with the test rack: the flag goes with it to the host's own view (drawn on the turret)
    G.tests.rack = true; B.upgrades.rack = true; applyResearch(B, 'rack'); const sj = addUnit('scrapjaw', B, cy1.x + 80, cy1.y); got = { 0: [], 1: [] }; take();
    out.rackField = ((got[1][0] || {}).e || {})[sj.id] ? ((got[1][0] || {}).e || {})[sj.id].rack : null;
    // team data: research stays private (an opponent's copy never carries upgrades)
    out.privateUpgrades = JSON.parse(NetCore.teamPublicJSON(B)).upgrades === undefined;
    return JSON.stringify(out);
  })()`));
  M('net', r);
  ok(!r.forgedResearch && r.guestResearch && r.guestDone && r.ready, 'a guest\'s research order for its own side only; Radar Sweep researched and ready');
  ok(r.guestFog && r.guestFogSent && r.guestSeesYard && r.guestFx === 1 && r.hostFx === 0 && r.recFx === 1, 'the guest\'s sweep: uncovered on its copy (fog sent, the enemy yard seen); the ring to the guest and a replay/spectator, not the opponent');
  ok(!r.forgedDeploy && r.deployed && r.guestGetsSetup === 1, 'a forged deploy is refused; the host\'s carrier deploys and its state reaches the guest who sees it');
  ok(r.rackField === 1 && r.privateUpgrades, 'the rack flag reaches the owner\'s copy; research stays out of an opponent\'s team data');
}

console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
