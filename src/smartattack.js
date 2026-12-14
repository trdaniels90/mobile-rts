'use strict';
// ---------------------------------------------------------------------------
// Smart Area Attack (orders, both modes; branch claude/aftermath-smart-attack, not released, Taylor decides)
// ---------------------------------------------------------------------------
// Hold the right mouse button and drag over enemies (ui.js): the selected units share out the enemies inside by what each can
// actually do to them. It is an order, not a bonus: each unit is given an ordinary attack order (commandAttack) on one target,
// so movement, reach, cliffs, ships' water and aircraft sorties are the game's own; nothing hits harder, further or faster.
//
// How a unit's choice is scored (saaScore), from the data alone (data.js weapons and WARHEADS; no table of unit types):
//   damage a second  = for each weapon the unit can use on that target (canHit: ground, air, helicopters only, submarines...),
//                      dmg x burst x the warhead against the target's armour (armorOf) / reload, with veterancy (VET.fire,
//                      VET.reload) and research (researchFx 'dmg', and 'fire' for flame weapons) as the game applies them;
//                      a Specialist's charges count against structures. The better weapon counts.
//   specialisation   = that, over the unit's best against any kind of target: a rifle against a tank is 7% of its best, so
//                      it is left out (under SAA.minEff); an anti-armour rocket against a rifleman is 30%: allowed, but low.
//   worth            = the target's cost, raised by its threat to the selected army (its weapons against their armour).
//   score            = damage a second x worth / health still to take (after damage already promised to it, SAA.horizon s),
//                      x specialisation, / (1 + seconds to get in reach / 3), more for splash where others stand near it,
//                      less for a shot a cliff blocks, much less for a target already promised its death (overkill: still
//                      allowed, so a dangerous target can draw focus fire), none for one this unit could not reach.
// Shared out greedily, pickiest units first (fewest targets they can hurt, then by id), each promise counted for the next.
// Deterministic: entity order by id, ties to the lower id, no randomness, so the host, a server and a replay agree.
//
// After the order: a unit whose target dies, hides, leaves the engagement area (its box plus SAA.leash) or cannot be reached
// (no progress for SAA.stuck s) takes the next best still there; every SAA.recheck s a unit not yet firing may switch, only
// for a target SAA.hyst times better. When none is left for it, the order ends: it holds where it is (a Guard order, as after
// a normal attack), never a hunt across the map. Any new order replaces it.
//
// Review Round 2 (section 9):
//   A  Unreachable: "no progress" is not getting nearer while out of reach, AND not firing while in reach (a cliff in the
//      way, a target inside an artillery piece's minimum range, a shot the game will not take): after SAA.stuck s the target
//      is banned for that unit for SAA.ban s and it takes the next; with none left its order ends. Never a retry loop.
//   B  A ban belongs to one unit in one engagement (u.saaBan = { a: engagement id, t: { target id: until } }): a new Smart
//      Area Attack order is a new engagement, and nothing banned before counts in it.
//   C  Secondary weapons (world.js updateUnit): a second weapon fires at the unit's target when it can hit it, else at what
//      is within its own reach and seen (acquire), from where the unit stands. It never changes the unit's target, never
//      moves it and never adds a target to the engagement: defensive fire only.
//   D  Selected units with nothing there they can hurt (anti-aircraft and only ground targets, artillery with every target
//      inside its minimum range and no way to step back, a gun that cannot move and nothing in reach): an offensive order
//      they were on (attack, hunt, attack-move, an earlier area attack) is called off and they hold where they are, the
//      player's (res.held). A move, a guard or a repair they were on is left alone. Unarmed units (transports, Engineers,
//      radar and repair vehicles, Ore Trucks) are never part of the order and keep doing what they did.
//   E  An engagement is plain data in G.saa[id]; a unit's order carries the id (order.area), never the object, so a save,
//      a replay or an online copy needs no shared reference. An engagement nobody is on any more is dropped.
//
// Fairness: only enemies the side may see (saaEligible: explored ground, known structures, not hidden by camouflage, a Convoy
// Screen or the sea) count, on the host as on the screen; a guest's list is checked again by the host.
const SAA = { horizon: 4, minEff: 0.12, leash: CELL * 6, recheck: 3, hyst: 1.5, commit: 2.5, stuck: 8, ban: 30, overkill: 0.25 };
// The engagement a unit's order belongs to (G.saa: plain data by id), or null.
const saaOf = (u) => (u && u.order && u.order.area && G.saa && G.saa[u.order.area]) || null;

