'use strict';
// ---------------------------------------------------------------------------
// Battlefield aftermath (looks only, both modes; branch claude/aftermath-smart-attack, not released, Taylor decides)
// ---------------------------------------------------------------------------
// What a fight leaves on the ground for a while: some bodies, blood, scraps of soldiers after blasts, dropped weapons, vehicle
// wrecks (some still burning), scorch marks and scattered metal. Before this every soldier's body and every vehicle's wreck was
// painted into the ground for good (G.marks: bakeRagdoll, bakeWreck, bakeTurret), so a long fight at a bridge left hundreds.
//
// Items live in G.aftermath (plain data, so saves keep them), each with its birth (battle time t0) and its life; they fade in
// their last seconds and go. Nothing here touches the simulation: no collision, cover or paths, no game randomness (amRand, its
// own generator), nothing the host decides from it. The terrain scars a weapon digs (craters, the scorch of a shell) stay in
// G.marks as before; a weapon's scorch and a small crater age and fade like the rest (amScar, Round 3).
//
// Bounded three ways: a chance per casualty (AM_TUNE, provisional values from the brief), fewer chances where many items already
// lie (the density factor: a battle of 200 casualties does not leave ten times what 20 leave), and hard caps per patch of ground
// and over the whole map (the oldest fade out first). Low / Standard / High (Options, `rh-aftermath`) scale chances, lives and
// caps on this device only: the battle is the same at every setting.
//
// Online: a vehicle's death is decided by the host, which calls amSpawn for each candidate item with its own roll; netcore relays
// the calls like the other marks of battle (DECALS), so a guest, a spectator and a replay make the same candidates and each
// applies its own setting. A soldier's body is the remote copy's own (the ragdoll settles on each copy: inFx, not relayed).
// Replays: a relayed spawn carries its birth time, so a jump puts back only what would still be lying there.
//
// Unit data (data.js), all optional, for a new unit that wants something other than the defaults worked out from its stats:
//   aftermath: { weight: 'light'|'medium'|'heavy', wreck: chance (0 = never), wreckLife: [min, max] s, scale: blast size,
//                debris: pieces of metal, scorch: chance, secondary: extra blasts, gibs: chance (infantry, blasts) }
// A vehicle whose model cannot be drawn burnt gets a heap of scrap instead of a wrong picture (amPic fallback).

// Provisional tuning (Taylor decides). p: chance per casualty at Standard, life: seconds [min, max].
// Round 4 PC feedback #1 (Taylor's play: bodies gone at once, no wrecks or gibs noticed): more kept and for longer at Standard;
// the Round 3 values are in the comments. Measured by tools/sim/aftermath-visible.js.
const AM_TUNE = {
  deckWreck: 0.4,                           // on a bridge's deck a wreck is this much less likely
  body:   { p: 0.35, life: [60, 120] },     // a whole body left lying                       (was 0.15, 30-60 s)
  blood:  { p: 0.85, life: [150, 300] },    // its pool of blood (bullets; blasts: spatter)   (was 0.70, 120-240 s)
  gib:    { p: 0.50, life: [90, 180] },     // remains after an explosive death (only blasts) (was 0.35, 60-120 s)
  gear:   { p: 0.25, life: [90, 180] },     // the dropped weapon or helmet                   (was 0.15, 60-120 s)
  wreck:  { light: { p: 0.35, life: [180, 300] }, medium: { p: 0.50, life: [240, 360] }, heavy: { p: 0.65, life: [240, 420] } },   // (was 0.20/0.30/0.45, 2-4/3-5/3-5 min)
  burn:   { p: 0.40, life: [20, 40] },      // a kept wreck still burning                     (was 0.30, 15-30 s)
  turret: { p: 0.45, life: [180, 300] },    // a turret blown off by a cook-off
  scorch: { p: 0.80, life: [180, 300] },    // the scorch under a destroyed vehicle
  debris: { p: 0.60, life: [90, 180] },     // each piece of scattered metal                  (was 60-150 s)
  scar:   { p: 1, life: [90, 180], big: [180, 300] },   // a weapon's scorch on the ground (big: a blast of 11 px or more)
  pit:    { p: 1, life: [60, 120], big: [150, 240] },   // a small crater that does not dig the ground
};
// Per-device setting. mul: chances, life: lives, cap: the caps below.
// (off: nothing kept at all; for tests and comparisons, not offered in Options)
const AM_LEVELS = { off: { mul: 0, life: 1, cap: 1 }, low: { mul: 0.5, life: 0.6, cap: 0.35 }, standard: { mul: 1, life: 1, cap: 1 }, high: { mul: 1.4, life: 1.5, cap: 2 } };
// Caps at Standard: over the whole map, and per patch (AM_PATCH cells square).
// (Round 4 feedback #1: bodies 40/5, blood 160/12, gibs 60/6, gear 50/6, wrecks 36/3 before)
const AM_CAP = { body: 60, blood: 220, gib: 90, gear: 70, wreck: 48, turret: 12, scorch: 120, debris: 140, scar: 220, pit: 140 };
const AM_AREA = { body: 7, blood: 16, gib: 8, gear: 8, wreck: 6, turret: 2, scorch: 5, debris: 10, scar: 10, pit: 6 };
const AM_PATCH = 6;
const AM_FADE = 6;   // seconds of fading at the end of a life (less for short lives: a quarter of it)
const AM_FLAT = { blood: 1, gib: 1, gear: 1, scorch: 1, debris: 1, scar: 1, pit: 1 };   // drawn flat on the ground, under bodies and wrecks
let amLevel = 'standard';
try { const v = typeof localStorage !== 'undefined' && localStorage.getItem('rh-aftermath'); if (AM_LEVELS[v]) amLevel = v; } catch (_) {}
function amSetLevel(v) { if (!AM_LEVELS[v]) return; amLevel = v; amTrimOn = true; try { localStorage.setItem('rh-aftermath', v); } catch (_) {} }

