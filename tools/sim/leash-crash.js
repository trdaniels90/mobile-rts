// The ten-minute crash of Round 2, as a regression test (Round 3, section 17). Headless, PASS or FAIL.
//   node tools/sim/leash-crash.js <repo>
// The fault: in updateUnit (world.js) a guarding unit that is answering fire ("avenging") loses its target when the shooter
// is beyond its reach, and the line after, the Round 2 pursuit leash, read that target's position: "Cannot read properties
// of null". The exact timing is rebuilt here by hand, with no luck involved, and then every other way a target can become
// invalid under the leash is tried. The whole file is run twice:
//   A  against this repository: nothing may throw;
//   B  against a copy of it with the fix taken out again (the "u.target &&" guard removed from the leash line): the first
//      scenario MUST throw, or this test proves nothing.
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'); const [root] = process.argv.slice(2);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'BAD  ') + m); if (!c) fails++; };
const GUARD = "if (avenging && u.target && !told && o.type === 'guard' && !o.amove && !teamOf(u).isAI &&";
const src = fs.readFileSync(root + '/src/world.js', 'utf8');
ok(src.split(GUARD).length === 2, 'the leash line with its guard is in world.js exactly once');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rh-leash-'));
fs.mkdirSync(tmp + '/server'); fs.mkdirSync(tmp + '/src');
fs.copyFileSync(root + '/server/headless.js', tmp + '/server/headless.js');
for (const f of fs.readdirSync(root + '/src')) if (f.endsWith('.js')) fs.copyFileSync(root + '/src/' + f, tmp + '/src/' + f);
fs.writeFileSync(tmp + '/src/world.js', src.replace(GUARD, GUARD.replace('u.target && ', '')));
const SETUP = `(() => { let s = 5; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  newWorld('allies', 'normal', 5, 0, false, 'lake'); for (const t of G.teams) { t.isAI = false; t.auto = false; } for (const f of G.fog) f.fill(1);
  for (const b of G.entities) if (b.kind === 'bld') b.hp = b.maxHp = 1e9; for (const u of G.entities) if (u.kind === 'unit') u.alive = false; G.entities = G.entities.filter((e) => e.alive); })();
  var cy0 = buildingsOf(0)[0], cy1 = buildingsOf(1)[0];
  var at = (k, dy) => cellCenter(nearestFreeCell(cellOfPos(cy0.x + (cy1.x - cy0.x) * k, cy0.y + (cy1.y - cy0.y) * k + (dy || 0)), 12));
  var mk = (type, side, p) => { const u = addUnit(type, G.teams[side], p.x, p.y); setGuard(u, u.x, u.y); u.staged = false; return u; };
  // a guard of the player's that is answering a shooter far beyond its reach (what a retreating artillery piece leaves behind)
  var avenger = (k, dy) => { const u = mk('mtank', 0, at(k, dy)), e = mk('v2rl', 1, at(k + 0.45, dy)); u.avenge = e; u.target = e; u.think = 0; return { u, e }; };
  var tick = (n) => { let err = null; try { for (let i = 0; i < (n || 1); i++) update(1 / 30); } catch (x) { err = String(x && x.message); } return err; };
  0`;
