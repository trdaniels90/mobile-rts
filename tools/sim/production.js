const { chromium, devices } = require('playwright');
// Production check for one faction: node tools/sim/production.js <repo> [faction]. With no faction: allies, soviets and rebels in turn
// (release candidate 2.10: the first version needed one, and failed on 'reading pal' without it). Ends PASS or FAIL (no issues).
// The setup brings every unit within reach as the rules now gate them: the Tech Center (spec, tdest, arty, heli, flamer, mammoth...),
// the Signals Bureau and Operations Compound, a unit a research unlocks (Comanche, Tesla Tank: the upgrade given as done) and a
// General Rank choice (Sniper, Rocket Battery, Salvager: rank 5 given, the point spent). Vehicles wait for the War Factory's door
// (world.js spawnOne: the first call returns nothing and queues G.doorQ, 2026-12-02), so only a null with no door queued is an issue.
// Coverage (Phase 2.11): the units a faction can train in a normal battle are derived from the game's data, not a hand list: every
// UNIT_DEFS entry whose `factions` holds the faction, with a `producer` and a `cat` in CATEGORIES. Each must be produced here (land
// and air on the default map; ships in a second battle on Twin Lakes, with a Naval Yard or Submarine Pen in its open water), or be in
// EXCLUDED below with its reason, and that reason is checked too (a unit no faction can train must have factions [] in the data; a
// scenario-only one must really be outside a normal battle's tree). Any other unit, a new one included, is an issue.
// Deliberately excluded, and why, and which test covers each the way it does enter a battle (Phase 2.12; also in the run's notes):
const EXCLUDED = {
  cvjet: 'not trainable by anyone (factions []): launched and replaced by the Aircraft Carrier, tested by naval.js',
  pilot: 'not trainable by anyone (factions []): bails out of a downed aircraft (data.js); tested by production-exclusions.js part 2 (heli and jet shot down: pilot lands, recovered); no other test',
  technician: 'not trainable by anyone (factions []): comes out of a structure sold or destroyed (world.js escapeSurvivors); tested by production-exclusions.js part 3 (structures sold, Allies and Rebels); tunnel-online2.js and server-rebels.js (tunnel survivors)',
  chinook: 'not trainable by anyone while transport helicopters are on hold (owner 2026-11-17; data.js TRANSPORTS false, setTransports); tested by production-exclusions.js parts 1 and 6 (on hold; setTransports(true) trains it); transport.js, ai-lift.js (behaviour)',
  halo: 'not trainable by anyone while transport helicopters are on hold (owner 2026-11-17; data.js TRANSPORTS false, setTransports); tested by production-exclusions.js parts 1 and 6 (on hold; setTransports(true) trains it); transport.js (behaviour)',
  spyplane: 'not trainable by anyone (factions []): support aircraft called in by a power (POWERS), flies a set route; tested by production-exclusions.js part 4 (the spy power sends it); generals.js (powers)',
  transport: 'not trainable by anyone (factions []): support aircraft called in by a power (POWERS), flies a set route; tested by production-exclusions.js part 4 (the para power sends it); drop-test.js, generals.js, pc-powers.js',
  a10: 'not trainable by anyone (factions []): close air support plane called in by a power (POWERS.cas); tested by production-exclusions.js part 4 (Allied cas power); cas.js, cas-careful.js, cas-ring.js',
  su25: 'not trainable by anyone (factions []): close air support plane called in by a power (POWERS.cas); tested by production-exclusions.js part 4 (Soviet cas power); cas.js',
  bomber: 'not trainable by anyone (factions []): support aircraft called in by a power (POWERS); tested by production-exclusions.js part 4 (bomb power: Heavy Bombing Run / Carpet Bombing); generals.js, generals-timing.js',
  scrapjawR: 'not a unit of its own (factions []): the def a Rebel Scrapjaw takes once the Auto Rocket Rack is researched (world.js rackDef); the Scrapjaw is produced; tested by production-exclusions.js part 5 (a Scrapjaw trained after the rack has the scrapjawR def); research13.js, smart-attack.js, research12.js (saves)',
  salvager: 'scenario-only: its General Rank choice (Vehicle Seizure, seize) is in the Rebel tree only in the wrecks test scenario (rank.js GEN_SCENARIO); not trainable in a normal battle; tested by production-exclusions.js part 1 (not in the normal tree, not trainable); generals.js (wrecks scenario: bought, seizes a hulk)',
};
const SCENARIO_ONLY = ['salvager'];
const all = process.argv[3] ? [process.argv[3]] : ['allies', 'soviets', 'rebels'];
let failed = 0;
(async () => { for (const faction of all) await one(faction); console.log(failed ? `FAIL (${failed} with issues)` : 'PASS'); process.exit(failed ? 1 : 0); })();
async function one(faction) {
  const root = process.argv[2];
  const b = await chromium.launch();
  const p = await (await b.newContext({ ...devices['iPhone 13 landscape'] })).newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route(/^(https?|wss?):/, (r) => r.abort());   // (private, Phase 2.11: nothing leaves the machine: no fonts, Supabase or game server)
  await p.goto('file://' + root + '/index.html?server=off'); await p.tap('#startBtn'); await p.tap('#maps [data-map-go]'); await p.waitForTimeout(600);
  const r = await p.evaluate(([faction, EXCLUDED, SCENARIO_ONLY]) => {
    window.__over = () => G.over;
    const out = { issues: [], notes: [] };
    const bad = (m) => out.issues.push(m), note = (m) => out.notes.push(m);
    newWorld(faction, 'normal', 7);
    const me = G.teams[0], foe = G.teams[1]; foe.isAI = false; me.auto = false; me.credits = 1e6; G.paused = true;
    // Clear the enemy away so nothing interferes.
    for (const e of G.entities) if (e.team === 1 && e.kind === 'unit') e.alive = false;
    const step = (secs) => { for (let i = 0; i < secs * 30; i++) { G.paused = false; update(1 / 30); G.paused = true; } };
    step(0.1);
    const cy = buildingsOf(0).find((b) => b.type === 'cy');
    const place = (type) => {
      for (let r = 3; r < 16; r++) for (let a = 0; a < 6.28; a += 0.3) {
        const cx = Math.round(cy.cx + Math.cos(a) * r), cyy = Math.round(cy.cy + Math.sin(a) * r);
        if (canPlace(me, type, cx, cyy, 1)) { const b = addBuilding(type, me, cx, cyy); b.buildT = 1; return b; }   // (finished: a Signals Bureau counts only then, world.js unitMax)
      }
      bad('could not place ' + type); return null;
    };
    const blds = {};
    for (const t of ['power', 'power', 'power', 'power', 'refinery', 'barracks', 'factory', 'helipad', 'airfield', 'dome', 'depot', 'tech', 'sigbureau', 'ops'])
      if (BUILD_DEFS[t] && defOf(t).factions.includes(faction)) blds[t] = place(t);
    step(1);
    // Research and General Rank unlocks (see the top).
    const prod = Object.keys(UNIT_DEFS).filter((k) => UNIT_DEFS[k].factions && UNIT_DEFS[k].factions.includes(faction));
    for (const k of prod) if (UNIT_DEFS[k].upgrade) (me.upgrades || (me.upgrades = {}))[UNIT_DEFS[k].upgrade] = true;
    // (A choice outside this battle's tree is left out: Vehicle Seizure, the Salvager's, is in the Rebel tree only in the wrecks test
    // scenario, rank.js GEN_SCENARIO; the unit is then not produced in a normal battle, by design.)
    const scen = prod.filter((k) => UNIT_DEFS[k].gen && !genNode(me, UNIT_DEFS[k].gen));
    for (const k of scen) note(k + ': left out (its General Rank choice ' + UNIT_DEFS[k].gen + ' is only in a test scenario)');
    if (prod.some((k) => UNIT_DEFS[k].gen)) { genXp(me, 1e7); for (const k of prod) if (UNIT_DEFS[k].gen && !scen.includes(k)) { const why = spendPoint(me, UNIT_DEFS[k].gen); if (why) bad('General Rank ' + UNIT_DEFS[k].gen + ': ' + why); } }
    const spawned = [];
    const realSpawn = spawnUnit;
    window.spawnUnit = function (team, type, from) { const dq = (G.doorQ || []).length; const u = realSpawn(team, type, from); if (u && team.id === 0) spawned.push({ type, u, t: G.t, x: u.x, y: u.y }); if (!u && !((G.doorQ || []).length > dq)) bad('spawnUnit returned nothing for ' + type); return u; };
    const types = Object.keys(UNIT_DEFS).filter((k) => UNIT_DEFS[k].factions && UNIT_DEFS[k].factions.includes(faction) && ['barracks', 'factory', 'helipad', 'airfield'].includes(UNIT_DEFS[k].producer) && !scen.includes(k));
    out.types = types;
    // Coverage (see the top): what the data says this faction trains, against what is produced here or excluded with a checked reason.
    const trainable = Object.keys(UNIT_DEFS).filter((k) => UNIT_DEFS[k].factions && UNIT_DEFS[k].factions.includes(faction) && UNIT_DEFS[k].producer && CATEGORIES.includes(UNIT_DEFS[k].cat));
    out.trainable = trainable;
    out.naval = trainable.filter((k) => UNIT_DEFS[k].cat === 'naval');   // (produced in the Twin Lakes battle, below)
    for (const k of trainable) if (!types.includes(k) && !out.naval.includes(k) && !(SCENARIO_ONLY.includes(k) && EXCLUDED[k])) bad(k + ': trainable by the data but neither produced by this test nor excluded with a reason');
    for (const k of Object.keys(UNIT_DEFS)) {
      const d = UNIT_DEFS[k];
      if (EXCLUDED[k] && !SCENARIO_ONLY.includes(k) && d.factions && d.factions.length) bad(k + ': excluded as untrainable, but the data now gives it factions ' + d.factions.join());
      if ((!d.factions || !d.factions.length) && !EXCLUDED[k]) bad(k + ': no faction trains it, and it is not documented in EXCLUDED');
    }
    for (const k of SCENARIO_ONLY) if (trainable.includes(k) && !scen.includes(k)) bad(k + ': excluded as scenario-only, but its General Rank choice is in this normal battle\'s tree');
    for (const k of scen) if (!SCENARIO_ONLY.includes(k)) bad(k + ': outside the normal tree but not documented in EXCLUDED');
    for (const k of Object.keys(EXCLUDED)) if (trainable.includes(k) || !UNIT_DEFS[k].factions.length) note(k + ': excluded: ' + EXCLUDED[k]);
    for (const t of types) { if (!available(me, t)) bad(t + ' not available with all producers built'); const e = startProduction(me, t); if (e) bad('startProduction(' + t + '): ' + e); }
    // (300 s, then on while a queue is still busy, to 900 s: with the Tech Center's vehicles the Soviet vehicle queue takes longer.)
    step(300); for (let i = 0; i < 60 && (['infantry', 'vehicle', 'heli', 'jet'].some((c) => me.queues[c] && me.queues[c].length) || (G.doorQ || []).length); i++) step(10);
    const made = spawned.map((s) => s.type);
    for (const t of types) if (!made.includes(t)) bad(t + ' was never produced');
    for (const s of spawned) {
      const u = s.u; if (!u) continue;
      if (!isFinite(s.x) || !isFinite(s.y)) bad(s.type + ' spawned at a bad position');
      if (!u.alive) { bad(s.type + ' died on its own'); continue; }
      if (!isFinite(u.x) || !isFinite(u.y) || !inMap(Math.floor(u.x / CELL), Math.floor(u.y / CELL))) bad(s.type + ' ended at a bad position');
      if (u.cls === 'air') {
        const pad = padFor(u); const sp = pad && padSpot(pad, u);
        if (u.as !== 'landed') bad(s.type + ' not landed on its pad (' + u.as + ')');
        else if (sp && Math.hypot(sp.x - u.x, sp.y - u.y) > 30) bad(s.type + ' landed away from its slot');
      } else {
        const c = cellOfPos(u.x, u.y);
        if (G.bld[c]) bad(s.type + ' is standing inside a building');
        if (Math.hypot(u.x - s.x, u.y - s.y) < 8 && !u.def.harvester) note(s.type + ' never moved away from the exit');
      }
    }
    // Stress A: exit blocked by a crowd of tanks.
    const f = blds.factory;
    const ex = cellCenter(f.exitCell);
    const tank = faction === 'allies' ? 'mtank' : faction === 'rebels' ? 'scrapjaw' : 'htank';
    for (let i = 0; i < 25; i++) { const u = addUnit(tank, me, ex.x + ((i % 5) - 2) * 18, ex.y + Math.floor(i / 5) * 18); setGuard(u); }
    const before = spawned.length;
    startProduction(me, tank); step(30);
    const sA = spawned.slice(before).find((s) => s.type === tank);
    if (!sA) bad('blocked exit: no tank produced');
    else { if (!isFinite(sA.x) || G.bld[cellOfPos(sA.x, sA.y)]) bad('blocked exit: tank spawned inside a building or bad position'); note('blocked exit: spawned ' + Math.round(Math.hypot(sA.x - ex.x, sA.y - ex.y)) + 'px from the exit'); }
    if (!blds.helipad) { note('no aircraft for this faction: stresses B, C and F skipped'); }
    else {
    // Stress B: eight ordered on one Helicopter Base: only four fit, on four different pads.
    const heli = faction === 'allies' ? 'heli' : 'hind';
    for (let i = 0; i < 8; i++) startProduction(me, heli);
    step(120);
    // (Every helicopter on the base counts toward its four: with the Comanche unlocked one of the four places is the Comanche's.)
    const helis = unitsOf(0).filter((u) => u.def.producer === 'helipad' && u.as === 'landed');
    const spots = new Set(helis.map((u) => Math.round(u.x / 4) + ',' + Math.round(u.y / 4)));
    out.notes.push(helis.length + ' helicopters on 1 Helipad use ' + spots.size + ' parking spots');
    if (helis.length !== 4) bad(`expected 4 helicopters on one base (the cap), got ${helis.length}`);
    if (spots.size < helis.length) bad(`${helis.length} helicopters on one Helipad share ${spots.size} spots (stacked on top of each other)`);
    // Stress C: a jet at the front of the aircraft queue with the Airfield gone. (The base is full after B, and since helicopters and
    // jets have their own queues and places, world.js padRoom, a full base would hold the helicopter by itself: B's are cleared first.)
    for (const u of unitsOf(0)) if (u.def.producer === 'helipad') u.alive = false;
    const jet = faction === 'allies' ? 'jet' : 'mig';
    me.queues.heli.length = 0; me.queues.jet.length = 0;
    startProduction(me, jet); startProduction(me, heli);
    blds.airfield.hp = 0; kill(blds.airfield, null, 'AP'); step(0.5);
    for (const u of unitsOf(0)) if (u.type === jet) u.alive = false;
    const before2 = spawned.length; step(40);
    const gotHeli = spawned.slice(before2).some((s) => s.type === heli);
    if (!gotHeli) bad('with the Airfield lost, a queued ' + jet + ' blocks the ' + heli + ' behind it (aircraft queue stuck)');
    // Stress F: a helicopter and a jet build side by side.
    me.queues.heli.length = 0; me.queues.jet.length = 0;
    const af2 = place('airfield'); step(0.5);
    startProduction(me, heli); startProduction(me, jet); step(2);
    const hp = me.queues.heli[0] ? me.queues.heli[0].progress : 1, jp = me.queues.jet[0] ? me.queues.jet[0].progress : 1;
    note('after 2 s: helicopter ' + Math.round(hp * 100) + '%, jet ' + Math.round(jp * 100) + '%');
    if (!(hp > 0 && jp > 0)) bad('helicopter and jet do not build at the same time');
    step(30);
    }
    // Stress D: War Factory destroyed mid-build, then rebuilt.
    me.queues.vehicle.length = 0; startProduction(me, tank); step(3);
    const prog = me.queues.vehicle[0] && me.queues.vehicle[0].progress;
    kill(blds.factory, null, 'AP'); step(5);
    const q = me.queues.vehicle[0];
    note('factory lost at ' + Math.round(prog * 100) + '%: queue ' + (q ? 'kept at ' + Math.round(q.progress * 100) + '%' : 'emptied'));
    const before3 = spawned.length; place('factory'); step(30);
    if (!spawned.slice(before3).some((s) => s.type === tank)) bad('after rebuilding the War Factory, the queued tank was not finished');
    // Stress E: Barracks sold mid-build.
    me.queues.infantry.length = 0; startProduction(me, faction === 'rebels' ? 'militia' : 'rifle'); step(1);   // (the Rebels train Militia, not Riflemen)
    blds.barracks.sellT = 1; step(3);
    out.notes.push('barracks being sold: infantry queue ' + (me.queues.infantry.length ? 'kept' : 'emptied'));
    if (G.over) bad('game ended during the test');
    return out;
  }, [faction, EXCLUDED, SCENARIO_ONLY]);
  // Ships: a second battle on Twin Lakes (open water near side 0's start), as tools/sim/naval.js places a yard: a Power Plant on the
  // shore, the faction's yard in a 3 x 3 of the biggest water touching land, nearest the Construction Yard. Each ship the data gives
  // the faction is queued and must come out alive, on the water.
  if (r.naval && r.naval.length) {
    const nv = await p.evaluate(([faction, naval]) => {
      const out = { issues: [], notes: [], made: [] }, bad = (m) => out.issues.push(m);
      newWorld(faction, 'normal', 7, 0, false, 'twinlakes');
      const me = G.teams[0]; G.teams[1].isAI = false; me.auto = false; me.credits = 1e6; G.paused = true;
      for (const e of G.entities) if (e.team === 1 && e.kind === 'unit') e.alive = false;
      const step = (secs) => { for (let i = 0; i < secs * 30; i++) { G.paused = false; update(1 / 30); G.paused = true; } };
      const N = navCells(), big = N.sizes.indexOf(Math.max(...N.sizes.slice(1))), cy0 = buildingsOf(0).find((b) => b.type === 'cy');
      let spot = null, bd = Infinity;
      for (let y = 2; y < MAP - 5; y++) for (let x = 2; x < MAP - 5; x++) {
        let ok = true; for (let j = 0; j < 3 && ok; j++) for (let i = 0; i < 3; i++) if (!N.cells[idx(x + i, y + j)] || N.body[idx(x + i, y + j)] !== big) ok = false;
        if (!ok) continue;
        let shore = false; for (let j = -2; j < 5; j++) for (let i = -2; i < 5; i++) if (inMap(x + i, y + j) && !N.cells[idx(x + i, y + j)] && !G.block[idx(x + i, y + j)]) shore = true;
        const d = Math.hypot(x - cy0.cx, y - cy0.cy); if (shore && d < bd) { bd = d; spot = { x, y }; }
      }
      if (!spot) { bad('no water for a yard on Twin Lakes'); return out; }
      for (let k = 0; k < 400; k++) { const a = Math.random() * 7, rr = 3 + Math.random() * 5, x = Math.round(spot.x + Math.cos(a) * rr), y = Math.round(spot.y + Math.sin(a) * rr);
        if (inMap(x, y) && x > 1 && y > 1 && canPlace(me, 'power', x, y, 0)) { const pw = addBuilding('power', me, x, y); pw.buildT = 1; break; } }
      updatePower();
      const yards = [...new Set(naval.map((k) => UNIT_DEFS[k].producer))];
      for (const y of yards) { if (!canPlace(me, y, spot.x, spot.y, 0)) { bad('could not place ' + y + ' in the water'); continue; } const yd = addBuilding(y, me, spot.x, spot.y); yd.buildT = 1; }
      // Supply each ship's prerequisites in this fresh battle too (the Missile Battleship needs a Tech Center).
      for (const req of new Set(naval.flatMap((k) => UNIT_DEFS[k].req || []))) {
        if (hasBuilt(me, req)) continue;
        let built = false;
        for (let y = 1; y < MAP && !built; y++) for (let x = 1; x < MAP; x++) {
          if (!canPlace(me, req, x, y, 1)) continue;
          addBuilding(req, me, x, y).buildT = 1;
          built = true;
          break;
        }
        if (!built) bad('could not place ' + req + ' for ship production');
      }
      step(1);
      const spawned = [], realSpawn = spawnUnit;
      window.spawnUnit = function (team, type, from) { const u = realSpawn(team, type, from); if (u && team.id === 0) spawned.push(u); return u; };
      for (const k of naval) { if (!available(me, k)) bad(k + ' not available with its yard built'); const e = startProduction(me, k); if (e) bad('startProduction(' + k + '): ' + e); }
      step(200); for (let i = 0; i < 40 && me.queues.naval && me.queues.naval.length; i++) step(10);
      window.spawnUnit = realSpawn;
      for (const k of naval) {
        const u = spawned.find((s) => s.type === k);
        if (!u) { bad(k + ' was never produced'); continue; }
        out.made.push(k);
        if (!u.alive) bad(k + ' died on its own');
        else if (N.cells[cellOfPos(u.x, u.y)] !== 1) bad(k + ' is not on the water');
      }
      return out;
    }, [faction, r.naval]);
    r.issues.push(...nv.issues); r.notes.push(...nv.notes, 'ships produced on Twin Lakes: ' + (nv.made.join(', ') || 'none'));
  }
  console.log(faction.toUpperCase(), JSON.stringify(r, null, 1), 'page errors:', errs.slice(0, 3)); await b.close();
  if (r.issues.length || errs.length) failed++;
}
