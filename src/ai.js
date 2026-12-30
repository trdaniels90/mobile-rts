'use strict';
// Computer opponent. It plays by the same rules as the player: same tech tree, same costs.
// How it attacks and defends depends on the difficulty (DIFFICULTY[...].ai in data.js).

function aiCount(team) {
  const c = {};
  for (const e of G.entities) if (e.alive && e.team === team.id) c[e.type] = (c[e.type] || 0) + 1;
  return c;
}

// The computer does not out-mine the people it plays with (match 553c3209: its sides ended with 4 to 7 refineries and up to
// 16 Ore Trucks against a player's 2 or 3, and took more than half of the ore). Its refineries are capped at the average
// of the human sides still in the fight (at least 2); with no human in the game there is no cap. Every refinery brings a
// free Ore Truck, so this caps the trucks too. Counts refineries being built as well.
// Since 2026.11.17.18 (owner: a little looser, both modes) it may have REF_CAP_OVER more than that average: the
// computers mined about 60% of the owner's ore in his last eight wins.
const REF_CAP_OVER = 1;
function aiRefCap(team) {
  const humans = G.teams.filter((t) => !t.isAI && !t.out);
  if (!humans.length) return Infinity;
  let total = 0;
  for (const h of humans) total += buildingsOf(h.id).filter((b) => b.type === 'refinery').length;
  return Math.max(2, Math.ceil(total / humans.length)) + REF_CAP_OVER;
}

// Another Helicopter Base when it still wants a transport (AI_STYLES lift) and every pad is taken (attack helicopters keep theirs),
// once it has the money for it with some to spare; at most three bases.
function aiLiftPad(team, c) {
  const L = aiOf(team).lift, lift = team.faction === 'allies' ? 'chinook' : 'halo';
  return !!L && (c.helipad || 0) >= 1 && (c.helipad || 0) < 3 && (c[lift] || 0) < L.n && G.t > aiOf(team).firstWave * L.from &&
    padRoom(team, 'helipad') <= 0 && team.credits > BUILD_DEFS.helipad.cost + 500;
}
// slot: 'structure' (the main queue) or 'defense' (guns and anti-air, their own queue, so both build at once).
function aiNextStructure(team, c, slot = 'structure') {
  const reb = team.faction === 'rebels';   // (Rebels: their only defence is the crewed Rocket Emplacement, air and ground; no Pillbox since round 11)
  const p = team.power, defense = reb ? 'remp' : team.faction === 'allies' ? 'turret' : 'tesla', aa = team.faction === 'soviets' ? 'sam' : reb ? 'remp' : 'aagun';
  const antiInf = team.faction === 'soviets' ? 'ftur' : reb ? 'remp' : 'pillbox';
  if (team.queues[slot]) return null;
  c = Object.assign({}, c);
  for (const s of ['structure', 'defense']) { const q = team.queues[s]; if (q) c[q.type] = (c[q.type] || 0) + 1; }   // what is being built counts
  const n = (t) => c[t] || 0;
  const powerNeed = (t) => -Math.min(0, BUILD_DEFS[t].power);
  const pwr = available(team, 'apower') ? 'apower' : 'power';
  const build = (type) => (p.prod - p.use < powerNeed(type) + 10 && available(team, pwr) ? pwr : type);   // power first if needed
  // Which queue a pick is for: a defence goes in the defence queue, and when power is short the main queue builds the power plant first.
  const take = (type) => {
    const r = build(type), def = catOf(type) === 'defense';
    if (slot === 'defense') return def && r === type ? r : null;
    return def && r === type ? null : r;
  };
  // Normal and Hard: one AA site from 2:00 (up by about 2:30) whether or not it has seen aircraft (beside the
  // Construction Yard), and a second as soon as enemy aircraft turn up. These come before anything else.
  const A = aiOf(team);
  if (aiAirInView(team)) team.sawAir = true;   // (R2: aircraft it has seen)
  if (A.adapt && available(team, aa) && n(aa) < (team.sawAir ? 2 : G.t >= 120 ? 1 : 0)) { const r = take(aa); if (r) return r; }
  // An Outpost with no refinery beside it yet comes first: that is what it was sent out for.
  const outpostRef = aiOutpostForRefinery(team);
  const refCap = aiRefCap(team);   // an Outpost's first refinery may go one over: that is what it was sent out for
  if (outpostRef && outpostRef.got === 0 && available(team, 'refinery') && n('refinery') < Math.min(8, refCap + 1)) {
    if (slot === 'structure') return p.prod - p.use < powerNeed('refinery') + 10 && available(team, pwr) ? pwr : 'refinery';
  }
  // How many defences it may have depends on the difficulty; more AA once the enemy flies.
  const capMain = Math.round(A.defMax * 0.6), capInf = A.defMax - capMain;
  const enemyAir = aiSeenCount(team, 'air', aiAirInView(team));   // (R2: as many as it has seen lately)
  if (enemyAir) team.sawAir = true;
  const aaWant = team.sawAir ? Math.min(A.aaMax, A.aa + Math.ceil(enemyAir / 2)) : A.aa;
  const fast = A.econ.fast;   // Normal and Hard: the second refinery straight after the Barracks
  const wants = [
    ['refinery', 1], ['barracks', 1], ['refinery', fast ? 2 : 1],
    [antiInf, Math.min(1, capInf)], ['factory', 1], [defense, Math.min(1, capMain)], ['refinery', 2], ['dome', 1], ['ops', 1], ['depot', 1], ['tradedepot', 1], ['route', 2],
    ['naval', 1], ['tech', 1], ['sigbureau', 1], ['helipad', 1], [antiInf, Math.min(2, capInf)], [defense, Math.min(2, capMain)], [aa, Math.min(1, aaWant)], ['airfield', 1], ['supplypad', 1],
    ['factory', 2], [defense, Math.min(3, capMain)], [aa, aaWant], ['refinery', 3], [defense, Math.min(4, capMain)],
    ['refinery', A.econ.refineries],
  ];
  for (const [type, want] of wants) {
    if (type === 'naval') { const r = aiNavalNext(team, n, take, slot); if (r) return r; continue; }
    if (type === 'route') { if (reb) { const r = aiRouteNext(team, n, take); if (r) return r; } continue; }
    const count = type === 'refinery' ? Math.min(want, refCap) : want;
    if (n(type) >= count || !available(team, type)) continue;
    { const r = take(type); if (r) return r; }
  }
  // The rest of an Outpost's refineries (it wants 1 to 3, rolled when it deploys).
  if (outpostRef && available(team, 'refinery') && n('refinery') < Math.min(8, refCap)) { const r = take('refinery'); if (r) return r; }
  // Money piling up: more Barracks and War Factories, so it can build faster.
  if (team.credits > 5000) {
    if (n('factory') < 3 && available(team, 'factory')) { const r = take('factory'); if (r) return r; }
    if (n('barracks') < 2 && available(team, 'barracks')) { const r = take('barracks'); if (r) return r; }
  }
  // More income while rich (owner, 2026-12-12: no limit on income buildings): another Trade Depot, Supply Drop Pad or Signals
  // Bureau (its 4 more Operators follow in aiSignals), up to A.econ.incMax (Easy 1, Normal 2, Hard 3), once the first one stands,
  // the cash is over A.econ.incRich and at least two defences are up.
  {
    const inc = team.faction === 'rebels' ? 'tradedepot' : team.faction === 'allies' ? 'supplypad' : team.faction === 'soviets' ? 'sigbureau' : null;
    const E = A.econ || {};
    if (inc && n(inc) >= 1 && n(inc) < (E.incMax || 1) && team.credits > (E.incRich || 4000) && n(defense) >= Math.min(2, capMain) && available(team, inc)) {
      const r = take(inc); if (r) return r;
    }
  }
  // Then a gun at each Outpost (and on Hard each outlying refinery), and more defences while rich.
  // (The big navy's Outposts get their guns on top of the base's: BIG_OUTPOST_GUNS each.)
  const outGuns = bigNavy(team) ? buildingsOf(team.id).filter((b) => b.type === 'outpost').length * BIG_OUTPOST_GUNS : 0;
  if (available(team, defense) && aiGuardSite(team) && n(defense) < capMain + outGuns) { const r = take(defense); if (r) return r; }
  if (team.credits > (A.defRich || 1500)) {   // a turtle tops its guns up from less money (defRich)
    const t = n(defense) / Math.max(1, capMain) <= n(antiInf) / Math.max(1, capInf) ? defense : antiInf;
    const other = t === defense ? antiInf : defense, cap = (x) => (x === defense ? capMain : capInf);
    for (const x of [t, other]) if (n(x) < cap(x) && available(team, x)) { const r = take(x); if (r) return r; }
  }
  if (slot === 'structure' && p.prod - p.use < 40 && available(team, pwr)) return pwr;   // (never for the Rebels: no power)
  return null;
}
// Where the next AA site goes: beside whichever refinery, power plant, Outpost or other key
// building has the least AA cover, favouring the area enemy aircraft last struck.
function aiAaSite(team) {
  const mine = buildingsOf(team.id), aas = mine.filter((b) => b.def.antiAir);
  const keys = mine.filter((b) => ['refinery', 'power', 'apower', 'outpost', 'cy', 'factory', 'airfield'].includes(b.type) && b.buildT >= 1);
  const hit = team.airHit && G.t - team.airHit.t < 90 ? team.airHit : null;
  let best = null, bs = Infinity;
  for (const b of keys) {
    const sc = aas.filter((a) => dist(a, b) < CELL * 6).length * 10 + (hit ? Math.hypot(b.x - hit.x, b.y - hit.y) / CELL * 0.3 : Math.random() * 3) -
      (b.type === 'cy' ? 5 : 0);   // the Construction Yard is covered first: losing it loses the game
    if (sc < bs) { bs = sc; best = b; }
  }
  return best;
}
// Normal and Hard keep a few anti-aircraft soldiers or vehicles at home once enemy aircraft are
// about, posted beside the key buildings, instead of sending them out with the waves.
function aiHomeGuard(team, u) {
  const A = aiOf(team);
  const hitsAir = (w) => !!(w && w.air && !w.heliOnly);   // Rangers (heliOnly) cannot hit jets, so they are not posted as anti-air
  if (!A.adapt || !team.sawAir || u.cls === 'air' || !(hitsAir(u.def.weapon) || hitsAir(u.def.weapon2))) return false;
  if (unitsOf(team.id).filter((e) => e.homeGuard).length >= A.homeGuard) return false;
  const site = aiAaSite(team);
  if (!site) return false;
  const a = Math.random() * Math.PI * 2, x = site.x + Math.cos(a) * CELL * 2.5, y = site.y + Math.sin(a) * CELL * 2.5;
  setGuard(u, x, y); u.staged = false; u.homeGuard = true;
  goTo(u, x, y);
  return true;
}
// And a fighter or two kept back on the Airfield to go after enemy aircraft over the base.
function aiKeepInterceptor(team, u) {
  const A = aiOf(team);
  if (!A.adapt || !team.sawAir || !(u.def.weapon2 && u.def.weapon2.air)) return false;
  if (unitsOf(team.id).filter((e) => e.interceptor).length >= A.interceptors) return false;
  u.interceptor = true;
  return true;
}
// An Outpost short of guns (or on Hard an outlying refinery with none beside it yet).
function aiGuardSite(team) {
  const A = aiOf(team);
  if (!A.guard.length) return null;
  const mine = buildingsOf(team.id), cy = mine.find((b) => b.type === 'cy');
  const guns = mine.filter((b) => b.def.defense && !b.def.antiAir);
  // Outposts get guns up to A.outpostGuns; outlying refineries (Hard) one each.
  return mine.find((b) => A.guard.includes(b.type) && b.buildT >= 1 && (b.type !== 'refinery' || (cy && dist(b, cy) > CELL * 14)) &&
    guns.filter((d) => dist(d, b) < CELL * 6).length < (b.type === 'outpost' ? (bigNavy(team) ? BIG_OUTPOST_GUNS : A.outpostGuns || 1) : 1)) || null;
}

// Little ore left within reach of its refineries (and Outposts): under STARVED credits' worth (not counting gems)
// within 14 cells of any of them. Worked out every 10 seconds.
const STARVED = 2500;
function aiStarved(team) {
  if (team.starvedT !== undefined && G.t - team.starvedT < 10 && G.t >= team.starvedT) return !!team.starved;
  team.starvedT = G.t;
  const sites = buildingsOf(team.id).filter((b) => b.type === 'refinery' || b.type === 'outpost');
  let ore = 0;
  for (const b of sites) {
    for (let y = b.cy - 14; y <= b.cy + 14; y++) for (let x = b.cx - 14; x <= b.cx + 14; x++) {
      if (!inMap(x, y)) continue;
      const c = idx(x, y);
      if (G.ore[c] && !G.gem[c] && Math.hypot(x - b.cx, y - b.cy) <= 14) ore += G.ore[c];
    }
    if (ore >= STARVED) break;
  }
  team.starved = sites.length > 0 && ore < STARVED;
  return team.starved;
}
// Forward mining: an ore field on its own half of the map that its refineries are far from.
// On Normal and Hard (expand) only fields well past its own base fields count, and a field is taken
// only when a refinery or Outpost stands right beside it.
function aiRemoteField(team) {
  const mine = buildingsOf(team.id).filter((b) => b.type === 'refinery' || b.type === 'outpost' || b.type === 'cy');
  const home = team.start, foe = enemyOf(team).start, expand = aiOf(team).expand || 0;
  let best = null, bd = Infinity;
  for (const f of G.oreFields) {
    let ore = 0;
    for (let y = Math.floor(f.cy - f.r); y <= f.cy + f.r; y++) for (let x = Math.floor(f.cx - f.r); x <= f.cx + f.r; x++) if (inMap(x, y)) ore += G.ore[idx(x, y)];
    if (ore < 800) continue;
    const dHome = Math.hypot(f.cx - home.cx, f.cy - home.cy);
    if (dHome > Math.hypot(f.cx - foe.cx, f.cy - foe.cy)) continue;
    if (expand) {
      if (dHome < expand) continue;
      if (mine.some((b) => b.type !== 'cy' && Math.hypot(b.cx - f.cx, b.cy - f.cy) < f.r + 5)) continue;
    } else if (mine.some((b) => Math.hypot(b.cx - f.cx, b.cy - f.cy) < 15)) continue;
    if (dHome < bd) { bd = dHome; best = f; }
  }
  return best;
}
// Refineries at an Outpost: the ones built for it (b.refineries; they can land a little over 9 cells
// away) plus any other right beside it.
function aiOutpostRefineries(team, o) {
  const own = (o.refineries || []).filter((r) => r.alive);
  return own.length + buildingsOf(team.id).filter((r) => r.type === 'refinery' && !own.includes(r) && dist(r, o) < CELL * 9).length;
}
// An Outpost that wants another refinery, fewest first; .got says how many it has. Each Outpost wants
// 1 to 3 (o.refWant, rolled once), so a player cannot count on finding just one.
function aiOutpostForRefinery(team) {
  let best = null, bg = Infinity;
  for (const o of buildingsOf(team.id)) {
    if (o.type !== 'outpost' || o.buildT < 1) continue;
    if (!o.refWant) o.refWant = 1 + Math.floor(Math.random() * 3);
    const got = aiOutpostRefineries(team, o);
    if (got < o.refWant && got < bg) { bg = got; best = o; }
  }
  if (best) best.got = bg;
  return best;
}
// A driving Outpost or Construction Yard that has not moved for AI_DRIVE_STALL seconds is jammed (a wall of units, a
// path that leads nowhere): true after it has had a go at unpacking where it stands (the caller picks a new goal if not).
const AI_DRIVE_STALL = 20;
function aiDriveStalled(u) {
  if (!u.aiMove || Math.hypot(u.x - u.aiMove.x, u.y - u.aiMove.y) > 6) { u.aiMove = { x: u.x, y: u.y, t: G.t }; return false; }
  if (G.t - u.aiMove.t < AI_DRIVE_STALL) return false;
  u.aiMove = null;
  return true;
}
// Drive a Mobile Outpost to just short of the field (on the home side) and deploy it there; on
// Normal and Hard right at the field's edge, so the refinery that follows sits on the ore.
// An Outpost ferried across the sea (u.isle: aiIsleRun) heads for its field from the side it landed on, a little further
// round each time it could not deploy.
function aiDriveFob(team, u) {
  if (u.isleWait) return;   // (waiting for a Transport, or aboard: aiIsleRun has it)
  if (!u.aiGoal) {
    const f = u.isle || aiRemoteField(team);
    if (!f) return;
    const from = u.isle ? { cx: f.land.x / CELL, cy: f.land.y / CELL } : team.start;
    const a = Math.atan2(from.cy - f.cy, from.cx - f.cx) + (u.isle ? (Math.random() - 0.5) * 0.6 * (u.isleTry = (u.isleTry || 0) + 1) : 0), back = f.r + (aiOf(team).expand ? 1.5 : 3);
    u.aiGoal = { x: (f.cx + 0.5 + Math.cos(a) * back) * CELL, y: (f.cy + 0.5 + Math.sin(a) * back) * CELL };
    commandMove([u], u.aiGoal.x, u.aiGoal.y);
    return;
  }
  const d = Math.hypot(u.x - u.aiGoal.x, u.y - u.aiGoal.y);
  if (u.order.type !== 'guard' && aiDriveStalled(u)) { if (!aiFobDeploy(team, u)) { u.aiGoal = null; commandStop([u]); } return; }
  if (d < CELL * 2.5 || (u.order.type === 'guard' && d < CELL * 6)) { if (!aiFobDeploy(team, u)) u.aiGoal = null; }
  else if (u.order.type === 'guard') commandMove([u], u.aiGoal.x, u.aiGoal.y);
}
function aiFobDeploy(team, u) {
  const b = deployFob(u), R = team.naval && team.naval.run;
  if (b && u.isle && R) { R.done = true; aiLog(team, 'base set up', { why: 'outpost across the sea', at: [b.cx, b.cy] }); }
  return b;
}

// The match report's record of a computer's base moves (owner, 2026-11-22: "no one really built a expansion base or a new
// base when they were about to loose why was that"): logEvent with ai: 1 (not drawn in the debrief). Kinds: 'mcv ordered'
// (why: rebuild, second base, forward base, escape), 'base set up' (why: as ordered; at: the cell), 'mcv lost' (why), and
// 'escape blocked' (why: no factory, no money; once a battle each) when it rolled the escape and was about to be beaten.
// Each side's rolls for the battle (exp2: a second base, evac: the escape) are in the report's teams.
function aiLog(team, kind, more) { if (G.log && !G.remote) logEvent(team.id, kind, Object.assign({ ai: 1 }, more)); }
const aiMcvJob = (u) => (u.opening ? 'opening' : u.evac != null ? 'escape' : u.expand ? (G.teams[u.team].expField && G.teams[u.team].expField.fwd ? 'forward base' : 'second base') : 'rebuild');
function aiDeploy(team, u) {
  const job = aiMcvJob(u), b = deployFob(u);
  if (b) aiLog(team, 'base set up', { why: job, at: [b.cx, b.cy] });
  if (b && job === 'opening') { team.start = Object.assign({}, team.start, { cx: b.cx + 1, cy: b.cy + 1 }); u.opening = false; }   // the base is planned around where it stands
  return b;
}
// The start of a battle (owner, 2026-12-13, both modes): a computer's Mobile Construction Yard drives a few cells by its
// personality before it unpacks, as a person may: a rusher forward toward the nearest enemy start, a turtle up onto higher
// ground (start areas are mostly flat, so usually back, away from the nearest enemy start), a raider closer to its nearest ore field; a balanced one (and every Easy computer, which has no personality) unpacks
// where it stands. The site is open, level ground within OPEN_R cells; past OPEN_MAX seconds it unpacks wherever it got to.
// If it cannot, it goes on as a rebuilding MCV (aiDriveMcv), back to its start. team.start follows the yard.
const OPEN_R = 6, OPEN_MAX = 15, OPEN_FWD = 3, OPEN_UP = 6, OPEN_ORE = 2;
function aiOpeningSite(team) {
  if (!aiOf(team).planner) return null;
  const style = aiStyle(team), s = team.start, d = BUILD_DEFS.cy, fits = (cx, cy) => deployFits(d, cx - 1, cy - 1);
  const score = (() => {
    if (style === 'rusher' || style === 'turtle') {
      let foe = null, fd = Infinity;
      for (const f of foesOf(team.id)) { const t = G.teams[f].start; if (!t) continue; const k = Math.hypot(t.cx - s.cx, t.cy - s.cy); if (k < fd) { fd = k; foe = t; } }
      if (!foe) return null;
      const ux = (foe.cx - s.cx) / fd, uy = (foe.cy - s.cy) / fd, sg = style === 'rusher' ? 1 : -1;
      const h0 = hgtAt((s.cx + 0.5) * CELL, (s.cy + 0.5) * CELL, true);
      // A turtle: higher ground if there is any in reach (scored above any pull-back), else back away from the enemy.
      return (cx, cy) => {
        const f = sg * ((cx - s.cx) * ux + (cy - s.cy) * uy);
        if (sg < 0) { const h = hgtAt((cx + 0.5) * CELL, (cy + 0.5) * CELL, true); if (h >= h0 + OPEN_UP) return 100 + h - Math.hypot(cx - s.cx, cy - s.cy) * 0.5; }
        return f >= OPEN_FWD ? f : null;
      };
    }
    if (style === 'raider') {
      let field = null, fd = Infinity;
      for (const f of G.oreFields || []) { if (f.gem) continue; const k = Math.hypot(f.cx - s.cx, f.cy - s.cy) - f.r; if (k < fd) { fd = k; field = f; } }
      if (!field) return null;
      return (cx, cy) => { const k = Math.hypot(field.cx - cx, field.cy - cy) - field.r; return k >= 3 && k <= fd - OPEN_ORE ? -k : null; };
    }
    return null;
  })();
  if (!score) return null;
  let best = null, bs = -Infinity;
  for (let cy = s.cy - OPEN_R; cy <= s.cy + OPEN_R; cy++) for (let cx = s.cx - OPEN_R; cx <= s.cx + OPEN_R; cx++) {
    if (Math.hypot(cx - s.cx, cy - s.cy) > OPEN_R) continue;
    const v = score(cx, cy);
    if (v != null && v > bs && fits(cx, cy)) { bs = v; best = { cx, cy }; }
  }
  return best;
}
function aiOpening(team, u) {
  if (!u.aiGoal) {
    const site = u.openT === undefined ? aiOpeningSite(team) : null;
    u.openT = G.t;
    if (site) { u.aiGoal = { x: (site.cx + 0.5) * CELL, y: (site.cy + 0.5) * CELL }; commandMove([u], u.aiGoal.x, u.aiGoal.y); return; }
    if (!aiDeploy(team, u)) u.opening = false;   // (nowhere here: it looks around its start as a rebuilding MCV does)
    return;
  }
  const d = Math.hypot(u.x - u.aiGoal.x, u.y - u.aiGoal.y);
  if (d < CELL * 0.8 || (u.order.type === 'guard' && d < CELL * 6) || G.t - u.openT > OPEN_MAX || aiDriveStalled(u)) {
    if (!aiDeploy(team, u)) { u.opening = false; u.aiGoal = null; commandStop([u]); }
  }
}
// A Mobile Construction Yard rebuilds a lost yard: it drives to where the first one stood (or near it,
// further out after each failed try) and unpacks there.
function aiDriveMcv(team, u) {
  if (u.opening) { aiOpening(team, u); return; }   // the start of the battle
  if (u.evac === undefined && team.evacFor != null) { u.evac = team.evacFor; team.evacFor = null; u.expand = false; }   // the escape MCV (aiEvac)
  if (u.evac != null) { aiDriveEvac(team, u); return; }
  if (u.expand === undefined) u.expand = !!aiMainYard(team);   // built while the main yard stands: it is for a second base
  if (u.expand && !u.aiGoal) {
    const f = team.expField || aiExpandField(team), k = u.mcvTries || 0;   // the field it was bought for
    if (!f) { u.expand = false; return; }
    const a = Math.atan2(team.start.cy - f.cy, team.start.cx - f.cx) + (k ? (Math.random() - 0.5) * 1.5 : 0), back = f.fwd ? k * 1.5 : f.r + 4 + k * 1.5;
    u.aiGoal = { x: (f.cx + 0.5 + Math.cos(a) * back) * CELL, y: (f.cy + 0.5 + Math.sin(a) * back) * CELL };
    commandMove([u], u.aiGoal.x, u.aiGoal.y);
    return;
  }
  if (!u.aiGoal) {
    const k = u.mcvTries || 0, a = Math.random() * Math.PI * 2, r = k ? 2 + k * 1.5 : 0;
    u.aiGoal = { x: (team.start.cx + 0.5 + Math.cos(a) * r) * CELL, y: (team.start.cy + 0.5 + Math.sin(a) * r) * CELL };
    commandMove([u], u.aiGoal.x, u.aiGoal.y);
    return;
  }
  const d = Math.hypot(u.x - u.aiGoal.x, u.y - u.aiGoal.y);
  if (u.order.type !== 'guard' && aiDriveStalled(u)) { if (!aiDeploy(team, u)) { u.aiGoal = null; u.mcvTries = (u.mcvTries || 0) + 1; commandStop([u]); } return; }
  if (d < CELL * 2.5 || (u.order.type === 'guard' && d < CELL * 6)) { if (!aiDeploy(team, u)) { u.aiGoal = null; u.mcvTries = (u.mcvTries || 0) + 1; } }
  else if (u.order.type === 'guard') commandMove([u], u.aiGoal.x, u.aiGoal.y);
}

