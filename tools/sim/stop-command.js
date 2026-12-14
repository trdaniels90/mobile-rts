// The Stop command (Round 3, section 4). Headless, PASS or FAIL.   node tools/sim/stop-command.js <repo>
// Stop: the selected units drop their orders and stay where they are, still the player's. It is no longer a release to the
// game: only Release to Auto Dispatch is. Every scenario runs with Auto Dispatch ON and the enemy base known, for 220 s after
// the Stop (the old automatic return to base came after 180 s), and checks each stopped unit: where it is (within 1.5 cells
// of where it stopped), whose it is (unitControl 'manual'), never staged, never hunting, never called to base defence.
const [root] = process.argv.slice(2); const world = require(root + '/tools/sim/lib/harness.js').make(root);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'BAD  ') + m); if (!c) fails++; };
const J = (run, s) => JSON.parse(run(`JSON.stringify((() => { ${s} })())`));
// watch(us): stop them now, run 220 s with Auto Dispatch on, report.
const WATCH = `var held = (us, secs) => { const at = us.map((u) => [u.x, u.y]); let hunt = 0, staged = 0, def = 0, lost = 0, worst = 0; me.auto = true;
  for (let s = 0; s < (secs || 220); s++) { step(1); us.forEach((u, i) => { if (!u.alive) { lost++; return; } if (u.order.type === 'hunt') hunt++; if (u.staged) staged++; if (u.defending) def++; worst = Math.max(worst, Math.hypot(u.x - at[i][0], u.y - at[i][1]) / CELL); }); }
  return { hunt, staged, def, lost, worst: +worst.toFixed(2), ctl: [...new Set(us.map(unitControl))].join(), ord: [...new Set(us.map((u) => u.order.type + (u.order.area ? '/area' : '')))].join(), stance: [...new Set(us.map(stanceOf))].join() }; };`;
const good = (r, stance) => r.worst <= 1.5 && !r.hunt && !r.staged && !r.def && !r.lost && r.ctl === 'manual' && r.ord === 'guard' && (!stance || r.stance === stance);
const say = (r) => `moved at most ${r.worst} cells in 220 s, ${r.ctl}, order ${r.ord}, hunting ${r.hunt}, staged ${r.staged}, base defence ${r.def}`;
let run, r;
run = world(); run(WATCH);
r = J(run, `const p = spot(0.3), a = mk('mtank', 0, 8, p); commandMove(a, cy1.x, cy1.y); step(3); const mv = a.filter((u) => u.dest).length; commandStop(a); return Object.assign({ mv }, held(a));`);
ok(good(r) && r.mv >= 6, `a moving tank column (${r.mv} of 8 under way) stopped: ${say(r)}`);
run = world({ map: 'bridge' }); run(WATCH);
r = J(run, `const B = G.bridges[0], deck = []; for (let c = 0; c < NCELLS; c++) if (G.terr[c] === 5 && !(G.ford && G.ford[c])) deck.push(c);
  const mid = cellCenter(deck[Math.floor(deck.length / 2)]), a = mk('mtank', 0, 5, spot(0.3)); commandMove(a, mid.x, mid.y);
  let on = 0; for (let s = 0; s < 240 && on < 3; s++) { step(1); on = a.filter((u) => G.terr[cellOfPos(u.x, u.y)] === 5).length; }
  commandStop(a); const res = held(a); res.on = on; res.still = a.filter((u) => G.terr[cellOfPos(u.x, u.y)] === 5).length; return res;`);
ok(good(r) && r.on >= 3 && r.still >= r.on, `an army stopped on a bridge it took (${r.on} tanks on the deck, ${r.still} still on it at the end): ${say(r)}`);
run = world(); run(WATCH);
r = J(run, `const p = spot(0.35), a = mk('mtank', 0, 6, p), e = tough(mk('htank', 1, 4, { x: p.x + 420, y: p.y })); for (const x of e) { x.order.hold = true; x.cstance = 'holdfire'; }
  const res0 = commandAreaAttack(a, e); step(2); const eng = Object.keys(G.saa || {}).length, on = a.filter((u) => u.order.area).length; commandStop(a); step(1);
  const res = held(a); res.eng = eng; res.on = on; res.left = Object.keys(G.saa || {}).length; res.assigned = res0.assigned; return res;`);
