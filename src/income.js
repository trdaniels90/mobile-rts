// Secondary income (round 17, PRIVATE playtest values): ordinary credits without ore, one kind a faction, about $600 a minute
// from each source at full operation. Owner, 2026-12-12 (single player and online): no limit on how many a side builds and no
// overall ceiling: every Supply Drop Pad and Trade Depot runs its own timer, and the Operators earn 4 for each Signals Bureau. Host only (a guest's copy gets the structures' `inc` and the operators' `sig` in snapshots, and the
// credits with its side). Every payout is credited by the step that earns it and recorded at once in team.stats.income, so a
// save (plain data) or a reconnect never pays twice: the timer, the plane in the air and the crate falling are all part of G.
//
//  Allies, Supply Drop Pad (data.js supplypad): its timer (every 50 s) runs while the side has enough power; when it runs out a
//    cargo plane takes off from the map edge behind the pad (away from the enemy) and flies to it. Over the pad it drops a crate
//    by parachute; $500 is credited when the crate lands. A plane shot down before its drop, or a pad gone (sold, destroyed,
//    captured) by then, pays nothing: a missed delivery. One plane at a time; the next timer starts as the plane takes off.
//  Soviets, Signals Bureau and Signals Operators (sigbureau, sigop): an operator standing still for SIGNALS.still s sets up a
//    field terminal (SIGNALS.setup s), then earns SIGNALS.rate a second while the side has a finished Bureau and power. Any
//    move, a transport or a house packs it up at once (no income until set up again). Dead: its income stops that step.
//  Rebels, Trade Depot (tradedepot): $250 every 25 s, no power, no plane, no truck.
//
//  Sold or destroyed: a source stops at once; its timer is gone (a new one starts a fresh cycle). Captured (Engineer): it works
//  for its new owner from a fresh cycle; a Supply plane already flying for the old owner finds the pad no longer its own and pays
//  nothing; a crate still falling when its pad is sold, destroyed or captured pays nobody and counts as a missed delivery (round 23). Low power: the Supply timer stops (a crate already falling still lands) and the Operators earn nothing; the Trade
//  Depot needs none.
//
//  Round 19 PRIVATE candidate (`?tradeup=1`, data.js RESEARCH_TEST.tradeUp, kept by the battle as G.tradeUp; off by default): each
//  side's trade has a one-time start-up of TRADE_STARTUP s (team.tradeUp, the seconds left). It runs down only while the side
//  owns a finished Trade Depot, and the depot's 25 s cycle waits until it is over: the first payment comes 175 s after the first
//  depot is finished. A depot lost during the start-up keeps the time already served (the side's next depot waits out the rest,
//  then its 25 s); once the start-up is over, a new depot pays after the standard 25 s. A captured depot runs on its new owner's
//  start-up (a side that never had one serves it whole); the old owner keeps what it has left. Plain data in G and the team, so
//  a save keeps it and nothing is paid twice.
const SIGNALS = { rate: 2.5, still: 1.5, setup: 3, max: 4 };
const TRADE_STARTUP = 150;
const SUPPLY_FALL = 2.2;   // s: the crate under its parachute
const INCOME_SRC = { supplypad: 'supply', sigbureau: 'signals', tradedepot: 'trade' };

