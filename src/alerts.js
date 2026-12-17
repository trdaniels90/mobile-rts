'use strict';
// Battle alerts (2026-12-17, Taylor's design): "Base under attack" and "Forces under attack", each with a radar ping at the
// spot, a short clickable line on the screen, an arrow at the screen's edge when the spot is off screen, and the Jump to
// alert key (J by default) cycling through them. This file is the bookkeeping only (no drawing, no sound): ui.js asks it each
// frame (tick) and draws what `list` holds; it speaks through the say() it is given.
//
// - Hits: this device's own side's units and structures being hit, noticed by their hitT (world.js damage sets it; an online
//   guest's copy and a replay get it in the snapshots), so it works alike in single player, hosting, as a guest and against
//   the game server, and needs nothing from the host. Only our own things' spots are ever used: nothing about the attacker,
//   and nothing the fog hides, is shown or jumped to.
// - Kind: a structure hit is the base; a unit hit within BASE_R of one of our structures is the base too; any other unit hit
//   (aircraft included) is our forces. An Ore Truck hit away from the base starts a forces incident that says "Ore Truck under
//   attack" (the old line, kept).
// - Incidents: a hit within GROUP_R of an active incident of its kind (hit in the last ACTIVE s) joins it: the spot follows
//   the fighting, the voice is not said again. Otherwise it starts a new incident.
// - When a new incident speaks: not within COOL s of the last warning of its kind, unless it is at least FAR from every
//   incident of its kind that warned in those COOL s (a separate attack elsewhere); and never within GAP s of any warning
//   (BASE_GAP s when a base warning follows a forces one: the base comes first). One held back by GAP may still speak
//   while it is under fire (a hit in the last 1.5 s) up to LATE s after it started; after that it stays silent (old news).
//   One held back by COOL stays silent: it is the same fight as the one just announced.
// - The list: an incident stays (dim, for J and clicks) until KEEP s after its last hit, then goes.
const Alerts = (() => {
  const C = typeof CELL === 'number' ? CELL : 24;
  const T = {
    GROUP_R: 9 * C, BASE_R: 7 * C, FAR: 26 * C,
    ACTIVE: 6, KEEP: 15, COOL: 15, GAP: 4, BASE_GAP: 1.7, LATE: 6, SCAN: 0.1, STEP_MS: 8000,
  };
  let list = [], seen = new Map(), lastScan = -1, gid = 0, lastSay = -1e9, lastKind = '', cool = { base: -1e9, forces: -1e9 };
  let world = null, order = [], step = -1, stepAt = 0, sel = null;
  const stats = { hits: 0, incidents: 0, said: [], held: 0 };   // for the tests (tools/sim/alerts-test.js)
  function reset() {
    list = []; seen = new Map(); lastScan = -1; lastSay = -1e9; lastKind = ''; cool = { base: -1e9, forces: -1e9 };
    order = []; step = -1; sel = null; world = typeof G !== 'undefined' ? G : null;
    stats.hits = 0; stats.incidents = 0; stats.said = []; stats.held = 0;
  }
  const d2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
  // Distance from (x, y) to the nearest of our structures' footprints, squared (world px).
  function nearBase(x, y, me) {
    const r2 = T.BASE_R * T.BASE_R;
    for (const b of G.entities) {
      if (b.kind !== 'bld' || b.team !== me || !b.alive) continue;
      const bx = Math.max(b.cx * C, Math.min(x, (b.cx + b.w) * C)), by = Math.max(b.cy * C, Math.min(y, (b.cy + b.h) * C));
      if (d2(x, y, bx, by) <= r2) return true;
    }
    return false;
  }
  const active = (inc) => G.t - inc.last < T.ACTIVE;
  const line = (inc) => inc.kind === 'base' ? 'Base under attack' : inc.truck ? 'Ore Truck under attack' : 'Forces under attack';
  // Try to speak an incident's warning now. say(msg, pri) returns false if the voice did not start (another line held it):
  // the incident may try again (as for GAP).
  function voice(inc, say) {
    if (inc.spoke) return;
    if (G.t - inc.t0 > T.LATE || G.t - inc.last > 1.5) return;   // old news: stay silent
    const gap = inc.kind === 'base' && lastKind === 'forces' ? T.BASE_GAP : T.GAP;
    if (G.t - lastSay < gap) { stats.held++; return; }
    if (G.t - cool[inc.kind] < T.COOL) {
      const far2 = T.FAR * T.FAR;
      const near = list.some((o) => o !== inc && o.kind === inc.kind && o.spokeT != null && G.t - o.spokeT < T.COOL && d2(o.x, o.y, inc.x, inc.y) < far2);
      if (near) { inc.spoke = 'cool'; return; }   // the same fight as the one just announced: no second warning
    }
    if (say && say(line(inc), inc.kind === 'base' ? 3 : 2) === false) { stats.held++; return; }
    inc.spoke = true; inc.spokeT = G.t; lastSay = G.t; lastKind = inc.kind; cool[inc.kind] = G.t;
    stats.said.push({ t: G.t, kind: inc.kind, id: inc.id, msg: line(inc) });
  }
  // A hit on one of ours.
  function hit(e, me, say, onNew) {
    stats.hits++;
    const x = e.x, y = e.y;
    const kind = e.kind === 'bld' || nearBase(x, y, me) ? 'base' : 'forces';
    let inc = null, best = T.GROUP_R * T.GROUP_R;
    for (const o of list) if (o.kind === kind && active(o)) { const d = d2(o.x, o.y, x, y); if (d <= best) { best = d; inc = o; } }
    if (inc) {
      inc.last = G.t; inc.hits++;
      // The spot follows the fighting, a little at a time (a hit at the far edge does not throw it about).
      inc.x += (x - inc.x) * 0.3; inc.y += (y - inc.y) * 0.3;
      voice(inc, say);
      return inc;
    }
    inc = { id: ++gid, kind, x, y, t0: G.t, last: G.t, hits: 1, spoke: false, spokeT: null, truck: kind === 'forces' && !!(e.def && e.def.harvester), seenAt: performance.now() };
    list.push(inc); stats.incidents++;
    step = -1;   // a new incident: J starts again from the newest
    voice(inc, say);
    if (onNew) onNew(inc);
    return inc;
  }
  // Each frame. o: { me (the side shown), on (alerts wanted: a battle being played, not watched or replayed), say(msg, pri),
  // onNew(inc) }.
  function tick(o) {
    if (typeof G === 'undefined' || !G) return;
    if (G !== world) reset();
    if (!o.on) { if (list.length) list = []; return; }
    if (G.t < lastScan) { seen = new Map(); lastScan = -1; }   // (the clock went back: a replay moved, a save loaded)
    if (lastScan >= 0 && G.t - lastScan < T.SCAN) return;
    const first = lastScan < 0;
    lastScan = G.t;
    const me = o.me;
    for (const e of G.entities) {
      if (e.team !== me || (e.kind !== 'unit' && e.kind !== 'bld')) continue;
      const h = e.hitT;
      if (!(h > 0)) continue;
      const was = seen.get(e.id);
      seen.set(e.id, h);
      if (was === h) continue;
      if (was === undefined && (first || G.t - h > 0.5)) continue;   // (already hit before we looked: not news)
      if (!e.alive || (e.def && e.def.scripted)) continue;
      hit(e, me, o.say, o.onNew);
    }
    // Held back by GAP: try again while still under fire.
    for (const inc of list) if (!inc.spoke) voice(inc, o.say);
    // Gone: KEEP s after the last hit; the dead units' marks are let go now and then.
    list = list.filter((inc) => G.t - inc.last < T.KEEP);
    if (sel && !list.some((i) => i.id === sel.id)) sel = null;
    if (seen.size > 4000) { const live = new Set(G.entities.map((e) => e.id)); for (const id of seen.keys()) if (!live.has(id)) seen.delete(id); }
  }
  // Jump to alert (J): the most recent incident first (by its last hit); each press within STEP_MS goes on to the next in that
  // order (most recent to oldest, then round again), skipping any that have gone; a new incident starts again from the newest.
  // Returns the incident to go to, or null if there are none.
  function next() {
    if (!list.length) return null;
    const now = performance.now();
    const fresh = step < 0 || now - stepAt > T.STEP_MS || !order.some((id) => list.some((i) => i.id === id));
    if (fresh) { order = list.slice().sort((a, b) => b.last - a.last || b.id - a.id).map((i) => i.id); step = 0; }
    else {
      for (let n = 0; n < order.length; n++) { step = (step + 1) % order.length; if (list.some((i) => i.id === order[step])) break; }
      // newcomers since the order was made join at its end
      for (const i of list.slice().sort((a, b) => b.last - a.last)) if (!order.includes(i.id)) order.push(i.id);
    }
    stepAt = now;
    const inc = list.find((i) => i.id === order[step]) || null;
    if (inc) sel = { id: inc.id, at: now };
    return inc;
  }
  function pick(inc) { if (inc) sel = { id: inc.id, at: performance.now() }; return inc; }
  // The incident nearest (x, y) within r world px, or null (a click on a radar ping).
  function near(x, y, r) {
    let best = null, bd = r * r;
    for (const i of list) { const d = d2(i.x, i.y, x, y); if (d <= bd) { bd = d; best = i; } }
    return best;
  }
  return {
    tick, next, pick, near, reset, active: (i) => !!G && active(i), line,
    get list() { return list; }, get selected() { return sel; }, T, stats,
  };
})();
if (typeof module === 'object' && module.exports) module.exports = Alerts;