// --- Escape to an ally (team games, every difficulty, both modes) -------------------------------------------
// A computer that rolled it (EVAC_CHANCE by personality, once a battle: team.evac) and thinks it is about to be beaten
// buys one MCV (it jumps the queue), drives it to an ally's base and unpacks it at the edge away from the enemy, so it can
// rebuild there. About to be beaten: a Construction Yard below half health and hit in the last EVAC_HIT seconds, or at most
// EVAC_LEFT of its most buildings left with EVAC_FOES enemy units within EVAC_NEAR cells of its yard. Once a battle.
const EVAC_CHANCE = { turtle: 0.7, balanced: 0.5, raider: 0.4, rusher: 0.25 }, EVAC_HIT = 10, EVAC_LEFT = 0.4, EVAC_FOES = 3, EVAC_NEAR = 14, EVAC_PAY = 0.25;
const aiAllyYard = (o) => { const ys = aiYards(o); return ys.find((b) => Math.hypot(b.cx - o.start.cx, b.cy - o.start.cy) < BASE2_SEP) || ys[0]; };
function aiEvac(team, mcvs) {
  if (team.evac === undefined) team.evac = Math.random() < (EVAC_CHANCE[team.style] || EVAC_CHANCE.balanced);
  const n = buildingsOf(team.id).length;
  team.peakB = Math.max(team.peakB || 0, n);
  if (!team.evac || team.evacDone || mcvs.length || team.queues.vehicle.some((i) => i.type === 'mcv')) return;
  const home = aiMainYard(team) || aiYards(team)[0];
  if (!home) return;   // no yard at all: the ordinary rebuild at home takes over
  const allies = alliesOf(team).filter((o) => aiAllyYard(o));
  if (!allies.length) return;
  const hit = aiYards(team).some((b) => b.hp < b.maxHp * 0.5 && G.t - (b.hitT || -99) < EVAC_HIT);
  const foes = enemyUnitsOf(team.id).filter((u) => !isAirborne(u) && sideSees(team.id, u) && Math.hypot(u.x - home.x, u.y - home.y) < EVAC_NEAR * CELL).length;   // (R2: those it sees)
  if (!hit && !(team.peakB >= 5 && n <= team.peakB * EVAC_LEFT && foes >= EVAC_FOES)) return;
  const block = (why) => { team.evacBlk = team.evacBlk || {}; if (!team.evacBlk[why]) { team.evacBlk[why] = 1; aiLog(team, 'escape blocked', { why }); } };
  if (!available(team, 'mcv')) { block('no factory'); return; }   // (an MCV needs a War Factory and a Service Depot)
  if (team.credits < UNIT_DEFS.mcv.cost * EVAC_PAY) { block('no money'); return; }   // it pays as it builds (front of the queue): a start is enough; tries again each think
  const to = allies.reduce((a, o) => (buildingsOf(o.id).length > buildingsOf(a.id).length ? o : a));   // the strongest ally
  team.evacFor = to.id; team.evacDone = true;
  aiLog(team, 'mcv ordered', { why: 'escape', to: to.id });
  startProduction(team, 'mcv');
  const vq = team.queues.vehicle, i = vq.findIndex((x) => x.type === 'mcv');
  if (i > 0) vq.unshift(vq.splice(i, 1)[0]);
}
// Drive the escape MCV to its ally's yard and unpack it EVAC_OFF cells out on the side away from the enemy (further out
// and turned a little after each failed try). If that ally has no yard left, another ally's; if none, home as usual.
const EVAC_OFF = 8;
function aiDriveEvac(team, u) {
  let to = G.teams[u.evac];
  if (!to || to.out || !aiAllyYard(to)) {
    to = alliesOf(team).find((o) => aiAllyYard(o));
    if (!to) { u.evac = null; u.aiGoal = null; return; }
    u.evac = to.id; u.aiGoal = null;
  }
  if (!u.aiGoal) {
    const y = aiAllyYard(to), foe = enemyOf(to).start, k = u.mcvTries || 0;
    const a = Math.atan2(y.cy - foe.cy, y.cx - foe.cx) + (k ? (Math.random() - 0.5) * 2 : 0), r = EVAC_OFF + k * 1.5;
    let cx = Math.max(2, Math.min(MAP - 3, y.cx + 1 + Math.cos(a) * r)), cy = Math.max(2, Math.min(MAP - 3, y.cy + 1 + Math.sin(a) * r));
    // Not in a pocket (water, cliffs, forest, the map edge): the nearest spot round the preferred one with open, connected ground.
    const c0 = cellOfPos(y.x, y.y + y.h * CELL / 2 + CELL), c1 = freeCell(c0) ? c0 : nearestFreeCell(c0, 4);
    if (c1 >= 0) {
      const walk = walkDistances(c1, team.id);   // (R4: as its side knows the ground)
      let bs = Infinity;
      for (let da = -1.6; da <= 1.61; da += 0.4) for (let dr = 0; dr <= 8; dr += 4) {
        const px = Math.max(2, Math.min(MAP - 3, Math.round(y.cx + 1 + Math.cos(a + da) * (r + dr)))), py = Math.max(2, Math.min(MAP - 3, Math.round(y.cy + 1 + Math.sin(a + da) * (r + dr))));
        const sc = Math.abs(da) * 4 + dr;
        if (sc < bs && aiOpenSite(walk, px, py)) { bs = sc; cx = px; cy = py; }
      }
    }
    u.aiGoal = { x: cx * CELL, y: cy * CELL };
    commandMove([u], u.aiGoal.x, u.aiGoal.y);
    return;
  }
  const d = Math.hypot(u.x - u.aiGoal.x, u.y - u.aiGoal.y);
  if (u.order.type !== 'guard' && aiDriveStalled(u)) { if (!aiDeploy(team, u)) { u.aiGoal = null; u.mcvTries = (u.mcvTries || 0) + 1; commandStop([u]); } return; }
  if (d < CELL * 2.5 || (u.order.type === 'guard' && d < CELL * 6)) { if (!aiDeploy(team, u)) { u.aiGoal = null; u.mcvTries = (u.mcvTries || 0) + 1; } }
  else if (u.order.type === 'guard') commandMove([u], u.aiGoal.x, u.aiGoal.y);
}

// --- Second base (Normal and Hard, both modes) --------------------------------------------------------------
// From EXPAND_FROM, with money to spare, a computer that rolled it (EXPAND_CHANCE by personality, once a battle: team.exp2)
// buys a Mobile Construction Yard, drives it to a rich ore field on its own half (aiExpandField) and unpacks it there,
// then builds a small base round it (aiBase2Next): refineries, power, a Barracks and a War Factory, guns and anti-air.
// One at a time; if it is lost, it may try again after EXPAND_RETRY. The main yard is the one within BASE2_SEP cells of its start.
const EXPAND_CHANCE = { balanced: 0.8, raider: 0.8, turtle: 0.5, rusher: 0 }, EXPAND_FROM = 600, EXPAND_RETRY = 300, BASE2_SEP = 18;
const aiYards = (team) => buildingsOf(team.id).filter((b) => b.type === 'cy');
const aiMainYard = (team) => aiYards(team).find((b) => Math.hypot(b.cx - team.start.cx, b.cy - team.start.cy) < BASE2_SEP);
const aiBase2 = (team) => aiYards(team).find((b) => Math.hypot(b.cx - team.start.cx, b.cy - team.start.cy) >= BASE2_SEP);
// Is this a spot a base can work from: reachable on the ground (walk = walkDistances from the main base) and with open ground round it
// (at least OPEN_MIN of the cells within 5 are drivable and connected), so the army is not boxed in by water, cliffs or forest?
const OPEN_MIN = 0.55;
function aiOpenSite(walk, cx, cy) {
  if (!inMap(cx, cy) || !(walk[idx(cx, cy)] >= 0)) return false;
  let ok = 0, all = 0;
  for (let y = cy - 5; y <= cy + 5; y++) for (let x = cx - 5; x <= cx + 5; x++) { all++; if (inMap(x, y) && walk[idx(x, y)] >= 0) ok++; }
  return ok >= all * OPEN_MIN;
}
// The richest ore field on its own half, 20 cells or more from its start, with no yard of its own or known enemy building near.
function aiExpandField(team) {
  const home = team.start, foe = enemyOf(team).start, yards = aiYards(team);
  const theirs = knownStructures(team.id);   // (R2: as it knows them)
  // Only fields its units can drive to from the main base (not across a lake or behind cliffs and trees), by a road no more than
  // twice as long as the straight line (+20 cells): a base on an island or in a pocket could never send its army out.
  const main = aiMainYard(team);
  let walk = null;
  if (main) {
    const c0 = cellOfPos(main.x, main.y + main.h * CELL / 2 + CELL), c1 = freeCell(c0) ? c0 : nearestFreeCell(c0, 4);
    if (c1 >= 0) walk = walkDistances(c1, team.id);   // (R4)
  }
  if (!walk) return null;
  // Teammates' bases and the fields they mine are theirs: not beside a teammate's Construction Yard (as its own), nor at
  // a field with a teammate's refinery by it (owner, 2026-11-21: a raider ally expanded next to the player).
  const mates = ENT('bld').filter((b) => b.alive && b.kind === 'bld' && b.team !== team.id && alliedSides(b.team, team.id) && (b.type === 'cy' || b.type === 'refinery'));
  const plans = G.teams.filter((t) => t.id !== team.id && alliedSides(t.id, team.id) && t.expField).map((t) => t.expField);
  let best = null, bs = 0;
  for (const f of G.oreFields) {
    if (mates.some((b) => Math.hypot(b.cx - f.cx, b.cy - f.cy) < (b.type === 'cy' ? BASE2_SEP + f.r + 4 : f.r + 8))) continue;
    if (plans.some((p) => Math.hypot(p.cx - f.cx, p.cy - f.cy) < BASE2_SEP + f.r + 4)) continue;   // a teammate's MCV on its way there
    const dHome = Math.hypot(f.cx - home.cx, f.cy - home.cy);
    const fc = idx(Math.round(f.cx), Math.round(f.cy)), fw = walk[withPlan(team.id, () => (freeCell(fc) ? fc : (nearestFreeCell(fc, 6) >= 0 ? nearestFreeCell(fc, 6) : 0)))];
    if (!(fw >= 0) || fw > dHome * 2 + 20) continue;
    { const a0 = Math.atan2(home.cy - f.cy, home.cx - f.cx), bk = f.r + 4; if (!aiOpenSite(walk, Math.round(f.cx + Math.cos(a0) * bk), Math.round(f.cy + Math.sin(a0) * bk))) continue; }
    if (dHome < 20 || dHome > Math.hypot(f.cx - foe.cx, f.cy - foe.cy)) continue;
    if (yards.some((b) => Math.hypot(b.cx - f.cx, b.cy - f.cy) < BASE2_SEP + f.r + 4) || theirs.some((b) => Math.hypot(b.cx - f.cx, b.cy - f.cy) < 15)) continue;
    let ore = 0;
    for (let y = Math.floor(f.cy - f.r); y <= f.cy + f.r; y++) for (let x = Math.floor(f.cx - f.r); x <= f.cx + f.r; x++) if (inMap(x, y)) ore += G.ore[idx(x, y)];
    if (ore < 3000) continue;
    const sc = ore / (1 + dHome / 30);
    if (sc > bs) { bs = sc; best = f; }
  }
  return best;
}
// A rusher's second base is a forward base (owner's pick): once it has found an enemy base, it unpacks a Mobile Construction Yard
// FWD_DIST cells out from the nearest known enemy building, on its own side of it (the way toward its start, turned up to about
// 45 degrees either way), FWD_GUNS cells clear of the guns it knows of and of every known enemy building, on ground it can drive
// to; nearer an ore field is better. Then it builds production first (aiBase2Next), so its new units start close to the enemy.
const FWD_DIST = 35, FWD_GUNS = 6;
function aiForwardSpot(team) {
  const yard = aiMainYard(team);
  if (!yard) return null;
  const theirs = knownStructures(team.id);   // (R2: as it knows them)
  if (!theirs.length) return null;
  const home = team.start, near = theirs.reduce((a, b) => (Math.hypot(a.cx - home.cx, a.cy - home.cy) <= Math.hypot(b.cx - home.cx, b.cy - home.cy) ? a : b));
  const guns = theirs.filter((b) => b.def.weapon && !b.def.antiAir);
  const c0 = cellOfPos(yard.x, yard.y + yard.h * CELL / 2 + CELL), c1 = freeCell(c0) ? c0 : nearestFreeCell(c0, 4);
  if (!(c1 >= 0)) return null;
  const walk = walkDistances(c1, team.id);   // (R4)
  const toHome = Math.atan2(home.cy - near.cy, home.cx - near.cx);
  let best = null, bs = -Infinity;
  for (let da = -0.8; da <= 0.81; da += 0.2) for (let r = FWD_DIST - 3; r <= FWD_DIST + 3; r += 2) {
    const cx = Math.round(near.cx + Math.cos(toHome + da) * r), cy = Math.round(near.cy + Math.sin(toHome + da) * r);
    if (!inMap(cx, cy) || walk[idx(cx, cy)] < 0) continue;
    if (theirs.some((b) => Math.hypot(b.cx - cx, b.cy - cy) < FWD_DIST - 4)) continue;
    if (guns.some((b) => Math.hypot(b.cx - cx, b.cy - cy) < (b.def.weapon.range / CELL) + FWD_GUNS)) continue;
    if (Math.hypot(home.cx - cx, home.cy - cy) < BASE2_SEP + 4) continue;   // (no nearer home than a second base would be)
    let ore = 0;
    for (const f of G.oreFields) if (Math.hypot(f.cx - cx, f.cy - cy) < f.r + 8) ore = 1;
    const sc = ore * 3 - Math.abs(da) * 2 - Math.abs(r - FWD_DIST) * 0.2 + Math.random() * 0.5;
    if (sc > bs) { bs = sc; best = { cx, cy, r: 0, fwd: true }; }
  }
  return best;
}
// What the second base wants next (counted within 12 cells of its yard), or null.
function aiBase2Next(team, b2, c) {
  const near = buildingsOf(team.id).filter((b) => dist(b, b2) < CELL * 12), n = (t) => near.filter((b) => b.type === t).length;
  const p = team.power, pwr = available(team, 'apower') ? 'apower' : 'power';
  const gun = team.faction === 'rebels' ? 'remp' : team.faction === 'allies' ? 'turret' : 'tesla', aa = team.faction === 'soviets' ? 'sam' : team.faction === 'rebels' ? 'remp' : 'aagun';
  const ore = G.oreFields.some((f) => Math.hypot(f.cx - b2.cx, f.cy - b2.cy) < f.r + 10);
  const wants = team.expField && team.expField.fwd ?   // a rusher's forward base: production first, a refinery only with ore beside it
    [[pwr, 1], ['barracks', 1], ['factory', 1], [gun, 1], ['refinery', ore ? 1 : 0], [gun, 2], [aa, team.sawAir ? 1 : 0], [gun, aiOf(team).guns2 || 2]] :
    [['refinery', 1], [pwr, 1], ['barracks', 1], [gun, 1], ['refinery', 2], ['factory', 1], [gun, 2], [aa, team.sawAir ? 1 : 0], [gun, aiOf(team).guns2 || 2]];
  for (const [t, want] of wants) {
    if (n(t) >= want || !available(team, t)) continue;
    if (t === 'refinery' && (c.refinery || 0) >= Math.min(8, aiRefCap(team) + 1)) continue;
    const need = -Math.min(0, BUILD_DEFS[t].power);
    return p.prod - p.use < need + 10 && available(team, pwr) ? pwr : t;
  }
  return null;
}
function aiFindSpot(team, type, at) {
  if (BUILD_DEFS[type].water) {   // (the big navy's yard for an Outpost goes by it: aiOutpostYard)
    const P = team.naval, oy = P && P.yardAt && aiOutpostYard(team);
    if (oy && oy.o.id === P.yardAt) return oy.spot;
    return aiWaterSpot(team, type);
  }
  if (BUILD_DEFS[type].route && aiRouteHome(team)) return aiRouteSpot(team);   // (the forward post of a Rebel pair; with none at home, this one goes at home)
  const creep = !at && team.naval && team.naval.creeping && !BUILD_DEFS[type].defense && type !== 'refinery' ? aiCreepSpot(team, type) : null;
  if (creep) { team.naval.creeping = false; team.naval.creep++; return creep; }
  const cy = aiMainYard(team) || G.entities.find((e) => e.alive && e.team === team.id && e.type === 'cy');
  const lonely = !at && type === 'refinery' && aiOutpostForRefinery(team);
  const d = BUILD_DEFS[type], foe = enemyOf(team).start;
  const guard = !at && ((d.defense && !d.antiAir && aiGuardSite(team)) || (d.antiAir && aiOf(team).adapt && aiAaSite(team)));
  const anchor = at || guard || lonely || cy || buildingsOf(team.id)[0];
  if (!anchor) return null;
  // Guns face the enemy base, or on Normal and Hard the way recent attacks came from.
  const from = team.attackFrom && team.attackFrom.length && aiOf(team).targets !== 'cy' && !guard ? team.attackFrom : null;
  const toFoe = from ? from[Math.floor(Math.random() * from.length)] : Math.atan2(foe.cy - anchor.cy, foe.cx - anchor.cx);
  // Refineries go toward the nearest ore field so trucks have short trips.
  let toOre = 0;
  // At an Outpost every refinery faces its own field, even when one already stands there.
  if (type === 'refinery') {
    let bd = Infinity;
    for (const f of G.oreFields) {
      const dd = Math.hypot(f.cx - anchor.cx, f.cy - anchor.cy);
      if (dd < bd && (anchor === lonely || anchor === at || !buildingsOf(team.id).some((b) => b.type === 'refinery' && Math.hypot(f.cx - b.cx, f.cy - b.cy) < 7))) { bd = dd; toOre = Math.atan2(f.cy - anchor.cy, f.cx - anchor.cx); }
    }
  }
  // A planned base ring (aiPlanRing): nothing may stand on its line or the cell either side of it (a building there poked
  // through the wall or left a gap in it). Spots inside the ring of the base it is built for come first; outside only
  // when the inside is full.
  const rings = [team.ring, team.ring2].filter((R) => R && !R.skip && R.box);
  const home = !guard && !lonely && (at ? team.ring2 && team.ring2.yard === at.id && team.ring2 : team.ring);
  const ringPlace = (cx, cy) => {
    let inside = false;
    for (const R of rings) {
      const [x0, y0, x1, y1] = R.box;
      const inn = cx > x0 + 1 && cy > y0 + 1 && cx + d.w - 1 < x1 - 1 && cy + d.h - 1 < y1 - 1;
      const out = cx + d.w - 1 < x0 - 1 || cy + d.h - 1 < y0 - 1 || cx > x1 + 1 || cy > y1 + 1;
      if (!inn && !out) return 0;
      if (inn && R === home) inside = true;
    }
    return inside || !home || !home.box ? 2 : 1;
  };
  let spare = null;
  for (let i = 0; i < 160; i++) {
    const a = d.antiAir || guard ? Math.random() * Math.PI * 2 : d.defense ? toFoe + (Math.random() - 0.5) * 1.6 : type === 'refinery' && i < 100 ? toOre + (Math.random() - 0.5) * 1.2 : Math.random() * Math.PI * 2;
    const rad = guard ? 2 + Math.random() * 3 + i * 0.03 : d.defense ? 5 + Math.random() * 4 + i * 0.02 : 3 + i * 0.06 + Math.random() * 3;
    const cx = Math.round(anchor.cx + 1 + Math.cos(a) * rad - d.w / 2), cy2 = Math.round(anchor.cy + 1 + Math.sin(a) * rad - d.h / 2);
    const r = rings.length ? ringPlace(cx, cy2) : 2;
    if (!r || (r === 1 && spare) || !canPlace(team, type, cx, cy2, 1)) continue;
    if (r === 2) return { cx, cy: cy2 };
    spare = { cx, cy: cy2 };
  }
  if (spare) return spare;
  // Inside full and nothing found outside close in: further out, clear of the ring.
  if (home) for (let i = 0; i < 120; i++) {
    const a = Math.random() * Math.PI * 2, rad = 4 + (home.box[2] - home.box[0] + home.box[3] - home.box[1]) / 4 + i * 0.08;
    const cx = Math.round(anchor.cx + 1 + Math.cos(a) * rad - d.w / 2), cy2 = Math.round(anchor.cy + 1 + Math.sin(a) * rad - d.h / 2);
    if (ringPlace(cx, cy2) && canPlace(team, type, cx, cy2, 1)) return { cx, cy: cy2 };
  }
  return guard || d.defense ? null : aiScanSpot(team, type, anchor, rings.length ? ringPlace : null);
}
// Structures stand only on level ground (world.js levelSite), so on a tight, hilly base (Copper Bluffs) the random tries above can all
// land on slopes while level room is left. Then a scan, nearest the anchor first, out to AI_SCAN_R cells (inside the ring first, as
// above); at most every AI_SCAN_T s per type while it finds nothing (team.aiScan, plain data).
const AI_SCAN_R = 18, AI_SCAN_T = 3;
function aiScanSpot(team, type, anchor, ringPlace) {
  const S = team.aiScan || (team.aiScan = {});
  if (G.t - (S[type] || -99) < AI_SCAN_T) return null;
  const d = BUILD_DEFS[type], ax = anchor.cx + 1 - Math.floor(d.w / 2), ay = anchor.cy + 1 - Math.floor(d.h / 2);
  let spare = null;
  for (let r = 1; r <= AI_SCAN_R; r++) {
    for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
      if (Math.max(Math.abs(ox), Math.abs(oy)) !== r) continue;
      const cx = ax + ox, cy = ay + oy, k = ringPlace ? ringPlace(cx, cy) : 2;
      if (!k || (k === 1 && spare) || !canPlace(team, type, cx, cy, 1)) continue;
      if (k === 2) return { cx, cy };
      spare = { cx, cy };
    }
  }
  if (!spare) S[type] = G.t;
  return spare;
}

// The Tunnel Network for the computer (2026-12-12: the shared network; groups go in at home with r.go set to the forward tunnel, hurt units
// near the forward tunnel go home underground, a real raid on its base calls everyone underground out at home). Before: Hidden Routes (Rebels, round 4: before this it built no Route Posts, so it never had a pair and its Tunnel
// Reinforcements and Forward Exit choices were passed over). From AI_ROUTE.from s, with its War Factory and two refineries up: a first
// post at home (aiFindSpot as for any building), then a forward post on ground its own units have walked (`trail`, coarse cells sampled
// every 3 s: scouted and reachable), as far toward the enemy's base as it can be while at least AI_ROUTE.gap cells from the home post,
// clear of the enemy structures it knows of by ROUTE.clear + 4 cells, and legal (canPlace: uncovered, ROUTE.clear cells from every enemy
// structure), near half the way there (AI_ROUTE.way, measured from its base; 0.1 less after each forward post lost, down to 0.3; a
// 90 s pause after a loss, no rebuild within 10 cells of where one fell, at most 3 rebuilds). With the pair linked and the route ready, a group
// of the units staged for the next wave near the home post (3 or more, up to the route's room) musters beside it (up to AI_ROUTE.wait s)
// and goes in together; out at the forward post, they hunt. Tunnel Reinforcements and Forward Exit are then bought and used by
// aiGeneral as before. Plain data in team.routeAi (saved).
const AI_ROUTE = { hurt: 0.35, raid: 4, from: 240, gap: 24, near: 25, keep: 300, way: 0.5, low: 0.3, step: 0.1, late: 720, muster: 4, wait: 25, again: 90, rebuilds: 3, shun: 10, homeWait: 90 };
function aiRouteNext(team, n, take) {
  if (G.t < AI_ROUTE.from || !available(team, 'route') || n('factory') < 1 || n('refinery') < 2) return null;
  // (counted here, not from n: a post placed this tick is not in the counts yet)
  const have = buildingsOf(team.id).filter((b) => b.def.route && !b.fwd).length + Object.values(team.queues).filter((q) => q && q.type === 'route').length;
  const A = aiRouteTrail(team);
  // Its home post lost (round 5): a new one only 90 s after, and not while its base is under attack (world.js team.defending); then at home.
  const homeWait = A.homeLost && (G.t < (A.homeNext || 0) || team.defending);
  if (have < 1) return homeWait ? null : take('route');
  if (!buildingsOf(team.id).some((b) => b.def.route && !b.fwd)) return null;   // (one made, not yet placed: no second order yet)
  if (!aiRouteHome(team)) return have >= 2 || homeWait ? null : take('route');   // (the home post lost, the forward one standing: a new one at home)
  if (have >= 2 || (A.lost || 0) > AI_ROUTE.rebuilds || G.t < (A.next || 0)) return null;   // (a forward post lost: a pause, and only so many)
  const sp = aiRouteSpot(team), want = aiRouteWay(team);
  if (sp && Math.abs(sp.way - want) <= (G.t < AI_ROUTE.late ? 0.08 : 0.2)) return take('route');   // (near the share of the way it wants: else its units go further first)
  return null;
}
// How many of a kind of enemy unit the computer has seen at once lately (R2: it counts only what it sees; the most for AI_SEEN_T s).
const AI_SEEN_T = 120;
function aiSeenCount(team, k, n) {
  const S = team.aiSeen || (team.aiSeen = {}), r = S[k];
  if (!r || n >= r.n || G.t - r.t > AI_SEEN_T) S[k] = { n, t: G.t };
  return S[k].n;
}
// Enemy aircraft in its view. An Aircraft Carrier counts as the jets on its deck, whether they are up or not (Jamie, 2026-12-29); a
// carrier jet counts by itself while its ship is out of view. (Drop Planes and the like do not count.)
function aiAirInView(team) {
  const seen = enemyUnitsOf(team.id).filter((u) => (u.cls === 'air' || u.def.wing) && sideSees(team.id, u));
  return seen.reduce((n, u) => n + (u.def.wing ? u.def.wing.n : u.carrier ? (seen.some((s) => s.id === u.carrier) ? 0 : 1) : u.def.scripted ? 0 : 1), 0);
}
function aiRouteTrail(team) {
  const A = team.routeAi || (team.routeAi = { trail: [], at: 0, sent: 0 });
  if (G.t < A.at) return A;
  A.at = G.t + 3;
  for (const u of unitsOf(team.id)) {
    if (u.cls === 'air' || u.def.naval || isAirborne(u) || u.def.scripted) continue;
    const cx = Math.floor(u.x / CELL), cy = Math.floor(u.y / CELL);
    if (!A.trail.some((p) => Math.abs(p[0] - cx) < 3 && Math.abs(p[1] - cy) < 3)) A.trail.push([cx, cy]);
  }
  if (A.trail.length > AI_ROUTE.keep) A.trail.splice(0, A.trail.length - AI_ROUTE.keep);
  return A;
}
// Its post at home (within AI_ROUTE.gap cells of its start), if one stands.
const aiRouteHome = (team) => buildingsOf(team.id).find((b) => b.def.route && !b.fwd && Math.hypot(b.cx - team.start.cx, b.cy - team.start.cy) < AI_ROUTE.gap) || null;
// The share of the way to the enemy's base it wants its forward post at: half way, less after each forward post it has lost.
const aiRouteWay = (team) => Math.max(AI_ROUTE.low, AI_ROUTE.way - AI_ROUTE.step * ((team.routeAi && team.routeAi.lost) || 0));
function aiRouteSpot(team) {
  const A = aiRouteTrail(team), foe = enemyOf(team) && enemyOf(team).start, st = team.start, want = aiRouteWay(team);
  const home = aiRouteHome(team) || buildingsOf(team.id).find((b) => b.type === 'cy');
  if (!foe || !home) return null;
  const far = Math.max(1, Math.hypot(foe.cx - st.cx, foe.cy - st.cy));
  const theirs = knownStructures(team.id);   // (dynamic fog: what it remembers, R2: as remembered)
  let best = null, bs = -Infinity;
  for (const [px, py] of A.trail) {
    if (Math.hypot(px - home.cx, py - home.cy) < AI_ROUTE.gap) continue;
    if (theirs.some((b) => Math.hypot(b.cx - px, b.cy - py) < ROUTE.clear + 4)) continue;   // (a margin past the rule: not under their guns)
    if ((A.lostAt || []).some(([x, y]) => Math.hypot(x - px, y - py) < AI_ROUTE.shun)) continue;   // (not where one was destroyed)
    const way = 1 - Math.hypot(foe.cx - px, foe.cy - py) / far, sc = -Math.abs(way - want);
    if (sc <= bs) continue;
    for (let r = 0, ok = null; r <= 3 && !ok; r++) {
      for (let dy = -r; dy <= r && !ok; dy++) for (let dx = -r; dx <= r && !ok; dx++) if ((Math.abs(dx) === r || Math.abs(dy) === r) && canPlace(team, 'route', px + dx - 1, py + dy - 1, 1)) ok = { cx: px + dx - 1, cy: py + dy - 1 };
      if (ok) { best = Object.assign(ok, { way: +way.toFixed(2) }); bs = sc; }
    }
  }
  return best;
}
function aiRoute(team) {
  const A = aiRouteTrail(team), posts = buildingsOf(team.id).filter((b) => b.def.route && !b.fwd && b.buildT >= 1 && b.sellT <= 0);
  // the forward post (the one further from its base) watched: destroyed, it is remembered (no rebuild there; a pause; nearer home next)
  const fp = A.fwdId && G.byId.get(A.fwdId);
  if (A.fwdId && !(fp && fp.alive && fp.team === team.id)) { A.lost = (A.lost || 0) + 1; (A.lostAt || (A.lostAt = [])).push(A.fwdAt); A.next = G.t + AI_ROUTE.again; A.fwdId = 0; aiLog(team, 'route lost', { n: A.lost }); }
  // the home post watched the same way: destroyed or taken, a new one waits (aiRouteNext)
  const hp = A.homeId && G.byId.get(A.homeId);
  if (A.homeId && !(hp && hp.alive && hp.team === team.id)) { A.homeLost = (A.homeLost || 0) + 1; A.homeNext = G.t + AI_ROUTE.homeWait; A.homeId = 0; aiLog(team, 'route home lost', { n: A.homeLost }); }
  const h0 = aiRouteHome(team);
  if (h0 && h0.buildT >= 1 && h0.id !== A.fwdId) A.homeId = h0.id;
  if (posts.length >= 2) { const f = posts.slice().sort((a, b) => Math.hypot(b.cx - team.start.cx, b.cy - team.start.cy) - Math.hypot(a.cx - team.start.cx, a.cy - team.start.cy))[0]; A.fwdId = f.id; A.fwdAt = [f.cx, f.cy]; }
  const st = team.start, R = routeOf(team), byHome = posts.slice().sort((a, b) => Math.hypot(a.cx - st.cx, a.cy - st.cy) - Math.hypot(b.cx - st.cx, b.cy - st.cy));
  const home = byHome[0], fwd = posts.length >= 2 ? byHome[byHome.length - 1] : null;
  // out at the far end: they go on the attack (not back to the rally point); out at home (withdrawn, or called back): they stay to mend and defend
  for (const u of unitsOf(team.id)) if (u.routeOut && G.t - u.routeOut < 4 && !u.routeGo && u.order && u.order.type === 'guard') {
    u.routeGo = true;
    if (!home || Math.hypot(u.outX - home.x, u.outY - home.y) > CELL * 3) setHunt(u);
  }
  if (!home) return;
  // Its base under a real attack (world.js team.defending, AI_ROUTE.raid or more raiders): everyone underground comes out at home to
  // defend it, at most once a minute; no group goes forward meanwhile.
  const raid = team.defending && (team.raiders || []).length >= AI_ROUTE.raid;
  if (raid && G.t >= (A.recallT || 0) && R.net.some((r) => r.go !== home.id)) { A.recallT = G.t + 60; commandTunnelOut(team, home.id, 'all'); aiLog(team, 'route recall', { n: R.net.length }); }
  // Anyone left underground with nowhere to go (a tunnel lost): out at the forward tunnel, or at home.
  if (R.net.some((r) => !r.go && G.t >= r.at)) commandTunnelOut(team, (fwd || home).id, R.net.filter((r) => !r.go).map((r) => r.n));
  if (!fwd) return;
  // Hurt units near the forward tunnel and not shooting: back home through the network to be mended (AI_ROUTE.hurt of their health).
  if (G.t >= (A.hurtT || 0)) {
    A.hurtT = G.t + 2;
    const hurt = unitsOf(team.id).filter((u) => routeUnit(u) && u.hp < u.maxHp * AI_ROUTE.hurt && u.order.type !== 'route' && Math.hypot(u.x - fwd.x, u.y - fwd.y) < CELL * 10 && !(u.target && u.target.alive && G.t - (u.shotAt || -99) < 2));
    let room = tunnelCap(team) - tunnelUsed(team);
    const go = hurt.filter((u) => (room -= routeSlots(u)) >= 0);
    if (go.length) { commandRoute(go, fwd, home.id); aiLog(team, 'route withdraw', { n: go.length }); }
  }
  if (raid || R.net.some((r) => !r.free && r.go === fwd.id) || unitsOf(team.id).some((u) => u.order.type === 'route' && u.order.target === home)) return;   // (a group already on its way)
  // A group musters by the home post first (else they arrive one by one and the route takes them one at a time), then goes in together.
  if (A.muster) {
    const M = A.muster.ids.map((id) => G.byId.get(id)).filter((u) => u && u.alive && u.team === team.id && routeUnit(u));
    const by = M.filter((u) => Math.hypot(u.x - home.x, u.y - home.y) < CELL * AI_ROUTE.muster);
    if (M.length && (by.length === M.length || G.t > A.muster.until) && by.length) {
      A.muster = null; commandRoute(by, home, fwd.id); A.sent++; aiLog(team, 'route', { n: by.length });
    } else if (!M.length || G.t > A.muster.until + 10) A.muster = null;
    else for (const u of M) if (!u.dest && !u.needPath && Math.hypot(u.x - home.x, u.y - home.y) >= CELL * AI_ROUTE.muster) goTo(u, home.x + (Math.random() - 0.5) * CELL * 2, home.y + CELL * 2);
    return;
  }
  const pool = unitsOf(team.id).filter((u) => routeUnit(u) && u.staged && u.order.type === 'guard' && !u.target && !u.homeGuard && !u.def.engineer && !u.garrison &&
    !u.defending && !u.assisting && Math.hypot(u.x - home.x, u.y - home.y) < AI_ROUTE.near * CELL);
  if (pool.length < 3) return;
  const pick = [];
  let used = 0;
  const room = tunnelCap(team) - tunnelUsed(team);
  for (const u of pool) { if (used + routeSlots(u) > room) continue; pick.push(u); used += routeSlots(u); }
  if (pick.length < 3) return;
  for (const u of pick) { u.staged = false; setGuard(u, home.x, home.y + CELL * 2); goTo(u, home.x + (Math.random() - 0.5) * CELL * 2, home.y + CELL * 2); }
  A.muster = { ids: pick.map((u) => u.id), until: G.t + AI_ROUTE.wait };
}