// An enemy the side may pick: alive, hostile, seen (units on its explored ground, structures it knows), not hidden.
function saaEligible(side, e) {
  if (!e || !e.alive || (e.kind !== 'unit' && e.kind !== 'bld') || e.team === undefined || !hostile(side, e.team)) return false;
  if (e.sellT > 0 || e.inHouse || e.chute > 0 || (e.def && e.def.scripted && e.kind === 'unit' && !isAirborne(e))) return false;
  return sideSees(side, e);   // (world.js: the one visibility rule)
}
const saaWeapons = (u) => [u.def.weapon, u.def.weapon2].filter(Boolean);
// What the game multiplies a weapon's damage by for this unit: veterancy, and research (a flame weapon's 'fire'; any 'dmg').
function saaDmgMul(u, w) {
  const team = G.teams[u.team];
  let m = VET.fire[u.rank || 0] || 1;
  const r = (typeof researchFx === 'function' && team ? researchFx(team, u.type, 'dmg') + (w.wh === 'FIRE' ? researchFx(team, u.type, 'fire') : 0) : 0);
  return m * (1 + r);
}
// Damage a second of one weapon at one target, 0 if it cannot hurt it.
function saaWeaponDps(u, w, t) {
  if (!w || !canHit(w, t)) return 0;
  const mult = (WARHEADS[w.wh] || {})[armorOf(t)] || 0;
  if (!mult) return 0;
  if (u.def.naval && !shipReach(u, t, w)) return 0;
  return w.dmg * mult * (w.burst || 1) * saaDmgMul(u, w) / Math.max(0.05, w.rof * (VET.reload[u.rank || 0] || 1));
}
const SAA_DEMO = 10;   // a Specialist's charge: a structure gone in about this many seconds (walk up, plant, fuse)
// A unit's damage a second at a target and the weapon that decides its reach (the stronger one). A vehicle's two weapons
// reload apart and fire together (world.js updateUnit: weapon2's own cd2), so they add up; a soldier has one launcher for
// both (they share a reload): the better one. Kept for the step in saaMemo (research and rank change between steps only).
let saaMemo = null;   // (only while an order is shared out or the manager runs: saaMemoRun)
function saaMemoRun(f) { const was = saaMemo; if (!was) { saaMemo = { rows: new Map(), kinds: new Map(), heights: new Map() }; standHCache = new Map(); } try { return f(); } finally { if (!was) { saaMemo = null; standHCache = null; } } }
// The memo's row for a unit: shared by every unit of its kind (found by the unit itself after the first look).
function saaRow(u) {
  let m = saaMemo.rows.get(u);
  if (m) return m;
  const k = saaKind(u);
  m = saaMemo.kinds.get(k);
  if (!m) saaMemo.kinds.set(k, (m = { dps: new Map(), best: -1 }));
  saaMemo.rows.set(u, m);
  return m;
}
// (Two units of one type, rank and side do the same damage to a target: worked out once for them all. A ship's reach
// depends on where it floats, so ships are kept apart.)
const saaKind = (u) => (u.def.naval ? 'n' + u.id : u.type + '/' + (u.rank || 0) + '/' + u.team);
function saaDps(u, t) {
  let m = null, r;
  if (saaMemo) { m = saaRow(u).dps; r = m.get(t.id); if (r) return r; }
  let best = 0, bw = null, sum = 0;
  for (const w of saaWeapons(u)) { const d = saaWeaponDps(u, w, t); sum += d; if (d > best) { best = d; bw = w; } }
  if (u.cls !== 'inf') best = Math.max(best, sum);
  if (u.def.demo && t.kind === 'bld' && !t.c4T) { const d = t.hp / SAA_DEMO; if (d > best) { best = d; bw = null; } }
  r = { dps: best, w: bw };
  if (m) m.set(t.id, r);
  return r;
}
// The unit's best damage a second against any kind of target its weapons are made for (the yardstick for specialisation).
const SAA_CLASSES = ['inf', 'light', 'heavy', 'bld', 'air'];
function saaBestDps(u) {
  const row = saaMemo && saaRow(u);
  if (row && row.best >= 0) return row.best;
  let best = 0;
  const per = {};
  for (const w of saaWeapons(u)) for (const c of SAA_CLASSES) {
    if (c === 'air' ? !w.air : w.ground === false || w.subOnly || (c === 'inf' && w.noInf) || (w.naval && c !== 'light' && c !== 'heavy' && c !== 'bld')) continue;
    if (w.tanksOnly && c !== 'heavy' && c !== 'light') continue;
    const mult = (WARHEADS[w.wh] || {})[c] || 0, d = w.dmg * mult * (w.burst || 1) * saaDmgMul(u, w) / Math.max(0.05, w.rof * (VET.reload[u.rank || 0] || 1));
    best = Math.max(best, d);
    if (u.cls !== 'inf') { per[c] = (per[c] || 0) + d; best = Math.max(best, per[c]); }   // (a vehicle's weapons together, as saaDps)
  }
  if (u.def.demo) best = Math.max(best, 400 / SAA_DEMO);
  if (row) row.best = best;
  return best;
}
// A unit that takes part: armed (or a Specialist), on the ground or in the air, not a harvester or a scripted plane.
const saaCombat = (u) => u.alive && u.kind === 'unit' && !u.def.harvester && !u.def.scripted && !u.inHouse && !(u.chute > 0) && (saaWeapons(u).length > 0 || !!u.def.demo);
const saaSpeed = (u) => Math.max(1, (u.def.speed || 0) * (VET.speed[u.rank || 0] || 1));
const saaRange = (u, w) => (w ? wRange(u, w) : CELL);
// A target's threat to the army given the order: its best damage a second against their armour, averaged over them.
// (Worked out once for each kind of target against each kind of unit in the army: armyKinds from saaArmyKinds.)
function saaArmyKinds(army) {
  const m = new Map();
  for (const u of army) { const k = u.type + (isAirborne(u) ? '/a' : '') + (u.def.sub && !u.exposed ? '/s' : ''); const g = m.get(k); if (g) g.n++; else m.set(k, { u, n: 1 }); }
  return Array.from(m.values());
}
function saaThreat(t, kinds, total) {
  const ws = t.def ? [t.def.weapon, t.def.weapon2].filter(Boolean) : [];
  if (!ws.length || !total) return 0;
  let sum = 0;
  for (const { u, n } of kinds) {
    let b = 0;
    for (const w of ws) { if (!canHit(w, u)) continue; const m = (WARHEADS[w.wh] || {})[armorOf(u)] || 0; b = Math.max(b, w.dmg * m * (w.burst || 1) / Math.max(0.05, w.rof)); }
    sum += b * n;
  }
  return sum / total;
}
// The engagement: the targets picked, the area they stood in (with SAA.leash round it), worth and threat of each.
function saaArea(side, targets, army) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const t of targets) { x0 = Math.min(x0, t.x); y0 = Math.min(y0, t.y); x1 = Math.max(x1, t.x); y1 = Math.max(y1, t.y); }
  const kinds = saaArmyKinds(army), byDef = new Map();
  const threat = targets.map((t) => { let v = byDef.get(t.def); if (v === undefined) byDef.set(t.def, (v = saaThreat(t, kinds, army.length))); return v; }), tmax = Math.max(1e-6, ...threat);
  const worth = {};
  targets.forEach((t, i) => { worth[t.id] = Math.max(25, t.def.cost || 100) * (1 + 0.5 * threat[i] / tmax); });
  const A = { id: G.nextAreaId = (G.nextAreaId || 0) + 1, side, ids: targets.map((t) => t.id), worth,
    x0: Math.round(x0 - SAA.leash), y0: Math.round(y0 - SAA.leash), x1: Math.round(x1 + SAA.leash), y1: Math.round(y1 + SAA.leash), t0: G.t };
  (G.saa || (G.saa = {}))[A.id] = A;
  return A;
}
// world.js distTo's own rule (edge of a structure, half a unit's radius off, high ground as if nearer), for the scoring's
// tens of thousands of pairs in a big order: a plain square root, and each height looked up once (standHCache).
function saaDist(u, t, ha, he) {   // (ha, he: the two standing heights, when the caller has them)
  let d;
  if (t.kind === 'bld') {
    const x0 = t.cx * CELL, y0 = t.cy * CELL, dx = Math.max(x0 - u.x, 0, u.x - (x0 + t.w * CELL)), dy = Math.max(y0 - u.y, 0, u.y - (y0 + t.h * CELL));
    d = Math.sqrt(dx * dx + dy * dy);
  } else { const dx = u.x - t.x, dy = u.y - t.y; d = Math.max(0, Math.sqrt(dx * dx + dy * dy) - (t.def.r || 0) * 0.5); }
  if (G.hgt) {
    if (ha === undefined) { ha = standH(u); he = standH(t); }
    if (ha !== null && he !== null) { const r = Math.max(-1, Math.min(1, (ha - he) / HG_MAX)); d /= r > 0 ? 1 + HG_DOWN * r : 1 + HG_UP * r; }
  }
  return d;
}
const saaInside = (A, t) => t.x >= A.x0 && t.x <= A.x1 && t.y >= A.y0 && t.y <= A.y1;
function saaValid(A, u, t) {
  return !!t && t.alive && saaEligible(A.side, t) && saaInside(A, t) && !(u.saaBan && u.saaBan.a === A.id && u.saaBan.t[t.id] > G.t);
}
// Score of one unit against one target (0: not this one). promised: damage already promised to it (this horizon).
// floor: the best score found so far: the costlier checks (splash, cliffs) are skipped once this one cannot beat it.
function saaScore(u, t, A, best, promised, candidates, near, floor = 0, row = null, ha, he) {
  const { dps, w } = (row && row.dps.get(t.id)) || saaDps(u, t);   // (row: the unit's memo row, from saaPick)
  if (dps <= 0 || best <= 0) return 0;
  const eff = dps / best;
  if (eff < SAA.minEff) return 0;
  const reach = saaRange(u, w), d = saaDist(u, t, ha, he);
  if (w && w.minRange && d < w.minRange) return 0;
  const travel = Math.max(0, d - reach) / saaSpeed(u);
  if (travel > 0 && !u.def.speed) return 0;   // (cannot move: only what is in reach)
  // Health still to take: the less, the sooner it is out of the fight (down to a fifth of its health). One already promised
  // its death counts at full health and then a quarter (SAA.overkill): taken only when nothing else is worth more.
  const hp = Math.max(1, t.hp), left = hp - (promised || 0);
  let s = dps * (A.worth[t.id] || 100) / (left > 0 ? Math.max(left, hp * 0.2) : hp) * eff / (1 + travel / 3);
  if (left <= 0) s *= SAA.overkill * Math.min(1, hp / promised);   // (the more already promised past its death, the less)
  if (w && w.splash && candidates) s *= 1 + 0.3 * Math.min(saaNear(t, w.splash, candidates, near), 6);   // splash: others round it
  if (s <= floor) return s;
  if (w && d <= reach && !clearShot(u, t, w)) s *= 0.5;   // behind a cliff: it must go round
  return s;
}
// How many other ground units of the list stand within r of t (kept in `near` for the call: splash radius and target).
function saaNear(t, r, list, near) {
  const k = t.id * 4096 + Math.round(r);
  let n = near ? near.get(k) : undefined;
  if (n !== undefined) return n;
  n = 0;
  for (const o of list) if (o !== t && o.alive && o.kind === 'unit' && !isAirborne(o) && Math.abs(o.x - t.x) < r && Math.abs(o.y - t.y) < r) n++;
  if (near) near.set(k, n);
  return n;
}
function saaPick(u, A, cands, promised, best, near, all) {
  let bt = null, bs = 0;
  const row = saaMemo ? saaRow(u) : null;
  // (each list's standing heights, looked up once for the run: the unit's own once for the call)
  let hs = null, ha;
  if (saaMemo && G.hgt) { hs = saaMemo.heights.get(cands); if (!hs) saaMemo.heights.set(cands, (hs = cands.map(standH))); ha = standH(u); }
  for (let i = 0; i < cands.length; i++) {
    const t = cands[i], s = hs ? saaScore(u, t, A, best, promised.get(t.id), all || cands, near, bs, row, ha, hs[i]) : saaScore(u, t, A, best, promised.get(t.id), all || cands, near, bs, row);
    if (s > bs + 1e-9) { bs = s; bt = t; }
  }
  return { t: bt, s: bs };
}
function saaAssign(u, t, A) {
  commandAttack([u], t);
  if (u.order.type !== 'attack' || u.order.target !== t) return false;
  // A direct order (Round 4 PC feedback #1): no Auto Dispatch lane (the sideways offset a wave's units keep on the way in) and
  // no wave pace (a wave's units each walk a little under their speed so the wave strings out): straight in at the unit's speed.
  u.lane = 0; u.paceMul = 1;
  u.order.area = A.id; u.saaT = u.saaT0 = G.t; u.saaD = distTo(u, t); u.saaProg = G.t; u.saaShots = u.shots || 0;
  if (u.saaBan && u.saaBan.a !== A.id) u.saaBan = null;   // (bans end with their engagement)
  return true;
}