const SC = {
  'the original timing: the shooter is beyond reach when the unit next thinks': `const { u, e } = avenger(0.2); const d = Math.round(Math.hypot(u.x - e.x, u.y - e.y)); const err = tick(3); return { err, note: 'shooter ' + d + ' px away; target now ' + (u.target ? 'kept' : 'dropped') };`,
  'target destroyed immediately before the leash is evaluated': `const { u, e } = avenger(0.2); e.x = u.x + 60; e.y = u.y; tick(1); u.avenge = e; u.target = e; u.think = 0; e.hp = 0; e.alive = false; const err = tick(3); return { err, note: 'target ' + (u.target ? 'kept' : 'dropped') };`,
  'target removed from the world': `const { u, e } = avenger(0.2); e.alive = false; G.entities = G.entities.filter((x) => x !== e); G.byId.delete(e.id); u.think = 0; const err = tick(3); return { err, note: 'target ' + (u.target ? 'kept' : 'dropped') };`,
  'target invalid during reassignment (a new shooter takes over as the old one goes)': `const { u, e } = avenger(0.2); const e2 = mk('v2rl', 1, at(0.7, 80)); u.think = 0; const err1 = tick(1); u.avenge = e2; u.target = e2; e.alive = false; u.think = 0; const err = err1 || tick(3); return { err, note: 'target ' + (u.target ? 'kept' : 'dropped') };`,
  'target disappears during retaliation (it dives under a Convoy Screen)': `const { u, e } = avenger(0.2); e.x = u.x + 80; e.y = u.y; tick(2); u.avenge = e; u.target = e; e.screenT = G.t + 99; e.exposed = false; e.x += 900; u.think = 0; const err = tick(3); return { err, note: 'target ' + (u.target ? 'kept' : 'dropped') };`,
  'forty units lose their targets in the same step': `const L = []; for (let i = 0; i < 40; i++) L.push(avenger(0.15 + (i % 8) * 0.01, Math.floor(i / 8) * 34)); for (const { u } of L) u.think = 0; const err = tick(2); for (const { u, e } of L) { e.alive = false; u.think = 0; } const err2 = tick(3); return { err: err || err2, note: L.filter((x) => !x.u.target).length + ' of 40 without a target afterwards' };`,
  'target invalid during a Smart Area Attack': `const { u, e } = avenger(0.2); const near = mk('htank', 1, at(0.2, 90)); near.hp = near.maxHp = 1e7; commandAreaAttack([u], [near]); u.avenge = e; u.think = 0; const err1 = tick(2); near.alive = false; u.avenge = e; u.target = e; u.think = 0; const err = err1 || tick(40); return { err, note: 'order now ' + u.order.type + ', engagements ' + Object.keys(G.saa || {}).length };`,
  'ten minutes of a real fight on this code (the run that crashed)': `G.teams[0].auto = false; const A = [], B = []; for (let i = 0; i < 30; i++) { A.push(mk(i % 3 ? 'mtank' : 'arty', 0, at(0.3 + (i % 6) * 0.01, Math.floor(i / 6) * 34))); B.push(mk(i % 3 ? 'htank' : 'v2rl', 1, at(0.5 + (i % 6) * 0.01, Math.floor(i / 6) * 34))); }
    for (const u of A) u.order.hold = true; let err = null, t = 0;
    for (; t < 600 && !err; t += 5) { if (t % 30 === 0) { for (let i = 0; i < 6; i++) { const b = mk(i % 2 ? 'v2rl' : 'htank', 1, at(0.62, i * 34)); commandAttackMove([b], A[0].x, A[0].y); const a = mk(i % 2 ? 'mtank' : 'arty', 0, at(0.28, i * 34)); a.order.hold = true; } } err = tick(150); }
    return { err, note: 'ran ' + Math.round(G.t) + ' s, ' + G.entities.filter((x) => x.alive && x.kind === 'unit').length + ' units alive, lost ' + G.teams[0].stats.lost + ' + ' + G.teams[1].stats.lost };`,
};
function pass(dir, label) {
  const out = {};
  for (const name of Object.keys(SC)) {
    const ctx = require(dir + '/server/headless.js').load(), run = (s) => vm.runInContext(s, ctx);
    run(SETUP);
    out[name] = JSON.parse(run(`JSON.stringify((() => { ${SC[name]} })())`));
  }
  return out;
}
const names = Object.keys(SC);
const A = pass(root, 'A');
for (const n of names) ok(!A[n].err, `this code: ${n}: no error (${A[n].note})`);
const B = pass(tmp, 'B');
const threw = names.filter((n) => B[n].err);
ok(B[names[0]].err && /null/.test(B[names[0]].err), `with the fix taken out again, the original timing throws ("${B[names[0]].err}"), so this test fails on the defect and passes on the fix`);
console.log(`     with the fix taken out: ${threw.length} of ${names.length} scenarios throw (${threw.map((n) => n.split(':')[0].split(' (')[0]).join('; ')})`);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fails ? 'FAIL' : 'PASS'); process.exit(fails ? 1 : 0);