// Close Air Support (owner, 2026-11-22: "ai has to be more careful where they are called in", both modes; losing every plane
// now costs a longer recharge, world.js casLost). The computer calls a strike only where no anti-air it knows of (knownAA:
// defences it has found, units it sees) reaches the planes: over the area they work (the strike's radius and the room they
// turn in, CAS_SAFE) or on the way in from its base. Targets: the biggest seen group of 3+ enemy vehicles; else, for a
// bigger strike (2+ planes), the thickest uncovered part of an enemy base. Nowhere safe: it holds the strike.
const CAS_SAFE = POWERS.cas.r + 120;
function casSafe(team, t) {
  const aa = knownAA(team.id, true);
  if (aa.some((a) => Math.hypot(a.x - t.x, a.y - t.y) < a.r + CAS_SAFE)) return false;
  const hx = (team.start.cx + 0.5) * CELL, hy = (team.start.cy + 0.5) * CELL, n = Math.ceil(Math.hypot(t.x - hx, t.y - hy) / (CELL * 2));
  for (let i = 1; i < n; i++) { const x = hx + (t.x - hx) * i / n, y = hy + (t.y - hy) * i / n; if (aa.some((a) => Math.hypot(a.x - x, a.y - y) < a.r)) return false; }
  return true;
}
function aiCasTarget(team) {
  const seen = inViewOf(team.id), vehs = enemyUnitsOf(team.id).filter((u) => u.cls === 'veh' && !u.def.harvester && seen(u));   // (dynamic fog: live sight)
  let best = null, bn = 2;
  for (const v of vehs) {
    const n = vehs.filter((o) => Math.hypot(o.x - v.x, o.y - v.y) < POWERS.cas.r).length;
    if (n > bn && casSafe(team, v)) { bn = n; best = v; }
  }
  if (best) return { x: best.x, y: best.y };
  if (casPlanes(team) < 2) return null;
  const theirs = knownStructures(team.id, enemyOf(team).id).filter((b) => casSafe(team, b));
  let bb = null; bn = 1;
  for (const b of theirs) {
    const n = theirs.filter((o) => Math.hypot(o.x - b.x, o.y - b.y) < POWERS.cas.r).length;
    if (n > bn) { bn = n; bb = b; }
  }
  return bb && { x: bb.x, y: bb.y };
}
function aiPowerTarget(team, cluster) {
  const theirs = knownStructures(team.id, enemyOf(team).id);
  if (!theirs.length) return null;
  if (!cluster) {
    const econ = theirs.filter((b) => b.type === 'refinery' || b.type === 'power' || b.type === 'apower');
    const pick = (econ.length ? econ : theirs)[Math.floor(Math.random() * (econ.length || theirs.length))];
    return { x: pick.x, y: pick.y + CELL * 2 };
  }
  let best = null, bn = -1;
  for (const b of theirs) {
    const n = theirs.filter((o) => Math.hypot(o.x - b.x, o.y - b.y) < CELL * 4).length;
    if (n > bn) { bn = n; best = b; }
  }
  return { x: best.x, y: best.y };
}

