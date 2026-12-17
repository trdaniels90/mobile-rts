// Attack alerts (alerts.js) and the production cue (world.js readyCue). Headless, PASS or FAIL.   node tools/sim/alerts-test.js <repo>
// Real fights on Lakeside (harness: both sides the players', structures that do not die), with alerts.js ticking every frame
// as ui.js does and a stand-in for the one voice channel (a line holds it for 1.6 s; a line of the same or lower priority
// waits, as ui.js alertSay). Cases: a structure under fire, an army under fire away from the base, base and army at once,
// two distant fights, a second fight close to the first, sustained fire for two minutes in a 40 v 40 battle, the incidents
// going after KEEP s, Jump to alert's order, and 24 units off the line (routine chimes, important units announced).
const [root] = process.argv.slice(2);
const fs = require('fs'), vm = require('vm');
const world = require(root + '/tools/sim/lib/harness.js').make(root);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'BAD  ') + m); if (!c) fails++; };
const J = (run, s) => JSON.parse(run(`JSON.stringify((() => { ${s} })())`));
const SRC = fs.readFileSync(root + '/src/alerts.js', 'utf8');
function setup(opt) {
  const run = world(opt);
  run(SRC.replace('const Alerts =', 'var Alerts ='));
  // play(s): the battle and the alerts, frame by frame; the voice channel; every line heard (eva) with its time.
  run(`var heard = [], voiceEnd = -1, voicePri = -1;
    hooks.eva = (msg) => heard.push({ t: +G.t.toFixed(2), msg });
    var vsay = (msg, pri) => { if (G.t < voiceEnd && voicePri >= pri) return false; voiceEnd = G.t + 1.6; voicePri = pri; heard.push({ t: +G.t.toFixed(2), msg, alert: true }); return true; };
    var play = (s) => { for (let i = 0; i < Math.round(s * 30); i++) { update(1 / 30); Alerts.tick({ me: 0, on: true, say: vsay }); } };
    var warnings = () => heard.filter((h) => h.alert);
    var fight = (ours, theirs) => { for (const e of theirs) commandAttack([e], ours[0]); };
    Alerts.reset(); play(0.2); 0`);
  return run;
}
let run, r;

// 1. A structure under fire for 60 s: one incident, one warning.
run = setup();
r = J(run, `const p = { x: cy0.x + 6 * CELL, y: cy0.y + 2 * CELL }, e = tough(mk('mtank', 1, 4, p)); for (const u of e) commandAttack([u], cy0);
  play(60); return { w: warnings(), inc: Alerts.stats.incidents, hits: Alerts.stats.hits, list: Alerts.list.map((i) => [i.kind, i.hits, i.spoke]) };`);
ok(r.w.length === 1 && r.w[0].msg === 'Base under attack' && r.inc === 1 && r.hits > 20, `building under fire 60 s: ${r.hits} hits, ${r.inc} incident, warnings ${JSON.stringify(r.w)}`);

// 2. An army under fire away from the base: Forces under attack, once.
run = setup();
r = J(run, `const p = spot(0.5), a = tough(mk('mtank', 0, 6, p)), e = tough(mk('htank', 1, 4, { x: p.x + 200, y: p.y })); for (const u of a) { u.cstance = 'holdfire'; u.order.hold = true; }
  fight(a, e); play(40); return { w: warnings(), inc: Alerts.stats.incidents, kinds: Alerts.list.map((i) => i.kind) };`);
ok(r.w.length === 1 && r.w[0].msg === 'Forces under attack' && r.inc === 1, `army under fire 40 s away from the base: ${r.inc} incident (${r.kinds}), warnings ${JSON.stringify(r.w)}`);