// The order: units (the side's own, checked by the online host's applyCommand), targets (the enemies the player swept over).
// Returns { units, targets, assigned, kept } for the screen's feedback.
function commandAreaAttack(units, targets) { return saaMemoRun(() => saaOrder(units, targets)); }
function saaOrder(units, targets) {
  const res = { units: 0, targets: 0, assigned: 0, kept: 0, held: 0 };
  if (!Array.isArray(units) || !units.length || !Array.isArray(targets)) return res;
  const side = units[0].team;
  // Armed transports and support vehicles (world.js combatRole) do not take a share when fighting units are part of the order:
  // they keep doing what they did, like the unarmed. Ordered on their own, the order is plainly meant for them.
  let army = units.filter((u) => u.team === side && saaCombat(u)).sort((a, b) => a.id - b.id);
  if (!G.teams[side].isAI && army.some(offensive)) army = army.filter(offensive);
  const tg = Array.from(new Set(targets)).filter((t) => saaEligible(side, t)).sort((a, b) => a.id - b.id);
  res.units = army.length; res.targets = tg.length;
  if (!army.length || !tg.length) return res;
  // (D) Nothing here for this one: an offensive order it was on is called off; it holds where it is. Anything else it keeps.
  const standBy = (u) => {
    res.kept++;
    const o = u.order, off = o.type === 'attack' || o.type === 'hunt' || (o.type === 'guard' && o.amove);
    if (!off || G.teams[u.team].isAI) return;
    u.target = null; u.focus = null; u.huntTarget = null;
    if (u.cls === 'air') { setGuard(u); u.order.pad = true; } else setGuard(u, u.x, u.y);
    u.staged = false; takeOver(u, 'guard'); res.held++;
  };
  const A = saaArea(side, tg, army);
  // Pickiest first: the fewest targets each can hurt, then by id.
  // (what it can hurt: worth it against its best, and reachable for one that cannot move)
  const can = (u, t, best) => { const { dps, w } = saaDps(u, t); return dps > 0 && dps / best >= SAA.minEff && (!!u.def.speed || saaDist(u, t) <= saaRange(u, w)); };
  // (how many it can hurt: the same for every unit of a kind that can move, so counted once a kind; a gun that cannot
  // move counts what is in its own reach)
  const count = (u, best) => { let n = 0; if (best > 0) for (const t of tg) if (can(u, t, best)) n++; return n; };
  const info = army.map((u) => {
    const best = saaBestDps(u);
    if (!u.def.speed || !saaMemo) return { u, best, n: count(u, best) };
    const row = saaRow(u);
    if (row.n === undefined) { row.list = best > 0 ? tg.filter((t) => can(u, t, best)) : []; row.n = row.list.length; }
    return { u, best, n: row.n, list: row.list };
  });
  info.sort((a, b) => a.n - b.n || a.u.id - b.u.id);
  const promised = new Map(), near = new Map();
  for (const { u, best, n, list } of info) {
    if (!n) { standBy(u); continue; }   // nothing there it can hurt
    // (scored against the targets its kind can hurt; splash still counts every target round the one aimed at)
    const { t } = saaPick(u, A, list || tg, promised, best, near, tg);
    if (!t || !saaAssign(u, t, A)) { standBy(u); continue; }
    promised.set(t.id, (promised.get(t.id) || 0) + saaDps(u, t).dps * SAA.horizon);
    res.assigned++;
  }
  return res;
}
// The next target for a unit of an engagement, or the order's end (it holds where it is). true while it goes on.
// E: the engagement's state for this step (saaState), when the manager has it.
function saaNext(u, E) {
  const A = saaOf(u);
  if (!A) return false;
  E = E || saaState(A);
  const cands = E.cands.filter((t) => saaValid(A, u, t));
  const old = u.order.target;
  if (old && E.promised.has(old.id)) E.promised.set(old.id, E.promised.get(old.id) - saaDps(u, old).dps * SAA.horizon);
  const { t } = cands.length ? saaPick(u, A, cands, E.promised, saaBestDps(u), E.near) : { t: null };
  if (t && saaAssign(u, t, A)) { E.promised.set(t.id, (E.promised.get(t.id) || 0) + saaDps(u, t).dps * SAA.horizon); return true; }
  if (u.cls === 'air') setGuard(u); else setGuard(u, u.x, u.y);
  return false;
}
// A designated enemy already in reach of u (not its target t), taken over at once (saaManage). true if it took one.
function saaInReach(u, A, E, t, id) {
  const best = saaBestDps(u);
  if (best <= 0) return false;
  let bt = null, bd = Infinity, bw = null;
  for (const x of E.cands) {
    if (x === t || !saaValid(A, u, x)) continue;
    const { dps, w } = saaDps(u, x);
    if (dps <= 0 || dps / best < 0.5) continue;
    const d = saaDist(u, x);
    if (d > saaRange(u, w) || (w && w.minRange && d < w.minRange) || d >= bd) continue;
    bt = x; bd = d; bw = w;
  }
  if (!bt || (bw && !clearShot(u, bt, bw))) return false;
  const pr = E.promised;
  if (t && pr.has(t.id)) pr.set(t.id, pr.get(t.id) - saaDps(u, t).dps * SAA.horizon);
  if (!saaAssign(u, bt, A)) { if (t) pr.set(t.id, (pr.get(t.id) || 0) + saaDps(u, t).dps * SAA.horizon); return false; }
  pr.set(bt.id, (pr.get(bt.id) || 0) + saaDps(u, bt).dps * SAA.horizon);
  return true;
}
// An engagement's state for one step: its live candidates, the damage its units have promised each, splash counts.
function saaState(A, members) {
  const cands = [];
  for (const id of A.ids) { const t = G.byId.get(id); if (t && t.alive && saaEligible(A.side, t) && saaInside(A, t)) cands.push(t); }
  const promised = new Map();
  for (const u of members || G.entities) {
    if (!u.alive || u.kind !== 'unit' || !u.order || u.order.area !== A.id || u.order.type !== 'attack' || !u.order.target) continue;
    const t = u.order.target;
    promised.set(t.id, (promised.get(t.id) || 0) + saaDps(u, t).dps * SAA.horizon);
  }
  return { cands, promised, near: new Map() };
}
// Each step (world.js update, before the units move; the host only): keep every engagement's units on a target worth it.
// Every SAA_TICK s; a unit looks for a better target every SAA.recheck s, spread over the units (by id) so a big order does
// not have everyone thinking in the same step.
const SAA_TICK = 0.25;
function saaStep(dt) {
  if (G.remote) return;
  // (the manager's clock is part of the battle, G.saaT: saved with it, new with every world, so a loaded game goes on exactly
  // as it would have and nothing carries over from one match to the next. Round 3, section 9.)
  if ((G.saaT = (G.saaT || 0) + dt) < SAA_TICK) return;
  G.saaT = 0;
  saaMemoRun(saaManage);
}
function saaManage() {
  const groups = new Map();
  for (const u of G.entities) {
    if (!u.alive || u.kind !== 'unit' || !u.order || !u.order.area || u.order.type !== 'attack') continue;
    let g = groups.get(u.order.area);
    if (!g) groups.set(u.order.area, (g = []));
    g.push(u);
  }
  // (E) Engagements nobody is on any more go (a second's grace: the order that made one assigns its units in the same step).
  if (G.saa) for (const id in G.saa) if (!groups.has(+id) && G.t - G.saa[id].t0 > 1) delete G.saa[id];
  const slot = Math.round(G.t / SAA_TICK), slots = Math.round(SAA.recheck / SAA_TICK);
  for (const [id, units] of groups) {
    const A = G.saa && G.saa[id];
    if (!A) { for (const u of units) { if (u.cls === 'air') setGuard(u); else setGuard(u, u.x, u.y); } continue; }   // (its engagement is not there: the order ends)
    const E = saaState(A, units);
    for (const u of units) {
      if (u.order.area !== id) continue;   // (its order changed this step)
      const t = u.order.target;
      if (!saaValid(A, u, t)) { saaNext(u, E); continue; }
      // (A) No progress for SAA.stuck s: out of reach and not getting nearer (water, a wall of cliffs), or in reach and not
      // firing (a cliff in the way, inside a minimum range). Banned for this unit in this engagement, and the next one.
      const d = distTo(u, t), w = saaDps(u, t).w;
      const moved = d < (u.saaD || Infinity) - CELL, inReach = d <= saaRange(u, w), firing = inReach && ((u.shots || 0) !== (u.saaShots || 0) || u.plantT > 0);   // (a shot since the last look, or a charge being laid)
      u.saaShots = u.shots || 0;
      if (moved) u.saaD = d;
      if (moved || firing) u.saaProg = G.t;
      else if (G.t - (u.saaProg ?? G.t) > SAA.stuck) {
        if (!u.saaBan || u.saaBan.a !== id) u.saaBan = { a: id, t: {} };
        u.saaBan.t[t.id] = G.t + SAA.ban; saaNext(u, E); continue;
      }
      // Out of reach of its own target with another designated enemy already in reach (Round 4 PC feedback #1): that one now,
      // rather than walking past it (it stops and fires; the far one is someone else's or the next). Only a target it hurts at
      // half its best or better, not inside a dead zone, and with a clear shot.
      if (!inReach && u.def.speed && saaInReach(u, A, E, t, id)) continue;
      // Now and then (its turn: id spread over the recheck time): a much better target, once committed SAA.commit s; one
      // already firing at its target keeps at it.
      if ((u.id + slot) % slots || G.t - (u.saaT0 || 0) < SAA.commit || (inReach && u.fireT > 0)) continue;
      const cands = E.cands.filter((x) => saaValid(A, u, x)), best = saaBestDps(u);
      const pr = E.promised, mine = saaDps(u, t).dps * SAA.horizon;
      pr.set(t.id, (pr.get(t.id) || 0) - mine);   // (judged without its own promise)
      const cur = saaScore(u, t, A, best, pr.get(t.id), cands, E.near), nb = saaPick(u, A, cands, pr, best, E.near);
      if (nb.t && nb.t !== t && nb.s > cur * SAA.hyst && saaAssign(u, nb.t, A)) pr.set(nb.t.id, (pr.get(nb.t.id) || 0) + saaDps(u, nb.t).dps * SAA.horizon);
      else pr.set(t.id, (pr.get(t.id) || 0) + mine);
    }
  }
}