// Air assaults by personality (Normal and Hard; Easy has none): AI_STYLES `lift`. Drops pick up idle infantry by a Barracks
// (assaultPlan / startAssault in world.js) and land where no known anti-air covers. Allies never drop within LIFT_ALLY_R of each
// other's drops of the last LIFT_ALLY_T seconds (G.liftDrops). Hard waits a quarter less between drops of their own.
// LIFT_LAND: a paired drop lands as the wave's lead gets this many cells from the target (the wave engaging, owner's pick), and its
// soldiers attack at once; the transport leaves at once if the wave is already fighting; LIFT_OFF: how far from the target
// drops land (cells; well outside most base guns); LIFT_ENGAGED: a wave this near its target (cells), or fighting, has engaged.
const LIFT_ALLY_R = 10, LIFT_ALLY_T = 60, LIFT_LAND = 6, LIFT_OFF = [10, 12], LIFT_ENGAGED = 8;
const unitDir = (a, b) => { const d = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / d, y: (b.y - a.y) / d }; };
function liftSafe(team, from, to, wide = 1) {
  const aa = knownAA(team.id, false), hit = (p) => aa.some((a) => Math.hypot(a.x - p.x, a.y - p.y) < a.r * wide);
  if (hit(to)) return false;
  if (wide <= 1) return true;
  const n = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (CELL * 2)), on = (p) => aa.some((a) => Math.hypot(a.x - p.x, a.y - p.y) < a.r);
  for (let i = 1; i < n; i++) if (on({ x: from.x + (to.x - from.x) * i / n, y: from.y + (to.y - from.y) * i / n })) return false;
  return true;
}
function liftClash(team, p) {
  G.liftDrops = (G.liftDrops || []).filter((d) => G.t - d.t < LIFT_ALLY_T);
  return G.liftDrops.some((d) => d.side !== team.id && alliedSides(d.side, team.id) && Math.hypot(d.x - p.x, d.y - p.y) < CELL * LIFT_ALLY_R);
}
// A drop for this side: the spot `want` (moved to open ground), if safe and clear of its allies' drops.
function aiLiftGo(team, plan, want, extra) {
  const L = aiOf(team).lift, drop = landSpot(want.x, want.y, plan.heli);
  if (!drop || !liftSafe(team, plan.bar, drop, L.aaWide) || liftClash(team, drop)) return false;
  if (!startAssault(team, plan, drop, extra)) return false;
  G.liftDrops.push({ side: team.id, x: drop.x, y: drop.y, t: G.t });
  team.lifts = (team.lifts || 0) + 1;
  return true;
}
// With a ground wave (rusher: behind the target, the side the wave is not coming from; balanced and a stalled turtle: on a flank).
// The soldiers board now (taken out of the wave); the transport waits on the ground and leaves so as to land about as the wave
// arrives (aiAirAssault keeps goAt up to date).
function aiLiftWithWave(team, ready, target) {
  const L = aiOf(team).lift, plan = assaultPlan(team, { min: L.min, prefer: L.prefer });
  if (typeof plan === 'string' || !target) return ready;
  const mid = { x: ready.reduce((s, u) => s + u.x, 0) / ready.length, y: ready.reduce((s, u) => s + u.y, 0) / ready.length };
  // Spots round the target, best first: straight behind it (rusher) or square to the wave's line (flank), then turned further
  // round, a little further out; the first one clear of known anti-air is used.
  const d = unitDir(mid, target), side = Math.random() < 0.5 ? 1 : -1, base = Math.atan2(d.y, d.x);
  const turns = L.pair === 'behind' ? [0, 0.6, -0.6, 1.1, -1.1] : [1.57, -1.57, 1.1, -1.1, 2.1, -2.1].map((t) => t * side);
  const crew = new Set(plan.crew), wave = ready.filter((u) => !crew.has(u));
  if (wave.length < (L.minWave || 3)) return ready;   // (balanced: no drop with a small wave, which cannot cover a landing)
  let ok = false;
  for (const r of LIFT_OFF) for (const t of turns) {
    if (ok) break;
    ok = aiLiftGo(team, plan, { x: target.x + Math.cos(base + t) * CELL * r, y: target.y + Math.sin(base + t) * CELL * r }, { mode: 'hunt', goAt: Infinity });
  }
  if (!ok) return ready;
  team.liftPair = { heli: plan.heli.id, tid: target.id, tx: target.x, ty: target.y, wave: wave.slice(0, 12).map((u) => u.id), t: G.t };
  team.liftWave = { tx: target.x, ty: target.y, wave: team.liftPair.wave };   // for aiLiftRelease
  return wave;
}
// When the paired transport should leave: the wave's lead needs (distance - LIFT_LAND cells) / its slowest speed; the
// transport its pickup's remaining boarding plus the flight.
function aiLiftTiming(team) {
  const pr = team.liftPair, h = pr && G.byId.get(pr.heli);
  if (!pr) return;
  if (!h || !h.alive || h.order.type !== 'lift' || h.order.step !== 'pick' || G.t - pr.t > 300) { team.liftPair = null; if (h && h.alive && h.order.goAt) h.order.goAt = G.t; return; }
  const wave = pr.wave.map((id) => G.byId.get(id)).filter((u) => u && u.alive);
  if (!wave.length) { h.order.goAt = G.t; team.liftPair = null; return; }
  const lead = wave.reduce((a, b) => (Math.hypot(a.x - pr.tx, a.y - pr.ty) < Math.hypot(b.x - pr.tx, b.y - pr.ty) ? a : b));
  const slow = Math.min(...wave.map((u) => u.def.speed || 30)) * 0.8;
  const waveT = Math.max(0, Math.hypot(lead.x - pr.tx, lead.y - pr.ty) - CELL * LIFT_LAND) / slow;
  const flyT = Math.hypot(h.order.dx - h.order.x, h.order.dy - h.order.y) / h.def.speed + 4;
  const fighting = wave.some((u) => u.target && u.target.alive && Math.hypot(u.x - pr.tx, u.y - pr.ty) < CELL * 16);
  h.order.goAt = fighting ? G.t : G.t + Math.max(0, waveT - flyT);
  if (h.order.goAt <= G.t) team.liftPair = null;
}
// A turtle's reinforcements: an outlying building (a second base, a lone refinery) with raiders at it gets the idle infantry of
// the main base, set down on the side toward home, holding the spot.
function aiLiftDefend(team) {
  if (!team.raiders || !team.raiders.length || G.t < (team.liftDefT || 0)) return false;
  team.liftDefT = G.t + 5;
  const main = aiMainYard(team);
  if (!main) return false;
  const mine = buildingsOf(team.id);
  for (const id of team.raiders) {
    const r = G.byId.get(id);
    if (!r || !r.alive) continue;
    const b = mine.reduce((a, x) => (!a || distTo(r, x) < distTo(r, a) ? x : a), null);
    if (!b || distTo(r, b) > CELL * 10 || dist(b, main) < CELL * 18) continue;
    const plan = assaultPlan(team, { min: 4 });
    if (typeof plan === 'string') return false;
    const d = unitDir(b, main);
    if (aiLiftGo(team, plan, { x: b.x + d.x * CELL * 3, y: b.y + d.y * CELL * 3 }, { mode: 'guard' })) { team.liftDefT = G.t + 60; return true; }
    return false;
  }
  return false;
}
// Drops of their own (rusher, raider): the rusher at the economy or the edge of the base, the raider behind refineries, power
// and Outposts (and Ore Trucks it can see out in the open), landing on the far side from its own base.
const LIFT_OUT_W = 4;
function aiLiftSolo(team) {
  const A = aiOf(team), L = A.lift;
  if (!L.solo || G.t < A.firstWave || G.t < (team.assaultT || 0) || !enemyBaseKnown(team.id)) return;
  team.assaultT = G.t + 15;
  const plan = assaultPlan(team, { min: L.min, prefer: L.prefer });
  if (typeof plan === 'string') return;
  const home = aiMainYard(team) || plan.bar;
  // Raider: Ore Trucks in the open and refineries, Outposts and power away from their side's main base weigh LIFT_OUT_W (they are
  // seldom guarded) and land 4 cells off; anything in a main base weighs 1 and lands LIFT_OFF cells off, beyond it.
  const picks = [], yardOf = (tid) => buildingsOf(tid).find((b) => b.type === 'cy');
  const outlying = (e) => { const y = yardOf(e.team); return !y || dist(e, y) > CELL * 18; };
  if (L.eco) {
    const seen = inViewOf(team.id);
    for (const b of knownStructures(team.id)) if (['refinery', 'power', 'apower', 'outpost'].includes(b.type)) picks.push([b, outlying(b) ? LIFT_OUT_W : 1]);
    for (const u of enemyUnitsOf(team.id)) if (u.def.harvester && seen(u) && outlying(u)) picks.push([u, LIFT_OUT_W]);
  }
  const total = picks.reduce((s, p) => s + p[1], 0);
  const roll = () => { let r = Math.random() * total; for (const p of picks) if ((r -= p[1]) <= 0) return p[0]; return picks[picks.length - 1][0]; };
  for (let i = 0; i < 5; i++) {
    let want;
    const off = CELL * (LIFT_OFF[0] + Math.random() * (LIFT_OFF[1] - LIFT_OFF[0]));
    if (L.eco && picks.length) { const t = roll(), d = unitDir(home, t), r = outlying(t) ? CELL * 4 : off; want = { x: t.x + d.x * r, y: t.y + d.y * r }; }
    else {   // the rusher: off the economy, on its own side of it
      const t = aiPowerTarget(team, false);
      if (!t) return;
      const d = unitDir(t, home); want = { x: t.x + d.x * off, y: t.y + d.y * off };
    }
    if (aiLiftGo(team, plan, want, { mode: 'hunt' })) { team.assaultT = G.t + L.solo * (diffKeyOf(team) === 'hard' ? 0.75 : 1) * (0.8 + Math.random() * 0.4); return; }
  }
}
// Soldiers dropped with a wave hold where they landed (unloadOne 'wait') until the wave engages: one of its units fighting or
// within LIFT_ENGAGED cells of the target, or the wave gone. Then they attack, at most LIFT_HOLD_MAX s after landing.
function aiLiftRelease(team) {
  const lw = team.liftWave;
  let go = !lw;
  if (lw) {
    const wave = lw.wave.map((id) => G.byId.get(id)).filter((u) => u && u.alive);
    go = !wave.length || wave.some((u) => (u.target && u.target.alive) || Math.hypot(u.x - lw.tx, u.y - lw.ty) < CELL * LIFT_ENGAGED);
  }
  for (const u of unitsOf(team.id)) {
    if (!u.liftWait) continue;
    if (go || G.t >= u.liftWait || (u.target && u.target.alive)) { u.liftWait = 0; if (!(u.target && u.target.alive)) setHunt(u); u.staged = false; }
  }
  if (go && lw && !unitsOf(team.id).some((u) => u.liftWait)) team.liftWave = null;
}
function aiAirAssault(team) {
  const A = aiOf(team);
  if (!A.planner || !A.lift) return;
  aiLiftRelease(team);
  aiLiftTiming(team);
  if (A.lift.defend && aiLiftDefend(team)) return;
  aiLiftSolo(team);
}
const ARMY_UNITS = 100, ARMY_WORTH = 28000;   // defaults; DIFFICULTY ai.armyUnits and ai.armyWorth set them per difficulty (Normal 100 and 45000)
// Destroyed bridge spans: the computer trains an Engineer (one at a time, when no Engineer of its alliance is free or
// on the way) and sends each idle Engineer to the nearest destroyed span it can walk to that nobody is already
// heading for. Checked every 10 s.
function aiBridges(team) {
  if (!G.spans || !G.spans.length || G.t < (team.spanT || 0)) return;
  team.spanT = G.t + 10;
  const down = G.spans.filter((s) => !s.alive);
  if (!down.length) return;
  const friends = ENT('unit').filter((u) => u.alive && u.kind === 'unit' && u.def.engineer && alliedSides(u.team, team.id));
  const taken = new Set(friends.filter((u) => u.order.type === 'engineer').map((u) => u.order.target));
  const idle = friends.filter((u) => u.team === team.id && u.order.type !== 'engineer' && !u.chute);
  for (const u of idle) {
    const open = down.filter((s) => !taken.has(s)).sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y));
    for (const s of open) {
      commandEngineer([u], s);
      if (u.order.type === 'engineer') { taken.add(s); break; }   // (not taken: it cannot walk there)
    }
  }
  // Spans still waiting, and no Engineer of its own alive or on order: train one.
  if (down.some((s) => !taken.has(s)) && !friends.some((u) => u.team === team.id) && !team.queues.infantry.some((i) => i.type === 'engineer') &&
      team.credits >= UNIT_DEFS.engineer.cost + 300) startProduction(team, 'engineer');
}
// --- APCs (every personality) ---------------------------------------------------------------------------------
// Waiting at home, an APC with room takes idle staged infantry aboard (not Engineers); it then goes out with a wave like any
// unit. In the field, loaded, it lets them out when it is hurt (under half), fighting, or has known enemies within APC_UNLOAD_R,
// then hunts on. A raider's Engineer raid (aiEngRaid) uses one of its own.
const APC_MAX = 2, APC_HOME_R = 20, APC_PICK_R = 10, APC_UNLOAD_R = 7;
const apcType = (team) => (team.faction === 'allies' ? 'apc' : 'btr');
const atHome = (team, u, r) => Math.hypot(u.x / CELL - team.start.cx, u.y / CELL - team.start.cy) < r;
const APC_BAIL = 0.5, APC_BAIL_HP = 0.35;
function aiApcs(team) {
  const apcs = unitsOf(team.id).filter((u) => u.def.apc);
  if (!apcs.length) return;
  let pool = null;
  for (const a of apcs) {
    const cargo = a.cargo || [];
    if (a.apcBack && !cargo.length && !a.unload) { a.apcBack = false; setHunt(a); a.staged = false; continue; }
    if (a.raid) continue;
    // About to be destroyed (below APC_BAIL_HP and just hit): an APC that rolled it (APC_BAIL, once) lets its soldiers out, whatever it is doing.
    if (cargo.length && !a.unload) {
      if (a.bail === undefined) a.bail = Math.random() < APC_BAIL;
      if (a.bail && a.hp < a.maxHp * APC_BAIL_HP && G.t - (a.hitT ?? -99) < 2) { commandUnload([a]); a.apcBack = true; continue; }
    }
    if (cargo.length && !a.unload && (a.order.type === 'hunt' || a.order.type === 'attack' || a.defending || a.assisting)) {
      const fog = inViewOf(team.id);   // (dynamic fog: live sight)
      const near = a.hp < a.maxHp * 0.5 || (a.target && a.target.alive) || G.t - (a.hitT || -99) < 2 ||
        enemyUnitsOf(team.id).some((e) => e.cls !== 'air' && fog(e) && Math.hypot(e.x - a.x, e.y - a.y) < APC_UNLOAD_R * CELL) ||
        knownStructures(team.id).some((b) => distTo(a, b) < APC_UNLOAD_R * CELL);
      if (near) { commandUnload([a]); a.apcBack = true; }
      continue;
    }
    // Loading at home.
    if (!a.staged || a.order.type !== 'guard' || a.defending || !atHome(team, a, APC_HOME_R)) continue;
    const room = a.def.carry - cargo.length - boardersOf(a).length;
    if (room <= 0) continue;
    pool = pool || unitsOf(team.id).filter((u) => canBoard(u) && !u.def.engineer && u.staged && u.order.type === 'guard' && !u.target && !u.inHouse &&
      !u.homeGuard && !u.garrison && !u.defending && !u.assisting && !u.liftWait && !u.raidCrew);
    const pick = pool.filter((u) => Math.hypot(u.x - a.x, u.y - a.y) < APC_PICK_R * CELL).sort((p, q) => dist(p, a) - dist(q, a)).slice(0, room);
    if (pick.length) { commandBoard(pick, a); for (const u of pick) { u.staged = false; pool.splice(pool.indexOf(u), 1); } }
  }
}
// --- Engineer raids (Raider personality, Normal and Hard) -------------------------------------------------------
// From ENG_RAID_FROM x its first-wave time, every ENG_RAID_GAP or so: an APC at home takes two Engineers and up to three soldiers
// aboard, drives to the least defended side of a valuable known enemy structure (aiEngTarget: worth over known guns and units
// covering the spot), lets them out there and the Engineers walk in and capture it (world.js captureBuilding). Engineers left in
// the field (an APC lost on the way: half of those aboard get out) go for the nearest enemy structure they can reach.
const ENG_RAID_FROM = 0.6, ENG_RAID_GAP = 150, ENG_RAID_ENGS = 2;
const ENG_VALUE = { cy: 6, factory: 5, tech: 5, airfield: 4, refinery: 4, helipad: 3, barracks: 3, dome: 3, depot: 2.5, apower: 2.5, power: 2, outpost: 3 };
function aiEngTarget(team, from) {
  const theirs = knownStructures(team.id).filter((b) => b.buildT >= 1 && b.sellT <= 0);
  if (!theirs.length) return null;
  const guns = theirs.filter((b) => b.def.weapon && !b.def.antiAir), fog = inViewOf(team.id);   // (dynamic fog: live sight)
  const foes = enemyUnitsOf(team.id).filter((e) => e.cls !== 'air' && e.def.weapon && fog(e));
  const cover = (x, y) => guns.filter((g) => Math.hypot(g.x - x, g.y - y) <= g.def.weapon.range + CELL * 2).length +
    0.25 * foes.filter((e) => Math.hypot(e.x - x, e.y - y) < CELL * 6).length;
  const c0 = cellOfPos(from.x, from.y), walk = walkDistances(freeCell(c0) ? c0 : nearestFreeCell(c0, 4), team.id);   // (R4)
  let best = null, bs = -Infinity;
  for (const b of theirs) {
    const val = ENG_VALUE[b.type] || (b.def.weapon ? 1 : 1.5), r = Math.max(b.w, b.h) / 2 + 3;
    let spot = null, ss = Infinity;
    for (let k = 0; k < 12; k++) {
      const a = k * Math.PI / 6, cx = Math.round(b.x / CELL + Math.cos(a) * r - 0.5), cy = Math.round(b.y / CELL + Math.sin(a) * r - 0.5);
      if (!inMap(cx, cy)) continue;
      const c = idx(cx, cy);
      if (!freeCell(c) || !(walk[c] >= 0)) continue;
      const p = cellCenter(c), sc = cover(p.x, p.y) + Math.random() * 0.1;
      if (sc < ss) { ss = sc; spot = p; }
    }
    if (!spot) continue;
    const score = val / (1 + ss + 0.5 * cover(b.x, b.y)) + Math.random() * 0.3;
    if (score > bs) { bs = score; best = { b, x: spot.x, y: spot.y }; }
  }
  return best;
}
function aiEngRaid(team) {
  const A = aiOf(team);
  const engs = unitsOf(team.id).filter((u) => u.def.engineer && !u.chute);
  // Engineers out in the field (not at home, not on a job): the nearest enemy structure they can take.
  for (const u of engs) {
    if (u.order.type === 'engineer' || u.order.type === 'board' || atHome(team, u, 25)) continue;
    const t = knownStructures(team.id).filter((b) => engineerJob(u, b) && distTo(u, b) < CELL * 15).sort((a, b) => distTo(u, a) - distTo(u, b))[0];
    if (t) commandEngineer([u], t);
    // Idle away from home (trained at a second base's Barracks, or left over from a raid): it walks home, where raids
    // load (before, it stood there uncounted and the computer trained Engineer after Engineer).
    else if (u.order.type === 'guard' && !u.raidCrew && !u.inHouse && !atHome(team, u, APC_HOME_R - 4)) {
      const a = Math.random() * Math.PI * 2, p = cellCenter(idx(team.start.cx + Math.round(Math.cos(a) * 4), team.start.cy + Math.round(Math.sin(a) * 4)));
      commandMove([u], p.x, p.y);
    }
  }
  const R = team.engRaid;
  if (R) {
    const apc = G.byId.get(R.apc);
    if (!apc || !apc.alive) { team.engRaid = null; team.engNext = G.t + 120; return; }
    const cargo = apc.cargo || [];
    if (R.step === 'load') {
      const coming = boardersOf(apc).length, engAboard = cargo.some((r) => r.type === 'engineer');
      if (engAboard && (!coming || G.t - R.t > 25)) {
        for (const b of boardersOf(apc)) { b.raidCrew = false; setGuard(b, b.x, b.y); b.staged = true; }
        commandMove([apc], R.x, R.y); R.step = 'go'; R.t = G.t;
      } else if (G.t - R.t > 60) {   // nobody came: give it up
        for (const b of boardersOf(apc)) { b.raidCrew = false; setGuard(b, b.x, b.y); b.staged = true; }
        apc.raid = false; apc.staged = true; team.engRaid = null; team.engNext = G.t + 60;
      }
      return;
    }
    if (R.step === 'go') {
      const d = Math.hypot(apc.x - R.x, apc.y - R.y), stopped = !apc.dest && !apc.needPath && !apc.moving && G.t - R.t > 5;
      if (d < CELL * 2 || stopped || apc.hp < apc.maxHp * 0.4 || G.t - R.t > 150) { commandUnload([apc]); R.step = 'drop'; R.t = G.t; }
      return;
    }
    if (R.step === 'drop') {
      if ((cargo.length || apc.unload) && G.t - R.t < 15) return;
      const tgt = G.byId.get(R.tgt);
      for (const u of unitsOf(team.id)) {
        if (u.cls !== 'inf' || Math.hypot(u.x - apc.x, u.y - apc.y) > CELL * 6) continue;
        u.raidCrew = false;
        if (u.def.engineer) {
          const t = engineerJob(u, tgt) ? tgt : knownStructures(team.id).filter((b) => engineerJob(u, b)).sort((a, b) => distTo(u, a) - distTo(u, b))[0];
          if (t) commandEngineer([u], t);
        } else if (u.order.type === 'guard' || u.order.type === 'hunt') { if (tgt && tgt.alive && hostile(team.id, tgt.team)) commandAttack([u], tgt); else setHunt(u); }
      }
      apc.raid = false; setHunt(apc); apc.staged = false;
      team.engRaid = null; team.engNext = G.t + ENG_RAID_GAP + Math.random() * 60;
    }
    return;
  }
  if (G.t < A.firstWave * ENG_RAID_FROM || G.t < (team.engNext || 0) || !enemyBaseKnown(team.id)) return;
  const homeEngs = engs.filter((u) => u.order.type === 'guard' && atHome(team, u, APC_HOME_R) && !u.raidCrew);
  const queued = (t) => team.queues.infantry.filter((i) => i.type === t).length + team.queues.vehicle.filter((i) => i.type === t).length;
  const spare = engs.filter((u) => !u.raidCrew && (u.order.type === 'guard' || u.order.type === 'move')).length;   // (walking home counts)
  if (spare + queued('engineer') < ENG_RAID_ENGS && available(team, 'engineer') && team.credits >= UNIT_DEFS.engineer.cost + 700) startProduction(team, 'engineer');
  const apc = unitsOf(team.id).filter((u) => u.def.apc && !u.raid && u.staged && u.order.type === 'guard' && !u.defending && atHome(team, u, APC_HOME_R) && !boardersOf(u).length)
    .sort((a, b) => (a.cargo || []).length - (b.cargo || []).length)[0];
  if (!apc) {
    if (!unitsOf(team.id).some((u) => u.def.apc) && !queued(apcType(team)) && available(team, apcType(team)) && team.credits >= 1500) startProduction(team, apcType(team));
    return;
  }
  if (!homeEngs.length) return;
  const plan = aiEngTarget(team, apc);
  if (!plan) { team.engNext = G.t + 30; return; }
  // Load: what it already carries stays aboard (up to 3 others); two Engineers and soldiers to fill it.
  while ((apc.cargo || []).length > apc.def.carry - ENG_RAID_ENGS) unloadOne(apc, 'guard');   // (make room: they wait at home)
  const crew = homeEngs.sort((a, b) => dist(a, apc) - dist(b, apc)).slice(0, ENG_RAID_ENGS);
  const room = apc.def.carry - (apc.cargo || []).length - crew.length;
  const inf = unitsOf(team.id).filter((u) => canBoard(u) && !u.def.engineer && u.staged && u.order.type === 'guard' && !u.target && !u.inHouse && !u.homeGuard &&
    !u.garrison && !u.defending && !u.assisting && Math.hypot(u.x - apc.x, u.y - apc.y) < APC_PICK_R * CELL).sort((a, b) => dist(a, apc) - dist(b, apc)).slice(0, Math.max(0, room));
  const go = crew.concat(inf);
  commandBoard(go, apc);
  for (const u of go) { u.raidCrew = true; u.staged = false; }
  apc.raid = true; apc.staged = false;
  team.engRaid = { apc: apc.id, tgt: plan.b.id, x: plan.x, y: plan.y, step: 'load', t: G.t };
}
// Village houses (Normal and Hard, from minute 4, every 15 s): the computer holds AI_GARRISON houses with up to three
// idle soldiers each, picked from its own half of the village, nearest the middle (the front line). Easy ignores them.
// Its waves never take these soldiers (they are not staged); its other orders bring them out like anyone's.
const AI_GARRISON = { normal: 2, hard: 3 };
function aiGarrison(team) {
  const want = AI_GARRISON[diffKeyOf(team)] && Math.max(1, AI_GARRISON[diffKeyOf(team)] + (aiOf(team).garAdd || 0));
  if (!want || !G.houses || !G.houses.length || G.t < 240 || G.t < (team.garT || 0)) return;
  team.garT = G.t + 15;
  const mine = unitsOf(team.id), going = new Set(mine.filter((u) => u.order.type === 'garrison').map((u) => u.order.target));
  let held = G.houses.filter((h) => h.alive && h.n && h.team === team.id).length + going.size;
  if (held >= want) return;
  const foes = G.teams.filter((t) => hostile(t.id, team.id) && !t.out).map((t) => t.start);
  if (!foes.length) return;
  const dFoe = (h) => Math.min(...foes.map((f) => Math.hypot(h.x / CELL - f.cx, h.y / CELL - f.cy)));
  const dOwn = (h) => Math.hypot(h.x / CELL - team.start.cx, h.y / CELL - team.start.cy);
  const spots = G.houses.filter((h) => h.cap > 0 && !h.n && houseOpen(h, team.id) && !going.has(h) && dOwn(h) < dFoe(h)).sort((a, b) => (dOwn(b) - dFoe(b)) - (dOwn(a) - dFoe(a)));
  const idle = mine.filter((u) => canGarrison(u) && !u.inHouse && u.order.type === 'guard' && u.staged && !u.defending && !u.assisting && !u.homeGuard);
  for (const h of spots) {
    if (held >= want || idle.length < 2) break;
    idle.sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y));
    const squad = idle.splice(0, Math.min(3, h.cap));
    commandGarrison(squad, h);
    if (squad.some((u) => u.order.type === 'garrison')) held++;
  }
}
// Walls (Normal and Hard): a short line of wall in front of each ground defence, across the way the enemy comes
// from. Five pieces, never a ring, so nothing of its own is shut in. Sandbags (Allies) or Barbed Wire (Soviets);
// on Hard, Concrete once a War Factory stands. One defence at a time, while it has money to spare, up to a cap.
const AI_WALL_CAP = { normal: 20, hard: 36 };
function aiWalls(team) {
  if (team.ring && !team.ring.skip) return;   // a ring builder (aiRing) lays no short lines
  const cap = AI_WALL_CAP[diffKeyOf(team)] && Math.round(AI_WALL_CAP[diffKeyOf(team)] * (aiOf(team).wallMul || 1));
  if (!cap || G.t < 300 || G.t < (team.wallT || 0)) return;
  team.wallT = G.t + 15;
  if (team.credits < 1200) return;
  const kind = diffKeyOf(team) === 'hard' && wallAvailable(team, 'concrete') ? 'concrete' : team.faction === 'soviets' ? 'wire' : 'sandbag';
  if (!wallAvailable(team, kind)) return;
  let own = 0;
  if (G.wallN) for (let c = 0; c < NCELLS; c++) if (G.wall[c] && G.wallTeam[c] === team.id) own++;
  if (own >= cap) return;
  const b = buildingsOf(team.id).find((e) => e.def.defense && !e.def.antiAir && e.buildT >= 1 && e.sellT <= 0 && !e.walled);
  if (!b) return;
  b.walled = true;
  const foe = enemyOf(team), bx = b.cx + b.w / 2, by = b.cy + b.h / 2;
  let dx = foe.start.cx - bx, dy = foe.start.cy - by;
  const d = Math.hypot(dx, dy) || 1;
  dx /= d; dy /= d;
  const mx = bx + dx * 2.6, my = by + dy * 2.6;   // the middle of the line, out in front
  placeWalls(team, kind, Math.floor(mx - dy * 2), Math.floor(my + dx * 2), Math.floor(mx + dy * 2), Math.floor(my - dx * 2));
}
// Base ring (Normal and Hard; the turtle from minute 6, the balanced computer from minute 12 once it holds 3,000 credits):
// a Concrete Wall round its main base, RING_MARGIN cells out from its buildings, with a Gate in the middle of each side
// (its own and its allies' units pass, enemies have to shoot a way in: breachWalls). Planned once (team.ring, plain data,
// saved), then built a piece at a time from what it can spare above RING_KEEP, the side facing the enemy first; a side's
// walls only once its Gate stands, so its own units are never shut in. Cells it cannot wall (ore, water, rock, buildings)
// stay open. Rushers and raiders keep the short lines of aiWalls.
const RING_MARGIN = 3, RING_ROOM = 12, RING_ROOM2 = 9, RING_MAX = 200, RING_FROM = { turtle: 360, balanced: 720 }, RING_KEEP = { turtle: 800, balanced: 2000 }; const RING2_AFTER = 240;
function aiRing(team) {
  const A = aiOf(team), from = RING_FROM[team.style];
  if (!A.planner || from === undefined || G.t < from || G.t < (team.ringT || 0)) return;
  team.ringT = G.t + 15;
  if (!wallAvailable(team, 'concrete') || !wallAvailable(team, 'gate')) return;
  const keep = RING_KEEP[team.style];
  const cy = aiMainYard(team) || buildingsOf(team.id).find((b) => b.type === 'cy');
  if (cy) {
    if (!team.ring) {
      if (team.style === 'balanced' && team.credits < 3000) return;
      team.ring = aiPlanRing(team, cy, team.start, 16, RING_ROOM);
    }
    if (!team.ring.skip && !aiBuildRing(team, team.ring, keep)) return;   // out of money: the second ring waits
  }
  // A turtle also rings its second base (team.ring2, for that yard's id), once that base has all it wants or
  // RING2_AFTER after the yard unpacked (one structure at a time, shared with the main base, takes long).
  const b2 = A.ring2 && aiBase2(team);
  if (!b2 || b2.buildT < 1) return;
  if (!team.ring2 || team.ring2.yard !== b2.id) {
    if (!team.b2At || team.b2At.yard !== b2.id) team.b2At = { yard: b2.id, t: G.t };
    if (G.t - team.b2At.t < RING2_AFTER && aiBase2Next(team, b2, aiCount(team))) return;
    team.ring2 = Object.assign(aiPlanRing(team, b2, b2, 12, RING_ROOM2), { yard: b2.id });
  }
  if (!team.ring2.skip) aiBuildRing(team, team.ring2, keep);
}
// Lays what it can of a planned ring from the credits above `keep`. False once the money runs short.
function aiBuildRing(team, R, keep) {
  const gate = WALLS.gate, wall = WALLS.concrete;
  let det = null;
  for (const sd of R.sides) {
    if (team.credits - keep < (sd.gate < 0 ? gate.cost : wall.cost)) return false;
    if (sd.gate < 0) {                                   // the side's Gate first: the middle cell nearest the side's middle that fits
      for (const m of sd.mids) {
        const x = cellX(m), y = cellY(m), [dx, dy] = sd.ns ? [0, 1] : [1, 0];
        if (placeWalls(team, 'gate', x, y, x + dx, y + dy)) { sd.gate = m; break; }
      }
      if (sd.gate < 0) continue;                         // nowhere fits yet (units in the way): this side waits
    }
    const skip = new Set(sd.ns ? [sd.gate - MAP, sd.gate, sd.gate + MAP] : [sd.gate - 1, sd.gate, sd.gate + 1]);
    const blds = buildingsOf(team.id);
    let run = [];
    const lay = () => {
      while (run.length) {
        const n = Math.min(run.length, WALL_LINE_MAX, Math.floor((team.credits - keep) / wall.cost));
        if (n <= 0) { run = []; return; }
        const a = run[0], b = run[n - 1];
        placeWalls(team, 'concrete', cellX(a), cellY(a), cellX(b), cellY(b));
        run = run.slice(n);
      }
    };
    for (const c of sd.cells) {
      if (!skip.has(c) && !G.wall[c] && wallOk(team, c, blds)) run.push(c);
      else lay();
    }
    lay();
    // Round what blocks its line for good (ore, trees, water, rock, a building): a wall a piece at a time.
    for (const c of (det || (det = ringDetours(R))).get(sd) || []) {
      if (team.credits - keep < wall.cost) return false;
      if (!G.wall[c] && wallOk(team, c, blds)) placeWalls(team, 'concrete', cellX(c), cellY(c), cellX(c), cellY(c));
    }
  }
  return true;
}
// Owner, 2026-11-24 (a Soviet turtle's ring on Lakeside left open): where cells of a ring's line can never be walled (ore,
// trees, water, rock, a building), the wall goes round them instead of leaving a gap: the fewest pieces (8-way steps:
// pieces touching at a corner shut the way) from the line's cell before the gap to the one after, at most RING_DETOUR_IN
// cells inside the ring or RING_DETOUR_OUT outside it, so the ore stays outside and harvesters use the gates. Worked out on
// each pass (ore is mined away and grows back), given to the side the gap starts on.
const RING_DETOUR_IN = 8, RING_DETOUR_OUT = 3;
const ringStuck = (c) => { const x = cellX(c), y = cellY(c); return x < 1 || y < 1 || x > MAP - 2 || y > MAP - 2 || G.terr[c] > 1 || G.block[c] || G.bld[c] || G.ore[c] > 0; };
function ringDetours(R) {
  const out = new Map();
  if (!R.box) return out;
  const [x0, y0, x1, y1] = R.box, own = new Map();
  for (const sd of R.sides) for (const c of sd.cells) own.set(c, sd);
  const loop = [];   // the ring's line in order round it (sides left open at the map's edge are not in it)
  for (let x = x0; x <= x1; x++) loop.push(idx(x, y0));
  for (let y = y0 + 1; y < y1; y++) loop.push(idx(x1, y));
  for (let x = x1; x >= x0; x--) loop.push(idx(x, y1));
  for (let y = y1 - 1; y > y0; y--) loop.push(idx(x0, y));
  const n = loop.length, st = loop.map((c) => (!own.has(c) ? 0 : !G.wall[c] && ringStuck(c) ? 2 : 1));   // 0 open side, 1 fine, 2 stuck
  const start = st.findIndex((v) => v !== 2);
  if (start < 0) return out;
  const inside = (x, y) => x > x0 && x < x1 && y > y0 && y < y1, onLine = new Set(loop);
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    if (st[i] !== 2 || st[(i - 1 + n) % n] === 2) continue;
    let j = i; while (st[(j + 1) % n] === 2 && (j + 1) % n !== i) j = (j + 1) % n;
    const a = loop[(i - 1 + n) % n], b = loop[(j + 1) % n], len = (j - i + n) % n + 1;
    if (!st[(i - 1 + n) % n] || !st[(j + 1) % n]) continue;   // (runs into a side left open: the map's edge closes it)
    let path = null;
    for (const outw of [0, RING_DETOUR_OUT]) if (!path) path = ringDetour(a, b, len, (x, y) => {
      if (x < x0 - outw || y < y0 - outw || x > x1 + outw || y > y1 + outw) return false;
      if (inside(x, y) && Math.min(x - x0, x1 - x, y - y0, y1 - y) > RING_DETOUR_IN) return false;
      const c = idx(x, y);
      if (G.wall[c]) return true;
      if (ringStuck(c)) return false;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if (inMap(x + u, y + v) && G.bld[idx(x + u, y + v)]) return false;   // (not hugging a building: a factory's door)
      return true;
    }, onLine);
    if (!path) continue;
    const sd = own.get(loop[i]) || own.get(a), l = out.get(sd) || []; l.push(...path); out.set(sd, l);
  }
  return out;
}
// The fewest pieces from a to b (8-way) over cells ok(x, y) allows, not on the ring's line; null if none within len x 3 + 14.
function ringDetour(a, b, len, ok, onLine) {
  const from = new Map([[a, -1]]), q = [a];
  for (let h = 0; h < q.length && h < 4000; h++) {
    const c = q[h], cx = cellX(c), cy = cellY(c);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, y = cy + dy, d = idx(x, y);
      if ((!dx && !dy) || !inMap(x, y) || from.has(d) || (onLine.has(d) && d !== b) || (d !== b && !ok(x, y))) continue;
      from.set(d, c);
      if (d === b) { const path = []; for (let k = c; k !== a; k = from.get(k)) path.push(k); return path.length > len * 3 + 14 ? null : path.reverse(); }
      q.push(d);
    }
  }
  return null;
}
// The ring's four sides round the main base's buildings (within 16 cells of its start), facing the enemy first.
// Up to `room` cells out from the base's middle every way (space to build inside later: aiFindSpot keeps new buildings
// inside it, off its line), but always RING_MARGIN round its buildings within `reach`. Its line crosses none of the side's
// buildings: a side is pulled in short of one further out (not inside the margin), else pushed out round it. A side on the
// map's edge that a building still touches is left out (the edge closes it).
function aiPlanRing(team, cy, at, reach, room) {
  const mine = buildingsOf(team.id), near = mine.filter((b) => Math.hypot(b.cx - at.cx, b.cy - at.cy) < reach);
  let hx0 = Infinity, hy0 = Infinity, hx1 = -Infinity, hy1 = -Infinity;
  for (const b of near.length ? near : [cy]) { hx0 = Math.min(hx0, b.cx - RING_MARGIN); hy0 = Math.min(hy0, b.cy - RING_MARGIN); hx1 = Math.max(hx1, b.cx + b.w - 1 + RING_MARGIN); hy1 = Math.max(hy1, b.cy + b.h - 1 + RING_MARGIN); }
  let x0 = Math.max(2, Math.min(hx0, at.cx - room)), y0 = Math.max(2, Math.min(hy0, at.cy - room));
  let x1 = Math.min(MAP - 3, Math.max(hx1, at.cx + room)), y1 = Math.min(MAP - 3, Math.max(hy1, at.cy + room));
  const crosses = (b) => !(b.cx + b.w - 1 < x0 - 1 || b.cy + b.h - 1 < y0 - 1 || b.cx > x1 + 1 || b.cy > y1 + 1) &&
    !(b.cx > x0 + 1 && b.cy > y0 + 1 && b.cx + b.w - 1 < x1 - 1 && b.cy + b.h - 1 < y1 - 1);
  for (let k = 0, moved = true; moved && k < 20; k++) {
    moved = false;
    for (const b of mine) {
      if (!crosses(b)) continue;
      moved = true;
      const pulls = [[x1 - (b.cx - 2), () => { x1 = b.cx - 2; }, b.cx - 2 >= hx1], [(b.cx + b.w + 1) - x0, () => { x0 = b.cx + b.w + 1; }, b.cx + b.w + 1 <= hx0],
        [y1 - (b.cy - 2), () => { y1 = b.cy - 2; }, b.cy - 2 >= hy1], [(b.cy + b.h + 1) - y0, () => { y0 = b.cy + b.h + 1; }, b.cy + b.h + 1 <= hy0]].filter((p) => p[2]).sort((p, q) => p[0] - q[0]);
      if (pulls.length) { pulls[0][1](); continue; }
      x0 = Math.max(2, Math.min(x0, b.cx - 2)); y0 = Math.max(2, Math.min(y0, b.cy - 2));
      x1 = Math.min(MAP - 3, Math.max(x1, b.cx + b.w + 1)); y1 = Math.min(MAP - 3, Math.max(y1, b.cy + b.h + 1));
    }
  }
  const touched = (ax, ay, bx, by) => mine.some((b) => b.cx <= bx + 1 && b.cx + b.w - 1 >= ax - 1 && b.cy <= by + 1 && b.cy + b.h - 1 >= ay - 1);
  const open = { n: y0 <= 2 && touched(x0, y0, x1, y0), s: y1 >= MAP - 3 && touched(x0, y1, x1, y1), w: x0 <= 2 && touched(x0, y0, x0, y1), e: x1 >= MAP - 3 && touched(x1, y0, x1, y1) };
  if (2 * (x1 - x0 + y1 - y0) > RING_MAX) return { skip: true };
  const foe = enemyOf(team).start, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const line = (ax, ay, bx, by) => { const l = []; for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) l.push(idx(x, y)); return l; };
  const side = (cells, ns, nx, ny) => {
    // Gate middles: along the side, nearest its middle first, with open ground in front and behind.
    const mid = cells[cells.length >> 1], mids = cells.slice(2, -2).filter((c) => {
      const x = cellX(c), y = cellY(c);
      const [ox, oy] = ns ? [1, 0] : [0, 1];
      return inMap(x + ox, y + oy) && inMap(x - ox, y - oy) && !G.block[idx(x + ox, y + oy)] && !G.block[idx(x - ox, y - oy)];
    }).sort((a, b) => Math.hypot(cellX(a) - cellX(mid), cellY(a) - cellY(mid)) - Math.hypot(cellX(b) - cellX(mid), cellY(b) - cellY(mid)));
    return { cells, ns, gate: -1, mids, face: (foe.cx - mx) * nx + (foe.cy - my) * ny };
  };
  const sides = [
    !open.n && side(line(x0, y0, x1, y0), false, 0, -1), !open.s && side(line(x0, y1, x1, y1), false, 0, 1),
    !open.w && side(line(x0, y0 + 1, x0, y1 - 1), true, -1, 0), !open.e && side(line(x1, y0 + 1, x1, y1 - 1), true, 1, 0),
  ].filter(Boolean).sort((a, b) => b.face - a.face);
  for (const s of sides) delete s.face;
  return { sides, box: [x0, y0, x1, y1] };
}
// Comeback (Normal and Hard): a side that has lost its Ore Refinery (no ore coming in) or its War Factory, still has a Construction Yard
// and cannot afford the replacement sells off whatever it can to pay for it, and builds it before anything else: power if the refinery
// needs it, then the refinery (it brings a free Ore Truck), then the War Factory. Sells defences first, then the dearest of the rest,
// and only when nothing else is left its Barracks, Helipads and Airfields. Never the yard, power, refineries, Outposts or War Factories.
const REBUILD_KEEP = ['cy', 'power', 'apower', 'refinery', 'outpost', 'factory'];
const REBUILD_LAST = ['barracks', 'helipad', 'airfield'];
function aiRebuildChain(team, c) {
  const chain = [];
  if (!c.refinery && team.hadRef) {
    if (!c.power && !c.apower) chain.push(available(team, 'power') ? 'power' : 'apower');
    chain.push('refinery');
  }
  if (!c.factory && team.hadFactory) chain.push('factory');
  return chain;
}
function aiRebuild(team, c) {
  if (!aiOf(team).planner) return false;
  if (c.refinery) team.hadRef = true;
  if (c.factory) team.hadFactory = true;
  const chain = c.cy ? aiRebuildChain(team, c) : [];
  if (!chain.length) { team.rebuild = false; return false; }
  const need = chain.reduce((a, t) => a + BUILD_DEFS[t].cost, 0);
  const pending = pendingStructure(team);
  const paid = pending && chain.includes(pending.type) ? BUILD_DEFS[pending.type].cost : 0;
  team.rebuild = true;
  if (team.credits + paid >= need) return true;
  if (team.rebuildT !== undefined && G.t - team.rebuildT < 3) return true;
  team.rebuildT = G.t;
  let incoming = 0;
  for (const b of buildingsOf(team.id)) if (b.sellT > 0) incoming += Math.floor(b.def.cost * 0.5 * b.hp / b.maxHp);
  if (team.credits + paid + incoming >= need + 100) return true;
  const mine = buildingsOf(team.id).filter((b) => b.alive && b.buildT >= 1 && b.sellT <= 0 && !REBUILD_KEEP.includes(b.type));
  const list = mine.filter((b) => !REBUILD_LAST.includes(b.type));
  const pool = list.length ? list : mine;
  pool.sort((a, b) => (!!b.def.weapon - !!a.def.weapon) || b.def.cost - a.def.cost);
  if (pool.length) sellStructure(pool[0]);
  return true;
}
// --- Ships (every difficulty, both modes) -------------------------------------------------------------------------------
// Once a battle (team.naval, plain data): the nearest stretch of open water of at least NAVAL_BODY cells within NAVAL_REACH cells
// of its start that an enemy base lies near (within NAVAL_FOE cells of that water). With one, after its first War Factory and
// second refinery it builds a Naval Yard or Submarine Pen there (aiNavalNext); when no spot is in reach of its buildings yet, up
// to NAVAL_CREEP Power Plants go up on the side nearest the water first (aiCreepSpot). Then it keeps a small fleet (aiFleet):
// Gunboats and Destroyers with carrier support (Allies) or Submarines and Missile Battleships (Soviets), waiting by the yard until NAVAL_SAIL are ready, then hunting whatever
// they can reach from the water. No Transports.
const NAVAL_BODY = 300, NAVAL_REACH = 32, NAVAL_FOE = 14, NAVAL_ISLE = 40, NAVAL_CREEP = 4, NAVAL_SAIL = 3;
// Which piece of land each cell is on (0: water): kept per battle off G (not saved), for telling islands apart.
const landmassOf = new WeakMap();   // (per battle, weakly: holding G kept the old battle after a continue, 2026-12-17)
function aiLandmass() {
  { const had = landmassOf.get(G); if (had && had.n === NCELLS) return had.a; }
  const a = new Int16Array(NCELLS);
  let id = 0;
  for (let c0 = 0; c0 < NCELLS; c0++) {
    if (a[c0] || G.terr[c0] === 4) continue;
    a[c0] = ++id;
    const q = [c0];
    for (let i = 0; i < q.length; i++) for (let k = 0; k < 4; k++) {
      const x = cellX(q[i]) + DIRS8[k][0], y = cellY(q[i]) + DIRS8[k][1];
      if (!inMap(x, y)) continue;
      const n = idx(x, y);
      if (!a[n] && G.terr[n] !== 4) { a[n] = id; q.push(n); }
    }
  }
  landmassOf.set(G, { n: NCELLS, a });
  return a;
}
const shipYardOf = (team) => (team.faction === 'allies' ? 'navyard' : 'subpen');
function aiNaval(team) {
  if (team.naval) return team.naval;
  const N = navCells(), s = team.start || { cx: MAP / 2, cy: MAP / 2 };
  const fits = (x, y) => { for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if (!N.cells[idx(x + i, y + j)]) return false; return true; };
  const foes = G.teams.filter((t) => hostile(team.id, t.id) && t.start);
  // Cut off by sea (Twin Isles): no foe's start can be walked to from its own. Then the sea is the way to the enemy, and any of
  // its water that reaches the foe's island (NAVAL_ISLE cells off it) will do for the yard.
  const land = aiLandmass(), isle = !foes.some((t) => land[idx(t.start.cx, t.start.cy)] === land[idx(Math.round(s.cx), Math.round(s.cy))]);
  let best = -1, bd = Infinity, body = 0;
  for (let y = 1; y < MAP - 4; y++) for (let x = 1; x < MAP - 4; x++) {
    const c = idx(x, y), b = N.body[c];
    if (!b || N.sizes[b] < NAVAL_BODY) continue;
    const d = Math.hypot(x + 1.5 - s.cx, y + 1.5 - s.cy);
    if (d >= bd || d > NAVAL_REACH || !fits(x, y)) continue;
    if (!foes.some((t) => { const k = idx(t.start.cx, t.start.cy); return N.nearBody[k] === b && N.near[k] <= (isle ? NAVAL_ISLE : NAVAL_FOE); })) continue;
    bd = d; best = c; body = b;
  }
  team.naval = { ok: best >= 0, water: best, body, creep: 0, creeping: false, spotT: -99, spot: null, isle };
  return team.naval;
}
// Hard on Twin Isles (contributor's change, branch `friend/isles-hard-navy`, single player): a big, strong navy. A second yard
// at home (doubled yards build faster), a fleet of BIG_NAVY_WANT warships, mostly Destroyers for the Allies, sailing out
// BIG_NAVY_SAIL at a time; bigger convoys (BIG_FERRY Transports, a longer wait to fill them). Each Outpost it sets up gets
// BIG_OUTPOST_GUNS guns and a yard of its own in the water beside it (aiOutpostYard), so its fleet keeps growing from there.
const BIG_NAVY_YARDS = 2, BIG_NAVY_WANT = 14, BIG_NAVY_SAIL = 6, BIG_FERRY = 5, BIG_FERRY_MIN = 6, BIG_FERRY_WAIT = 150;
const BIG_OUTPOST_GUNS = 4, BIG_OUTPOST_YARD_R = 16;
// Single player only: a battle with at most one human side (an online team battle, where a computer fills a seat or takes
// over from someone who left, keeps the usual navy).
const bigNavy = (team) => G.mapId === 'isles' && diffKeyOf(team) === 'hard' && !!(team.naval && team.naval.isle) && G.teams.filter((t) => !t.isAI).length <= 1;
// An Outpost (set up) with no yard of its own within BIG_OUTPOST_YARD_R cells, and a spot for one in reach of the buildings
// there: { o, spot }, or null. (Looked for at most every 4 s: kept in team.naval.oYard.)
function aiOutpostYard(team) {
  const P = team.naval, yard = shipYardOf(team);
  if (G.t - (P.oYardT || -99) < 4) return P.oYard && P.oYard.o.alive && canPlace(team, yard, P.oYard.spot.cx, P.oYard.spot.cy, 1) ? P.oYard : null;
  P.oYardT = G.t; P.oYard = null;
  const mine = buildingsOf(team.id), N = navCells();
  for (const o of mine) {
    if (o.type !== 'outpost' || o.buildT < 1 || mine.some((b) => b.type === yard && dist(b, o) < CELL * BIG_OUTPOST_YARD_R)) continue;
    let best = null, bd = Infinity;
    for (const b of mine) {
      if (dist(b, o) > CELL * 12) continue;
      for (let y = b.cy - BUILD_RANGE - 3; y <= b.cy + b.h + BUILD_RANGE; y++) for (let x = b.cx - BUILD_RANGE - 3; x <= b.cx + b.w + BUILD_RANGE; x++) {
        if (!inMap(x, y) || !N.body[idx(x, y)] || N.sizes[N.body[idx(x, y)]] < NAVAL_BODY) continue;
        const d = Math.hypot(x + 1.5 - o.cx, y + 1.5 - o.cy);
        if (d < bd && canPlace(team, yard, x, y, 1)) { bd = d; best = { cx: x, cy: y }; }
      }
    }
    if (best) { P.oYard = { o, spot: best }; break; }
  }
  return P.oYard;
}
function aiNavalNext(team, n, take, slot) {
  const yard = shipYardOf(team), P = aiNaval(team), big = bigNavy(team);
  if (!P.ok || slot !== 'structure' || n('factory') < 1 || n('refinery') < 2 || !available(team, yard)) return null;
  // The big navy: a yard by each Outpost first, once the home yard stands (P.yardAt tells aiFindSpot where it goes).
  if (big && n(yard) >= 1 && team.credits > 1500) { const oy = aiOutpostYard(team); if (oy) { P.yardAt = oy.o.id; return take(yard); } }
  const home = buildingsOf(team.id).filter((b) => b.type === yard && !buildingsOf(team.id).some((o) => o.type === 'outpost' && dist(o, b) < CELL * BIG_OUTPOST_YARD_R)).length;
  const queued = n(yard) - buildingsOf(team.id).filter((b) => b.type === yard).length;
  if (home + queued >= (big && n(yard) >= 1 ? BIG_NAVY_YARDS : 1)) return null;
  P.yardAt = null;
  if (aiWaterSpot(team, yard)) return take(yard);
  if (P.creep < NAVAL_CREEP && available(team, 'power') && team.credits > 800) { P.creeping = true; return take('power'); }
  return null;
}
// Where a Naval Yard or Submarine Pen goes: the spot in reach of its buildings nearest its home, in the water it planned for.
// (Looked for at most every 4 s: the answer is kept in team.naval.spot.)
function aiWaterSpot(team, type) {
  const P = aiNaval(team);
  if (!P.ok) return null;
  if (G.t - P.spotT < 4) return P.spot && canPlace(team, type, P.spot.cx, P.spot.cy, 1) ? P.spot : null;
  P.spotT = G.t; P.spot = null;
  const N = navCells(), mine = buildingsOf(team.id), s = team.start;
  let bd = Infinity;
  for (const b of mine) for (let y = b.cy - BUILD_RANGE - 3; y <= b.cy + b.h + BUILD_RANGE; y++) for (let x = b.cx - BUILD_RANGE - 3; x <= b.cx + b.w + BUILD_RANGE; x++) {
    if (!inMap(x, y) || N.body[idx(x, y)] !== P.body) continue;
    const d = Math.hypot(x - s.cx, y - s.cy);
    if (d < bd && canPlace(team, type, x, y, 1)) { bd = d; P.spot = { cx: x, cy: y }; }
  }
  return P.spot;
}
// A Power Plant (or any structure) placed to bring the base nearer its planned water: the spot in reach nearest that water.
function aiCreepSpot(team, type) {
  const P = team.naval, tx = cellX(P.water), ty = cellY(P.water), mine = buildingsOf(team.id), d = BUILD_DEFS[type];
  let best = null, bd = Infinity;
  for (let i = 0; i < 240 && mine.length; i++) {
    const b = mine[i % mine.length], a = Math.random() * Math.PI * 2, r = 2 + Math.random() * (BUILD_RANGE + 1);
    const cx = Math.round(b.cx + b.w / 2 + Math.cos(a) * (r + b.w / 2) - d.w / 2), cy = Math.round(b.cy + b.h / 2 + Math.sin(a) * (r + b.h / 2) - d.h / 2);
    const dd = Math.hypot(cx - tx, cy - ty);
    if (dd < bd && canPlace(team, type, cx, cy, 1)) { bd = dd; best = { cx, cy }; }
  }
  return best;
}
function aiFleet(team, c, money, capped) {
  const yard = shipYardOf(team);
  if (!c[yard]) return;
  const fleet = unitsOf(team.id).filter((u) => u.def.naval && (u.def.weapon || u.def.wing));
  const escorts = fleet.filter((u) => !u.def.wing), carriers = fleet.filter((u) => u.def.wing);
  const dk = diffKeyOf(team), big = bigNavy(team), want = big ? BIG_NAVY_WANT : dk === 'easy' ? 2 : dk === 'hard' ? 6 : 4;
  // Cut off by sea: Transports to carry the army across come first (aiFerry), as many as FERRY_WANT.
  if (team.naval && team.naval.isle) {
    const lift = team.faction === 'allies' ? 'lst' : 'lcu', have = unitsOf(team.id).filter((u) => u.type === lift).length + (team.queues.naval || []).filter((i) => i.type === lift).length;
    if (have < (big ? BIG_FERRY : FERRY_WANT[diffKeyOf(team)]) && money > 600 && !(team.queues.naval || []).length && available(team, lift)) startProduction(team, lift);
    aiIsleRun(team, c);
    aiFerry(team);
  }
  const foeShips = aiSeenCount(team, 'ships', enemyUnitsOf(team.id).filter((u) => u.def.naval && !camoHidden(u, team.id) && sideSees(team.id, u)).length);   // (R2: as many as it has seen lately)
  // (The big navy is not held back by the land army's cap: on Twin Isles the sea is the battlefield.)
  if ((!capped || big) && money > 700 && !(team.queues.naval || []).length && fleet.length < want + Math.min(3, foeShips)) {
    // One heavy ship on Normal and two on Hard, once two ordinary warships are afloat to screen it.
    const cap = dk === 'hard' ? 2 : dk === 'easy' ? 0 : 1;
    const heavy = team.faction === 'soviets' ? 'mbship' : 'cvship';
    const screen = fleet.filter((u) => u.type !== heavy).length;
    let pick;
    if (screen >= 2 && fleet.length - screen < cap && money >= UNIT_DEFS[heavy].cost && available(team, heavy)) pick = heavy;
    else if (team.faction === 'soviets') pick = 'sub';
    else pick = Math.random() < (big ? 0.75 : foeShips ? 0.6 : 0.4) ? 'destroyer' : 'gunboat';
    if (available(team, pick)) startProduction(team, pick);
  }
  const home = buildingsOf(team.id).find((b) => b.type === yard);
  const waiting = fleet.filter((u) => u.order.type === 'guard' && !u.manual);
  if (waiting.length >= (big ? BIG_NAVY_SAIL : NAVAL_SAIL) || (foeShips && waiting.length >= (big ? 3 : 1))) for (const u of waiting) if (!u.def.wing) setHunt(u);
  // Leave the carrier on guard so it strikes spotted targets without sailing ahead to scout.
  // Follow the nearest hunting escort in the same water, leaving a five-cell screen.
  // Down to its last two jets it goes back to the yard, and stays there until it has them all again.
  for (const u of carriers) {
    if (u.manual || !home) continue;
    if (wingLeft(u) >= u.def.wing.stock) u.restocking = false;
    else if (wingLeft(u) <= 2 && !u.restocking) u.restocking = true;
    if (!u.restocking || u.needPath || u.dest || restockYard(u)) continue;
    if (dockShip(u, home)) continue;   // alongside the yard, or near it when every side is taken
    const s = waterSpot(home.x, home.y, 5, shipBody(u));
    if (s) { commandMove([u], s.x, s.y); u.manual = false; u.manualFrom = undefined; }
  }
  for (const u of carriers) {
    if (u.restocking) continue;
    if (u.manual || u.order.type !== 'guard' || u.target || u.hp < u.maxHp * 0.3) continue;
    const body = shipBody(u);
    const lead = escorts.filter((e) => e.order.type === 'hunt' && shipBody(e) === body)
      .sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y))[0];
    if (!lead) continue;
    const dx = lead.x - u.x, dy = lead.y - u.y, d = Math.hypot(dx, dy);
    if (d <= CELL * 6) continue;
    const x = lead.x - dx * CELL * 5 / d, y = lead.y - dy * CELL * 5 / d;
    setGuard(u, x, y);
    goTo(u, x, y);
  }
  for (const u of fleet) if (u.order.type === 'hunt' && u.hp < u.maxHp * 0.3 && home) {   // badly hurt: back to the yard
    const s = waterSpot(home.x, home.y, 5, shipBody(u)); if (s) { setGuard(u, s.x, s.y); goTo(u, s.x, s.y); }
  }
}
// --- Carrying the army across the sea (Twin Isles; every difficulty) -------------------------------------------------
// Where the crossing is shortest (aiStrait, once a battle, team.naval.strait): `up`, open water by its own shore, and
// `down`, open water by the foe's island's shore, found by two floods over the water from each shore. Each Transport
// (u.ferry, plain data) waits at `up` while launched units (a wave hunting or attacking, still on its own island) are
// sent aboard, and once its first attack is due (0.75 of its first-wave time) the army waiting at home too (its attack
// planner finds no way to walk to the enemy, so this is how its waves go). The Transports cross together, as a convoy: when every
// one loading is full (owner's contributor's pick: "wait for a full load and cross together"), or, when the army is too small to fill
// them, once all are waiting at `up` FERRY_WAIT s after the first was full with at least FERRY_MIN aboard each. Each puts its load
// ashore at its own spot along the beach by `down` (they hunt on, unloadOne) and comes back. Units of a wave launched otherwise walk to
// the beach nearest the enemy and wait there to be picked up (world.js stuckWatch leaves them be).
const FERRY_WANT = { easy: 1, normal: 2, hard: 3 }, FERRY_MIN = 3, FERRY_WAIT = 90, SCOUT_PARTY = 3;
function aiStrait(team) {
  const P = team.naval;
  if (P.strait !== undefined) return P.strait;
  P.strait = null;
  const N = navCells(), land = aiLandmass(), home = land[idx(team.start.cx, team.start.cy)];
  const foe = G.teams.filter((t) => hostile(team.id, t.id) && t.start).sort((a, b) => Math.hypot(a.start.cx - team.start.cx, a.start.cy - team.start.cy) - Math.hypot(b.start.cx - team.start.cx, b.start.cy - team.start.cy))[0];
  if (!foe) return null;
  const there = land[idx(foe.start.cx, foe.start.cy)];
  const flood = (isle) => {
    const d = new Int32Array(NCELLS).fill(-1), q = [];
    for (let c = 0; c < NCELLS; c++) {
      if (!N.cells[c] || G.terr[c] !== 4) continue;
      for (let k = 0; k < 4; k++) { const x = cellX(c) + DIRS8[k][0], y = cellY(c) + DIRS8[k][1]; if (inMap(x, y) && land[idx(x, y)] === isle) { d[c] = 0; q.push(c); break; } }
    }
    for (let i = 0; i < q.length; i++) for (let k = 0; k < 4; k++) {
      const x = cellX(q[i]) + DIRS8[k][0], y = cellY(q[i]) + DIRS8[k][1];
      if (!inMap(x, y)) continue;
      const n = idx(x, y);
      if (d[n] < 0 && N.cells[n]) { d[n] = d[q[i]] + 1; q.push(n); }
    }
    return d;
  };
  const dh = flood(home), df = flood(there);
  let up = -1, down = -1, bu = Infinity, bdn = Infinity;
  const toFoe = (c) => Math.hypot(cellX(c) - foe.start.cx, cellY(c) - foe.start.cy) * 0.05, toHome = (c) => Math.hypot(cellX(c) - team.start.cx, cellY(c) - team.start.cy) * 0.05;
  for (let c = 0; c < NCELLS; c++) {
    if (dh[c] === 0 && df[c] >= 0 && df[c] + toHome(c) < bu) { bu = df[c] + toHome(c); up = c; }       // (water against the beach: it comes right in)
    if (df[c] === 0 && dh[c] >= 0 && dh[c] + toFoe(c) < bdn) { bdn = dh[c] + toFoe(c); down = c; }
  }
  if (up >= 0 && down >= 0) P.strait = { up, down };
  return P.strait;
}
// The nearest open water against the beach (a cell beside land units can stand on) within r cells of (x, y), in `body`.
function beachSpot(x, y, r, body) {
  const N = navCells(), cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
  let best = null, bd = Infinity;
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const X = cx + i, Y = cy + j;
    if (!inMap(X, Y)) continue;
    const c = idx(X, Y);
    if (!navFree(c) || G.terr[c] !== 4 || (body && N.body[c] !== body) || G.resv[c]) continue;
    let shore = false;
    for (let k = 0; k < 4 && !shore; k++) { const a = X + DIRS8[k][0], b = Y + DIRS8[k][1]; if (inMap(a, b) && passableAt((a + 0.5) * CELL, (b + 0.5) * CELL)) shore = true; }
    const d = Math.hypot(i, j);
    if (shore && d < bd) { bd = d; best = cellCenter(c); }
  }
  return best;
}
function aiFerry(team) {
  const S = aiStrait(team);
  if (!S) return;
  const up = cellCenter(S.up), down = cellCenter(S.down), land = aiLandmass(), home = land[idx(team.start.cx, team.start.cy)];
  const taken = new Set();
  for (const u of unitsOf(team.id)) if (u.order.type === 'board' && u.order.target) taken.add(u.id);
  const lifts = unitsOf(team.id).filter((u) => u.def.ferry);
  for (const t of lifts) {
    const f = t.ferry || (t.ferry = { st: 'load', since: G.t });
    const n = (t.cargo || []).length, near = (p, r) => Math.hypot(t.x - p.x, t.y - p.y) < CELL * r;
    if (f.st === 'home') f.st = 'load';   // (older saves)
    if (f.run) continue;   // (carrying an Outpost: aiIsleRun)
    if (f.scout) { if (t.order.type === 'move') continue; f.scout = false; f.spot = null; }   // (sent along the enemy coast to look: aiScout)
    if (f.st === 'load') {
      // Its own spot against the beach by `up` (chosen once a trip), where it stands still while they come aboard.
      if (!f.spot) { const k = lifts.indexOf(t) - (lifts.length - 1) / 2, ax = -(cellY(S.down) - cellY(S.up)), ay = cellX(S.down) - cellX(S.up), al = Math.hypot(ax, ay) || 1;
        f.spot = beachSpot(up.x + ax / al * CELL * k * 2.5, up.y + ay / al * CELL * k * 2.5, 3, shipBody(t)) || up; }
      const at = near(f.spot, 1.5) || (!t.dest && !t.needPath && near(f.spot, 4));
      if (!at) { if (!t.dest && !t.needPath) { setGuard(t, f.spot.x, f.spot.y); goTo(t, f.spot.x, f.spot.y); } continue; }
      const room = t.def.carry - n - unitsOf(team.id).filter((u) => u.order.type === 'board' && u.order.target === t).length;
      if (room > 0) {
        // Who goes: a launched wave still on its own island, and (once its first attack is due) the army waiting at home: its
        // attack planner finds no way to walk to the enemy, so the ferries carry the waves instead.
        // While it has found no enemy base (aiScout asked for a party: team.scoutParty), a few of the waiting army go as scouts.
        const party = !enemyBaseKnown(team.id) && team.scoutParty && G.t - team.scoutParty < 30;
        const due = G.t >= aiOf(team).firstWave * 0.75 && (enemyBaseKnown(team.id) || party);
        const fare = unitsOf(team.id).filter((u) => (u.cls === 'inf' || u.cls === 'veh') && !u.def.naval && u.def.weapon && !u.def.harvester && !u.def.deploys && !u.def.engineer &&
          !u.defending && !u.homeGuard && !u.chute && !u.inHouse && !u.manual && !taken.has(u.id) && land[cellOfPos(u.x, u.y)] === home &&
          (u.order.type === 'hunt' || u.order.type === 'attack' || (due && u.order.type === 'guard' && u.staged && !u.order.hold)))
          .sort((a, b) => (party ? b.def.speed - a.def.speed : 0) || dist(a, t) - dist(b, t)).slice(0, party ? Math.max(0, SCOUT_PARTY - n - (t.def.carry - n - room)) : room);
        if (fare.length) { commandBoard(fare, t); for (const u of fare) taken.add(u.id); }
      }
      continue;
    }
    if (f.st === 'go') {
      const at = f.to || down;
      if (near(at, 2.5) || (!t.dest && !t.needPath && near(at, 6))) { commandUnload([t]); f.st = 'drop'; }
      else if (!t.dest && !t.needPath) goTo(t, at.x, at.y);
      continue;
    }
    if (f.st === 'drop') {
      if (!(t.cargo || []).length) { f.st = 'load'; f.to = null; f.spot = null; }
      else if (shoreCell(t) < 0) { if (!t.dest && !t.needPath) { setGuard(t, down.x, down.y); goTo(t, down.x, down.y); } }   // (its spot too far from the beach: in to the landing point)
      else if (!t.unload) commandUnload([t]);
    }
  }
  // The convoy: every Transport loading is full (or the wait is over), then they all sail together.
  const loading = lifts.filter((t) => t.ferry && t.ferry.st === 'load' && !t.ferry.scout && !t.ferry.run);
  if (!loading.length) return;
  const P = team.naval, cargo = (t) => (t.cargo || []).length;
  const allFull = loading.every((t) => cargo(t) >= t.def.carry);
  if (!P.fullT && loading.some((t) => cargo(t) >= t.def.carry)) P.fullT = G.t;
  const allThere = loading.every((t) => t.ferry.spot && Math.hypot(t.x - t.ferry.spot.x, t.y - t.ferry.spot.y) < CELL * 4);
  const big = bigNavy(team), waited = P.fullT && G.t - P.fullT > (big ? BIG_FERRY_WAIT : FERRY_WAIT) && allThere && loading.every((t) => cargo(t) >= (big ? BIG_FERRY_MIN : FERRY_MIN));
  // A scouting party (no enemy base found yet) does not wait for full loads: the first Transport with it aboard goes alone.
  if (!enemyBaseKnown(team.id) && !allFull && !waited) {
    const go = loading.find((t) => cargo(t) >= SCOUT_PARTY && !G.entities.some((e) => e.alive && e.order && e.order.type === 'board' && e.order.target === t));
    if (go) { const w = beachSpot(down.x, down.y, 3, shipBody(go)) || down; go.ferry.st = 'go'; go.ferry.to = { x: w.x, y: w.y }; go.ferry.spot = null; setGuard(go, w.x, w.y); goTo(go, w.x, w.y); }
    return;
  }
  if (!allFull && !waited) return;
  P.fullT = 0;
  const ax = -(cellY(S.down) - cellY(S.up)), ay = cellX(S.down) - cellX(S.up), al = Math.hypot(ax, ay) || 1;   // along the far beach
  loading.forEach((t, i) => {
    const k = (i - (loading.length - 1) / 2) * 3, sx = down.x + ax / al * CELL * k, sy = down.y + ay / al * CELL * k;
    const w = beachSpot(sx, sy, 3, shipBody(t)) || down;
    t.ferry.st = 'go'; t.ferry.to = { x: w.x, y: w.y }; t.ferry.spot = null;
    setGuard(t, w.x, w.y); goTo(t, w.x, w.y);
  });
}
// --- Outposts across the sea (Raider, Twin Isles; Normal and Hard, both modes) ------------------------------------------
// Owner's pick (2026-11-30: "the raider personality would be a good fit"): a raider cut off by sea (team.naval.isle) ferries a
// Mobile Outpost and escorts to fill the Transport (isleEscort: its carry less the Outpost's place; rocket soldiers and grenadiers first) to an ore field on the enemy's island, sets
// the Outpost up there and mines it (its refineries and gun follow as at any Outpost: aiOutpostForRefinery, aiGuardSite).
// One run at a time, team.naval.run (plain data): 'buy' (the Outpost is ordered), 'ship' (it waits for an empty Transport),
// 'board' (at the convoy's loading beach; the escorts get ISLE_BOARD_WAIT s), 'sail', 'drop' (all ashore: they guard where they
// land, unloadAi) and 'land' (the Outpost drives to its field: aiDriveFob with u.isle). From ISLE_FROM s, with money to spare and
// fewer than ISLE_MAX Outposts over there; a failed run (Outpost or Transport lost) waits ISLE_RETRY s before the next.
// Escorts per run: as many as the Transport holds beside the Outpost (7 with carry 8; 3 until the Transports went to 8).
const isleEscort = (ship) => Math.max(0, ship.def.carry - 1);
// Gathering at the loading beach: escorts within ISLE_GATHER_R cells of the spot by the ship count as there; an enemy that can fight,
// seen within ISLE_THREAT cells of the ship or the spot, stops the boarding; ISLE_LOAD_MAX s for those climbing in.
const ISLE_GATHER_R = 3.5, ISLE_THREAT = 9, ISLE_LOAD_MAX = 15;
function isleThreat(team, ship, spot) {
  const sees = spottedBy(team.id), r = CELL * ISLE_THREAT;
  for (const p of [ship, spot]) for (const bk of nearBuckets(p.x, p.y, r)) for (const e of bk) {
    if (!e.alive || e.kind !== 'unit' || e.team === undefined || !hostile(e.team, team.id) || !e.def.weapon || e.def.scripted || camoHidden(e, team.id) || !sees(e)) continue;
    if (Math.hypot(e.x - p.x, e.y - p.y) < r) return true;
  }
  return false;
}
const ISLE_FROM = 420, ISLE_RETRY = 300, ISLE_MAX = 1, ISLE_BOARD_WAIT = 45, ISLE_SAIL_MAX = 300, ISLE_CLEAR = 14;
// The field for it: on another island, with ore left, clear of the enemy buildings and guns it knows of and of its own
// refineries and Outposts, with a beach the Transports' water reaches on the same island; rich, near that beach and far from
// the enemy's start is better.
function aiIsleField(team) {
  const P = team.naval, land = aiLandmass(), home = land[idx(team.start.cx, team.start.cy)];
  const theirs = knownStructures(team.id), guns = theirs.filter((b) => b.def.weapon && !b.def.antiAir);
  const mine = buildingsOf(team.id).filter((b) => b.type === 'refinery' || b.type === 'outpost');
  const foes = G.teams.filter((t) => hostile(team.id, t.id) && t.start);
  let best = null, bs = -Infinity;
  for (const f of G.oreFields) {
    const fx = Math.round(f.cx), fy = Math.round(f.cy);
    if (!inMap(fx, fy)) continue;
    const isle = land[idx(fx, fy)];
    if (!isle || isle === home) continue;
    let ore = 0;
    for (let y = Math.floor(f.cy - f.r); y <= f.cy + f.r; y++) for (let x = Math.floor(f.cx - f.r); x <= f.cx + f.r; x++) if (inMap(x, y)) ore += G.ore[idx(x, y)];
    if (ore < 800) continue;
    if (theirs.some((b) => Math.hypot(b.cx - f.cx, b.cy - f.cy) < ISLE_CLEAR + f.r)) continue;
    if (guns.some((b) => Math.hypot(b.cx - f.cx, b.cy - f.cy) < b.def.weapon.range / CELL + f.r + 6)) continue;
    if (mine.some((b) => Math.hypot(b.cx - f.cx, b.cy - f.cy) < f.r + 8)) continue;
    const L = beachSpot((f.cx + 0.5) * CELL, (f.cy + 0.5) * CELL, Math.ceil(f.r) + 10, P.body || 0);
    if (!L) continue;
    const lx = Math.floor(L.x / CELL), ly = Math.floor(L.y / CELL);
    let same = false;
    for (let k = 0; k < 4 && !same; k++) { const x = lx + DIRS8[k][0], y = ly + DIRS8[k][1]; if (inMap(x, y) && land[idx(x, y)] === isle) same = true; }
    if (!same) continue;
    const foe = Math.min(60, ...foes.filter((t) => land[idx(t.start.cx, t.start.cy)] === isle).map((t) => Math.hypot(t.start.cx - f.cx, t.start.cy - f.cy)));
    const sc = ore / 1000 - Math.hypot(lx - f.cx, ly - f.cy) * 0.15 + foe * 0.05 + Math.random() * 0.3;
    if (sc > bs) { bs = sc; best = { cx: f.cx, cy: f.cy, r: f.r, land: { x: L.x, y: L.y } }; }
  }
  return best;
}
function aiIsleRun(team, c) {
  const A = aiOf(team), P = team.naval;
  if (!A.isle || !A.planner || !P || !P.isle) return;
  const land = aiLandmass(), home = land[idx(team.start.cx, team.start.cy)];
  const lifts = unitsOf(team.id).filter((u) => u.def.ferry);
  const R = P.run;
  const free = (t) => { if (t && t.alive && t.ferry) { t.ferry.run = false; t.ferry.st = 'load'; t.ferry.spot = null; t.ferry.to = null; } if (t) t.unloadAi = null; };
  const fail = (why) => {
    free(R.ship);
    if (R.fob && R.fob.alive) R.fob.isleWait = false;   // (still at home: it goes the usual way, aiDriveFob)
    P.run = null; P.isleT = G.t + ISLE_RETRY;
    aiLog(team, 'mcv lost', { why: 'outpost across the sea: ' + why });
  };
  if (!R) {
    if (G.t < ISLE_FROM || G.t < (P.isleT || 0) || !lifts.length || !c.factory || !available(team, 'fob') || team.defending) return;
    if (team.credits < UNIT_DEFS.fob.cost + 1000 || unitsOf(team.id).some((u) => u.type === 'fob') || team.queues.vehicle.some((i) => i.type === 'fob')) return;
    const outs = buildingsOf(team.id).filter((b) => b.type === 'outpost');
    if (outs.filter((b) => land[idx(b.cx, b.cy)] !== home).length >= ISLE_MAX) return;
    P.isleT = G.t + 30;   // (looked for at most every 30 s)
    const f = aiIsleField(team);
    if (!f) return;
    startProduction(team, 'fob');
    P.run = { st: 'buy', t: G.t, cx: f.cx, cy: f.cy, r: f.r, land: f.land, fob: null, ship: null, boardT: 0, sailT: 0, dropT: 0, crew: 0, done: false };
    aiLog(team, 'mcv ordered', { why: 'outpost across the sea', at: [Math.round(f.cx), Math.round(f.cy)] });
    return;
  }
  const ship = R.ship && R.ship.alive ? R.ship : null, near = (p, r) => Math.hypot(ship.x - p.x, ship.y - p.y) < CELL * r;
  if (R.st === 'buy') {
    const u = unitsOf(team.id).find((e) => e.type === 'fob' && !e.isle);
    if (u) { R.fob = u; u.isleWait = true; u.aiGoal = null; commandStop([u]); R.st = 'ship'; }
    else if (team.queues.vehicle.some((i) => i.type === 'fob')) R.qT = G.t;
    else if (G.t - (R.qT || R.t) > 20) fail('not built');   // (a finished one takes a moment to come out of the factory)
    return;
  }
  if (R.st === 'ship' || R.st === 'board') {
    const fob = R.fob && R.fob.alive ? R.fob : null, aboard = !!ship && (ship.cargo || []).some((r) => r.type === 'fob');
    if (!fob && !aboard) return fail(R.st === 'board' && !ship ? 'transport lost' : 'outpost lost');
    if (R.st === 'ship') {
      const t = lifts.find((u) => u.ferry && u.ferry.st === 'load' && !u.ferry.scout && !(u.cargo || []).length && !boardersOf(u).length);
      if (t) { t.ferry.run = true; t.ferry.spot = null; R.ship = t; R.st = 'board'; R.boardT = G.t; }
      return;
    }
    if (!ship) return fail('transport lost');
    const f = ship.ferry, S = aiStrait(team);
    if (!f.spot) { const up = S ? cellCenter(S.up) : { x: ship.x, y: ship.y }; f.spot = beachSpot(up.x, up.y, 3, shipBody(ship)) || up; }
    if (!(near(f.spot, 1.5) || (!ship.dest && !ship.needPath && near(f.spot, 4)))) {
      if (!ship.dest && !ship.needPath) { setGuard(ship, f.spot.x, f.spot.y); goTo(ship, f.spot.x, f.spot.y); }
      R.boardT = G.t;   // (the escorts' wait starts once it is at the beach)
      return;
    }
    // Gather, then board (contributor's ask: nobody waits helpless in the hold): the Outpost and its escorts come to the beach
    // beside the ship and stand guard there, able to shoot back, and climb in together once all are there (or the wait runs
    // out). An enemy at the beach (isleThreat) stops the boarding; anyone already aboard comes back out to fight.
    if (!R.beachT) R.beachT = G.t;
    if (!R.gx) { const sc = shoreCell(ship), gp = sc >= 0 ? cellCenter(sc) : { x: ship.x, y: ship.y }; R.gx = gp.x; R.gy = gp.y; }
    const gather = { x: R.gx, y: R.gy }, here = (u) => Math.hypot(u.x - gather.x, u.y - gather.y) < CELL * ISLE_GATHER_R;
    R.crewList = (R.crewList || []).filter((u) => u.alive && !u.defending && !u.assisting && !u.garrison && !u.inHouse);
    if (R.crewList.length < isleEscort(ship) && !R.loading) {
      const prefer = (A.lift && A.lift.prefer) || {};
      const pool = unitsOf(team.id).filter((u) => (u.cls === 'inf' || u.cls === 'veh') && !u.def.naval && u.def.weapon && !u.def.harvester && !u.def.deploys && !u.def.engineer && !u.def.scripted &&
        u.order.type === 'guard' && u.staged && !u.order.hold && !u.defending && !u.homeGuard && !u.assisting && !u.garrison && !u.inHouse && !u.chute && !u.manual &&
        land[cellOfPos(u.x, u.y)] === home && !R.crewList.includes(u))
        .sort((a, b) => ((prefer[b.type] || 0) - (prefer[a.type] || 0)) || dist(a, ship) - dist(b, ship)).slice(0, isleEscort(ship) - R.crewList.length);
      R.crewList.push(...pool);
    }
    R.crew = R.crewList.length;
    const threat = isleThreat(team, ship, gather);
    if (threat) {
      if ((ship.cargo || []).length && !ship.unload) { ship.unloadAi = 'guard'; commandUnload([ship]); }
      R.loading = false;
      for (const u of boardersOf(ship)) setGuard(u, u.x, u.y);
    }
    // Everyone not aboard or climbing in waits by the ship on guard (not staged: the waves leave them be).
    const party = fob ? [fob, ...R.crewList] : R.crewList;
    for (const u of party) {
      if (u.order.type === 'board' && !threat) continue;
      if (u.staged || u.order.type !== 'guard' || Math.hypot(u.order.x - gather.x, u.order.y - gather.y) > CELL * 2.5) {
        const a = Math.random() * Math.PI * 2, d = CELL * (0.5 + Math.random() * 1.5), x = gather.x + Math.cos(a) * d, y = gather.y + Math.sin(a) * d;
        setGuard(u, x, y); u.staged = false; if (!here(u)) goTo(u, x, y);
      }
    }
    if (!threat && !R.loading && fob && here(fob) && (R.crewList.every(here) || G.t - R.boardT > ISLE_BOARD_WAIT)) {
      const go = R.crewList.filter(here);
      for (const u of R.crewList) if (!here(u)) { setGuard(u, u.x, u.y); u.staged = true; }   // (still on the way: they stay behind)
      R.crewList = go; R.crew = go.length;
      commandBoard([fob, ...go], ship); R.loading = true; R.loadT = G.t;
    }
    const coming = boardersOf(ship);
    if (!threat && R.loading && aboard && (!coming.length || G.t - R.loadT > ISLE_LOAD_MAX)) {
      for (const u of coming) { setGuard(u, u.x, u.y); u.staged = true; }   // (any not in yet stay behind)
      ship.unloadAi = null;
      R.st = 'sail'; R.sailT = G.t; f.st = 'go';
      setGuard(ship, R.land.x, R.land.y); goTo(ship, R.land.x, R.land.y);
    } else if (!aboard && G.t - R.beachT > ISLE_BOARD_WAIT * 4) {
      for (const u of R.crewList) if (u.alive) { setGuard(u, u.x, u.y); u.staged = true; }
      fail('could not board');
    }
    return;
  }
  if (R.st === 'sail') {
    if (!ship) return fail('transport lost');
    if (near(R.land, 2.5) || (!ship.dest && !ship.needPath && near(R.land, 6))) { ship.unloadAi = 'guard'; commandUnload([ship]); R.st = 'drop'; R.dropT = G.t; }
    else if (G.t - R.sailT > ISLE_SAIL_MAX) fail('no way there');
    else if (!ship.dest && !ship.needPath) goTo(ship, R.land.x, R.land.y);
    return;
  }
  if (R.st === 'drop') {
    // Each one ashore: the Outpost heads for its field, the escorts go along to guard it.
    const fx = (R.cx + 0.5) * CELL, fy = (R.cy + 0.5) * CELL;
    for (const u of unitsOf(team.id)) {
      if (u.def.naval || u.isleDone || !(u.outT >= R.dropT)) continue;
      u.isleDone = true;
      if (u.type === 'fob') { R.fob = u; u.isle = { cx: R.cx, cy: R.cy, r: R.r, land: R.land }; u.aiGoal = null; }   // (aiDriveFob may have sent it home first)
      else { const a = Math.random() * Math.PI * 2, x = fx + Math.cos(a) * CELL * 3, y = fy + Math.sin(a) * CELL * 3; setGuard(u, x, y); u.staged = false; goTo(u, x, y); }
    }
    if (!ship || !(ship.cargo || []).length) {
      free(ship);
      if (!(R.fob && R.fob.alive && R.fob.isle)) return fail('outpost lost');
      R.st = 'land';
      return;
    }
    if (shoreCell(ship) < 0) { if (!ship.dest && !ship.needPath) { setGuard(ship, R.land.x, R.land.y); goTo(ship, R.land.x, R.land.y); } }
    else if (!ship.unload) commandUnload([ship]);
    return;
  }
  if (R.st === 'land') {
    if (R.done) { P.run = null; P.isleT = G.t + 60; return; }
    if (!(R.fob && R.fob.alive)) fail('outpost lost');
  }
}
// Signals Operators (round 17, income.js): once its Signals Bureau stands, the computer trains them one at a time to the cap (4 for each Bureau),
// keeping a reserve for the army; they stand where they come out (their rally) and set up there. The others' income buildings are
// in aiNextStructure's list (Trade Depot after the Service Depot, Signals Bureau after the Tech Center, Supply Drop Pad after the
// Airfield).
function aiSignals(team) {
  if (!available(team, 'sigop') || unitCount(team, 'sigop') >= unitMax(team, 'sigop')) return;   // (4 for each Bureau)
  if ((team.queues.infantry || []).some((i) => i.type === 'sigop')) return;
  if (team.credits >= UNIT_DEFS.sigop.cost + 500) startProduction(team, 'sigop');
}
function aiThink(team) {
  aiBridges(team);
  aiApcs(team);
  aiCarrier(team);
  if (aiOf(team).planner && team.style === 'raider') aiEngRaid(team);
  aiRing(team);
  aiWalls(team);
  aiGarrison(team);
  const c = aiCount(team);
  aiPickFoe(team);
  aiCounter(team);
  aiPincer(team);
  aiSquads(team);
  if (team.faction === 'rebels') aiRoute(team);
  if (team.faction === 'soviets') aiSignals(team);   // (round 17: income.js)
  if (aiAirInView(team)) team.sawAir = true;   // (R2: aircraft it has seen)
  const b2 = aiOf(team).planner ? aiBase2(team) : null;
  const rebuilding = aiRebuild(team, c);
  const SLOTS = ['structure', 'defense'];   // the main queue and the defence queue build side by side
  for (const slot of SLOTS) {
    const q = team.queues[slot];
    if (!q || !q.ready) continue;
    // A building ordered for the second base goes up there (team.buildAt: its yard's id and the type).
    const at = b2 && team.buildAt && team.buildAt.id === b2.id && team.buildAt.type === q.type ? b2 : null;
    const spot = aiFindSpot(team, q.type, at);
    if (spot && at) team.buildAt = null;
    const lone = q.type === 'refinery' && aiOutpostForRefinery(team);
    const b = spot && placeStructure(team, q.type, spot.cx, spot.cy);
    if (b) c[q.type] = (c[q.type] || 0) + 1;   // (c was counted before it went down: without this a second one of a capped type could be ordered at once)
    if (b && lone) (lone.refineries || (lone.refineries = [])).push(b);
    else if (!spot && Math.random() < 0.05) cancelProduction(team, q.type);
  }
  const free = SLOTS.filter((s) => !team.queues[s]);
  if (rebuilding) {
    // Comeback: the missing power, refinery or War Factory is paid for first and nothing else is started.
    if (free.includes('structure')) {
      const t = aiRebuildChain(team, c).find((x) => available(team, x));
      if (t && team.credits >= BUILD_DEFS[t].cost) startProduction(team, t);
    }
  } else if (free.length) {
    // Every other building goes to the second base while it still wants something (and money allows).
    const want2 = b2 && b2.buildT >= 1 && (team.alt2 = !team.alt2) && team.credits > 1200 ? aiBase2Next(team, b2, c) : null;
    const used2 = want2 && free.includes(catOf(want2));
    if (used2) { team.buildAt = { id: b2.id, type: want2 }; startProduction(team, want2); }
    for (const slot of free) {
      if (used2 && slot === catOf(want2)) continue;
      const next = slot === 'structure' && !want2 && aiLiftPad(team, c) ? 'helipad' : used2 && slot === 'structure' ? null : aiNextStructure(team, c, slot);
      if (next && team.credits >= Math.min(BUILD_DEFS[next].cost * 0.25, 500)) startProduction(team, next);
    }
  }

  // Construction Yard lost: build a Mobile Construction Yard and unpack it at home.
  const mcvs = unitsOf(team.id).filter((u) => u.def.deploys === 'cy');
  aiEvac(team, mcvs);
  for (const u of mcvs) aiDriveMcv(team, u);
  if (c.cy) team.rebuildBlk = null;
  else if (!mcvs.length && !team.queues.vehicle.some((i) => i.type === 'mcv')) {   // (the match report: why no yard comes back, once each until one does)
    const why = !available(team, 'mcv') ? 'no factory' : team.credits <= 1250 ? 'no money' : null;
    if (why && !(team.rebuildBlk && team.rebuildBlk[why])) { (team.rebuildBlk = team.rebuildBlk || {})[why] = 1; aiLog(team, 'rebuild blocked', { why }); }
  }
  if (!c.cy && !mcvs.length && available(team, 'mcv') && !team.queues.vehicle.some((i) => i.type === 'mcv') && team.credits > 1250) {
    startProduction(team, 'mcv');
    aiLog(team, 'mcv ordered', { why: 'rebuild' });
    const vq = team.queues.vehicle, i = vq.findIndex((x) => x.type === 'mcv');
    if (i > 0) vq.unshift(vq.splice(i, 1)[0]);   // it jumps the queue: nothing else can be built without it
  }

  const A2 = aiOf(team);
  // A rusher's forward base: once it has found an enemy base, an MCV for a spot near it (aiForwardSpot). Replaces its own-half second base.
  if (A2.planner && team.style === 'rusher' && G.t >= (team.expT || 0) && aiMainYard(team) && !aiBase2(team) && !mcvs.length && available(team, 'mcv') &&
      !team.queues.vehicle.some((i) => i.type === 'mcv') && team.credits > UNIT_DEFS.mcv.cost + 1000 && !team.starved && enemyBaseKnown(team.id)) {
    team.expT = G.t + EXPAND_RETRY;
    const f = aiForwardSpot(team);
    if (f) { team.expField = f; startProduction(team, 'mcv'); aiLog(team, 'mcv ordered', { why: 'forward base' }); }
  }
  // A second base: an MCV for a rich field on its own half (personality's chance, rolled once).
  if (A2.planner && team.style && team.exp2 === undefined) team.exp2 = Math.random() < (EXPAND_CHANCE[team.style] || 0);
  if (team.exp2 && G.t >= EXPAND_FROM && G.t >= (team.expT || 0) && aiMainYard(team) && !aiBase2(team) && !mcvs.length && available(team, 'mcv') &&
      !team.queues.vehicle.some((i) => i.type === 'mcv') && team.credits > UNIT_DEFS.mcv.cost + 2000 && !team.starved && aiExpandField(team)) {
    team.expT = G.t + EXPAND_RETRY;
    const f = aiExpandField(team);
    team.expField = { cx: f.cx, cy: f.cy, r: f.r };
    startProduction(team, 'mcv');
    aiLog(team, 'mcv ordered', { why: 'second base' });
  }

  // Forward outposts: send a Mobile Outpost to a rich field far from its refineries.
  const fobs = unitsOf(team.id).filter((u) => u.type === 'fob');
  for (const u of fobs) aiDriveFob(team, u);
  // Starved (little ore left near any refinery): an Outpost (a third if need be) is bought first, at the front of the queue, with
  // whatever money there is, and army production waits for it (unless the base is under attack).
  const starved = aiStarved(team);
  const fobOn = fobs.length > 0 || team.queues.vehicle.some((i) => i.type === 'fob');
  const isleBuy = team.naval && team.naval.run && team.naval.run.st === 'buy';   // (that Outpost is for across the sea: aiIsleRun)
  if (c.factory && !fobOn && !isleBuy && (c.outpost || 0) < (starved ? 3 : 2) && (c.refinery || 0) >= 1 && team.credits > (starved ? 250 : 1200) && aiRemoteField(team)) {
    startProduction(team, 'fob');
    if (starved) { const q = team.queues.vehicle, i = q.findIndex((x) => x.type === 'fob'); if (i > 0) q.unshift(q.splice(i, 1)[0]); }
  }
  const saving = starved && (fobOn || team.queues.vehicle.some((i) => i.type === 'fob')) && !team.defending;

  // Damaged vehicles go to the Service Depot: ones waiting at home when hurt, Ore Trucks when badly
  // hurt, and attackers that are nearly done for (which pulls them out of the fight). At most four
  // queue at a depot.
  if (c.depot && team.credits > 400) {
    const busy = unitsOf(team.id).filter((u) => u.order.type === 'repair').length;
    let room = 4 * c.depot - busy;
    for (const u of unitsOf(team.id)) {
      if (room <= 0) break;
      if (!canService(u) || u.def.deploys || u.order.type === 'repair') continue;
      const hp = u.hp / u.maxHp;
      const go = u.def.harvester ? hp < 0.5 && u.hs !== 'unload'
        : (u.order.type === 'guard' && !u.target && hp < 0.7) || (u.order.type === 'hunt' && hp < 0.3);
      if (go) { commandRepair([u], undefined, false); room--; }
    }
  }

  // Keep the economy running.
  const refineries = c.refinery || 0, trucks = c.harv || 0;
  const wantTrucks = refineries * 2 - (diffKeyOf(team) === 'easy' ? refineries : 0);
  const vq = team.queues.vehicle;
  if (c.factory && trucks < wantTrucks && !vq.some((i) => i.type === 'harv') && trucks < aiOf(team).econ.trucks) startProduction(team, 'harv');
  // Normal and Hard pay for a missing Ore Truck before buying more army.
  const truckDue = aiOf(team).econ.truckFirst && vq.some((i) => i.type === 'harv');

  // Spend the rest on an army; hold some back while a structure is being paid for.
  const sq = pendingStructure(team);
  const reserve = sq && !sq.ready ? Math.min(1500, BUILD_DEFS[sq.type].cost * (1 - sq.progress)) : 0;
  const money = team.credits - reserve;
  // A cap on the army, by headcount (for the frame rate) and by worth, so a side whose units cost
  // more (Soviet Heavy Tanks and Mammoths) does not field a stronger army of the same size.
  const armyUnits = G.entities.filter((e) => e.alive && e.team === team.id && e.kind === 'unit' && !e.def.harvester && e.type !== 'cvjet');
  // At the cap only army production stops (infantry, vehicles, aircraft, surplus tanks); the support powers and repairs carry on.
  const capped = saving || armyUnits.length > (aiOf(team).armyUnits || ARMY_UNITS) || armyUnits.reduce((a, e) => a + e.def.cost, 0) > (aiOf(team).armyWorth || ARMY_WORTH);
  // Once the enemy flies aircraft (Normal and Hard), lean on units that can shoot them down:
  // rocket soldiers, Mammoths or Rangers, and fighters rather than helicopters.
  const A = aiOf(team), anti = A.adapt && team.sawAir;
  const iq = team.queues.infantry;
  if (!capped && c.barracks && iq.length < A.queue && money > (truckDue ? 900 : 150)) {
    const r = Math.random();
    const sov = team.faction === 'soviets';   // rifles and grenadiers, with some Rocket Soldiers
    // Allies: mostly rifles, and more Rocket Soldiers once the enemy flies, but never only them.
    // Against an armoured army: more Rocket Soldiers (Allies) or Grenadiers (Soviets); against infantry, rifles.
    const k = team.counter || {}, rockets = anti ? 0.6 : k.armor ? 0.65 : k.inf ? 0.25 : 0.4;
    // Soviets: Rocket Soldiers once the enemy flies or fields armour, otherwise rifles and grenadiers.
    const sovRockets = anti ? 0.45 : k.armor ? 0.3 : k.inf ? 0 : 0.15;
    // MG Teams against infantry-heavy enemies (and a few always): every difficulty.
    const mgs = k.inf ? 0.3 : 0.12;
    // Snipers (Allies, after the General Rank's Sniper Program, at most UNIT_DEFS.sniper.max) and Flamethrowers (Soviets, with a Tech Center): more against infantry.
    const elite = sov ? 'flamer' : 'sniper';
    if (team.faction === 'rebels') {   // (Rebel Uprising, 2026-12-12: now and then a squad, at most 3 alive or queued; more against a turtle)
      const mobs = new Set(unitsOf(team.id).filter((u) => u.sq).map((u) => u.sq)).size + (team.queues.infantry || []).filter((i) => i.type === 'mob').length;
      if (available(team, 'mob') && mobs < 3 && Math.random() < ((team.counter || {}).turtle ? 0.25 : 0.12)) startProduction(team, 'mob');
      else startProduction(team, r < rockets * 0.8 ? 'rcrew' : 'militia');
    }   // (Rebels, PROTOTYPE: Militia, and Rocket Crews against armour)
    else if (available(team, elite) && Math.random() < (k.inf ? 0.3 : 0.12) && !startProduction(team, elite)) { /* queued */ }
    else if (available(team, 'spec') && Math.random() < 0.08 && !startProduction(team, 'spec')) { /* a Specialist (at most 2): goes with the waves, blows up structures */ }
    else if (Math.random() < mgs) startProduction(team, 'hmg');
    else if (sov && Math.random() < sovRockets) startProduction(team, 'rocket');
    else startProduction(team, sov ? (r < (k.armor ? 0.3 : 0.55) ? 'rifle' : 'grenadier') : r < rockets ? 'rocket' : 'rifle');
  }
  // Rebels: a Radar Truck kept alive (their only radar); a lost one is replaced before anything else from the Vehicle Works.
  if (c.factory && available(team, 'rtruck') && money > 600 && !vq.some((i) => i.type === 'rtruck')
    && !unitsOf(team.id).some((u) => u.def.radar)) startProduction(team, 'rtruck');
  if (!capped && c.factory && vq.length < A.queue && money > 500 && !truckDue) {
    const opts = team.faction === 'rebels' ? ['scrapjaw', 'scrapjaw', 'skirm', 'skirm']   // (Rebels, PROTOTYPE)
      : team.faction === 'allies' ? (anti ? ['mtank', 'mtank', 'ranger', 'ranger', 'ltank'] : ['ltank', 'mtank', 'mtank', 'ranger'])
      : (anti ? ['htank', 'mammoth', 'mammoth', 'htank'] : ['htank', 'htank', 'htank', 'mammoth']);
    if (available(team, 'ttank')) opts.push('ttank', 'ttank');                    // after the Tesla program (Tech Center upgrade)
    if (available(team, 'msam') && (c.msam || 0) + vq.filter((i) => i.type === 'msam').length < (anti ? 6 : 2)) opts.push(...(anti ? ['msam', 'msam', 'msam'] : ['msam']));   // Mobile SAMs (Soviets): a couple with the army, more once the enemy flies
    if (available(team, 'sentinel') && (c.sentinel || 0) + vq.filter((i) => i.type === 'sentinel').length < (anti ? 3 : 2)) opts.push('sentinel');   // Sentinels (Rebels since 2026-12-12): support trucks, a couple with the army (one more once the enemy flies), never the main anti-aircraft
    if (available(team, 'tdest')) opts.push('tdest', ...((team.counter || {}).armor ? ['tdest', 'tdest'] : []));   // Tank Destroyers (Allies, Tech Center): more against tanks
    // APCs (every personality, every difficulty): a few to carry infantry into the fight (aiApcs).
    const apcT = team.faction === 'allies' ? 'apc' : 'btr';
    if (available(team, apcT) && (c[apcT] || 0) + vq.filter((i) => i.type === apcT).length < (team.style === 'raider' ? APC_MAX + 1 : APC_MAX)) opts.push(apcT);
    const sup = team.faction === 'rebels' ? 'mortar' : team.faction === 'allies' ? 'arty' : 'v2rl';                        // long-range support, once it has a Radar Dome
    const k = team.counter || {};
    const fk = (a, so, re) => (team.faction === 'rebels' ? re : team.faction === 'allies' ? a : so);
    if (!anti && k.armor) opts.push(...fk(['mtank', 'mtank'], ['mammoth', 'htank'], ['scrapjaw']));   // (Rebels: their Rocket Crews answer armour, see the Barracks)
    if (!anti && k.inf) opts.push(...fk(['ranger', 'ranger'], ['mammoth'], ['skirm', 'skirm']));
    // Long-range guns: more of them, and more often, against infantry crowds or a fortified base.
    const supMax = k.turtle ? 8 : k.inf ? 6 : 4;
    if (available(team, sup) && (c[sup] || 0) < supMax) opts.push(sup);
    if (available(team, sup) && (c[sup] || 0) < supMax && (k.turtle || k.inf)) opts.push(sup, sup);
    if (available(team, 'sandstorm') && (c.sandstorm || 0) + vq.filter((i) => i.type === 'sandstorm').length < (k.turtle || k.inf ? 3 : 2)) opts.push('sandstorm');   // (Rebels, 2026-12-12: a couple of Sandstorms for sieges and crowds)
    // Top-tier units wait for a Tech Center: until then a Mammoth Tank is a Heavy Tank.
    const pick = opts[Math.floor(Math.random() * opts.length)];
    startProduction(team, available(team, pick) ? pick : pick === 'mammoth' ? 'htank' : team.faction === 'rebels' ? 'scrapjaw' : 'mtank');
  }
  aiFleet(team, c, money, capped);
  // Paid research (UPGRADES): the side's plan, one at a time per building, when there is money to spare (aiResearch).
  aiResearch(team, c, money);
  // Helicopters and jets have their own queues; against aircraft it leans on fighters.
  const air = G.entities.filter((e) => e.alive && e.team === team.id && e.cls === 'air' && e.type !== 'cvjet').length + team.queues.heli.length + team.queues.jet.length;
  // Transports for air assaults (AI_STYLES lift) are queued first while a pad is free; with every pad taken, aiLiftPad builds another base.
  const L = aiOf(team).lift, lift = team.faction === 'allies' ? 'chinook' : 'halo', liftsShort = L && c.helipad && G.t > aiOf(team).firstWave * L.from ? L.n - (c[lift] || 0) : 0;
  if (liftsShort > 0 && !capped && !truckDue && money > 1100 && !team.queues.heli.length && padRoom(team, 'helipad') > 0) startProduction(team, lift);
  if (!capped && money > (anti ? 600 : 900) && air < 6 && !truckDue) {
    const comanche = available(team, 'comanche') && Math.random() < ((team.counter || {}).armor ? 0.65 : 0.45);   // more of them against tanks
    const heli = team.faction === 'allies' ? (comanche ? 'comanche' : 'heli') : 'hind', jet = team.faction === 'allies' ? 'jet' : 'mig';
    if (c.airfield && !team.queues.jet.length && padRoom(team, 'airfield') > 0 && (anti || Math.random() < 0.5)) startProduction(team, jet);
    else if (c.helipad && available(team, heli) && !team.queues.heli.length && padRoom(team, 'helipad') > 0 && (!anti || !c.airfield || Math.random() < 0.25)) startProduction(team, heli);
  }

  // Airfield support powers: bomb the thickest part of the enemy base, drop troops on its economy,
  // unless they are being held back for a big push (not for more than three minutes).
  aiStrike(team);
  const held = (k) => team.holdFor && team.holdFor.keys.includes(k) && G.t - team.holdFor.since < 180;
  if (powerReady(team, 'bomb') && !held('bomb')) { const t = aiPowerTarget(team, true); if (t) launchPower(team, 'bomb', t.x, t.y); }
  // Close air support: at the biggest group of the enemy's vehicles it can see (at least 3), else the thickest part of its base.
  if (powerReady(team, 'cas') && !held('cas')) { const t = aiCasTarget(team); if (t) launchPower(team, 'cas', t.x, t.y); }   // (none safe: held)
  if (powerReady(team, 'para') && !held('para')) { const t = aiPowerTarget(team, false); if (t) launchPower(team, 'para', t.x, t.y); }
  aiAirAssault(team);

  // Patch up damaged buildings when there is cash to spare, but not while they are being shot at.
  for (const b of buildingsOf(team.id)) {
    if (G.t - b.hitT < 3) b.repairing = false;
    else if (team.credits > 800 && b.hp < b.maxHp * 0.6) b.repairing = true;
  }
  // Pour surplus cash into extra tanks.
  if (!capped && team.credits > 4000 && c.factory && vq.length < 3) startProduction(team, team.faction === 'rebels' ? 'scrapjaw' : team.faction === 'allies' ? 'mtank' : 'htank');
}

