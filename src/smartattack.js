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
// a normal attack), never a hunt across the map. Any new order replaces it. Units that can hurt nothing there (no weapon,
// support vehicles, anti-aircraft with no aircraft) keep the orders they had.
//
// Fairness: only enemies the side may see (saaEligible: explored ground, known structures, not hidden by camouflage, a Convoy
// Screen or the sea) count, on the host as on the screen; a guest's list is checked again by the host.
const SAA = { horizon: 4, minEff: 0.12, leash: CELL * 6, recheck: 3, hyst: 1.5, commit: 2.5, stuck: 8, overkill: 0.25 };

// An enemy the side may pick: alive, hostile, seen (units on its explored ground, structures it knows), not hidden.
function saaEligible(side, e) {
  if (!e || !e.alive || (e.kind !== 'unit' && e.kind !== 'bld') || e.team === undefined || !hostile(side, e.team)) return false;
  if (e.sellT > 0 || e.inHouse || e.chute > 0 || (e.def && e.def.scripted && e.kind === 'unit' && !isAirborne(e))) return false;
  if (camoHidden(e, side)) return false;
  if (e.kind === 'bld') return knownTo(side, e);
  const f = G.fog[side];
  return !!f && !!f[cellOfPos(Math.max(0, Math.min(WORLD - 1, e.x)), Math.max(0, Math.min(WORLD - 1, e.y)))];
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
function saaMemoRun(f) { const was = saaMemo; if (!was) saaMemo = new Map(); try { return f(); } finally { if (!was) saaMemo = null; } }
function saaDps(u, t) {
  const key = saaMemo && u.id + ':' + t.id;
  let r = saaMemo && saaMemo.get(key);
  if (r) return r;
  let best = 0, bw = null, sum = 0;
  for (const w of saaWeapons(u)) { const d = saaWeaponDps(u, w, t); sum += d; if (d > best) { best = d; bw = w; } }
  if (u.cls !== 'inf') best = Math.max(best, sum);
  if (u.def.demo && t.kind === 'bld' && !t.c4T) { const d = t.hp / SAA_DEMO; if (d > best) { best = d; bw = null; } }
  r = { dps: best, w: bw };
  if (saaMemo) saaMemo.set(key, r);
  return r;
}
// The unit's best damage a second against any kind of target its weapons are made for (the yardstick for specialisation).
const SAA_CLASSES = ['inf', 'light', 'heavy', 'bld', 'air'];
function saaBestDps(u) {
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
  return best;
}
// A unit that takes part: armed (or a Specialist), on the ground or in the air, not a harvester or a scripted plane.
const saaCombat = (u) => u.alive && u.kind === 'unit' && !u.def.harvester && !u.def.scripted && !u.inHouse && !(u.chute > 0) && (saaWeapons(u).length > 0 || !!u.def.demo);
const saaSpeed = (u) => Math.max(1, (u.def.speed || 0) * (VET.speed[u.rank || 0] || 1));
const saaRange = (u, w) => (w ? wRange(u, w) : CELL);
// A target's threat to the army given the order: its best damage a second against their armour, averaged over them.
function saaThreat(t, army) {
  const ws = t.def ? [t.def.weapon, t.def.weapon2].filter(Boolean) : [];
  if (!ws.length || !army.length) return 0;
  let sum = 0;
  for (const u of army) {
    let b = 0;
    for (const w of ws) { if (!canHit(w, u)) continue; const m = (WARHEADS[w.wh] || {})[armorOf(u)] || 0; b = Math.max(b, w.dmg * m * (w.burst || 1) / Math.max(0.05, w.rof)); }
    sum += b;
  }
  return sum / army.length;
}
// The engagement: the targets picked, the area they stood in (with SAA.leash round it), worth and threat of each.
function saaArea(side, targets, army) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const t of targets) { x0 = Math.min(x0, t.x); y0 = Math.min(y0, t.y); x1 = Math.max(x1, t.x); y1 = Math.max(y1, t.y); }
  const threat = targets.map((t) => saaThreat(t, army)), tmax = Math.max(1e-6, ...threat);
  const worth = {};
  targets.forEach((t, i) => { worth[t.id] = Math.max(25, t.def.cost || 100) * (1 + 0.5 * threat[i] / tmax); });
  return { id: G.nextAreaId = (G.nextAreaId || 0) + 1, side, ids: targets.map((t) => t.id), worth,
    x0: Math.round(x0 - SAA.leash), y0: Math.round(y0 - SAA.leash), x1: Math.round(x1 + SAA.leash), y1: Math.round(y1 + SAA.leash), t0: G.t };
}
const saaInside = (A, t) => t.x >= A.x0 && t.x <= A.x1 && t.y >= A.y0 && t.y <= A.y1;
function saaValid(A, u, t) {
  return !!t && t.alive && saaEligible(A.side, t) && saaInside(A, t) && !(u.saaBan && u.saaBan[t.id] > G.t);
}
// Score of one unit against one target (0: not this one). promised: damage already promised to it (this horizon).
// floor: the best score found so far: the costlier checks (splash, cliffs) are skipped once this one cannot beat it.
function saaScore(u, t, A, best, promised, candidates, near, floor = 0) {
  const { dps, w } = saaDps(u, t);
  if (dps <= 0 || best <= 0) return 0;
  const eff = dps / best;
  if (eff < SAA.minEff) return 0;
  const reach = saaRange(u, w), d = distTo(u, t);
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
  const k = t.id + ':' + r;
  let n = near ? near.get(k) : undefined;
  if (n !== undefined) return n;
  n = 0;
  for (const o of list) if (o !== t && o.alive && o.kind === 'unit' && !isAirborne(o) && Math.abs(o.x - t.x) < r && Math.abs(o.y - t.y) < r) n++;
  if (near) near.set(k, n);
  return n;
}
function saaPick(u, A, cands, promised, best, near) {
  let bt = null, bs = 0;
  for (const t of cands) { const s = saaScore(u, t, A, best, promised.get(t.id), cands, near, bs); if (s > bs + 1e-9) { bs = s; bt = t; } }
  return { t: bt, s: bs };
}
function saaAssign(u, t, A) {
  commandAttack([u], t);
  if (u.order.type !== 'attack' || u.order.target !== t) return false;
  u.order.area = A; u.saaT = u.saaT0 = G.t; u.saaD = distTo(u, t); u.saaProg = G.t;
  return true;
}