function incStats(team) {
  return team.stats.income || (team.stats.income = { supply: 0, signals: 0, trade: 0, supplyN: 0, supplyLost: 0, tradeN: 0, first: {} });
}
function incPay(team, src, amt, at) {
  team.credits += amt;
  const s = incStats(team);
  s[src] += amt;
  if (s.first[src] === undefined) s.first[src] = Math.round(G.t);
  if (at) at.inc.paid = { t: G.t, amt };
}
// Where the side's enemies start (their mean): a Supply plane comes from the other way.
function incEnemyAt(team) {
  let x = 0, y = 0, n = 0;
  for (const t of G.teams) if (t !== team && hostile(t.id, team.id) && t.start) { x += (t.start.cx + 0.5) * CELL; y += (t.start.cy + 0.5) * CELL; n++; }
  return n ? { x: x / n, y: y / n } : { x: WORLD / 2, y: WORLD / 2 };
}
function supplyLaunch(team, b) {
  const e = incEnemyAt(team);
  let vx = b.x - e.x, vy = b.y - e.y; const l = Math.hypot(vx, vy) || 1; vx /= l; vy /= l;
  // From the map's edge behind the pad (as far as 1400 px), so it crosses the owner's own side.
  const tx = vx > 0 ? (WORLD - b.x) / vx : vx < 0 ? -b.x / vx : Infinity, ty = vy > 0 ? (WORLD - b.y) / vy : vy < 0 ? -b.y / vy : Infinity;
  const D = Math.max(300, Math.min(1400, tx, ty));
  const u = addUnit('transport', team, b.x + vx * D, b.y + vy * D);
  u.face = u.tface = Math.atan2(-vy, -vx); u.alt = JET_ALT; u.as = 'fly';
  u.order = { type: 'flight' };
  u.flight = { key: 'supply', tx: b.x, ty: b.y, done: false, pad: b.id };
  u.gen = true;   // (no XP or bounty for shooting it down, as a power's planes: rank.js)
  b.inc.plane = u.id;
  return u;
}
// The plane over the pad (world.js updateFlight): the crate goes down, or nothing if the pad is no longer its side's.
function supplyDrop(u) {
  const b = G.byId.get(u.flight.pad), team = G.teams[u.team];
  if (!b || !b.alive || b.team !== u.team || b.sellT > 0 || !b.inc) { supplyMissed(team, null, 'gone'); return; }
  b.inc.plane = null;
  b.inc.crate = { t: SUPPLY_FALL };
  (team.crates || (team.crates = [])).push(b.id);   // (round 23: a crate whose pad is lost before it lands is a missed delivery too)
}
// Shot down before its drop (world.js kill).
function supplyLost(plane) {
  if (G.remote || !plane.flight || plane.flight.done) return;
  plane.flight.done = true;
  const b = G.byId.get(plane.flight.pad);
  supplyMissed(G.teams[plane.team], b && b.alive && b.team === plane.team ? b : null, 'shot');
}
function supplyMissed(team, b, why) {
  incStats(team).supplyLost++;
  if (b && b.inc) { b.inc.plane = null; b.inc.missed = { t: G.t, why }; }
  notify(team, 'supplylost', why === 'shot' ? 'Supply plane shot down' : 'Supply delivery lost', 4, b || undefined);
}
const sigBureau = (team) => buildingsOf(team.id).some((b) => b.type === 'sigbureau' && b.buildT >= 1 && b.sellT <= 0);
const sigOps = (team) => unitsOf(team.id).filter((u) => u.type === 'sigop');
// An operator's state: off (moving or just stopped), setup (the terminal going up), on (earning).
function sigTick(u, dt) {
  const s = u.sig || (u.sig = { st: 'off', t: 0 });
  const still = !u.moving && !u.inHouse && !u.chute && !u.dest && !u.needPath && u.alive;   // (u.path may keep its last steps after arriving)
  if (!still) { if (s.st !== 'off') { s.st = 'off'; s.t = 0; } else s.t = 0; return; }
  s.t += dt;
  if (s.st === 'off' && s.t >= SIGNALS.still) { s.st = 'setup'; s.t = 0; }
  else if (s.st === 'setup' && s.t >= SIGNALS.setup) { s.st = 'on'; s.t = 0; }
}
// Each side, each step (world.js update).
function updateIncome(team, dt) {
  if (G.remote) return;
  if (team.crates && team.crates.length) team.crates = team.crates.filter((id) => {   // crates under their parachutes
    const b = G.byId.get(id);
    if (b && b.alive && b.team === team.id && b.sellT <= 0 && b.inc && b.inc.crate) return true;
    if (!(b && b.alive && b.team === team.id && b.inc && !b.inc.crate && b.sellT <= 0)) supplyMissed(team, null, 'gone');   // (pad sold, destroyed or captured under it)
    return false;
  });
  for (const b of buildingsOf(team.id)) {
    const I = b.def.income;
    if (!I || b.buildT < 1 || b.sellT > 0) continue;
    if (!b.inc || b.inc.owner !== team.id) b.inc = { owner: team.id, t: I.every || 0, plane: null, crate: null, low: false, paid: null, missed: null };
    const c = b.inc;
    if (I.kind === 'trade') {
      if (G.tradeUp) {
        if (team.tradeUp === undefined) team.tradeUp = TRADE_STARTUP;
        if (team.tradeUp > 0) { if (team.tradeUpAt !== G.t) { team.tradeUpAt = G.t; team.tradeUp = Math.max(0, team.tradeUp - dt); } c.up = team.tradeUp; if (team.tradeUp > 0) continue; }
        c.up = 0;
      }
      if ((c.t -= dt) <= 0) { c.t += I.every; incPay(team, 'trade', I.pay, b); incStats(team).tradeN++; }
    } else if (I.kind === 'drop') {
      c.low = !!team.low;
      if (c.crate && (c.crate.t -= dt) <= 0) { c.crate = null; incPay(team, 'supply', I.pay, b); incStats(team).supplyN++; notify(team, 'supplyok', 'Supplies delivered', 6, b); }
      if (c.plane) { const p = G.byId.get(c.plane); if (!p || !p.alive) c.plane = null; }   // (lost: supplyLost has counted it)
      if (!c.low && !c.plane && !c.crate) { if ((c.t -= dt) <= 0) { c.t = I.every; supplyLaunch(team, b); } }
    }
  }
  // Signals: every operator's state, then the side's earnings (whole credits; the rest carried on).
  let on = 0;
  for (const u of sigOps(team)) { sigTick(u, dt); if (u.sig.st === 'on') on++; }
  on = Math.min(on, unitMax(team, 'sigop'));   // (4 for each finished Bureau: a lost Bureau idles the extra Operators)
  const earning = on && sigBureau(team) && !team.low;
  team.sigOn = on; team.sigRate = earning ? on * SIGNALS.rate * 60 : 0;   // (per minute, for the HUD)
  if (earning) {
    team.sigAcc = (team.sigAcc || 0) + on * SIGNALS.rate * dt;
    if (team.sigAcc >= 1) { const n = Math.floor(team.sigAcc); team.sigAcc -= n; incPay(team, 'signals', n); }
  }
}
// What the owner's HUD shows over a source (ui.js): its lines, the colour of the first.
function incLabel(b) {
  const I = b.def.income, c = b.inc, team = G.teams[b.team];
  if (!I || b.buildT < 1) return null;
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const paid = c && c.paid && G.t - c.paid.t < 2.5 ? '+$' + c.paid.amt : null;
  if (I.kind === 'trade') {
    if (!paid && c && c.up > 0) return { main: 'Setting up trade · first ' + mmss(c.up + c.t), col: '#d8d2c0' };
    return { main: paid || 'Next trade ' + mmss(c ? c.t : I.every), col: paid ? '#9be36b' : '#d8d2c0' };
  }
  if (I.kind === 'drop') {
    if (c && c.missed && G.t - c.missed.t < 6) return { main: c.missed.why === 'shot' ? 'Delivery shot down' : 'Delivery lost', col: '#ff6a4a' };
    if (paid) return { main: paid, col: '#9be36b' };
    if (c && c.crate) return { main: 'Crate landing', col: '#9be36b' };
    if (c && c.plane) return { main: 'Plane inbound', col: '#d8d2c0' };
    if (team.low) return { main: 'LOW POWER · paused', col: '#ffb02e' };
    return { main: 'Next drop ' + mmss(c ? c.t : I.every), col: '#d8d2c0' };
  }
  if (I.kind === 'signals') {
    // (from the operators' own state, which a guest's copy has too: team.sigOn is the host's)
    // (the side's cap: 4 for each finished Bureau; Operators over it, after a Bureau is lost, stand idle)
    const ops = sigOps(team), cap = unitMax(team, 'sigop'), set = ops.filter((u) => u.sig && u.sig.st === 'on').length, n = Math.min(set, cap), all = ops.length, rate = !team.low ? n * SIGNALS.rate * 60 : 0;
    if (team.low && n) return { main: 'LOW POWER · ' + n + '/' + cap + ' idle', col: '#ffb02e' };
    // (round 24: earning, set up over the cap, not set up and held in the queue are told apart)
    const extra = [], held = (team.queues.infantry || []).filter((i) => i.type === 'sigop' && opHeld(team, i)).length;
    if (set > n) extra.push((set - n) + ' set up over the Bureau cap');
    if (all > set) extra.push((all - set) + ' not set up');
    if (held) extra.push(held + ' held in the queue');
    return { main: 'Operators ' + n + '/' + cap + ' earning' + (extra.length ? ' (' + extra.join(', ') + ')' : ''), sub: '$' + Math.round(rate) + '/min', col: n ? '#9be36b' : '#d8d2c0' };
  }
  return null;
}