// --- Attack waves ------------------------------------------------------------------
// The computer does not wait for groups of ten like the player's Auto Attack. Each wave is
// planned in advance: an ordinary wave or a big push (sizes by difficulty) and a target. Like the
// player's, its units head out at their own top speed; any that pass near an enemy Outpost or
// outlying refinery turn aside to destroy it first (detourToSite). Runs once a second with the units waiting
// at the rally point.
function aiPlanWave(team) {
  const A = aiOf(team), r = Math.random, big = !!A.big && G.t >= A.bigFrom && r() < A.bigChance;
  const [lo, hi] = big ? A.big : A.wave;
  team.holdFor = big && A.strike.length ? { keys: A.strike, since: G.t } : null;
  return { size: lo + Math.floor(r() * (hi - lo + 1)), big };
}
function aiLaunch(team, ready) {
  const A = aiOf(team), r = Math.random;
  if (!team.plan) team.plan = aiPlanWave(team);
  // No attacks until it has found the enemy base: once the first-wave timer is up, it scouts.
  const scoutT = G.t >= Math.max(Math.min(A.firstWave, diffOf(team).ai.firstWave), 60);   // (a late style still scouts on the difficulty's time)
  if (!enemyBaseKnown(team.id)) { if (scoutT) aiScout(team, ready); return; }
  // Team games: one base found is not all of them. It keeps one scout out until it has found every enemy base (its
  // waves go meanwhile), so aiPickFoe has more than one enemy to share out (before, every computer stopped at the first
  // base it found, often the same player's, and all of them attacked only that player all game).
  if (foesOf(team.id).some((f) => !G.teams[f].out && inTheFight(f) && !enemyBaseKnown(team.id, f))) { if (scoutT) aiScout(team, [], true); }
  else aiScoutDone(team);
  // Planner: the clock starts once the base is found and the first-wave wait is over, then each attack
  // comes after a random wait (AI_GAP: never under a minute, never over ten).
  if (A.planner && team.attackAt === undefined && G.t >= A.firstWave) { team.attackAt = G.t + aiGap(team); }
  // A big army waiting at home does not sit out the timer: from ARMY_FULL of its army cap it attacks now
  // (still at least AI_GAP_MIN after the last wave).
  // (Since the personalities: a full army halves what is left of the wait once, instead of skipping it, so the
  // random wait still spreads the sides' attacks; they all filled up at the same moment and went together.)
  // armyMul (the turtle): its army cap is bigger, but the extra stays at home to defend: waves are measured against the
  // usual cap, and the newest `keep` units (the cap's extra) never go out with them.
  const mul = A.armyMul || 1, cap = (A.armyUnits || ARMY_UNITS) / mul, capW = (A.armyWorth || ARMY_WORTH) / mul;
  const keep = A.planner ? Math.round((A.armyUnits || ARMY_UNITS) - cap) : 0;
  // The turtle's big push (pushEvery / pushMin): it digs in, but once that long has passed since its last wave (or since its first-wave
  // time) with no wave, it comes out with everything that has gathered, the home reserve too, then digs in again. Its home
  // guard (not in `ready`) and its guns still hold the base. (Owner's eight latest wins: the turtle sent no wave in five.)
  const pushDue = A.planner && A.pushEvery && team.attackAt !== undefined && G.t >= Math.max(A.firstWave, team.lastWave || 0) + A.pushEvery;
  const push = pushDue && ready.length >= A.pushMin;
  ready = ready.slice().sort((a, b) => a.id - b.id).slice(0, push ? ready.length : Math.max(0, ready.length - keep));   // first come, first sent; the newest stay home
  const full = A.planner && team.attackAt !== undefined && ready.length >= cap * A.full && G.t - (team.lastWave || -1e9) >= AI_GAP_MIN;
  if (full && !team.fullCut && G.t < team.attackAt) { team.attackAt = G.t + (team.attackAt - G.t) / 2; team.fullCut = true; }
  // The first wave waits a while (on Easy and Normal), waves keep a gap between them, and each
  // takes only its planned number of units: the rest wait for the next one.
  // Planner waves are held until the army is big: WAVE_HOLD of the army cap, by count or by worth.
  const hold = A.planner && ready.length < cap * A.hold && ready.reduce((w, u) => w + (u.def.cost || 300), 0) < capW * A.hold;
  // A turtle under steady attack never fills up to `hold`: some minutes past its timer it goes with what it has (stallAfter).
  const stale = A.planner && A.stallAfter && team.attackAt !== undefined && G.t >= team.attackAt + A.stallAfter && ready.length >= A.stallMin;
  if (push && !team.plan.big) { team.plan.big = true; if (A.strike.length) team.holdFor = { keys: A.strike, since: G.t }; }
  if (A.planner) { if (team.attackAt === undefined || G.t < team.attackAt || ((ready.length < team.plan.size || hold) && !stale && !push)) return; }
  else if (ready.length < team.plan.size || G.t < A.firstWave || G.t - (team.lastWave || -1e9) < A.waveGap) return;
  // The planner's wave sends every unit that has gathered (the units on home guard are not in `ready`).
  const take = A.planner ? ready.length : team.plan.size;
  ready = ready.slice(0, take);   // (sorted above: first come, first sent)
  const target = aiWaveTarget(team, ready[0]);
  if (!target) return;
  const strike = team.plan.big && A.strike.length ? A.strike : null;
  const how = team.flk = team.flk || { pincer: 0, flank: 0, direct: 0 };
  // Planner: a big wave splits into two or three squads that come from different sides at once.
  const [p3, p2] = A.splitAt || [20, 12];
  const parts = !A.planner ? 2 : ready.length >= p3 && r() < (A.split3 || 0.5) ? 3 : ready.length >= p2 ? 2 : 0;
  if (A.lift && A.lift.pair && (!A.lift.stallOnly || stale)) ready = aiLiftWithWave(team, ready, target);   // (holds back the soldiers it flies)
  if (A.planner ? parts >= 2 && aiPincerStart(team, ready, target, strike, parts) : ready.length >= 6 && r() < (A.pincer || 0) && aiPincerStart(team, ready, target, strike)) how.pincer++;
  else if (A.planner && r() < (A.approach || 0) && aiApproachStart(team, ready, target, strike)) how.flank++;
  else { aiSend(team, ready, target, { strike }); how.direct++; }
  team.waves = (team.waves || 0) + 1;
  team.lastWave = G.t;
  team.fullCut = false;
  if (A.planner) team.attackAt = G.t + aiGap(team);
  team.plan = aiPlanWave(team);
}
// --- Squad planner (Normal and Hard, A.planner) ----------------------------------------
// The random wait before each attack, per difficulty (DIFFICULTY ai.gap): mostly `short`, now and then (`long`
// chance) a longer lull; never over ten minutes. ARMY_FULL: share of the army cap waiting at home that
// launches an attack early; AI_GAP_MIN: the least time between such waves.
const ARMY_FULL = 0.6, AI_GAP_MIN = 70, WAVE_HOLD = 0.5;
function aiGap(team) {
  const A = aiOf(team), g = A.gap || { short: [90, 450], long: [450, 900], chance: 0.2 }, [a, b] = Math.random() < g.chance ? g.long : g.short;
  return Math.max(AI_GAP_MIN, Math.min(900, (a + Math.random() * (b - a)) * (A.gapMul || 1)));
}
// --- Personalities (Normal and Hard, both modes) ----------------------------------------
// Each computer side rolls one style the first time it thinks (aiStyle) and keeps it all battle; a pick is completely random, and
// an ally can rarely have the same one (STYLE_DUP_CHANCE of the rolls that match an ally's; otherwise it is rolled again among the unused). Hidden from the players. Each style changes
// the difficulty's own settings (DIFFICULTY ai), so a Hard rusher is still harder than a Normal one. Easy (fixed
// waves) has none.
//   firstWave: added to the difficulty's first-wave time; hold / full: share of the army cap that must be waiting
//   before a wave goes / that halves the wait; gapMul: the random wait between waves; airGap: AIR_STRIKE_GAP;
//   defAdd / gunsAdd: ground defences at home / guns at each Outpost; wallMul, garAdd: walls and held houses;
//   armyMul: a bigger army cap (units and worth); the extra stays at home to defend (aiLaunch: waves are measured against the usual cap);
//   aaAdd: more anti-air sites (both the starting count and the cap); defRich: credits above which it keeps adding guns (default 1500); guns2: guns at a second base (default 2);
//   ring2: also rings its second base; stallAfter / stallMin: once the wave timer is this many seconds past with no
//   wave (the army never reaches `hold`), it goes with whatever has gathered if that is at least stallMin units;
//   pushEvery / pushMin: the turtle's big push, at most this many seconds after its last wave (or its first-wave time) it goes
//   with every unit gathered, its home reserve too, if that is at least pushMin; allyReach / allyDelay / allyNeed: how far (cells) it
//   sends idle units to an ally's base under attack, how soon (s) and how much (times the raiders' worth) (defendAllies in world.js);
//   splitAt / split3: wave sizes that split into 3 or 2 squads and the chance of 3; eco: the raider's taste for
//   refineries, power and Outposts in aiWaveTarget; isle: ferries Mobile Outposts to ore on the enemy's island (aiIsleRun).
//   lift: how it uses transport helicopters (aiAirAssault): from (share of firstWave before it builds one), n (how many it keeps),
//   min (fewest soldiers flown), prefer (kinds it loads first), pair ('behind' / 'flank': a drop timed to land with each ground
//   wave, behind the target or on its flank; stallOnly: only with a wave its stall rule sent), solo (seconds between drops of
//   their own; eco: at refineries, power and Outposts, landing behind them), aaWide (keeps that much further from known
//   anti-air at the landing spot, and the flight never crosses its reach), defend (flies idle infantry to an outlying base or refinery under attack).
const AI_STYLES = {
  balanced: { lift: { from: 0.6, n: 1, min: 8, pair: 'flank', minWave: 15 } },
  rusher: { firstWave: -180, hold: 0.3, full: 0.4, gapMul: 0.6, defAdd: -2, wallMul: 0.5, garAdd: -1,
    lift: { from: 0.4, n: 1, min: 4, prefer: { rifle: 3 }, pair: 'behind', solo: 100 } },
  turtle: { firstWave: 90, hold: 0.75, full: 0.85, gapMul: 1.2, armyMul: 1.3, defAdd: 8, aaAdd: 4, defRich: 800, guns2: 5, ring2: true, stallAfter: 240, stallMin: 18, pushEvery: 480, pushMin: 12, allyReach: 120, allyDelay: 4, allyNeed: 2.5, gunsAdd: 1, wallMul: 1.6, garAdd: 1, splitAt: [30, 18],
    lift: { from: 0.8, n: 1, min: 8, pair: 'flank', stallOnly: true, defend: true } },
  raider: { hold: 0.4, airGap: 0.6, splitAt: [12, 8], split3: 0.75, eco: true, isle: true,
    lift: { from: 0.5, n: 2, min: 6, prefer: { rocket: 2, grenadier: 2 }, solo: 90, eco: true, aaWide: 1.25 } },
};
const AI_STYLE_KEYS = Object.keys(AI_STYLES);
const STYLE_DUP_CHANCE = 0.1;   // a roll that lands on an ally's style is kept only this often; otherwise it is rolled again among the unused ones
function aiStyle(team) {
  if (!team.style) {
    const taken = new Set(G.teams.filter((t) => t !== team && t.isAI && t.style && !hostile(t.id, team.id)).map((t) => t.style));
    let pick = AI_STYLE_KEYS[Math.floor(Math.random() * AI_STYLE_KEYS.length)];
    if (taken.has(pick) && Math.random() >= STYLE_DUP_CHANCE) {
      const free = AI_STYLE_KEYS.filter((k) => !taken.has(k));
      if (free.length) pick = free[Math.floor(Math.random() * free.length)];
    }
    team.style = pick;
  }
  return team.style;
}
// The difficulty's computer settings with this side's personality applied (one copy per difficulty and style).
const aiOfCache = new Map();
function aiOf(team) {
  const base = diffOf(team).ai;
  if (!base.planner || !team || !team.isAI) return base;
  const key = diffKeyOf(team) + ':' + aiStyle(team) + (TRANSPORTS ? ':lift' : '');
  let A = aiOfCache.get(key);
  if (!A) {
    const s = AI_STYLES[team.style];
    A = Object.assign({}, base, s, {
      firstWave: Math.max(240, base.firstWave + (s.firstWave || 0)), hold: s.hold || WAVE_HOLD, full: s.full || ARMY_FULL,
      defMax: Math.max(2, base.defMax + (s.defAdd || 0)), outpostGuns: (base.outpostGuns || 1) + (s.gunsAdd || 0),
      aa: base.aa + (s.aaAdd || 0), aaMax: base.aaMax + (s.aaAdd || 0),
      armyUnits: Math.round((base.armyUnits || ARMY_UNITS) * (s.armyMul || 1)), armyWorth: Math.round((base.armyWorth || ARMY_WORTH) * (s.armyMul || 1)),
      lift: TRANSPORTS ? s.lift : undefined,   // (transports on hold: data.js setTransports)
    });
    aiOfCache.set(key, A);
  }
  return A;
}
// Once a second: tracks the squads that have gone out, pulls a clearly losing one back to the rally
// point, and sends squads home to a defence that is short-handed (defendBase works out the shortfall).
// A marching squad keeps together round its leader, as in OpenRA's bot: the leader is the squad's slowest unit (the one nearest
// the middle if several are as slow), and a unit that has got more than LEADER_R cells (plus a little for a big squad) ahead of
// it, measured toward the target, holds still for a couple of seconds at a time until the leader catches up (`u.waitLeader`,
// read in updateUnit). Nothing holds once any of the squad has a target or has been hit (a fight goes on as it is), no unit
// holds for more than LEADER_MAX seconds at a stretch (it then goes on for LEADER_BAN), and units behind the leader never wait.
const LEADER_R = 6, LEADER_MAX = 20, LEADER_BAN = 30;
function aiLeader(list) {
  const m = list.filter((u) => u.alive && u.cls !== 'air' && (u.order.type === 'hunt' || u.order.type === 'attack'));
  if (m.length < 4) { for (const u of m) u.waitLeader = 0; return; }
  if (m.some((u) => (u.target && u.target.alive) || G.t - u.hitT < 8)) { for (const u of m) u.waitLeader = 0; return; }
  const pace = (u) => u.def.speed * (u.paceMul || 1);
  const cx = m.reduce((a, u) => a + u.x, 0) / m.length, cy = m.reduce((a, u) => a + u.y, 0) / m.length;
  let slow = Infinity;
  for (const u of m) slow = Math.min(slow, pace(u));
  let leader = null, bd = Infinity;
  for (const u of m) if (pace(u) <= slow * 1.05) { const d = Math.hypot(u.x - cx, u.y - cy); if (d < bd) { bd = d; leader = u; } }
  const t = leader && leader.focus && leader.focus.alive ? leader.focus : null;
  if (!t) { for (const u of m) u.waitLeader = 0; return; }
  const R = CELL * (LEADER_R + Math.sqrt(m.length) * 1.5), dl = Math.hypot(leader.x - t.x, leader.y - t.y);
  for (const u of m) {
    if (u === leader || (u.waitBan || 0) > G.t) { u.waitLeader = 0; continue; }
    const ahead = dl - Math.hypot(u.x - t.x, u.y - t.y) > R;
    if (!ahead) { u.waitLeader = 0; u.waitSince = 0; continue; }
    if (!(u.waitLeader > G.t)) u.waitSince = G.t;
    if (G.t - u.waitSince > LEADER_MAX) { u.waitLeader = 0; u.waitSince = 0; u.waitBan = G.t + LEADER_BAN; continue; }
    u.waitLeader = G.t + 2.5;
  }
}
function aiSquads(team) {
  const sq = team.squads;
  if (!sq || !sq.length) return;
  const rally = rallyPoint(team), seen = inViewOf(team.id), foes = enemyUnitsOf(team.id).filter((e) => e.def.weapon && !e.def.harvester && !e.def.scripted && e.cls !== 'air' && seen(e));
  const guns = knownStructures(team.id).filter((b) => b.def.defense && !b.def.antiAir);
  const live = (s) => s.units.filter((u) => u.alive && !u.defending && !u.homeward && u.order.type !== 'repair' && !u.repairHold);
  const worth = (l) => l.reduce((a, u) => a + (u.def.cost || 300), 0);
  const cy = buildingsOf(team.id).find((b) => b.type === 'cy');
  team.squads = sq.filter((s) => {
    const l = live(s);
    if (l.length < 2) return false;
    const mine = worth(l), cx = l.reduce((a, u) => a + u.x, 0) / l.length, cyy = l.reduce((a, u) => a + u.y, 0) / l.length;
    // Home defence short of units: the nearest squads still on the home side of the map turn back.
    if (team.defShort > 0 && cy && team.raiders && team.raiders.length && Math.hypot(cx - cy.x, cyy - cy.y) < CELL * 50) {
      const t = G.byId.get(team.raiders[0]);
      if (t && t.alive) {
        for (const u of l) { u.post = { x: rally.x, y: rally.y, staged: true }; u.defending = true; u.staged = false; setGuard(u, t.x, t.y); u.target = t; goTo(u, t.x, t.y); }
        team.defShort -= mine; team.sqn = team.sqn || { home: 0, back: 0 }; team.sqn.home++;
        return false;
      }
    }
    // Clearly losing: a squad that started with 8 units or more, under 35% of its starting worth left,
    // with a force at least twice as strong on top of it.
    let theirs = 0;
    for (const e of foes) if (Math.hypot(e.x - cx, e.y - cyy) < CELL * 14) theirs += e.def.cost || 300;
    for (const b of guns) if (Math.hypot(b.x - cx, b.y - cyy) < CELL * 12) theirs += 500;
    if (s.n0 >= 8 && mine < s.value0 * 0.35 && theirs > mine * 2) {
      const deal = spotDealer(team);
      for (const u of l) { const p = deal(u, rally.x, rally.y); setGuard(u, p.x, p.y); u.staged = true; goTo(u, p.x, p.y); }
      team.sqn = team.sqn || { home: 0, back: 0 }; team.sqn.back++;
      return false;
    }
    aiLeader(l);
    return true;
  });
}
// Scouting: like the player, the computer only knows the enemy buildings it has uncovered. Once its
// first-wave timer is up (a minute in on Hard) it sends a scout to the map's other starting spots
// in turn, nearest first, then to whatever ground it has not seen: the Spy Plane if it is charged,
// else a helicopter, else its fastest ground unit. Its waves wait until the base is found.
// more: a base is found already (team games), so this is one scout looking for the others. It takes no unit
// waiting for a wave (its own fastest idle unit instead), and a lost scout is replaced at most once a minute.
const SCOUT_AGAIN = 60;
function aiScout(team, ready, more) {
  const s = team.scout || (team.scout = { u: null, until: 0 });
  if (G.t < s.until) return;                                         // a Spy Plane is on its way
  if (s.u && s.u.alive && s.u.order.type === 'move') return;          // the scout is on its way
  const seen = (x, y) => G.fog[team.id][idx(Math.round(x), Math.round(y))];
  const home = team.start;
  // Not its own or an ally's start (nothing to find there).
  const friend = (p) => G.teams.some((t) => !hostile(team.id, t.id) && t.start && t.start.cx === p.cx && t.start.cy === p.cy);
  let spots = G.spawns.filter((p) => !friend(p) && !seen(p.cx, p.cy));
  if (!spots.length) for (let y = 4; y < MAP - 4; y += 8) for (let x = 4; x < MAP - 4; x += 8) if (!seen(x, y)) spots.push({ cx: x, cy: y });
  if (!spots.length) return;
  // The scout carries on to the nearest spot from where it is; a new one sets out from home.
  const kept = s.u && s.u.alive && !s.u.retreat && !(s.u.cls === 'air' && airEmpty(s.u)) && !(s.u.ferry && s.u.ferry.st !== 'load') ? s.u : null;
  if (more && !kept && G.t < (s.again || 0)) return;
  const from = kept ? { cx: kept.x / CELL, cy: kept.y / CELL } : home;
  const near = (p) => Math.hypot(p.cx - from.cx, p.cy - from.cy);
  let to = spots.reduce((a, b) => (near(a) <= near(b) ? a : b));
  // A scout setting out from home: the computers of an alliance each try a different start first (the k-th computer
  // its k-th nearest), so they do not all find the same base and stop there.
  if (!kept && spots.length > 1) {
    const k = G.teams.filter((t) => t.isAI && t.ally === team.ally && t.id < team.id).length;
    to = spots.slice().sort((a, b) => near(a) - near(b))[k % spots.length];
  }
  const x = (to.cx + 0.5) * CELL, y = (to.cy + 0.5) * CELL;
  if (powerReady(team, 'spy')) { launchPower(team, 'spy', x, y); s.until = G.t + 20; return; }
  const heli = unitsOf(team.id).find((u) => u.def.fly === 'heli' && !u.interceptor && !u.repairHold && (u.as === 'landed' || u.order.type === 'guard'));
  const pool = more ? idleGround(team).filter((u) => u.staged && u.def.weapon && !u.def.harvester && !u.def.deploys && !u.manual && !u.defending && !u.assisting) : ready;
  // Across the sea (Twin Isles): only a runner that can walk there goes on foot; otherwise a warship (or an empty Transport)
  // sails to the coast nearest the spot, and the ferries take a scouting party over (aiFerry, team.scoutParty).
  const L = aiLandmass(), there = L[idx(Math.round(to.cx), Math.round(to.cy))], walks = (u) => !there || L[cellOfPos(u.x, u.y)] === there;
  const runner = pool.filter((u) => !u.def.harvester && !u.def.naval && walks(u)).sort((a, b) => b.def.speed - a.def.speed)[0];
  const isle = there && team.start && there !== L[idx(team.start.cx, team.start.cy)];
  if (isle) team.scoutParty = G.t;
  const boat = isle && !heli && !(kept && (kept.cls === 'air' || kept.def.naval)) ? unitsOf(team.id).filter((u) => u.def.naval && !u.def.sub && !u.def.wing && u.order.type === 'guard' && !(u.cargo && u.cargo.length) && !(u.ferry && u.ferry.run) && !(u.def.ferry && G.entities.some((e) => e.alive && e.order && e.order.type === 'board' && e.order.target === u)))
    .sort((a, b) => (!!a.def.ferry - !!b.def.ferry) || b.def.speed - a.def.speed)[0] : null;
  if (boat) { if (boat.ferry) boat.ferry.scout = true; commandMove([boat], x, y); s.u = boat; return; }
  // Something faster than the scout (a helicopter, or a vehicle over half as fast again) takes over.
  const faster = (heli && kept && kept.cls !== 'air') || (runner && kept && kept.cls !== 'air' && runner.def.speed > kept.def.speed * 1.5);
  const u = kept && !faster ? kept : heli || runner;
  if (!u) return;
  if (kept && u !== kept) aiScoutDone(team);
  if (more && u !== kept) s.again = G.t + SCOUT_AGAIN;
  if (u.cls === 'air' && u.as === 'landed') u.as = 'takeoff';
  commandMove([u], x, y);
  s.u = u;
}
// Base found: the scout comes home (a helicopter to its pad, anyone else to wait for the next wave).
function aiScoutDone(team) {
  const s = team.scout;
  if (!s || !s.u) return;
  const u = s.u; s.u = null;
  if (!u.alive) return;
  if (u.cls === 'air') { setGuard(u); u.order.pad = true; u.staged = true; return; }
  if (u.def.naval) { if (u.ferry) { u.ferry.scout = false; u.ferry.spot = null; } setGuard(u, u.x, u.y); return; }
  const r = spotDealer(team)(u, rallyPoint(team).x, rallyPoint(team).y);
  setGuard(u, r.x, r.y); u.staged = true; goTo(u, r.x, r.y);
}