// The order: units (the side's own, checked by the online host's applyCommand), targets (the enemies the player swept over).
// Returns { units, targets, assigned, kept } for the screen's feedback.
function commandAreaAttack(units, targets) { return saaMemoRun(() => saaOrder(units, targets)); }
function saaOrder(units, targets) {
  const res = { units: 0, targets: 0, assigned: 0, kept: 0 };
  if (!Array.isArray(units) || !units.length || !Array.isArray(targets)) return res;
  const side = units[0].team;
  const army = units.filter((u) => u.team === side && saaCombat(u)).sort((a, b) => a.id - b.id);
  const tg = Array.from(new Set(targets)).filter((t) => saaEligible(side, t)).sort((a, b) => a.id - b.id);
  res.units = army.length; res.targets = tg.length;
  if (!army.length || !tg.length) return res;
  const A = saaArea(side, tg, army);
  // Pickiest first: the fewest targets each can hurt, then by id.
  // (what it can hurt: worth it against its best, and reachable for one that cannot move)
  const can = (u, t, best) => { const { dps, w } = saaDps(u, t); return dps > 0 && dps / best >= SAA.minEff && (!!u.def.speed || distTo(u, t) <= saaRange(u, w)); };
  const info = army.map((u) => { const best = saaBestDps(u); return { u, best, n: best > 0 ? tg.filter((t) => can(u, t, best)).length : 0 }; });
  info.sort((a, b) => a.n - b.n || a.u.id - b.u.id);
  const promised = new Map(), near = new Map();
  for (const { u, best, n } of info) {
    if (!n) { res.kept++; continue; }   // nothing there it can hurt: it keeps its orders
    const { t } = saaPick(u, A, tg, promised, best, near);
    if (!t || !saaAssign(u, t, A)) { res.kept++; continue; }
    promised.set(t.id, (promised.get(t.id) || 0) + saaDps(u, t).dps * SAA.horizon);
    res.assigned++;
  }
  return res;
}
// The next target for a unit of an engagement, or the order's end (it holds where it is). true while it goes on.
// E: the engagement's state for this step (saaState), when the manager has it.
function saaNext(u, E) {
  const A = u.order && u.order.area;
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
// An engagement's state for one step: its live candidates, the damage its units have promised each, splash counts.
function saaState(A, members) {
  const cands = [];
  for (const id of A.ids) { const t = G.byId.get(id); if (t && t.alive && saaEligible(A.side, t) && saaInside(A, t)) cands.push(t); }
  const promised = new Map();
  for (const u of members || G.entities) {
    if (!u.alive || u.kind !== 'unit' || !u.order || u.order.area !== A || u.order.type !== 'attack' || !u.order.target) continue;
    const t = u.order.target;
    promised.set(t.id, (promised.get(t.id) || 0) + saaDps(u, t).dps * SAA.horizon);
  }
  return { cands, promised, near: new Map() };
}
// Each step (world.js update, before the units move; the host only): keep every engagement's units on a target worth it.
// Every SAA_TICK s; a unit looks for a better target every SAA.recheck s, spread over the units (by id) so a big order does
// not have everyone thinking in the same step.
const SAA_TICK = 0.25;
let saaTickT = 0;
function saaStep(dt) {
  if (G.remote || (saaTickT += dt) < SAA_TICK) return;
  saaTickT = 0;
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
  const slot = Math.round(G.t / SAA_TICK), slots = Math.round(SAA.recheck / SAA_TICK);
  for (const [A, units] of groups) {
    const E = saaState(A, units);
    for (const u of units) {
      if (u.order.area !== A) continue;   // (its order changed this step)
      const t = u.order.target;
      if (!saaValid(A, u, t)) { saaNext(u, E); continue; }
      // Not getting any nearer for a while: unreachable from here (water, a wall of cliffs). Banned for this unit, next one.
      const d = distTo(u, t), w = saaDps(u, t).w;
      if (d > saaRange(u, w)) {
        if (d < (u.saaD || Infinity) - CELL) { u.saaD = d; u.saaProg = G.t; }
        else if (G.t - (u.saaProg ?? G.t) > SAA.stuck) { (u.saaBan || (u.saaBan = {}))[t.id] = G.t + 30; saaNext(u, E); continue; }
      } else { u.saaD = d; u.saaProg = G.t; }
      // Now and then (its turn: id spread over the recheck time): a much better target, once committed SAA.commit s; one
      // already firing at its target keeps at it.
      if ((u.id + slot) % slots || G.t - (u.saaT0 || 0) < SAA.commit || (d <= saaRange(u, w) && u.fireT > 0)) continue;
      const cands = E.cands.filter((x) => saaValid(A, u, x)), best = saaBestDps(u);
      const pr = E.promised, mine = saaDps(u, t).dps * SAA.horizon;
      pr.set(t.id, (pr.get(t.id) || 0) - mine);   // (judged without its own promise)
      const cur = saaScore(u, t, A, best, pr.get(t.id), cands, E.near), nb = saaPick(u, A, cands, pr, best, E.near);
      if (nb.t && nb.t !== t && nb.s > cur * SAA.hyst && saaAssign(u, nb.t, A)) pr.set(nb.t.id, (pr.get(nb.t.id) || 0) + saaDps(u, nb.t).dps * SAA.horizon);
      else pr.set(t.id, (pr.get(t.id) || 0) + mine);
    }
  }
}
