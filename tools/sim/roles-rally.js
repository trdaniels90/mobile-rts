// Transport and support participation (Round 3, section 7) and rally reserves (section 8). Headless, PASS or FAIL.
//   node tools/sim/roles-rally.js <repo>
// Roles: what the game volunteers a unit for comes from its data (world.js combatRole), never its name. Tested with the real
// APC, Radar Truck and Sentinel, and six units that do not exist, registered in UNIT_DEFS only:
//   zapc  an armed transport                    zifv  an infantry fighting vehicle (carries a squad; role: 'combat')
//   zbus  an unarmed transport                  zrad  a mobile radar vehicle
//   zfix  a repair vehicle with a defensive gun (role: 'support')      zsup  a support vehicle with two weapons (role: 'support')
const [root] = process.argv.slice(2);
const DEFS = `(() => { const V = (o) => Object.assign({ cls: 'veh', cat: 'vehicle', factions: ['allies'], cost: 800, hp: 300, armor: 'heavy', speed: 60, turn: 3, sight: 6, r: 9, draw: 'tank', size: { len: 18, wid: 12, tur: 3, barrel: 8, tz: 5 } }, o);
  const gun = { dmg: 9, rof: 0.6, range: 120, wh: 'SA', proj: 'bullet' };
  UNIT_DEFS.zapc = V({ type: 'zapc', name: 'Future Armed Transport', carry: 6, apc: true, weapon: gun });
  UNIT_DEFS.zifv = V({ type: 'zifv', name: 'Future Fighting Vehicle', carry: 4, apc: true, role: 'combat', weapon: { dmg: 30, rof: 1.2, range: 125, wh: 'AP', proj: 'shell' } });
  UNIT_DEFS.zbus = V({ type: 'zbus', name: 'Future Unarmed Transport', carry: 8, apc: true });
  UNIT_DEFS.zrad = V({ type: 'zrad', name: 'Future Mobile Radar', radar: true, armor: 'light' });
  UNIT_DEFS.zfix = V({ type: 'zfix', name: 'Future Repair Vehicle', role: 'support', weapon: gun });
  UNIT_DEFS.zsup = V({ type: 'zsup', name: 'Future Twin-Weapon Support', role: 'support', weapon: gun, weapon2: { dmg: 12, rof: 0.6, range: 160, wh: 'FLAK', proj: 'flak', air: true, ground: false } });
})();`;
const world = require(root + '/tools/sim/lib/harness.js').make(root);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'BAD  ') + m); if (!c) fails++; };
const J = (run, s) => JSON.parse(run(`JSON.stringify((() => { ${s} })())`));
let run, r;
const NEW = ['zapc', 'zifv', 'zbus', 'zrad', 'zfix', 'zsup'];
run = world({ defs: DEFS });
r = J(run, `const o = {}; for (const k of ${JSON.stringify(NEW)}.concat(['apc', 'btr', 'rtruck', 'sentinel', 'ccar', 'mtank', 'rifle', 'arty', 'engineer', 'harv', 'mcv', 'chinook', 'heli', 'lst', 'mammoth'])) o[k] = combatRole(UNIT_DEFS[k]); return o;`);
ok(r.zapc === 'transport' && r.zifv === 'combat' && r.zbus === 'transport' && r.zrad === 'support' && r.zfix === 'support' && r.zsup === 'support' && r.apc === 'transport' && r.btr === 'transport' && r.rtruck === 'support' && r.sentinel === 'combat' && r.ccar === 'support' && r.mtank === 'combat' && r.arty === 'combat' && r.heli === 'combat' && r.chinook === 'transport',
  `roles read from the data: ${Object.keys(r).map((k) => k + ' ' + r[k]).join(', ')}`);
const src = require('fs').readFileSync(root + '/src/world.js', 'utf8') + require('fs').readFileSync(root + '/src/smartattack.js', 'utf8') + require('fs').readFileSync(root + '/src/aftermath.js', 'utf8');
ok(!NEW.some((k) => src.includes(k)) && !/combatRole[^\n]*'(apc|btr|rtruck|sentinel|ccar)'/.test(src), 'no unit name in the role rule, the dispatch code, Smart Area Attack or the aftermath code (the six future units exist in UNIT_DEFS only)');
// Auto Dispatch: one of each waits at the base with ten tanks; the wave goes.
run = world({ defs: DEFS });
r = J(run, `const p = { x: cy0.x - 140, y: cy0.y + 120 }, tanks = mk('mtank', 0, GROUP_SIZE, p), sup = ${JSON.stringify(NEW.concat(['apc']))}.map((k, i) => mk(k, 0, 1, { x: cy0.x + 130 + (i % 4) * 34, y: cy0.y + 130 + Math.floor(i / 4) * 34 })[0]);
  for (const u of tanks.concat(sup)) u.staged = true; me.auto = true; step(40);
  const out = (u) => u.order.type === 'hunt' || !inBase(me, u); const o = { tanks: tanks.filter(out).length }; for (const u of sup) o[u.type] = out(u) ? 'went' : 'stayed'; o.waiting = me.waiting;
  // Release with Auto Dispatch on: a fighting unit heads out, a transport goes and waits
  const a = mk('zapc', 0, 1, { x: cy0.x + 130, y: cy0.y + 250 })[0], b = mk('zifv', 0, 1, { x: cy0.x + 170, y: cy0.y + 250 })[0]; commandMove([a, b], a.x + 20, a.y); step(2); commandRelease([a, b]); o.relApc = a.order.type + (a.staged ? '/staged' : ''); o.relIfv = b.order.type; return o;`);