// 3. Base and army attacked in the same second: base first, forces after the gap, never overlapping.
run = setup();
r = J(run, `const p = spot(0.5), a = tough(mk('mtank', 0, 6, p)), e = tough(mk('htank', 1, 4, { x: p.x + 200, y: p.y })); for (const u of a) { u.cstance = 'holdfire'; u.order.hold = true; }
  const b = tough(mk('mtank', 1, 3, { x: cy0.x + 6 * CELL, y: cy0.y + 2 * CELL }));
  fight(a, e); for (const u of b) commandAttack([u], cy0); play(40); return { w: warnings() };`);
const gap3 = r.w.length === 2 ? r.w[1].t - r.w[0].t : -1;
ok(r.w.length === 2 && r.w.some((x) => x.msg === 'Base under attack') && r.w.some((x) => x.msg === 'Forces under attack') && gap3 >= 1.6, `base and army at once: ${JSON.stringify(r.w)} (${gap3.toFixed(1)} s apart, no overlap)`);

// 4. Two forces fights far apart, both starting within the cooldown: both announced (the second after the gap).
run = setup();
r = J(run, `const p = spot(0.45), q = spot(0.45, 0); q.x = p.x; q.y = p.y + 34 * CELL; const q2 = cellCenter(nearestFreeCell(cellOfPos(q.x, q.y), 10));
  const a = tough(mk('mtank', 0, 4, p)), e = tough(mk('htank', 1, 3, { x: p.x + 200, y: p.y })), a2 = tough(mk('mtank', 0, 4, q2)), e2 = tough(mk('htank', 1, 3, { x: q2.x + 200, y: q2.y }));
  for (const u of a.concat(a2)) { u.cstance = 'holdfire'; u.order.hold = true; }
  fight(a, e); play(2); fight(a2, e2); play(30); return { w: warnings(), inc: Alerts.stats.incidents, d: Math.hypot(p.x - q2.x, p.y - q2.y) / CELL };`);
ok(r.w.length === 2 && r.w.every((x) => x.msg === 'Forces under attack') && r.w[1].t - r.w[0].t >= 4 - 1e-6, `two fights ${r.d.toFixed(0)} cells apart: ${r.inc} incidents, warnings ${JSON.stringify(r.w)}`);

// 5. A second fight close to the first (12 cells), within the cooldown: its own incident and ping, no second warning.
run = setup();
r = J(run, `const p = spot(0.45), q = { x: p.x, y: p.y + 12 * CELL }, q2 = cellCenter(nearestFreeCell(cellOfPos(q.x, q.y), 6));
  const a = tough(mk('mtank', 0, 4, p)), e = tough(mk('htank', 1, 3, { x: p.x + 200, y: p.y })), a2 = tough(mk('mtank', 0, 4, q2)), e2 = tough(mk('htank', 1, 3, { x: q2.x + 200, y: q2.y }));
  for (const u of a.concat(a2)) { u.cstance = 'holdfire'; u.order.hold = true; }
  fight(a, e); play(5); fight(a2, e2); play(20); return { w: warnings(), inc: Alerts.stats.incidents, list: Alerts.list.length };`);
ok(r.w.length === 1 && r.inc >= 2, `a second fight 12 cells from the first: ${r.inc} incidents (${r.list} still listed), warnings ${JSON.stringify(r.w)}`);

// 6. Sustained fire: a 40 v 40 battle in the field for 120 s, then a raid on the base during it.
run = setup();
r = J(run, `const p = spot(0.5), a = mk('mtank', 0, 20, p).concat(mk('rifle', 0, 20, { x: p.x - 150, y: p.y })), e = mk('htank', 1, 20, { x: p.x + 260, y: p.y }).concat(mk('rifle', 1, 20, { x: p.x + 380, y: p.y }));
  for (const u of a) commandAttack([u], e[0]); for (const u of e) commandAttack([u], a[0]);
  const t0 = G.t; let peak = 0; for (let s = 0; s < 60; s++) { play(1); peak = Math.max(peak, Alerts.list.length); }
  const raid = tough(mk('mtank', 1, 3, { x: cy0.x + 6 * CELL, y: cy0.y + 2 * CELL })); for (const u of raid) commandAttack([u], cy0);
  for (let s = 0; s < 60; s++) { play(1); peak = Math.max(peak, Alerts.list.length); }
  const w = warnings(); let minGap = 99; for (let i = 1; i < w.length; i++) minGap = Math.min(minGap, w[i].t - w[i - 1].t);
  return { w, hits: Alerts.stats.hits, inc: Alerts.stats.incidents, peak, minGap, alive: [a.filter((u) => u.alive).length, e.filter((u) => u.alive).length] };`);