// Cosmetic randomness: its own generator (mulberry32), so the game's own draws are never consumed or shifted by it.
let amState = 0x6d2b79f5;
function amRand() {
  let t = (amState = (amState + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
// The looks-only effects that the aftermath can add to or lengthen (a burning wreck's smoke and flames, burning trees) draw
// from a second generator of their own. So neither the game's stream (Math.random) nor the aftermath's rolls (amRand, the
// same number of draws at every setting) can be shifted by how many effects a setting shows.
let cosState = 0x1f83d9ab;
function cosSeeded(seed) {
  let st = seed | 0;
  return () => { let t = (st = (st + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function cosRand() {
  let t = (cosState = (cosState + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function cosReset() { amState = 0x6d2b79f5; cosState = 0x1f83d9ab; }   // (tests: the same start for every run)
const amBetween = (r, [a, b]) => a + (b - a) * r;

// What a unit's death leaves, from its stats (and its own `aftermath` overrides). Kept per def.
const amProfiles = new Map();
function amWeight(d) {
  if (d.aftermath && d.aftermath.weight) return d.aftermath.weight;
  if (d.cls === 'inf') return 'inf';
  const hp = d.hp || 0, len = (d.size && d.size.len) || 16;
  if (d.armor === 'heavy' && (hp >= 500 || len >= 24)) return 'heavy';
  if (d.armor === 'heavy' || hp >= 250) return 'medium';
  return 'light';
}
function amProfile(d) {
  let p = amProfiles.get(d);
  if (p) return p;
  const o = d.aftermath || {}, wt = amWeight(d), W = AM_TUNE.wreck[wt] || AM_TUNE.wreck.medium;
  p = {
    weight: wt,
    wreck: o.wreck !== undefined ? o.wreck : wt === 'inf' ? 0 : W.p,
    wreckLife: o.wreckLife || W.life,
    scale: o.scale || { inf: 0.6, light: 0.85, medium: 1, heavy: 1.25 }[wt] || 1,
    debris: o.debris !== undefined ? o.debris : { inf: 0, light: 3, medium: 4, heavy: 6 }[wt] || 3,
    scorch: o.scorch !== undefined ? o.scorch : AM_TUNE.scorch.p,
    secondary: o.secondary !== undefined ? o.secondary : wt === 'heavy' ? 2 : wt === 'medium' ? 1 : 0,
    gibs: o.gibs !== undefined ? o.gibs : AM_TUNE.gib.p,
  };
  amProfiles.set(d, p);
  return p;
}
// Warheads that throw a soldier as a blast does (world.js ragdoll's own list), and so may leave scraps.
const AM_BLAST = { HE: 1, GR: 1, AP: 1, ART: 1, AT: 1, HF: 1, TD: 1 };

// ---------------------------------------------------------------------------
// The items
function amList() { return G.aftermath || (G.aftermath = []); }
// Where nothing may lie: open water (and a broken span, which is water), a ford's shallows, under a structure. A bridge's
// deck (terr 5 that is not a ford) is ground like any other: blood, scorch and scrap lie on it, and now and then a wreck.
const amDeck = (c) => G.terr[c] === 5 && !(G.ford && G.ford[c]);
// (also nothing on a cliff's own face, G.cliff: no unit stands there, and scattered metal landing on one hung in the air)
const amWater = (x, y) => { if (x < 0 || y < 0 || x >= WORLD || y >= WORLD) return true; const c = cellOfPos(x, y); return (G.terr[c] >= 4 && !amDeck(c)) || !!G.bld[c] || !!(G.cliff && G.cliff[c]); };
// The budget's books: for each kind, the items alive (oldest first) over the map and in each patch, and the ones on their
// way out (retired: fading for 2 s). Kept as items come and go, so a new item costs no pass over the list; made again from
// the list after the half-second sweep (amTick) and whenever the list itself is another one (a loaded game, a replay's jump).
let amIdx = null;
const amKey = (k, x, y) => k + '|' + Math.floor(x / (AM_PATCH * CELL)) + '|' + Math.floor(y / (AM_PATCH * CELL));
function amIdxAdd(I, a) {
  if (a.retired) { (I.fading[a.k] || (I.fading[a.k] = [])).push(a); return; }
  (I.kind[a.k] || (I.kind[a.k] = [])).push(a);
  const key = amKey(a.k, a.x, a.y); let q = I.patch.get(key);
  if (!q) I.patch.set(key, q = []);
  q.push(a);
}
function amIndex() {
  const L = amList();
  if (amIdx && amIdx.L === L && amIdx.n === L.length) return amIdx;
  const I = { L, n: L.length, kind: {}, patch: new Map(), fading: {} };
  for (const a of L) if (G.t < a.t0 + a.life) amIdxAdd(I, a);
  return (amIdx = I);
}
const AM_NONE = [];
function amCount(k, x, y) {
  const I = amIndex(), all = I.kind[k] || AM_NONE, here = I.patch.get(amKey(k, x, y)) || AM_NONE;
  return { all: all.length, here: here.length, oldHere: here[0] || null, oldAll: all[0] || null, fading: (I.fading[k] || AM_NONE).length };
}
// How many of a kind may be fading out at once (retired to make room): past it, the one longest on its way goes at once. So
// a kind never holds more than its cap alive plus this many going, however fast things die.
const amFadeCap = (k) => Math.max(2, Math.round(AM_CAP[k] * AM_LEVELS[amLevel].cap * 0.15));
// The chance a candidate is kept here and now: the setting, then fewer where many already lie (half as likely once the patch
// is full).
function amChance(k, p, n) {
  const L = AM_LEVELS[amLevel], cap = Math.max(1, Math.round(AM_AREA[k] * L.cap));
  return Math.min(1, p * L.mul) / (1 + n.here / cap);   // (Round 4 feedback #1: was 1 + 2 * here / cap, a third of the wrecks where tanks died together)
}
// An item goes: it fades over a couple of seconds from now (a cap made room for a newer one).
function amRetire(a) {
  if (!a || a.retired) return;
  const I = amIndex(), end = Math.min(a.t0 + a.life, G.t + 2);
  a.life = Math.max(0.01, end - a.t0); a.retired = true;
  { const S = amStat(a.k); S.retired++; S.lived += a.life; S.livedN++; }
  const drop = (q) => { const i = q ? q.indexOf(a) : -1; if (i >= 0) q.splice(i, 1); };
  drop(I.kind[a.k]); drop(I.patch.get(amKey(a.k, a.x, a.y)));
  const F = I.fading[a.k] || (I.fading[a.k] = []);
  F.push(a);
  while (F.length > amFadeCap(a.k)) { const o = F.shift(); o.life = Math.min(o.life, Math.max(0.01, G.t - o.t0)); }   // (over the budget: gone now)
}
// Counters for the private app's diagnostics (Round 4 feedback #1): this device's own, never saved or sent, read by nothing in
// the game. Per kind: tries, kept, turned down by chance, by ground (water, a structure, a cliff), already over (a replay's jump),
// made room for (retired by a cap), ended by age, lives actually lived; deaths seen; wreck pictures that fell back to scrap.
const AM_STATS = { deaths: { inf: 0, blast: 0, burnt: 0, light: 0, medium: 0, heavy: 0 }, kinds: {}, fallback: 0, burning: 0, since: 0 };
function amStat(k) { return AM_STATS.kinds[k] || (AM_STATS.kinds[k] = { tries: 0, kept: 0, chance: 0, ground: 0, late: 0, retired: 0, expired: 0, lived: 0, livedN: 0, peak: 0 }); }
function amStats() {
  const out = { level: amLevel, deaths: AM_STATS.deaths, burningWrecks: AM_STATS.burning, wreckFallback: AM_STATS.fallback, kinds: {} }, I = G && G.aftermath ? amIndex() : null;
  for (const k in AM_STATS.kinds) {
    const S = AM_STATS.kinds[k], now = I && I.kind[k] ? I.kind[k].length : 0;
    out.kinds[k] = { tries: S.tries, kept: S.kept, noChance: S.chance, noGround: S.ground, replayLate: S.late, retiredByCap: S.retired, expired: S.expired, active: now, peak: Math.max(S.peak, now), avgLifeS: S.livedN ? Math.round(S.lived / S.livedN) : null };
  }
  return out;
}
// One candidate item: kind, where, its birth (battle time), the roll (0-1) that decides it against the chance, its data.
// Returns the item kept, or null. The online host's calls are relayed to every copy (netcore DECALS): keep it a plain call.
function amSpawn(k, x, y, t0, roll, d) { return amPut(k, x, y, t0, roll, d); }
// (the work itself: also for what each copy makes on its own, amScar, which must not be relayed a second time)
function amPut(k, x, y, t0, roll, d) {
  if (typeof G === 'undefined' || !G || !G.terr) return null;
  const T = AM_TUNE[k];
  if (!T && k !== 'wreck') return null;
  d = d || {};
  amDue();
  const ST = amStat(k); ST.tries++;
  if (amWater(x, y)) { ST.ground++; return null; }   // nothing on open water, in a ford or under a structure (a bridge's deck is ground)
  const n = amCount(k, x, y), L = AM_LEVELS[amLevel];
  let p = d.p !== undefined ? d.p : T.p;
  if (k === 'wreck' && amDeck(cellOfPos(x, y))) p *= AM_TUNE.deckWreck;   // a bridge: a wreck only now and then (it blocks nothing, but the deck is narrow)
  if (!(roll < amChance(k, p, n))) { ST.chance++; return null; }
  const life = (d.life || amBetween(d.lr !== undefined ? d.lr : 0.5, (T && T.life) || [120, 240])) * L.life;
  if (G.t - t0 >= life) { ST.late++; return null; }   // (a replay's jump: already gone by now)
  const capA = Math.max(1, Math.round(AM_AREA[k] * L.cap)), capG = Math.max(1, Math.round(AM_CAP[k] * L.cap));
  // Hard limits: the patch and the map each hold their cap at most; the oldest makes room, as often as it takes (a lower
  // setting chosen mid-battle leaves more than the new cap for a moment).
  for (let i = 0, m = n; i < 8 && m.here >= capA; i++, m = amCount(k, x, y)) amRetire(m.oldHere);
  for (let i = 0, m = amCount(k, x, y); i < 8 && m.all >= capG; i++, m = amCount(k, x, y)) amRetire(m.oldAll);
  const a = Object.assign({ k, x, y, t0, life }, d);
  delete a.p; delete a.lr; delete a.life; a.life = life;
  if (typeof fogSeenBits === 'function') { const sb = fogSeenBits(x, y); if (sb !== null) a.sa = sb; }   // (R2: the alliances that see it made; others once they look: world.js fogRemember)
  const all = amList(), I = amIndex();
  all.push(a); I.n = all.length; amIdxAdd(I, a);
  if (all.length > AM_HARD) amSweep();   // (the list itself never grows past this between sweeps)
  ST.kept++; if (I.kind[k] && I.kind[k].length > ST.peak) ST.peak = I.kind[k].length; if (k === 'wreck' && a.burn > 0) AM_STATS.burning++;
  amKindle(a);
  return a;
}
// A wreck still burning: smoke and flames on it for a while (this copy's own effects: never sent on, sent: true; am: ours).
function amKindle(a) {
  const age = G.t - a.t0;
  if (a.k !== 'wreck' || !(a.burn > 0) || age >= a.burn || age < 0) return;
  G.effects.push({ type: 'smoulder', x: a.x, y: a.y - 4, t: age, life: a.burn, puffT: 0, sent: true, am: true });
  if (age < 3) for (let i = 0; i < 3; i++) G.effects.push({ type: 'fire', x: a.x + (cosRand() - 0.5) * 8, y: a.y + (cosRand() - 0.5) * 6, t: -i * 0.4, life: Math.min(a.burn, 3 + cosRand() * 3), sent: true, am: true });
}
// After a replay's jump (replay.js goto): the fires of the wrecks put back are set to the time jumped to, so one that burnt out
// before it does not smoke, and one still burning smokes for what is left.
function amRekindle() {
  if (!G || !G.effects) return;
  G.effects = G.effects.filter((f) => !f.am);
  for (const a of G.aftermath || []) amKindle(a);
}
// Every 0.5 s (from updateEffects, on every copy): drop what has gone.
const AM_HARD = 2800;   // items in the list at most, alive, fading and just ended (the caps of every kind at High, plus those fading, come to 2,576; Round 4 feedback #1, was 2,400)
function amSweep() {
  const L = G.aftermath;
  amSweptAt = G.t;
  if (!L || !L.length) return;
  let j = 0;
  // (An item whose ground has gone, a bridge span shot down under it, goes with it.)
  for (let i = 0; i < L.length; i++) { const a = L[i]; if (G.t < a.t0 + a.life && !amWater(a.x, a.y)) L[j++] = a; else { amPics.delete(a); if (!a.retired) { const S = amStat(a.k); S.expired++; S.lived += Math.min(a.life, G.t - a.t0); S.livedN++; } } }
  L.length = j;
  amIdx = null;
  // Still over the list's limit (a High battle of many hundreds dead): the oldest go, whatever their kind.
  if (L.length > AM_HARD) { for (const a of L.splice(0, L.length - AM_HARD)) amPics.delete(a); }
  if (amTrimOn) amTrim();
}
// A lower setting chosen in mid-battle (Round 3, section 13): what already lies there comes down to the new caps without
// waiting for more deaths. A few at a time, the oldest first, each fading over two seconds (amRetire), so nothing vanishes in
// one frame: every half second at most AM_TRIM items, or a tenth of what is over, whichever is more. Done when every kind is
// within its caps (a High battle to Low: about ten seconds). The list's own limit (AM_HARD) holds throughout.
const AM_TRIM = 12;
let amTrimOn = false;
function amTrim() {
  const I = amIndex(), L = AM_LEVELS[amLevel];
  let over = 0; const todo = [];
  for (const k in I.kind) {
    const capG = Math.max(0, Math.round((AM_CAP[k] || 0) * L.cap)) * (L.mul > 0 ? 1 : 0), q = I.kind[k];
    if (q.length > capG) { over += q.length - capG; for (let i = 0; i < q.length - capG; i++) todo.push(q[i]); }
  }
  const capOf = (k) => Math.max(1, Math.round((AM_AREA[k] || 1) * L.cap));
  for (const [key, q] of I.patch) { const k = key.slice(0, key.indexOf('|')), c = capOf(k); if (q.length > c) { over += q.length - c; for (let i = 0; i < q.length - c; i++) if (!todo.includes(q[i])) todo.push(q[i]); } }
  if (!todo.length) { amTrimOn = false; return; }
  todo.sort((a, b) => a.t0 - b.t0);
  const n = Math.min(todo.length, Math.max(AM_TRIM, Math.ceil(over / 10)));
  for (let i = 0; i < n; i++) amRetire(todo[i]);
}
// By the battle's clock, not by frames: a replay's jump (replay.js) puts hundreds of items back with no frames in between, and
// each must find the list as the battle had it (what had faded by then already gone), or the crowding rule decides differently.
let amSweptAt = -1;
function amDue() { if (!(Math.abs(G.t - amSweptAt) < 0.5)) amSweep(); }
function amTick(dt) { amDue(); }

// ---------------------------------------------------------------------------
// Deaths. A vehicle (world.js kill, host or skirmish): its scorch, its wreck (sometimes burning), scattered metal.
function amVehicleDeath(e, cook) {
  const d = e.def, pr = amProfile(d), r = amRand, t0 = G.t;
  if (d.naval) return;
  AM_STATS.deaths[pr.weight] = (AM_STATS.deaths[pr.weight] || 0) + 1;
  const sc = pr.scale;
  amSpawn('scorch', e.x, e.y, t0, r(), { p: pr.scorch, lr: r(), r: Math.round(12 * sc), s: (r() * 1e6) | 0 });
  if (pr.wreck > 0) {
    const burn = r() < AM_TUNE.burn.p ? amBetween(r(), AM_TUNE.burn.life) : 0;
    amSpawn('wreck', e.x, e.y, t0, r(), { p: pr.wreck, life: amBetween(r(), pr.wreckLife), ty: e.type, f: e.faction, face: +e.face.toFixed(3), tface: +(e.tface || e.face).toFixed(3), nt: cook ? 1 : 0, s: (r() * 1e6) | 0, burn: +burn.toFixed(1) });
  }
  for (let i = 0; i < pr.debris; i++) {
    const a = r() * Math.PI * 2, dd = 6 + r() * 16 * sc;
    amSpawn('debris', e.x + Math.cos(a) * dd, e.y + Math.sin(a) * dd * 0.8, t0, r(), { lr: r(), f: e.faction, vr: (r() * 6) | 0 });
  }
}
// An aircraft that came down on land (world.js crashLanding, every copy runs its crash): scorch, sometimes a wreck, metal.
function amCrash(x, y, face, def, faction) {
  const pr = amProfile(def), r = amRand, t0 = G.t;
  amSpawn('scorch', x, y, t0, r(), { lr: r(), r: 13, s: (r() * 1e6) | 0 });
  if (pr.wreck > 0) amSpawn('wreck', x, y, t0, r(), { p: pr.wreck, life: amBetween(r(), pr.wreckLife), ty: def.type, f: faction, face: +face.toFixed(3), tface: +face.toFixed(3), nt: 0, s: (r() * 1e6) | 0, burn: r() < AM_TUNE.burn.p ? +amBetween(r(), AM_TUNE.burn.life).toFixed(1) : 0 });
  for (let i = 0; i < 4; i++) { const a = r() * Math.PI * 2, dd = 6 + r() * 18; amSpawn('debris', x + Math.cos(a) * dd, y + Math.sin(a) * dd * 0.8, t0, r(), { lr: r(), f: faction, vr: (r() * 6) | 0 }); }
}
// A turret blown off by a cook-off has landed (world.js updateTurret, every copy).
function amTurret(fx) {
  amSpawn('turret', fx.x, fx.y, G.t, amRand(), { lr: amRand(), ty: fx.def.type, rot: +(fx.rot || 0).toFixed(3), tface: +(fx.tface || 0).toFixed(3), s: fx.seed | 0 });
}
// A soldier's ragdoll has come to rest (world.js updateRagdoll, every copy: its own choice). Returns what happens to it:
// 'keep' (it lies on as an item: the effect ends), 'fade' (the effect fades out over AM_SINK s), with blood, scraps and the
// weapon left as their own items. Called when the pool of blood has spread (or at once for a burnt body: no blood).
const AM_SINK = 4;   // (Round 4 feedback #1: was 1.4 s, a body seemed to vanish as soon as it fell)
function amRagdollDone(fx) {
  const r = amRand, t0 = G.t, P = fx.P, x = P[6], y = P[7];
  const def = UNIT_DEFS[fx.unitType] || {}, pr = amProfile(def), blast = AM_BLAST[fx.wh];
  AM_STATS.deaths.inf++; if (blast) AM_STATS.deaths.blast++; if (fx.burnt) AM_STATS.deaths.burnt++;
  // Blood: the pool as it spread (blasts: spatter instead), or a scorched patch under a burnt body.
  if (fx.pool) {
    const pl = fx.pool, s = pl.r;
    const cx = (P[3] + P[6]) / 2 * 0.6 + P[6] * 0.4 + Math.cos(pl.a) * s * 0.75, cy = (P[4] + P[7]) / 2 * 0.6 + P[7] * 0.4 + Math.sin(pl.a) * s * 0.55;
    if (amSpawn('blood', cx, cy, t0, r(), { lr: r(), s: +s.toFixed(1), vr: pl.seed % 16, sp: blast ? 1 : 0 })) fx.pool = null;   // (the item draws it now)
  } else if (fx.burnt) amSpawn('scorch', x, y, t0, r(), { lr: r(), r: 5, s: (r() * 1e6) | 0, p: AM_TUNE.blood.p });
  if (blast) amSpawn('gib', x + (r() - 0.5) * 6, y + (r() - 0.5) * 5, t0, r(), { p: pr.gibs, lr: r(), f: fx.faction, vr: (r() * 6) | 0, a: +(r() * 6.28).toFixed(2) });
  if (fx.gun && !fx.burnt) { const g = fx.gun.P; amSpawn('gear', (g[0] + g[3]) / 2, (g[1] + g[4]) / 2, t0, r(), { lr: r(), u: fx.unitType, a: +Math.atan2(g[4] - g[1], g[3] - g[0]).toFixed(2), l: +(fx.gun.len || 8).toFixed(1) }); }
  const body = amSpawn('body', x, y, t0, r(), { lr: r(), P: Array.from(P, (v) => Math.round(v * 10) / 10), gun: fx.gun ? Array.from(fx.gun.P, (v) => Math.round(v * 10) / 10) : null,
    f: fx.faction, u: fx.unitType, v: fx.v | 0, burnt: fx.burnt ? 1 : 0 });
  return body ? 'keep' : 'fade';
}

// ---------------------------------------------------------------------------
// Weapon scars (Round 3, "bounded cosmetic craters"): the scorch of a shell and a crater that does not dig used to be painted
// into the ground for good (G.marks: 26,000 after ten minutes at one crossing). Now each is an item like the rest: it lies
// there, ages and fades (scar: a scorch; pit: a small crater), held to the caps per patch and over the map, the oldest making
// room. A big blast's scorch lingers longest. Still kept for good, in G.marks: a crater that DUG the ground (digCrater: the
// ground's shape changed, which the rules read), and the scorch of a ruin or a burnt tree (art.js passes those on).
// Called by art.js for every scorch and crater mark, on every copy (the host's are relayed as the marks they always were, so
// a guest, a spectator and a replay each make the item themselves): returns true when the mark was taken (never painted).
// The rolls come from the mark's own numbers, so every copy with the same setting keeps the same ones.
function amScar(n, a) {
  if (n === 'scorch') { if (a[4]) return false; }
  else if (n === 'crater') { if (a[4]) return false; }
  else return false;
  if (typeof G === 'undefined' || !G || !G.terr || (typeof HEADLESS !== 'undefined' && HEADLESS)) return true;   // (the game server draws nothing)
  const x = a[0], y = a[1], rad = a[2], seed = a[3] | 0, r = amRng(seed ^ Math.round(x * 31 + y * 17));
  const big = rad >= 11;
  if (n === 'scorch') amPut('scar', x, y, G.t, r(), { life: amBetween(r(), big ? AM_TUNE.scar.big : AM_TUNE.scar.life), r: +(+rad).toFixed(1), s: seed });
  else amPut('pit', x, y, G.t, r(), { life: amBetween(r(), big ? AM_TUNE.pit.big : AM_TUNE.pit.life), r: +(+rad).toFixed(1), s: seed });
  return true;
}

// A crater that DUG the ground stays for good, but its picture is only painted where the patch (MARK_PATCH cells square) does
// not already hold AM_DUG of them: the ground there is dug to its limit long before (world.js DIG_MAX), and a ten-minute fight
// at one crossing painted thousands on top of each other. The digging itself (world.js digCrater) is never skipped: this is
// only the picture. Every copy applies the same rule to the same marks, so they agree.
const AM_DUG = 3, MARK_PATCH = 2;
let amMarkOf = null, amMarkN = 0, amMarkGrid = null;
function amMarkFull(n, a) {
  if (n !== 'crater' || !a[4] || typeof G === 'undefined' || !G || !G.marks) return false;
  const P = MARK_PATCH * CELL, W = Math.ceil(WORLD / P) + 1, key = (x, y) => Math.floor(y / P) * W + Math.floor(x / P);
  if (amMarkOf !== G || !amMarkGrid || amMarkN > G.marks.length) { amMarkOf = G; amMarkN = 0; amMarkGrid = new Map(); }
  for (; amMarkN < G.marks.length; amMarkN++) {   // (marks added since: counted once each)
    const m = G.marks[amMarkN]; if (!m || m[1] !== 'crater' || !m[2][4]) continue;
    const k = key(m[2][0], m[2][1]); amMarkGrid.set(k, (amMarkGrid.get(k) || 0) + 1);
  }
  return (amMarkGrid.get(key(a[0], a[1])) || 0) >= AM_DUG;
}

// ---------------------------------------------------------------------------
// Drawing (ui.js, between the ground and the units). Pictures are made once: shared ones for blood, scraps, weapons, metal and
// scorch (a few variants each, reused by every item), and one per wreck, turret and body (made with the old bake functions,
// so a wreck is the vehicle's own burnt model in its own faction's look). A few new pictures a frame at most (AM_NEW).
const amPics = new WeakMap(), amShared = new Map();
const AM_NEW = 4;
let amNewLeft = AM_NEW;
// A picture of radius R (world px) at the ground's detail (GK), drawn by fn with (0, 0) at its middle.
function amCanvas(R, fn) {
  const K = typeof GK !== 'undefined' ? GK : 1, S = Math.ceil(2 * R * K), c = mkCanvas(S, S), g = c.getContext('2d');
  g.setTransform(K, 0, 0, K, R * K, R * K); g._gk = K; g.imageSmoothingEnabled = false;
  try { fn(g); } finally { g._gk = 1; g.setTransform(1, 0, 0, 1, 0, 0); }
  return { c, R };
}
const amRng = (seed) => { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
function amSharedPic(key, R, fn) { let p = amShared.get(key); if (!p) amShared.set(key, (p = amCanvas(R, fn))); return p; }
function amPic(a) {
  let p = amPics.get(a);
  if (p !== undefined) return p;
  if (a.k === 'blood') {
    // (Round 4 feedback #1: drawn 1.6 times the pool's size with a brighter middle: at play zoom it was a few dark pixels)
    const s = Math.max(2.5, Math.round(a.s * 1.6 * 2) / 2);
    return amSharedPic('b' + a.vr + ':' + s + ':' + (a.sp | 0), s * 2 + 6, (g) => {
      const r = amRng(a.vr * 7919 + 3), blots = [];
      for (let i = 0; i < (a.sp ? 3 : 6); i++) blots.push([(r() - 0.5) * s * 1.1, (r() - 0.5) * s * 0.7, s * (a.sp ? 0.3 : 0.45) + s * r() * 0.4]);
      for (const [col, grow] of [['rgba(48,5,5,0.9)', 0.9], ['rgba(112,14,10,0.92)', 0], ['rgba(150,22,14,0.75)', -s * 0.22]]) {
        g.fillStyle = col;
        for (const [ox, oy, rr] of blots) { if (rr + grow <= 0.4) continue; g.beginPath(); g.ellipse(ox, oy, rr + grow, (rr + grow) * 0.62, 0, 0, 7); g.fill(); }
      }
      g.fillStyle = 'rgba(80,10,8,0.8)';   // scattered drops round it
      for (let i = 0, n = a.sp ? 9 : 4; i < n; i++) { const an = r() * 6.28, d = s * (0.9 + r() * (a.sp ? 1.6 : 0.8)); g.fillRect(Math.round(Math.cos(an) * d), Math.round(Math.sin(an) * d * 0.7), 1, 1); }
    });
  }
  if (a.k === 'scorch') {
    const rad = Math.max(3, Math.round(a.r)), v = (a.s >>> 0) % 6;
    return amSharedPic('s' + rad + ':' + v, rad * 1.4 + 4, (g) => MARK_DRAW.scorch(g, 0, 0, rad, v * 131 + rad));
  }
  if (a.k === 'scar') {
    const rad = Math.max(2, Math.round(a.r)), v = (a.s >>> 0) % 6;
    return amSharedPic('m' + rad + ':' + v, rad * 1.4 + 4, (g) => MARK_DRAW.scorch(g, 0, 0, rad, v * 131 + rad));
  }
  if (a.k === 'pit') {
    const rad = Math.max(2, Math.round(a.r)), v = (a.s >>> 0) % 6;
    return amSharedPic('p' + rad + ':' + v, rad * 1.9 + 4, (g) => MARK_DRAW.crater(g, 0, 0, rad, v * 173 + rad, 0));
  }
  if (a.k === 'gib') {
    // Remains after a blast (Round 4 feedback #1: they were 1-2 px specks): a splash of blood, a few torn pieces of uniform and
    // flesh, and now and then the helmet. Stylised, small, not gory close up.
    const pal = (FACTIONS[a.f] || FACTIONS.allies).pal;
    return amSharedPic('g' + a.f + ':' + a.vr, 13, (g) => {
      const r = amRng(a.vr * 977 + 11);
      g.fillStyle = 'rgba(70,8,6,0.8)'; g.beginPath(); g.ellipse((r() - 0.5) * 2, 0.5, 5 + r() * 2, 3 + r(), 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(120,16,10,0.85)'; g.beginPath(); g.ellipse((r() - 0.5) * 3, 0, 2.5 + r(), 1.6, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(80,10,8,0.8)';
      for (let i = 0; i < 9; i++) g.fillRect(Math.round((r() - 0.5) * 18), Math.round((r() - 0.5) * 11), 1, 1);
      const cols = [pal.dark || '#3b3a36', pal.main || '#555', '#6e1a12', '#8a3a2a', '#3a3d2c'];
      for (let i = 0; i < 5; i++) { g.fillStyle = cols[(r() * cols.length) | 0]; g.fillRect(Math.round((r() - 0.5) * 12), Math.round((r() - 0.5) * 8), 2 + (r() < 0.4 ? 1 : 0), 2); }
      if (a.vr % 2 === 0) { const hx = Math.round((r() - 0.5) * 10), hy = Math.round((r() - 0.5) * 6); g.fillStyle = pal.dark || '#3b3a36'; g.fillRect(hx - 1, hy - 1, 3, 2); g.fillStyle = 'rgba(200,190,170,0.5)'; g.fillRect(hx - 1, hy - 1, 1, 1); }
    });
  }
  if (a.k === 'gear') {
    const L = Math.round(a.l || 8), ab = Math.round(((a.a % 6.2832) + 6.2832) % 6.2832 / 6.2832 * 12) % 12, an = ab / 12 * 6.2832, rk = a.u === 'rocket' || a.u === 'rcrew';
    return amSharedPic('w' + L + ':' + ab + ':' + (rk ? 1 : 0), L / 2 + 3, (g) => {
      const c = Math.cos(an) * L / 2, s = Math.sin(an) * L / 2;
      pxLine(g, -c, -s, c, s, rk ? 1.6 : 1, rk ? '#4a4c3a' : '#2b2a27');
      g.fillStyle = 'rgba(160,150,130,0.6)'; g.fillRect(Math.round(c * 0.6), Math.round(s * 0.6), 1, 1);
    });
  }
  if (a.k === 'debris') {
    const pal = (FACTIONS[a.f] || FACTIONS.allies).pal;
    return amSharedPic('d' + a.f + ':' + a.vr, 7, (g) => {
      const r = amRng(a.vr * 4271 + 5);
      for (let i = 0; i < 3 + (a.vr % 3); i++) {
        g.fillStyle = r() < 0.45 ? pal.main || '#555' : r() < 0.5 ? '#3b3a36' : '#24231f';
        g.fillRect(Math.round((r() - 0.5) * 8), Math.round((r() - 0.5) * 6), 1 + Math.floor(r() * 3), 1 + Math.floor(r() * 2));
      }
      g.fillStyle = 'rgba(15,12,10,0.35)'; g.fillRect(-2, 1, 4, 1);
    });
  }
  // One of a kind: made only when the frame has room (AM_NEW a frame).
  if (amNewLeft <= 0) return null;
  amNewLeft--;
  try {
    if (a.k === 'wreck') {
      const def = UNIT_DEFS[a.ty];
      const R = Math.round(Math.max(22, ((def && def.size && def.size.len) || 18) * 1.2 + 10));
      // (Round 4 feedback #1: the burnt hull was near black and read as one more scorch mark at play zoom. The picture is added
      // onto itself once more, brightening every part in proportion: the hull's own light and dark stay apart, so its shape and
      // turret show, and its shadow, black, stays as it was)
      p = def && (def.cls === 'veh' || def.cls === 'air') ? amCanvas(R, (g) => {
        MARK_DRAW.bakeWreck(g, 0, 0, def, a.face, a.tface, !!a.nt, a.s);
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.6; g.drawImage(g.canvas, 0, 0); g.restore();
      }) : null;
    } else if (a.k === 'turret') {
      const def = UNIT_DEFS[a.ty];
      p = def ? amCanvas(24, (g) => MARK_DRAW.bakeTurret(g, { x: 0, y: 0, rot: a.rot, def, tface: a.tface, seed: a.s })) : null;
    } else if (a.k === 'body') {
      const P = a.P, x = P[6], y = P[7], Q = P.map((v, i) => (i % 3 === 0 ? v - x : i % 3 === 1 ? v - y : v));
      const gun = a.gun ? { P: a.gun.map((v, i) => (i % 3 === 0 ? v - x : i % 3 === 1 ? v - y : v)) } : null;
      p = amCanvas(24, (g) => MARK_DRAW.bakeRagdoll(g, { v: a.v, P: Q, pool: null, burnt: !!a.burnt, faction: a.f, unitType: a.u, gun }));
    }
  } catch (_) { p = null; }
  if (!p && a.k === 'wreck') AM_STATS.fallback++;
  if (!p && a.k === 'wreck') p = amSharedPic('scrap' + ((a.s >>> 0) % 4), 14, (g) => {   // fallback: a heap of burnt scrap
    const r = amRng((a.s >>> 0) % 4 + 99);
    g.fillStyle = 'rgba(20,16,12,0.45)'; g.beginPath(); g.ellipse(0, 1, 11, 7, 0, 0, 7); g.fill();
    for (let i = 0; i < 14; i++) { g.fillStyle = r() < 0.5 ? '#2a2724' : '#463f37'; g.fillRect(Math.round((r() - 0.5) * 16), Math.round((r() - 0.5) * 10), 1 + Math.floor(r() * 3), 1 + Math.floor(r() * 2)); }
  });
  amPics.set(a, p || false);
  return p;
}
// Draws the items in view on explored ground. put(x, y, dz, fn): ui.js places a drawing at the ground's height there and sorts
// it into the WebGL list (dz: in front of its spot by so much). Flat items first, then wrecks and bodies.
// dep(x, y, dz) (WebGL, round 4, gl.js R.opt.am): only the depth set, the lift worked out here (look.js onHill's translate).
function amDraw(v, x0, y0, x1, y1, shows, put, dep) {
  const L = G.aftermath;
  amNewLeft = AM_NEW;
  if (!L || !L.length) return 0;
  const fast = !!(dep && v._shear && typeof GLR === 'object' && GLR && GLR.opt.am && typeof LOOK === 'object' && LOOK.hills);
  if (fast && !LIFT_V) LIFT_V = fromView(0, -1);
  let n = 0;
  // (R2, dynamic fog: on this device's own battle (not a guest's copy, the host chose what it sent), an item made out of the
  // player's sight shows once their side has had it in live sight: a.sa, world.js fogRemember. Items from before R2 have no a.sa.)
  const fb = !G.remote && G.mem && G.me >= 0 && G.fog && G.seen === G.fog[G.me] ? 1 << (allyOf(G.me) & 31) : 0;
  for (let pass = 0; pass < 2; pass++) for (const a of L) {
    if (!AM_FLAT[a.k] !== !!pass) continue;
    if (a.x < x0 || a.x > x1 || a.y < y0 || a.y > y1 || !shows(a.x, a.y)) continue;
    if (!G.seen[cellOfPos(a.x, a.y)]) continue;   // under the shroud: never shown (or made)
    if (fb && a.sa !== undefined && !(a.sa & fb)) continue;   // (R2: made out of sight, not looked at since)
    const age = G.t - a.t0, left = a.t0 + a.life - G.t;
    if (age < 0 || left <= 0) continue;
    const p = amPic(a);
    if (!p) continue;
    const fade = Math.min(AM_FADE, a.life / 4, a.retired ? 2 : AM_FADE), al = Math.min(1, left / fade, age / 0.3 + (a.k === 'body' ? 1 : 0));
    if (al <= 0.01) continue;
    if (fast) {   // (the same picture at the same place: onHill's lift added to its corner, not set on the transform and back)
      dep(a.x, a.y, pass ? 10 : 0);
      const Lh = gLift(a.x, a.y), ga = v.globalAlpha;
      v.globalAlpha = ga * al;
      v.drawImage(p.c, a.x - p.R + LIFT_V[0] * Lh, a.y - p.R + LIFT_V[1] * Lh, p.R * 2, p.R * 2);
      v.globalAlpha = ga;
    } else put(a.x, a.y, pass ? 10 : 0, () => {
      const ga = v.globalAlpha;
      v.globalAlpha = ga * al;
      v.drawImage(p.c, a.x - p.R, a.y - p.R, p.R * 2, p.R * 2);
      v.globalAlpha = ga;
    });
    n++;
  }
  return n;
}