ok(good(r) && r.on === 6 && r.eng === 1 && r.left === 0, `a Smart Area Attack stopped (${r.on} units on it, ${r.eng} engagement): the engagement is dropped (${r.left} left), ${say(r)}`);
run = world(); run(WATCH);
r = J(run, `const p = spot(0.4), a = mk('arty', 0, 4, p); commandGuard(a, p.x + 40, p.y); step(6); commandStop(a); return held(a);`);
ok(good(r), `artillery placed on Guard, then stopped: ${say(r)}`);
run = world(); run(WATCH);
r = J(run, `const p = { x: cy0.x + 110, y: cy0.y + 110 }, a = mk('mtank', 0, 3, p), rest = mk('mtank', 0, GROUP_SIZE, { x: cy0.x - 130, y: cy0.y + 110 }); for (const u of a.concat(rest)) u.staged = true;
  const was = a.map(unitControl).join(); commandStop(a); const res = held(a); res.was = was; res.restOut = rest.filter((u) => !inBase(me, u) || u.order.type === 'hunt').length; res.waves = me.waves || 0; return res;`);
ok(good(r) && r.was === 'auto,auto,auto' && r.restOut >= 5, `three of the units waiting for Auto Dispatch (auto, staged) stopped: they are the player's now and stay (${say(r)}); the others went out with a wave (${r.restOut} out, waves ${r.waves})`);
run = world(); run(WATCH);
r = J(run, `const f = addBuilding('factory', me, cy0.cx + 5, cy0.cy + 7); f.buildT = 1; f.hp = f.maxHp = 1e9; const rp = spot(0.2); setRally(f, rp.x, rp.y);
  const a = [0, 1, 2, 3].map(() => spawnUnit(me, 'mtank', f)); step(40); const was = [...new Set(a.map(unitControl))].join(), atRally = a.filter((u) => far(u, rp) < 5).length; commandStop(a); const res = held(a); res.was = was; res.atRally = atRally; return res;`);
ok(good(r) && r.was === 'reserve' && r.atRally === 4, `rally reserves (${r.atRally} of 4 at the rally point, state ${r.was}) stopped: not handed to Auto Dispatch, ${say(r)}`);
for (const st of ['hold', 'holdfire']) {
  run = world(); run(WATCH);
  r = J(run, `const p = spot(0.3), a = mk('mtank', 0, 4, p); setStance(a, '${st}'); commandMove(a, p.x + 300, p.y); step(2); commandStop(a); return held(a);`);
  ok(good(r, st), `${st === 'hold' ? 'Hold Position' : 'Hold Fire'} units moving, then stopped: the stance is kept (${r.stance}), ${say(r)}`);
}
run = world(); run(WATCH);
r = J(run, `const p = spot(0.3), a = mk('mtank', 0, 6, p); commandMove(a, p.x + 100, p.y); step(2); commandStop(a); const h = held(a, 200); me.auto = true;
  const n = commandRelease(a.slice(0, 2)); step(20); return { h, n, rel: a.slice(0, 2).map((u) => unitControl(u) + '/' + u.order.type), kept: a.slice(2).map((u) => unitControl(u) + '/' + u.order.type) };`);
ok(good(r.h) && r.n === 2 && r.rel.every((s) => s === 'auto/hunt') && r.kept.every((s) => s === 'manual/guard'), `Release stays a separate, deliberate command: after Stop and 200 s nothing was released; RELEASE on two of the six sends those two (${r.rel.join(', ')}), the other four stay (${r.kept[0]})`);
// The special cases.
run = world(); run(WATCH);
r = J(run, `const p = spot(0.2), h = mk('harv', 0, 1, p)[0]; commandMove([h], p.x + 150, p.y); step(1); const hs0 = h.hs; commandStop([h]); const hs1 = h.hs; step(30);
  const pad = buildingsOf(0).find((b) => b.def.pads) || null; const heli = addUnit('heli', me, p.x, p.y); heli.as = 'air'; heli.alt = 40; commandMove([heli], p.x + 300, p.y); step(2); commandStop([heli]);
  const d = addBuilding('depot', me, cy0.cx + 6, cy0.cy + 8); d.buildT = 1; d.hp = d.maxHp = 1e9; const t = mk('mtank', 0, 1, { x: d.x + 60, y: d.y + 60 })[0]; t.hp = 20; commandRepair([t], d);
  let onPad = false; for (let s = 0; s < 60 && !onPad; s++) { step(1); onPad = d.svc === t && t.repairing; } commandStop([t]); const freed = d.svc !== t, tctl = unitControl(t), tord = t.order.type; step(10);
  G.teams[1].isAI = true; const ai = mk('htank', 1, 1, spot(0.6))[0]; commandMove([ai], ai.x + 60, ai.y); commandStop([ai]);
  return { hs0, hs1, harvCtl: unitControl(h), harvWorks: h.hs !== 'manual', heli: unitControl(heli) + '/' + heli.order.type + (heli.order.pad ? '/pad' : '') + (heli.staged ? '/staged' : ''), onPad, freed, tctl, tord, tNear: far(t, d) < 6, tRep: t.repairing, ai: ai.order.type + (ai.staged ? '/staged' : '') + '/' + (ai.dest ? 'going' : 'still') + '/' + unitControl(ai) };`);
