'use strict';
// The engine's simulation savings (world.js SIMOPT) must not change a battle. Run this on any branch that has them, above all after
// merging other work into it (fog, UI, new units): it needs no browser.
//   1. source rules: G.entities only grows by push or is replaced; no entity field is tested by presence; what tryMove writes
//      (sepSoA reads everything else about a unit once a step); no switch that is not approved
//   2. the same battles with the savings on and off: the authoritative state hash every 5 s of battle, per map and seed; each
//      side's fog of war as well; ENT()'s lists against G.entities
//   3. the entities' object layouts, and fields most units carry that UNIT_LATE / BLD_LATE do not list (a hint, not a failure)
// node tools/sim/engine-release.js <repo> [--seeds 3] [--units 300] [--secs 40] [--maps bluffs,frost,city] [--other <repo B>]
// --other: the "off" battles run on another copy of the game (the same rules without the savings) instead of on this one switched off.
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(process.argv[2] || '.'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SEEDS = +arg('seeds', 3), UNITS = +arg('units', 300), SECS = +arg('secs', 40), MAPS = arg('maps', 'bluffs,frost,city').split(','), other = arg('other', '') && path.resolve(arg('other', ''));
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'BAD  ') + m); if (!c) bad++; };

// 1. Source rules
const files = fs.readdirSync(path.join(root, 'src')).filter((f) => f.endsWith('.js')), at = [], pres = [], names = [];
for (const f of files) fs.readFileSync(path.join(root, 'src', f), 'utf8').split('\n').forEach((l, i) => {
  const w = `${f}:${i + 1}`, code = l.replace(/^\s*\/\/.*/, '').replace(/\s\/\/ .*$/, '');
  if (/G\.entities\.(splice|sort|pop|shift|unshift|reverse|copyWithin|fill)\(|G\.entities\.length\s*(=[^=]|--|\+\+|-=|\+=)|G\.entities\[[^\]]*\]\s*=[^=]/.test(code)) at.push(w);
  if (f !== 'keys.js' && /['"]\w+['"] in (e|u|b|o|a|t|unit|ent|bld|src)\b|\b(e|u|b|unit|ent|bld)\.hasOwnProperty\(|hasOwnProperty\.call\((e|u|b|unit|ent|bld),|Object\.hasOwn\((e|u|b|unit|ent|bld),|Object\.(keys|entries|values)\((e|u|b|unit|ent|bld)\)/.test(code)) pres.push(w);
  if (/\b(crowdEarly|acqFast|sepSq|sepPre|acqAlly|revealSq|qshape|visBurst|waterGL|wheelfast|dslice)\b/.test(code)) names.push(w);
});
ok(!at.length, `G.entities is never changed in place (${at.join(', ') || 'none'})`);
ok(!pres.length, `no entity field tested by presence (${pres.join(', ') || 'none'}): look at each; with unitShape a field is there, undefined, from the start`);
ok(!names.length, `no unapproved engine switch or renderer experiment in src (${names.join(', ') || 'none'})`);
{
  const w = fs.readFileSync(path.join(root, 'src/world.js'), 'utf8'), i = w.indexOf('function tryMove('), body = i < 0 ? '' : w.slice(i, w.indexOf('\n}', i));
  const sets = [...new Set([...body.matchAll(/\bu\.(\w+)\s*(?:=[^=]|[-+*/]=|\+\+|--)/g)].map((m) => m[1]))], odd = sets.filter((k) => !['x', 'y', 'wire'].includes(k));
  ok(i >= 0 && !odd.length, `tryMove writes only x, y and wire on a unit (writes: ${sets.join(', ')}); anything else must not be one of id, def, team, cls, as, squeezeT, setup, moving`);
}

// 2. Matched battles
const { CANON_SRC } = require('./lib/canon.js'), rnd0 = Math.random;
function battle(repo, map, seed, simopt) {
  const env = process.env.RH_SIMOPT; process.env.RH_SIMOPT = simopt;
  const log = console.log; const g = require(path.join(repo, 'server/headless.js')).load(); process.env.RH_SIMOPT = env === undefined ? '' : env;
  const run = (s) => vm.runInContext(s, g);
  let s = seed | 0; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try {
    run(CANON_SRC); run(`clockFix = 0; newWorld('allies', 'hard', ${seed}, 0, false, '${map}', [{ faction: 'allies', ally: 0, ai: true }, { faction: 'soviets', ally: 1, ai: true }]);
      for (const t of G.teams) { t.isAI = true; t.auto = true; } G.me = -1; for (let i = 0; i < 1800; i++) update(1 / 30);
      var topUp = () => { for (const t of G.teams) { if (t.out) continue; t.credits = Math.max(t.credits, 20000); const h = buildingsOf(t.id)[0], f = buildingsOf(1 - t.id)[0]; if (!h) continue; const to = f || h, n = Math.ceil(${UNITS} / 2) - unitsOf(t.id).length, L = [];
        const mix = t.faction === 'soviets' ? ['rifle', 'grenadier', 'htank', 'rifle', 'btr', 'v2rl', 'rocket', 'htank'] : ['rifle', 'rocket', 'mtank', 'rifle', 'ltank', 'apc', 'arty', 'ranger'];
        for (let i = 0; i < n; i++) { const p = cellCenter(nearestFreeCell(cellOfPos(h.x + (to.x - h.x) * 0.33 + (i % 10) * 26 - 130, h.y + (to.y - h.y) * 0.33 + Math.floor(i / 10) * 22 - 100), 24)); L.push(addUnit(mix[i % 8], t, p.x, p.y)); }
        if (L.length) commandAttackMove(L, to.x, to.y); } }; topUp(); 0`);
    const hs = [], pop = [];
    let ms = 0, lists = true;
    for (let k = 0; k < SECS / 5; k++) {
      const t0 = process.hrtime.bigint(); run('for (let i = 0; i < 150; i++) update(1 / 30); 0'); ms += Number(process.hrtime.bigint() - t0) / 1e6;
      hs.push(run(`(typeof canonAuthHash === 'function' ? canonAuthHash() : '') + '/' + G.fog.map((f) => canonHash(Array.from(f).join(''))).join(',')`)); pop.push(run(`G.entities.filter((e) => e.alive && e.kind === 'unit').length`));
      if (run(`typeof ENT === 'function'`)) lists = lists && run(`['unit', 'bld'].every((k) => { const a = ENT(k).filter((e) => e.kind === k), b = G.entities.filter((e) => e.kind === k); return a.length === b.length && a.every((e, i) => e === b[i]); })`);
      run('topUp(); 0');
    }
    const lay = JSON.parse(run(`(() => { const out = {}; for (const kind of ['unit', 'bld']) { const L = G.entities.filter((e) => e.kind === kind), m = new Set(), n = {}; for (const e of L) { const k = Object.keys(e); m.add(k.join()); for (const f of k) if (e[f] !== undefined) n[f] = (n[f] || 0) + 1; } out[kind] = { count: L.length, layouts: m.size, n }; } return JSON.stringify(out); })()`));
    const listed = run(`typeof UNIT_LATE === 'undefined' ? null : JSON.stringify({ unit: UNIT_BASE.concat(UNIT_LATE), bld: BLD_BASE.concat(BLD_LATE) })`);
    return { hs, pop, ms, lists, lay, listed: listed && JSON.parse(listed) };
  } finally { Math.random = rnd0; console.log = log; }
}
let last = null, on = 0, off = 0;
for (const map of MAPS) for (let k = 0; k < SEEDS; k++) {
  const seed = 9100 + k, order = k % 2 ? ['on', 'off'] : ['off', 'on'], R = {};
  for (const o of order) R[o] = o === 'on' ? battle(root, map, seed, '') : battle(other || root, map, seed, '0');
  const first = R.on.hs.findIndex((h, i) => h !== R.off.hs[i]);
  ok(first < 0 && R.on.lists, `${map} seed ${seed}: ${R.on.hs.length} checks, state and fog equal${first < 0 ? '' : ` until check ${first + 1} (${(first + 1) * 5} s)`}; units ${Math.min(...R.on.pop)}-${Math.max(...R.on.pop)}; ${(R.off.ms / SECS / 30).toFixed(2)} -> ${(R.on.ms / SECS / 30).toFixed(2)} ms a step`);
  last = R.on; on += R.on.ms; off += R.off.ms;
}
// 3. Layouts
if (last && last.listed) for (const k of ['unit', 'bld']) {
  const L = last.lay[k], miss = Object.keys(L.n).filter((f) => !last.listed[k].includes(f) && L.n[f] > L.count * 0.5);
  console.log(`info ${k}: ${L.count} alive in ${L.layouts} layouts; fields most of them carry that are not listed: ${miss.join(', ') || 'none'}`);
}
console.log(`info time: ${(100 * (1 - on / off)).toFixed(0)}% less with the savings on (this machine, not a benchmark)`);
console.log(bad ? `FAIL (${bad})` : 'PASS'); process.exit(bad ? 1 : 0);