ok(r.tanks === 10 && r.zifv === 'went' && ['zapc', 'zbus', 'zrad', 'zfix', 'zsup', 'apc'].every((k) => r[k] === 'stayed') && r.relApc === 'guard/staged' && r.relIfv === 'hunt',
  `Auto Dispatch: the wave of ${r.tanks} tanks goes and the fighting vehicle with it (zifv ${r.zifv}); the armed transports and support vehicles are not volunteered (${['zapc', 'apc', 'zbus', 'zrad', 'zfix', 'zsup'].map((k) => k + ' ' + r[k]).join(', ')}). RELEASE with it on: the armed transport waits at the base (${r.relApc}), the fighting vehicle heads out (${r.relIfv})`);
// The computer plans its own armies: its transports are not filtered.
run = world({ defs: DEFS });
r = J(run, `const T = G.teams[0]; T.isAI = true; const a = mk('apc', 0, 1, { x: cy0.x + 130, y: cy0.y + 130 })[0]; a.staged = true; const idle = (() => { T.isAI = true; return launchAll(T); })(); return { idle, ord: a.order.type };`);
ok(r.idle === 1 && r.ord === 'hunt', `the computer's side is not filtered (its own APC still goes when it launches: ${r.ord})`);
// Smart Area Attack.
run = world({ defs: DEFS });
r = J(run, `const p = spot(0.3), e = tough(mk('rifle', 1, 6, { x: p.x + 230, y: p.y }, 16)); for (const x of e) { x.order.hold = true; x.cstance = 'holdfire'; }
  const tanks = mk('mtank', 0, 3, p), sup = ${JSON.stringify(NEW.concat(['apc']))}.map((k, i) => mk(k, 0, 1, { x: p.x - 40 - (i % 4) * 34, y: p.y + 60 + Math.floor(i / 4) * 34 })[0]);
  const before = sup.map((u) => u.order); const res = commandAreaAttack(tanks.concat(sup), e); const o = { res, tanks: tanks.filter((u) => u.order.area).length };
  sup.forEach((u, i) => { o[u.type] = u.order.area ? 'assigned' : u.order === before[i] ? 'left alone' : 'changed'; });
  // on their own: the order is meant for them
  const alone = sup.filter((u) => u.def.weapon && combatRole(u.def) !== 'combat'); const res2 = commandAreaAttack(alone, e); o.alone = alone.map((u) => u.type + ' ' + (u.order.area ? 'assigned' : 'no')).join(', '); o.aloneN = res2.assigned;
  // and a direct attack order always works
  const apc = mk('apc', 0, 1, { x: p.x, y: p.y + 160 })[0]; commandAttack([apc], e[0]); o.direct = apc.order.type + '/' + unitControl(apc); const h0 = e[0].hp; e[0].maxHp = e[0].hp = 400; step(20); o.hit = e[0].hp < 400; return o;`);
ok(r.tanks === 3 && r.zifv === 'assigned' && ['zapc', 'zbus', 'zrad', 'zfix', 'zsup', 'apc'].every((k) => r[k] === 'left alone') && r.res.assigned === 4,
  `Smart Area Attack with a mixed selection: the three tanks and the fighting vehicle take targets (${r.res.assigned} assigned); the rest keep doing what they did (${['zapc', 'apc', 'zbus', 'zrad', 'zfix', 'zsup'].map((k) => k + ' ' + r[k]).join(', ')})`);
ok(r.aloneN >= 3 && r.direct === 'attack/manual' && r.hit, `explicit orders still work: an area attack given to the armed transports and support vehicles alone is theirs (${r.alone}); an APC ordered to attack a target attacks it (${r.direct}, target hit)`);
// Defensive fire: an armed transport parked on Guard shoots back; on Hold Fire it does not.
run = world({ defs: DEFS });
r = J(run, `const p = spot(0.3), a = mk('zapc', 0, 1, p)[0], b = mk('zapc', 0, 1, { x: p.x, y: p.y + 120 })[0]; a.hp = a.maxHp = b.hp = b.maxHp = 1e6; setStance([b], 'holdfire');
  const e1 = tough(mk('rifle', 1, 1, { x: p.x + 70, y: p.y })), e2 = tough(mk('rifle', 1, 1, { x: p.x + 70, y: p.y + 120 })); commandAttack(e1, a); commandAttack(e2, b); step(12);
  return { a: 1e7 - e1[0].hp, b: 1e7 - e2[0].hp, moved: +far(a, p).toFixed(1), ctl: unitControl(a) };`);