const forces6 = r.w.filter((x) => x.msg === 'Forces under attack').length, base6 = r.w.filter((x) => x.msg === 'Base under attack').length;
ok(forces6 >= 1 && forces6 <= 3 && base6 === 1 && r.minGap >= 1.6 && r.peak <= 8, `40 v 40 for 120 s with a base raid at 60 s: ${r.hits} hits, ${r.inc} incidents (at most ${r.peak} at once), ${r.w.length} warnings, ${forces6} forces and ${base6} base, at least ${r.minGap.toFixed(1)} s apart ${JSON.stringify(r.w)}; left ${r.alive}`);

// 7. Incidents go KEEP s after their last hit; Jump to alert goes newest first, then round in a fixed order.
run = setup();
r = J(run, `const mkInc = (x, y) => { const u = mk('mtank', 0, 1, { x, y })[0]; u.hitT = G.t; return u; };
  const p = spot(0.4); mkInc(p.x, p.y); play(1); mkInc(p.x, p.y + 30 * CELL); play(1); const c = mkInc(p.x + 30 * CELL, p.y); play(1);
  const ids = Alerts.list.map((i) => i.id), seq = [1, 2, 3, 4].map(() => Alerts.next().id);
  c.hitT = G.t; play(0.5);   // the oldest... no: the third is hit again; a fresh J (after the wait) starts from it
  const n = Alerts.list.length; play(Alerts.T.KEEP + 1); return { ids, seq, n, after: Alerts.list.length, next: Alerts.next() };`);
ok(r.n === 3 && r.seq.join() === [r.ids[2], r.ids[1], r.ids[0], r.ids[2]].join() && r.after === 0 && r.next === null, `three incidents ${r.ids}: J goes ${r.seq} (newest, then older, then round); ${r.after} left ${run('Alerts.T.KEEP')} s after the last hit, J then has nothing`);

// 8. 24 units off the line: routine ones chime, important ones are announced (and no faction is left without a voiced unit).
run = setup();
r = J(run, `heard.length = 0; const f = addBuilding('factory', me, cy0.cx + 5, cy0.cy + 7); f.buildT = 1; const br = addBuilding('barracks', me, cy0.cx - 4, cy0.cy + 7); br.buildT = 1;
  me.credits = 1e6; for (let i = 0; i < 12; i++) readyCue(me, 'rifle'), play(0.5); for (let i = 0; i < 8; i++) readyCue(me, 'ltank'), play(0.5); for (const t of ['harv', 'mammoth', 'engineer', 'heli']) readyCue(me, t), play(5);
  const voiced = {}; for (const [k, d] of Object.entries(UNIT_DEFS)) if (!d.scripted && unitVoiced(k)) for (const fa of d.factions || []) (voiced[fa] = voiced[fa] || []).push(k);
  return { cues: heard.filter((h) => h.msg === 'cue:ready').length, ready: heard.filter((h) => h.msg === 'Unit ready').length, voiced };`);
ok(r.cues >= 15 && r.ready === 4 && ['allies', 'soviets', 'rebels'].every((f) => (r.voiced[f] || []).length >= 3), `20 routine units: ${r.cues} chimes; 4 important units: ${r.ready} "Unit ready"; voiced per faction ${JSON.stringify(r.voiced)}`);

console.log(fails ? `FAIL (${fails})` : 'PASS');
process.exit(fails ? 1 : 0);
