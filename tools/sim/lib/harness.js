// A headless world for the Round 3 tests: a seeded skirmish with no units, both sides the players' (no computer), the map
// uncovered, structures that do not die. Helpers defined inside the game's realm: me, cy0, cy1, step(s), spot(k), mk(type,
// side, n, at, gap), far(u, p) (cells), canon() (lib/canon.js). world(opt) returns run(source) for that world.
const vm = require('vm');
function make(root) {
  const headless = require(root + '/server/headless.js'), CANON = require(root + '/tools/sim/lib/canon.js').CANON_SRC;
  return function world(opt = {}) {
    const ctx = headless.load(), run = (s) => vm.runInContext(s, ctx);
    run(CANON);
    run(`clockFix = 0; var DRAWS = 0; (() => { let s = ${opt.seed || 4242}; Math.random = () => { DRAWS++; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })()`);
    if (opt.defs) run(opt.defs);
    run(`var fresh = () => { newWorld('${opt.faction || 'allies'}', 'normal', 5, 0, false, '${opt.map || 'lake'}', ${JSON.stringify(opt.sides || null)});
      for (const t of G.teams) { t.isAI = false; t.auto = false; t.credits = 50000; }
      for (const f of G.fog) f.fill(1);
      for (const b of G.entities) if (b.kind === 'bld') b.hp = b.maxHp = 1e9;
      for (const u of G.entities) if (u.kind === 'unit') u.alive = false;
      G.entities = G.entities.filter((e) => e.alive); };
      fresh();
      var me = G.teams[0], cy0 = buildingsOf(0)[0], cy1 = buildingsOf(1)[0];
      var step = (s) => { for (let i = 0; i < Math.round(s * 30); i++) update(1 / 30); };
      var spot = (k, off) => { for (let s = 0; s < 16; s++) for (const sg of [1, -1]) { const x = cy0.x + (cy1.x - cy0.x) * k + sg * s * CELL + (off || 0), y = cy0.y + (cy1.y - cy0.y) * k + sg * s * CELL * 0.5; let good = true; for (let j = -2; j <= 2 && good; j++) for (let i = -2; i <= 2 && good; i++) if (!passableAt(x + i * CELL, y + j * CELL)) good = false; if (good) return { x, y }; } return { x: cy0.x, y: cy0.y }; };
      var mk = (type, side, n, at, gap) => Array.from({ length: n }, (_, i) => { const g = gap || 30, p = cellCenter(nearestFreeCell(cellOfPos(at.x + (i % 4) * g, at.y + Math.floor(i / 4) * g), 8)); const u = addUnit(type, G.teams[side], p.x, p.y); setGuard(u, u.x, u.y); u.staged = false; return u; });
      var far = (u, p) => Math.hypot(u.x - p.x, u.y - p.y) / CELL;
      var tough = (us) => { for (const u of us) u.hp = u.maxHp = 1e7; return us; };
      0`);
    return run;
  };
}
module.exports = { make };