// Send units at a target: each heads straight for it from where it waits, at its own top speed,
// fighting what it meets. A big push calls in its held Airfield powers once the first of it closes in.
function aiSend(team, units, target, o) {
  for (const u of units) { setHunt(u); u.staged = false; u.focus = target; }
  if (aiOf(team).planner && units.length >= 3) (team.squads = team.squads || []).push({ units, n0: units.length, value0: units.reduce((a, u) => a + (u.def.cost || 300), 0) });
  if (o.strike) team.strike = { keys: o.strike, target, units };
  if (units.length >= 3) logWave(team.id, !!o.strike);
  return units;
}
function aiStrike(team) {
  const s = team.strike;
  if (!s) return;
  if (!s.target.alive || !s.units.some((u) => u.alive)) { team.strike = null; team.holdFor = null; return; }
  if (!s.units.some((u) => u.alive && dist(u, s.target) < CELL * 22)) return;
  for (const key of s.keys) launchPower(team, key, s.target.x, s.target.y + (key === 'para' ? CELL * 3 : 0));
  team.strike = null; team.holdFor = null;
}
// Two-pronged attack (Normal and Hard, A.pincer): the wave splits in two, each half gathers at a
// point on either flank of the target, out of range of its guns, and once both are in place (or
// 30 seconds after the first half gets there, or at once if a quarter of the wave is lost) they close in together, so the attack comes from two sides at once. Each half
// guards its gathering point on the way, so it fights back if attacked.
function aiPincerStart(team, units, target, strike, n = 2) {
  if (team.pincer) return false;
  let spots = null;
  if (A_PLANNER(team)) for (let k = n; k >= 2 && !spots; k--) spots = aiApproachSpots(team, units[0], target, k);
  if (!spots || spots.length < 2) {
    const r = rallyPoint(team), base = Math.atan2(r.y - target.y, r.x - target.x);
    spots = [];
    for (const side of [-1, 1]) {
      const a = base + side * 1.2, d = CELL * 13;
      const cx = Math.max(3, Math.min(MAP - 4, Math.floor((target.x + Math.cos(a) * d) / CELL)));
      const cy = Math.max(3, Math.min(MAP - 4, Math.floor((target.y + Math.sin(a) * d) / CELL)));
      const c = withPlan(team.id, () => nearestFreeCell(idx(cx, cy), 6));   // (R4: on the ground the side knows)
      if (c < 0) return false;
      spots.push({ x: (cellX(c) + 0.5) * CELL, y: (cellY(c) + 0.5) * CELL });
    }
  }
  // Split the wave evenly between the points (the units wait in one place, so nearest-point would send them all to one).
  const mix = units.slice().sort(() => Math.random() - 0.5), groups = spots.map(() => []);
  mix.forEach((u, i) => groups[i % spots.length].push(u));
  return aiGather(team, groups, spots, target, strike, units.length);
}
const A_PLANNER = (team) => !!diffOf(team).ai.planner;
// The wave goes round to one gathering point first, then in on the target (planner waves, A.approach).
function aiApproachStart(team, units, target, strike) {
  if (team.pincer) return false;
  const spots = aiApproachSpots(team, units[0], target, 1);
  if (!spots || !spots.length) return false;
  return aiGather(team, [units], spots, target, strike, units.length);
}
// Sends each group to its gathering point (guarding it on the way) and starts the wait in aiPincer.
function aiGather(team, groups, spots, target, strike, n) {
  const deal = spotDealer(team);   // each unit its own cell round the gathering point (they piled up on it)
  groups.forEach((g, i) => {
    const p = spots[i];
    for (const u of g) { const s = deal(u, p.x, p.y); setGuard(u, s.x, s.y); u.staged = false; goTo(u, s.x, s.y); }
  });
  // Long marches get longer: give up waiting only well after the slowest unit could have arrived.
  const slow = Math.min(...groups.flat().map((u) => u.def.speed * (u.paceMul || 1)));
  const far = Math.max(...groups.map((g, i) => Math.hypot(g[0].x - spots[i].x, g[0].y - spots[i].y)));
  const limit = Math.max(150, Math.min(480, far * 1.4 / slow + 60));
  team.pincer = { groups, spots, target, strike, since: G.t, n, limit };
  return true;
}
// Gathering points for an attack on `target`: about 13 to 17 cells out from it on randomly chosen sides.
// Candidates all round the target are kept only if the units can walk there without a huge detour, then
// picked at random, favouring short routes and sides the computer has not used lately (measured round
// the enemy's Construction Yard, where a player builds defences), so a base cannot count on one direction.
function aiApproachSpots(team, from, target, count) {
  const foe = G.teams[target.team] || enemyOf(team), cy = knownStructures(team.id, foe.id).find((b) => b.type === 'cy') || target;   // (R2: a yard it knows of)
  const guns = knownStructures(team.id).filter((b) => b.def.defense && !b.def.antiAir);
  // One search from where the wave waits gives the way's length to the target and to every candidate point.
  const far = Math.hypot(from.x - target.x, from.y - target.y) / CELL;
  const field = pathField(from.x, from.y, far * 2.6 + 40, team.id);   // (R3: on the ground as this side knows it, world.js FOG_PLAN)
  const plan = planOf(team.id);
  const way = (x, y, r) => { PLAN = plan; let c; try { c = nearestFreeCell(cellOfPos(x, y), r); } finally { PLAN = null; } return c < 0 ? Infinity : field[c] * CELL; };
  let direct = way(target.x, target.y, 12);
  if (direct === Infinity) direct = far * CELL;   // (out of reach on the ground: as the crow flies)
  if (!direct) return null;
  const hist = team.apHist || [], r = Math.random;
  const diff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const cands = [];
  for (let i = 0; i < 12; i++) {
    const a = (i + (r() - 0.5) * 0.8) * Math.PI / 6, d = CELL * (13 + r() * 4);
    const cx = Math.max(3, Math.min(MAP - 4, Math.floor((target.x + Math.cos(a) * d) / CELL)));
    const cyy = Math.max(3, Math.min(MAP - 4, Math.floor((target.y + Math.sin(a) * d) / CELL)));
    const c = withPlan(team.id, () => nearestFreeCell(idx(cx, cyy), 6));   // (R4: the candidate on the ground the side knows)
    if (c < 0) continue;
    const spot = { x: (cellX(c) + 0.5) * CELL, y: (cellY(c) + 0.5) * CELL };
    if (guns.some((b) => Math.hypot(b.x - spot.x, b.y - spot.y) < CELL * 11)) continue;   // out of range of their guns
    const len = field[c] * CELL;
    if (len === Infinity) continue;   // cannot get there
    const ratio = (len + Math.hypot(spot.x - target.x, spot.y - target.y)) / direct;
    if (ratio > 2.6) continue;
    const bearing = Math.atan2(spot.y - cy.y, spot.x - cy.x);
    let w = 1 / (1 + Math.max(0, ratio - 1) * 2.5);
    for (const h of hist) if (diff(h, bearing) < 0.7) w *= 0.3;
    if (diff(a, Math.atan2(from.y - target.y, from.x - target.x)) < 0.9) w *= 0.2;   // a point straight ahead is no flank: rarely chosen
    cands.push({ spot, bearing, w });
  }
  const out = [];
  while (out.length < count && cands.length) {
    const tot = cands.reduce((a, c) => a + c.w, 0);
    let roll = r() * tot, k = 0;
    while (k < cands.length - 1 && (roll -= cands[k].w) > 0) k++;
    const pick = cands.splice(k, 1)[0];
    out.push(pick);
    for (let m = cands.length - 1; m >= 0; m--) if (diff(cands[m].bearing, pick.bearing) < 0.9) cands.splice(m, 1);   // a second point is on another side
  }
  if (out.length < count) return null;
  team.apHist = hist.concat(out.map((o) => o.bearing)).slice(-4);
  return out.map((o) => o.spot);
}
function aiPincer(team) {
  const p = team.pincer;
  if (!p) return;
  const alive = p.groups.map((g) => g.filter((u) => u.alive && u.order.type === 'guard' && !u.defending));
  const all = [].concat(...alive);
  const there = alive.map((g, i) => !g.length || g.filter((u) => Math.hypot(u.x - p.spots[i].x, u.y - p.spots[i].y) < CELL * Math.max(5, 2 + Math.sqrt(g.length))).length >= g.length * 0.6);
  if (!all.length) { team.pincer = null; return; }
  if (p.firstIn === undefined && there.some((x, i) => x && alive[i].length)) p.firstIn = G.t;
  const waited = p.firstIn !== undefined ? G.t - p.firstIn > 30 : G.t - p.since > (p.limit || 150);
  if (!there.every((x) => x) && p.target.alive && !waited && all.length >= p.n * 0.75) return;
  team.pincer = null;
  const target = p.target.alive ? p.target : aiWaveTarget(team, all[0]);
  if (target) aiSend(team, all, target, { strike: p.strike });
  else for (const u of all) setHunt(u);
}
// What the computer builds against (Normal and Hard, A.counter): the enemy ground army it can see
// (mostly infantry, or mostly armour) and how fortified the enemy base it knows of is.
// Which enemy side to attack in a team game (team.focusSide, read by enemyOf and the attackers'
// nearestEnemyBuilding). Looked at again every 30 seconds, on every difficulty. Two phases, per alliance:
// - Spread (the opening): each computer side takes an enemy of its own, nearest first, so the computers of an
//   alliance do not gang up on one player (aiSpreadPlan). Only enemies whose base has been found count: while a
//   base is still hidden, two computers may go for the same one meanwhile.
// - Gang (once the alliance's computer sides have sent SPREAD_WAVES waves each on average: a turtle sends few): the alliance picks one enemy
//   together at random (the strongest more likely, one that just lost its Construction Yard left alone for a while)
//   and all its computers go for it; picked again every GANG_HOLD seconds or when it is beaten (aiGangPlan, G.gang[ally]).
const FOE_PICK_EVERY = 30, SPREAD_WAVES = 3, GANG_HOLD = 360;
function aiPickFoe(team) {
  const foes = G.teams.filter((t) => hostile(team.id, t.id));
  if (foes.length < 2) return;
  if (team.foePickT && G.t - team.foePickT < FOE_PICK_EVERY && chosenFoe(team)) return;
  team.foePickT = G.t;
  const known = foes.filter((f) => !f.out && inTheFight(f.id) && enemyBaseKnown(team.id, f.id));
  if (!known.length) { team.focusSide = null; return; }
  const mates = G.teams.filter((t) => t.isAI && t.ally === team.ally && !t.out);
  const spread = mates.reduce((n, t) => n + (t.waves || 0), 0) < SPREAD_WAVES * mates.length;
  const pick = spread ? aiSpreadPlan(team, mates, known) : aiGangPlan(team, known);
  team.focusSide = pick ? pick.id : null;
}
// The opening: the alliance's computer sides (in side order) each take the nearest found enemy no earlier one has
// taken; with more computers than found enemies, the least taken (nearest on a tie). Worked out the same way by
// every side of the alliance, so they agree without talking.
function aiSpreadPlan(team, mates, known) {
  const taken = new Map(known.map((f) => [f.id, 0]));
  const d = (a, f) => Math.hypot(f.start.cx - a.start.cx, f.start.cy - a.start.cy);
  for (const m of mates.slice().sort((a, b) => a.id - b.id)) {
    let best = null, bs = Infinity;
    for (const f of known) {
      const sc = taken.get(f.id) * 1e6 + d(m, f);
      if (sc < bs) { bs = sc; best = f; }
    }
    if (m === team) return best;
    taken.set(best.id, taken.get(best.id) + 1);
  }
  return null;
}
// Later on: one enemy for the whole alliance, rolled at random, the strongest more likely (up to twice as likely as
// the weakest: army worth plus buildings, all of it, so a player who is ahead feels it). An enemy that lost a
// Construction Yard in the last BREATHER seconds is left alone if anyone else can be picked, and a gang on it
// breaks up at once. Kept GANG_HOLD seconds or until it is beaten. G.gang is plain data (saved).
const BREATHER = 150;
function aiGangPlan(team, known) {
  G.gang = G.gang || {};
  const resting = (f) => f.cyLostT !== undefined && G.t - f.cyLostT < BREATHER;
  const pool = known.filter((f) => !resting(f)).length ? known.filter((f) => !resting(f)) : known;
  const g = G.gang[team.ally];
  const cur = g && pool.find((f) => f.id === g.side);
  if (cur && G.t < g.until) return cur;
  const strength = (tid) => {
    let v = 0;
    for (const u of unitsOf(tid)) if (u.def.weapon && !u.def.scripted) v += u.def.cost || 300;
    for (const b of buildingsOf(tid)) v += b.def.cost || 600;
    return v;
  };
  const m = pool.map((f) => strength(f.id)), top = Math.max(1, ...m);
  const w = m.map((v) => 1 + v / top);
  let r = Math.random() * w.reduce((a, b) => a + b, 0), pick = pool[pool.length - 1];
  for (let i = 0; i < pool.length; i++) if ((r -= w[i]) < 0) { pick = pool[i]; break; }
  G.gang[team.ally] = { side: pick.id, until: G.t + GANG_HOLD };
  return pick;
}
function aiCounter(team) {
  if (!aiOf(team).counter) return;
  if (team.counterT && G.t - team.counterT < 10) return;
  team.counterT = G.t;
  const foe = enemyOf(team), seen = inViewOf(team.id);
  let inf = 0, veh = 0;
  for (const u of unitsOf(foe.id)) {
    if (u.def.harvester || u.def.scripted || u.cls === 'air' || u.def.deploys || !u.def.weapon || !seen(u)) continue;
    if (u.cls === 'inf') inf += u.def.cost; else veh += u.def.cost;
  }
  const n = inf + veh;
  const guns = knownStructures(team.id, foe.id).filter((b) => b.def.defense && !b.def.antiAir).length;
  team.counter = { inf: n >= 1500 && inf > n * 0.55, armor: n >= 2500 && veh > n * 0.6, turtle: guns >= 6 };
}
// What a wave goes for. Easy: the Construction Yard, and one wave in three an outlying site.
// Normal: a mix of the Construction Yard, refineries, power and outlying sites. Hard: whatever
// valuable building is least defended.
function aiWaveTarget(team, from) {
  const A = aiOf(team), r = Math.random;
  let foe = enemyOf(team), theirs = knownStructures(team.id, foe.id);
  // Its chosen enemy's base is not found yet but another enemy's is (team games): attack that one meanwhile.
  if (!theirs.length) {
    let bd = Infinity;
    for (const f of foesOf(team.id)) {
      const t = G.teams[f], bl = knownStructures(team.id, f);
      if (!bl.length) continue;
      const d = Math.hypot(t.start.cx - team.start.cx, t.start.cy - team.start.cy);
      if (d < bd) { bd = d; foe = t; theirs = bl; }
    }
  }
  if (!theirs.length) return lastStand({ team: team.id, x: from.x, y: from.y });
  const cy = theirs.find((b) => b.type === 'cy');
  if (A.targets === 'cy') {
    const exp = expansionsOf(foe, from);
    return (exp.length && (team.waves || 0) % 3 === 2 ? exp[0] : null) || cy || nearestEnemyBuilding(from);
  }
  if (A.targets === 'mixed') {
    const of = (types) => { const l = theirs.filter((b) => types.includes(b.type)); return l.length ? l[Math.floor(r() * l.length)] : null; };
    const roll = r();
    return (roll < 0.45 ? cy : roll < 0.7 ? of(['refinery']) : roll < 0.85 ? of(['power', 'apower']) : expansionsOf(foe, from)[0]) || cy || theirs[0];
  }
  // Valuable and lightly guarded scores highest; whatever the last wave went for scores less.
  const value = { cy: 2.4, refinery: 3, power: 2.6, apower: 2.8, factory: 2.2, outpost: 2.4, airfield: 2, helipad: 1.6, barracks: 1.6, depot: 1.4, tech: 1.8 };
  const guns = theirs.filter((b) => b.def.defense);
  let best = null, bs = -Infinity;
  for (const b of theirs) {
    if (b.def.defense) continue;
    // The raider goes for the economy (refineries, power, Outposts) and shies from guns more.
    const eco = A.eco && ['refinery', 'power', 'apower', 'outpost'].includes(b.type) ? 1.5 : 1;
    const sc = (value[b.type] || 1) * eco - guns.filter((d) => dist(d, b) < CELL * 8).length * (A.eco ? 0.9 : 0.6) + r() * 2 - (b === team.lastTarget || b.type === team.lastType ? 1.4 : 0);
    if (sc > bs) { bs = sc; best = b; }
  }
  best = best || cy || theirs[0];
  team.lastTarget = best; team.lastType = best.type;
  return best;
}