ok(r.a > 0 && r.b === 0 && r.moved < 6, `defensive fire: an armed transport on Guard shoots back at its attacker (damage ${Math.round(r.a)}), staying near its place (${r.moved} cells); on Hold Fire it does not (damage ${r.b})`);
// --- Rally reserves --------------------------------------------------------------------------------------------------------
run = world();
r = J(run, `const f = addBuilding('factory', me, cy0.cx + 5, cy0.cy + 7); f.buildT = 1; f.hp = f.maxHp = 1e9; const r1 = spot(0.2), r2 = spot(0.28, 160); const log = {};
  const st = (us) => [...new Set(us.map((u) => unitControl(u) + (u.staged ? '/staged' : '')))].join(); const at = (us, p) => us.filter((u) => far(u, p) < 5).length;
  setRally(f, r1.x, r1.y); const A = [0, 1, 2, 3, 4, 5].map(() => spawnUnit(me, 'mtank', f)); step(45); log.a0 = st(A) + ', ' + at(A, r1) + '/6 at the rally point';
  me.auto = true; const others = mk('mtank', 0, GROUP_SIZE, { x: cy0.x - 140, y: cy0.y + 120 }); for (const u of others) u.staged = true; step(200);
  log.a1 = st(A) + ', ' + at(A, r1) + '/6 there after 200 s of Auto Dispatch'; log.others = others.filter((u) => u.order.type === 'hunt' || !inBase(me, u)).length;
  setRally(f, r2.x, r2.y); const B = [0, 1, 2].map(() => spawnUnit(me, 'mtank', f)); step(60); log.moved = st(A) + ', ' + at(A, r1) + '/6 still at the first point; new ones: ' + st(B) + ', ' + at(B, r2) + '/3 at the new point';
  setRally(f, null, null); step(60); log.cleared = st(A) + ' ' + at(A, r1) + '/6, ' + st(B) + ' ' + at(B, r2) + '/3'; log.rally = f.rally;
  me.auto = false; const C = [0, 1].map(() => spawnUnit(me, 'mtank', f)); step(30); log.c = st(C); me.auto = true;
  const n = commandRelease([A[0], A[1]]); step(10); log.rel = n + ' released: ' + [A[0], A[1]].map((u) => unitControl(u) + '/' + u.order.type).join(', ') + '; the other four: ' + st(A.slice(2)) + ', ' + at(A.slice(2), r1) + '/4 in place';
  log.ok = [at(A, r1) >= 0, f.rally === null]; return log;`);
ok(/^reserve, 6\/6/.test(r.a0) && /^reserve, 6\/6/.test(r.a1) && r.others >= 8, `rally: six tanks built with a rally point set are reserves there (${r.a0}); ${r.a1} (the ${r.others} auto tanks went out)`);
ok(/^reserve, 6\/6 still at the first point; new ones: reserve, 3\/3/.test(r.moved), `rally point moved: ${r.moved}`);
ok(r.cleared === 'reserve 6/6, reserve 3/3' && r.rally === null && r.c === 'auto/staged', `rally point cleared (NO RALLY): the reserves already out stay reserves where they are (${r.cleared}); units built afterwards are the game's (${r.c})`);
ok(/^2 released: auto\/hunt, auto\/hunt; the other four: reserve, 4\/4/.test(r.rel), `RELEASE on two selected reserves: ${r.rel}`);
// Base defence with reserves present.
run = world();
r = J(run, `const f = addBuilding('factory', me, cy0.cx + 5, cy0.cy + 7); f.buildT = 1; f.hp = f.maxHp = 1e9; const rp = { x: cy0.x + 200, y: cy0.y + 40 }; setRally(f, rp.x, rp.y);
  const R = [0, 1, 2, 3].map(() => spawnUnit(me, 'mtank', f)); step(30); const autos = mk('mtank', 0, 4, { x: cy0.x - 150, y: cy0.y - 60 }); for (const u of autos) u.staged = true; tough(R.concat(autos));
  const at0 = R.map((u) => [u.x, u.y]); const raid = tough(mk('htank', 1, 3, { x: cy0.x - 60, y: cy0.y + 330 })); commandAttack(raid, cy0); let rDef = 0, aDef = 0, worst = 0;
  for (let s = 0; s < 60; s++) { step(1); rDef += R.filter((u) => u.defending).length; aDef = Math.max(aDef, autos.filter((u) => u.defending || u.target).length); R.forEach((u, i) => { worst = Math.max(worst, Math.hypot(u.x - at0[i][0], u.y - at0[i][1]) / CELL); }); }
  return { rDef, aDef, worst: +worst.toFixed(1), ctl: [...new Set(R.map(unitControl))].join(), hit: cy0.hitT > 0 };`);
ok(r.rDef === 0 && r.aDef >= 3 && r.ctl === 'reserve' && r.worst < 7, `base defence with reserves present: a raid on the base is answered by the game's own units (${r.aDef} of 4 engaged); the reserves are never called to it (${r.rDef} calls), stay reserves and near their rally point (moved at most ${r.worst} cells: they fire at what comes in reach, under their stance)`);
console.log(fails ? 'FAIL' : 'PASS'); process.exit(fails ? 1 : 0);