ok(r.hs0 === 'manual' && r.hs1 === 'seek' && r.harvWorks, `special case, an Ore Truck: Stop sends it back to harvesting (state ${r.hs0} -> ${r.hs1}); it is never part of army management (${r.harvCtl})`);
ok(r.heli === 'auto/guard/pad/staged', `special case, an aircraft: it cannot wait in the air, so Stop sends it home to its pad as before (${r.heli})`);
ok(r.onPad && r.freed && r.tctl === 'manual' && r.tord === 'guard' && r.tNear && !r.tRep, `special case, a tank being repaired on the depot's pad: Stop frees the pad, the repair ends, the tank stays beside the depot, the player's (${r.tctl}/${r.tord})`);
ok(r.ai === 'guard/staged/going/auto', `special case, the computer's own unit: Stop still sends it back to its base (${r.ai}): the computer's planning is unchanged`);
// Traffic: a column stopped on a bridge, and then an Auto Dispatch wave of its own side has to drive through it. Friends still shove
// each other (the game's crowd rules: a stopped column must not close a bridge to its own army), so the stopped tanks give way; they
// must stay the player's, keep their spots and be back on them afterwards, and the wave must get through.
run = world({ map: 'bluffs' });
r = J(run, `const br = G.bridges[0], ux = br.b.x - br.a.x, uy = br.b.y - br.a.y, L = Math.hypot(ux, uy), dx = ux / L, dy = uy / L;
  const us = mk('mtank', 0, 6, { x: br.a.x - dx * 200, y: br.a.y - dy * 200 }, 18); const w = mk('mtank', 0, 10, { x: cy0.x + 80, y: cy0.y + 120 }); w.forEach((u) => { u.staged = true; u.manual = false; });
  commandMove(us, br.b.x + dx * 300, br.b.y + dy * 300); step(7); commandStop(us); const at = us.map((u) => [u.x, u.y]); const onDeck = us.filter((u) => G.terr[cellOfPos(u.x, u.y)] === 5).length; setAuto(me, true, null);
  let worst = 0; for (let s = 0; s < 220; s++) { step(1); worst = Math.max(worst, ...us.map((u, i) => Math.hypot(u.x - at[i][0], u.y - at[i][1]) / CELL)); }
  return { onDeck, worst, end: Math.max(...us.map((u, i) => Math.hypot(u.x - at[i][0], u.y - at[i][1]) / CELL)), anchor: Math.max(...us.map((u, i) => Math.hypot(u.order.x - at[i][0], u.order.y - at[i][1]) / CELL)),
    states: [...new Set(us.map(unitControl))].join(), wave: w.filter((u) => far(u, cy0) > 12).length };`);
ok(r.onDeck >= 4 && r.anchor < 0.01 && r.end < 1.5 && r.states === 'manual' && r.wave === 10, `a column stopped on the bridge (${r.onDeck} of 6 on the deck) with an Auto Dispatch wave of 10 driving through it: the wave gets through (${r.wave} of 10 out), the stopped tanks are shoved up to ${r.worst.toFixed(1)} cells aside while it passes, their spots do not move (${r.anchor.toFixed(2)} cells) and after 220 s they are back within ${r.end.toFixed(1)} cells of them, still ${r.states}`);
console.log(fails ? 'FAIL' : 'PASS'); process.exit(fails ? 1 : 0);