// The computer's research plan (2026-12-08): each side's order of preference; it starts the first it can when it has money to
// spare (Easy never; Normal over $1500; Hard over $1000), several at once only at different buildings. The old Tech Center
// programmes (Comanche, Tesla Tank, Airborne division, Close Air Support) come after the cheaper upgrades, as before at $2500.
const AI_RESEARCH = {
  allies: ['optics', 'hulls', 'turnaround', 'counter', 'comanche', 'para2'],
  soviets: ['reserve', 'plating', 'incendiary', 'relay', 'teslatank', 'cas1', 'para2', 'cas2', 'cas3'],
  rebels: ['fieldoptics', 'workshop', 'salvrep', 'sweep', 'rack', 'armup', 'escort', 'tunnelfort', 'fieldserv', 'tunnelx', 'tunnelgun'],
};
// Round 12 research the computer buys only when it has the units it helps (two or more), and never a test variant (an UPGRADES entry with `test`).
const AI_RES_UNITS = { counter: ['jet'], escort: ['sentinel'], armup: ['mob'], incendiary: ['flamer'], relay: ['ccar'], salvrep: ['skirm', 'scrapjaw'], sweep: ['rtruck'], rack: ['scrapjaw'] };
// How many of those units make a research worth it: two, or one where one is the whole use (one Radar Truck sweeps; Command Relay
// widens the one Command Carrier the Soviet computer keeps, aiCarrier: it is not considered until that carrier is on the field).
const AI_RES_MIN = { sweep: 1, relay: 1 };
const aiResUseful = (team, id) => !AI_RES_UNITS[id] || (UPGRADES[id] && !UPGRADES[id].test && ENT('unit').filter((e) => e.alive && e.kind === 'unit' && e.team === team.id && AI_RES_UNITS[id].includes(e.type)).length >= (AI_RES_MIN[id] || 2));
// The Soviet computer's Command Carrier (Round 13): it keeps one (bought once it has an infantry group, and again two minutes after one
// is lost) and gives it to its largest group of infantry (CAR_GROUP or more within the carrier's aura of each other; the same group
// kept while CAR_KEEP of it live). It drives to the group and sets up (DEPLOY) when the group has stopped near it; when the group moves
// off, it packs up (a move order: moveUnit packs a carrier first) and follows. It has no weapon, so the waves never take it.
const CAR_GROUP = 4, CAR_KEEP = 3, CAR_NEAR = 2.5 * CELL, CAR_LOOK = 8;
function aiCarrier(team) {
  if (team.faction !== 'soviets' || !aiOf(team).planner) return;
  const mine = unitsOf(team.id), car = mine.find((u) => u.type === 'ccar');
  // (round 15: soldiers in a house, or on their way into one, are left out: the aura does not reach them (world.js), and on Crossroads
  // Village the carrier set up beside full houses with nobody outside to heal)
  const outside = (u) => !u.inHouse && u.order.type !== 'garrison';
  const inf = mine.filter((u) => u.cls === 'inf' && !u.def.harvester && u.def.weapon && outside(u));
  if (!car) {
    if (team.carLost === undefined && team.carHad) team.carLost = G.t;
    const vq = team.queues.vehicle, wait = team.carLost !== undefined && G.t - team.carLost < 120;
    const coming = vq.some((i) => i.type === 'ccar') || (G.doorQ || []).some((w) => w.team === team.id && w.type === 'ccar');   // (queued, or built and behind the factory door)
    if (!wait && !coming && available(team, 'ccar') && team.credits > UNIT_DEFS.ccar.cost + 600 && inf.length >= CAR_GROUP && vq.length < 3) {
      startProduction(team, 'ccar'); aiLog(team, 'carrier ordered', { inf: inf.length });
    }
    return;
  }
  team.carHad = true; team.carLost = undefined;
  if (car.order.type === 'repair' || car.manual) return;
  const R = carrierRadius(car);
  // The group (round 14: the most useful knot, not just the densest; in battles the densest was a still guard at home that never
  // needed healing): every CAR_LOOK s each knot of CAR_GROUP or more infantry within the aura is scored, 1 a soldier, +2 a wounded one,
  // +2 one out of the base, +1 one staged for a wave; it changes group when another scores half as much again (and 2 more).
  const score = (g) => g.reduce((s, u) => s + 1 + (u.hp < u.maxHp * 0.9 ? 2 : 0) + (inBase(team, u) ? 0 : 2) + (u.staged ? 1 : 0), 0);
  let grp = (car.aiGrp || []).map((id) => G.byId.get(id)).filter((u) => u && u.alive && u.team === team.id && outside(u));
  if (grp.length < CAR_KEEP || G.t >= (car.aiLookT || 0)) {
    car.aiLookT = G.t + CAR_LOOK;
    let best = null, bs = 0;
    for (const a of inf) { const g = inf.filter((b) => dist(a, b) <= R); if (g.length < CAR_GROUP) continue; const sc = score(g); if (sc > bs) { bs = sc; best = g; } }
    const cur = grp.length >= CAR_KEEP ? score(grp) : 0;
    if (best && (!cur || bs > cur * 1.5 + 2)) { grp = best; car.aiGrp = grp.map((u) => u.id); car.aiSwitch = (car.aiSwitch || 0) + 1; }
    else if (!cur) { grp = []; car.aiGrp = []; }
  }
  if (!grp.length) {
    // (round 15: no group left outside (all in houses, dead or gone): a carrier set up away from the base packs up and goes home, where
    // the next wave gathers, instead of staying set up by an empty street)
    if ((car.depWant || car.setup > 0) && !inBase(team, car)) {
      const h = scatterSpot(team); commandMove([car], h.x, h.y); car.aiHome = (car.aiHome || 0) + 1; aiLog(team, 'carrier home', {});
    }
    return;
  }
  const cx = grp.reduce((t, u) => t + u.x, 0) / grp.length, cy = grp.reduce((t, u) => t + u.y, 0) / grp.length;
  const moving = grp.filter((u) => u.dest || u.needPath).length >= grp.length / 2;
  const far = Math.hypot(car.x - cx, car.y - cy) > CAR_NEAR;
  const set = car.depWant || car.setup > 0;
  if (moving || far) {
    // follow: a move order (packs up first); a new one only when the group has gone on another cell and a half
    const g = car.aiGo;
    if (set || !g || Math.hypot(g.x - cx, g.y - cy) > 1.5 * CELL || (!car.dest && far)) {
      car.aiGo = { x: cx, y: cy };
      if (far || set) { commandMove([car], cx, cy); car.aiPacks = (car.aiPacks || 0) + (set ? 1 : 0); if (set) aiLog(team, 'carrier pack', { n: grp.length }); }
    }
  } else if (!set && !car.dest && !car.needPath) {
    commandDeploy([car]); car.aiDeploys = (car.aiDeploys || 0) + 1; aiLog(team, 'carrier deploy', { n: grp.length });
  }
}
function aiResearch(team, c, money) {
  if (!aiOf(team).planner) return;
  const floor = team.diffKey === 'hard' || G.diffKey === 'hard' ? 1000 : 1500;
  for (const id of AI_RESEARCH[team.faction] || []) {
    const u = UPGRADES[id];
    if (!u || u.test || money < (u.cost >= 1500 ? 2500 : floor) || !aiResUseful(team, id)) continue;
    if (canResearch(team, id)) { startResearch(team, id); money -= u.cost; }
  }
}

// --- General Rank (rank.js) for the computer -----------------------------------------------------------------------------------
// Each faction's command build, in order (tiers repeat the id; a step its rank does not allow yet keeps the point for it): one doctrine
// for each rank as it comes, the capstones at rank 5, then what is left.
const AI_GENERAL = {   // (2026-12-12: a choice at every rank; the order follows the ranks so no point waits long)
  allies: ['lightarmor', 'logistics', 'airstrike', 'composite', 'sniper', 'heavybomb', 'suppress', 'airstrike', 'para', 'drills', 'aces', 'rangefind', 'airstrike', 'para'],
  soviets: ['siege', 'ironwill', 'barrage', 'hulls', 'carpet', 'saturate', 'barrage', 'erepair', 'massprod', 'assault', 'agitprop', 'barrage'],
  rebels: ['fieldshop', 'rapid', 'tunnel', 'undergr', 'fwdexit', 'screen', 'tunnel', 'salvage', 'scrapplate', 'recruit', 'siegecrews', 'mobvets', 'seize', 'tunnel', 'salvage'],
};
// Every 2 s (rank.js updateGen): spend a point when one can go, then use the General Rank powers that are ready. (The Airfield powers
// keep their own logic above: aiStrike, bomb, cas, para.)
function aiGeneral(team) {
  if (!genActive(team) || team.out) return;
  const g = genOf(team);
  // The plan in order, each entry one more tier of its id: the first step not yet taken is the next; locked by rank, the point is kept.
  if (g.pts > 0) {
    const want = {};
    for (const id of AI_GENERAL[team.faction] || []) {
      want[id] = (want[id] || 0) + 1;
      if (genTier(team, id) >= want[id]) continue;
      // (a power whose building this computer never builds is passed over: the Rebels' computer makes no Route Posts, so Tunnel
      // Reinforcements and Forward Exit, which need a linked pair, would be points thrown away; found by the timing runs, round 2)
      const n = genNode(team, id);
      if (!n) continue;   // (not in this battle's tree: Vehicle Seizure outside its test scenario)
      if (n.power && powerNeeds(n.power) === 'route' && !powerBase(team, n.power)) continue;
      if (!genBlock(team, id)) { spendPoint(team, id); aiLog(team, 'general', { id, rank: g.rank }); }
      break;
    }
  }
  const foe = enemyOf(team);
  const mine = unitsOf(team.id).filter((u) => !isAirborne(u) && !u.def.scripted);
  const try_ = (key, x, y) => powerReady(team, key) && launchPower(team, key, x, y) && aiLog(team, 'power', { key });
  for (const key of ['barrage', 'saturate']) if (powerReady(team, key)) { const t = aiPowerTarget(team, true); if (t) try_(key, t.x, t.y); }
  for (const key of ['erepair', 'fieldshop']) if (powerReady(team, key)) {
    const hurt = mine.filter((u) => u.cls === 'veh' && u.hp < u.maxHp * 0.6);
    let best = null, bn = 0;
    for (const u of hurt) { const n = hurt.filter((o) => Math.hypot(o.x - u.x, o.y - u.y) < POWERS[key].r).length; if (n > bn) { bn = n; best = u; } }
    if (best && bn >= (key === 'erepair' ? 2 : 1)) try_(key, best.x, best.y);
  }
  if (powerReady(team, 'suppress') && foe) {
    const defs = knownStructures(team.id, foe.id).filter((b) => b.def.defense && b.def.weapon);
    let best = null, bn = 0;
    for (const b of defs) {
      const near = mine.filter((u) => Math.hypot(u.x - b.x, u.y - b.y) < CELL * 12).length;   // only while its army is going in
      const n = defs.filter((o) => Math.hypot(o.x - b.x, o.y - b.y) < POWERS.suppress.r).length;
      if (near >= 4 && n > bn) { bn = n; best = b; }
    }
    if (best) try_('suppress', best.x, best.y);
  }
  if (powerReady(team, 'tunnel') && foe && foe.start) {
    const fx = (foe.start.cx + 0.5) * CELL, fy = (foe.start.cy + 0.5) * CELL;
    const p = buildingsOf(team.id).filter((b) => b.def.route && b.buildT >= 1 && b.sellT <= 0).sort((a, b) => Math.hypot(a.x - fx, a.y - fy) - Math.hypot(b.x - fx, b.y - fy))[0];
    if (p) try_('tunnel', p.x, p.y);
  }
  if (powerReady(team, 'screen')) {
    const go = mine.filter((u) => u.order && (u.order.type === 'attackMove' || u.order.type === 'hunt') && !u.target);
    const lead = go.find((u) => go.filter((o) => Math.hypot(o.x - u.x, o.y - u.y) < POWERS.screen.r).length >= 3);
    if (lead) try_('screen', lead.x, lead.y);
  }
  if (powerReady(team, 'fwdexit') && foe && foe.start) {
    // ahead of its army: the unit nearest the enemy's base, a few cells back toward home
    const fx = (foe.start.cx + 0.5) * CELL, fy = (foe.start.cy + 0.5) * CELL, u = mine.sort((a, b) => Math.hypot(a.x - fx, a.y - fy) - Math.hypot(b.x - fx, b.y - fy))[0];
    if (u && Math.hypot(u.x - fx, u.y - fy) < CELL * 40) {
      for (let r = 2; r < 8; r++) for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2, x = u.x + Math.cos(a) * r * CELL, y = u.y + Math.sin(a) * r * CELL, d = BUILD_DEFS.route;
        if (fwdSpotOk(team, Math.floor(x / CELL - d.w / 2 + 0.5), Math.floor(y / CELL - d.h / 2 + 0.5))) { try_('fwdexit', x, y); return; }
      }
    }
  }
}
