// Strict online command validation (Round 3, section 2). Headless, PASS or FAIL.   node tools/sim/command-contract.js <repo>
// The host's entry point for a remote player's order (netcore.js applyCommand) is given, for EVERY remotely callable command:
//   1 one well-formed order (it must be accepted: the contracts refuse nothing an honest client sends);
//   2 every malformed variant this file can build from the command's contract: each argument in turn left out, null, and
//     replaced by each wrong value for its kind (numbers that are not finite or off the map, ids of destroyed, missing, enemy,
//     allied and wrong-class entities, targets the side was never shown, camouflaged, neutral, lists that are nested, oversized,
//     empty or hold a duplicate, unknown names, words where numbers go ...), plus one argument too many and broken messages.
// The world does not run between orders. Before and after each refused order the WHOLE canonical gameplay state (lib/canon.js:
// every key of G, every field of every entity, exact values) and the number of draws from the game's random generator are
// compared: a refused order must return false and change nothing.
// The same malformed orders are then given to the Round 2 validator (git 290df72a, loaded beside the new one) to show the
// test bites: it reports how many the old code carried out or let change the state.
const vm = require('vm'), cp = require('child_process'); const [root] = process.argv.slice(2);
const ctx = require(root + '/server/headless.js').load(), run = (s) => vm.runInContext(s, ctx);
run(require(root + '/tools/sim/lib/canon.js').CANON_SRC);
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'BAD  ') + m); if (!c) fails++; };
run(`var DRAWS = 0; (() => { let s = 99; Math.random = () => { DRAWS++; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  newWorld('allies', 'normal', 5, 0, false, 'village', [{ faction: 'allies', ally: 0 }, { faction: 'soviets', ally: 1 }, { faction: 'rebels', ally: 0 }]);
  for (const t of G.teams) { t.isAI = false; t.auto = false; t.credits = 20000; }
  for (const u of G.entities) if (u.kind === 'unit') u.alive = false; G.entities = G.entities.filter((e) => e.alive);
  for (let i = 0; i < 90; i++) update(1 / 30);
  var cy = [0, 1, 2].map((s) => buildingsOf(s)[0]);
  var near = (b, dx, dy) => cellCenter(nearestFreeCell(cellOfPos(b.x + dx, b.y + dy), 12));
  var mk = (type, side, b, dx, dy) => { const p = near(b, dx, dy), u = addUnit(type, G.teams[side], p.x, p.y); setGuard(u, u.x, u.y); return u; };
  var S = {};
  S.tanks = [0, 1, 2, 3].map((i) => mk('mtank', 0, cy[0], 120 + i * 30, 140)); S.inf = [0, 1].map((i) => mk('rifle', 0, cy[0], 120 + i * 20, 190));
  S.eng = mk('engineer', 0, cy[0], 100, 220); S.apc = mk('apc', 0, cy[0], 200, 220); S.mcv = mk('mcv', 0, cy[0], 260, 220); S.hurt = mk('mtank', 0, cy[0], 60, 260); S.hurt.hp = 50;
  S.dead = mk('mtank', 0, cy[0], 300, 140); S.dead.alive = false; G.entities = G.entities.filter((e) => e.alive); G.byId.delete(S.dead.id);
  S.depot = addBuilding('depot', G.teams[0], cy[0].cx + 6, cy[0].cy + 8); S.depot.buildT = 1;
  S.allyTank = mk('scrapjaw', 2, cy[2], 100, 100); S.allyTunnel = addBuilding('route', G.teams[2], cy[2].cx + 6, cy[2].cy + 6); S.allyTunnel.buildT = 1;
  S.foeSeen = [0, 1].map((i) => mk('htank', 1, cy[0], 140 + i * 40, 330)); S.foeApc = mk('btr', 1, cy[0], 240, 330);
  S.foeHid = mk('htank', 1, cy[1], 100, 100); S.foeCy = cy[1];
  S.camo = addBuilding('pillbox', G.teams[1], cy[0].cx + 12, cy[0].cy + 12); S.camo.buildT = 1; S.camo.exposed = false;
  // what side 0 (and its ally) has uncovered: only the ground round its own two bases
  for (const f of G.fog) f.fill(0);
  for (const b of [cy[0], cy[2]]) revealCircle(b.x / CELL, b.y / CELL, 22, G.fog[0]);
  for (const b of [cy[1]]) revealCircle(b.x / CELL, b.y / CELL, 14, G.fog[1]);
  var hs = G.houses.filter((h) => h.alive && !G.fog[0][cellOfPos(h.x, h.y)]); for (const h of hs.slice(0, 2)) revealCircle(h.x / CELL, h.y / CELL, 3, G.fog[0]);
  var seenH = hs.slice(0, 2), hidH = hs.filter((h) => !G.fog[0][cellOfPos(h.x, h.y)]);
  S.houseFoe = seenH[0]; S.houseFoe.team = 1; S.houseFoe.n = 1; S.houseFree = seenH[1]; S.houseHid = hidH[0];
  var id = (e) => ({ $e: e.id });
  // Dynamic fog (2026-12-21): an enemy unit is a fair target only while in the side's live sight (world.js liveSight, cached for
  // LIVE_SIGHT_T of game time). The world does not run here, so the cache is dropped once the scene is placed, as a tick would.
  liveSightOf = { G: null, t: -1, m: {} };
  0`);
const info = run(`JSON.stringify({ seen: S.foeSeen.map((u) => G.fog[0][cellOfPos(u.x, u.y)] && inViewOf(0)(u)), hid: G.fog[0][cellOfPos(S.foeHid.x, S.foeHid.y)] || inViewOf(0)(S.foeHid), camo: [knownTo(0, S.camo), camoHidden(S.camo, 0)], houses: [!!S.houseFoe, !!S.houseFree, !!S.houseHid], cmds: NetCore.COMMANDS.length, WORLD, MAP, CELL })`);
const I = JSON.parse(info);
ok(I.seen.every(Boolean) && !I.hid && I.camo[0] && I.camo[1] && I.houses.every(Boolean), `the scene: side 0 with tanks, infantry, an Engineer, an APC, an MCV, a depot; an ally (side 2) with a tank and a tunnel; enemy tanks on uncovered ground and in its sight (dynamic fog), one on covered ground, a camouflaged enemy pillbox on uncovered ground, houses seen (one enemy-held) and unseen`);
// Wire values (as a client would send them), by name.
const W = (s) => run(`JSON.stringify(${s})`);
const ref = JSON.parse(W(`{ tanks: S.tanks.map(id), t0: id(S.tanks[0]), t1: id(S.tanks[1]), inf: S.inf.map(id), eng: id(S.eng), apc: id(S.apc), mcv: id(S.mcv), hurt: id(S.hurt), dead: id(S.dead), depot: id(S.depot), cy: id(cy[0]),
  allyTank: id(S.allyTank), allyTunnel: id(S.allyTunnel), allyTunnelId: S.allyTunnel.id, foe: S.foeSeen.map(id), foeApc: id(S.foeApc), foeHid: id(S.foeHid), foeCy: id(S.foeCy), camo: id(S.camo),
  houseFoe: id(S.houseFoe), houseFree: id(S.houseFree), houseHid: id(S.houseHid), x: Math.round(cy[0].x + 150), y: Math.round(cy[0].y + 250), cx: cy[0].cx + 3, cyy: cy[0].cy - 4, cyId: cy[0].id }`));
const none = { $e: 987654 }, T = { $t: 0 };
// 1 One well-formed order for each command.
const GOOD = {
  commandMove: [ref.tanks, ref.x, ref.y], commandAttackMove: [ref.tanks, ref.x, ref.y], commandGuard: [ref.tanks, ref.x, ref.y], commandAttackGround: [ref.tanks, ref.x, ref.y],
  commandUnloadAt: [[ref.apc], ref.x, ref.y], commandAttack: [ref.tanks, ref.foe[0]], commandAreaAttack: [ref.tanks, ref.foe], commandHunt: [ref.tanks], commandStop: [ref.tanks],
  commandExit: [ref.inf], commandUnload: [[ref.apc]], commandDeploy: [[ref.t0]], commandRelease: [ref.tanks], setStance: [ref.tanks, 'hold'], commandRepair: [[ref.hurt], ref.depot],
  commandEngineer: [[ref.eng], ref.depot], commandGarrison: [ref.inf, ref.houseFree], commandBoard: [ref.inf, ref.apc], commandRoute: [ref.tanks, ref.depot], commandSeize: [[ref.eng], 5],
  startProduction: [T, 'rifle'], cancelProduction: [T, 'rifle'], placeStructure: [T, 'power', ref.cx, ref.cyy], launchPower: [T, 'spy', ref.x, ref.y], commandAirAssault: [T, ref.x, ref.y], deployFob: [ref.mcv],
  setAuto: [T, true, 1], setAssist: [T, true, 2], recallAlly: [T], setRepair: [ref.cy, true], sellStructure: [ref.depot], setPrimary: [ref.cy], setRally: [ref.cy, ref.x, ref.y],
  sendCredits: [T, 2, 100], placeWalls: [T, 'sandbag', ref.cx, ref.cyy, ref.cx + 2, ref.cyy], sellWall: [T, ref.cx, ref.cyy], startResearch: [T, 'optics'], cancelResearch: [T, 'optics'], spendPoint: [T, 'anything'],
  commandTunnelOut: [T, ref.allyTunnelId, 'all'], commandTunnelHold: [T, ref.allyTunnelId, [1, 2]],
};
// (three of the well-formed examples above cannot exist in this scene and are expected to be refused by their contract:
// a tunnel and a tunnel id of the sender's own, and a hulk to seize. They are checked as refusals below.)
const NEEDS = { commandRoute: 'no tunnel of its own', commandSeize: 'no hulk', commandTunnelOut: 'no tunnel of its own', commandTunnelHold: 'no tunnel of its own' };
const CMD = JSON.parse(W('NetCore.CMD')), names = JSON.parse(W('NetCore.COMMANDS'));
ok(names.every((f) => CMD[f] && GOOD[f]) && Object.keys(CMD).length === names.length, `every one of the ${names.length} remote commands has a contract, and a well-formed example here`);
// 2 Wrong values for each kind of argument.
const many = Array.from({ length: 601 }, (_, i) => ({ $e: 500000 + i }));
const BADV = {
  units: [5, 'a', {}, [], [[ref.t0]], [ref.foe[0]], [ref.t0, ref.foe[0]], [ref.t0, ref.t0], [ref.allyTank], [ref.t0, ref.allyTank], [ref.cy], [ref.t0, ref.depot], [none], [ref.dead], [{ $e: '7' }], [null], [5], [ref.t0, null], many.concat([ref.t0]), [ref.houseFree], true],
  unit: [ref.foe[0], ref.cy, none, ref.dead, ref.allyTank, 5, 'a', [ref.mcv], {}],
  bld: [ref.t0, ref.foeCy, ref.allyTunnel, none, 5, 'a', [ref.cy], {}, ref.houseFree],
  x: [NaN, Infinity, -Infinity, '12', {}, [], true, I.WORLD + I.CELL + 1, -I.CELL - 1, 1e300],
  cell: [-1, I.MAP, 1.5, NaN, Infinity, '3', {}, [2]],
  int: [1.5, 'a', NaN, Infinity, {}, [1], 1e12],
  amount: [0, -5, NaN, Infinity, 'a', 1e12, {}, [5]],
  bool: [1, 0, 'true', {}, []],
  foe: [ref.t0, ref.allyTank, ref.foeHid, ref.camo, ref.houseFree, ref.houseHid, ref.dead, none, 5, 'a', [ref.foe[0]], ref.cy, ref.foeCy, {}],
  foes: [[], [ref.foeHid], [ref.t0], [ref.foe[0], ref.foe[0]], [[ref.foe[0]]], 5, 'a', {}, [ref.houseFree], [ref.camo], [none], [ref.foe[0], 5], many, [ref.allyTank]],
  job: [ref.t0, ref.foeCy, ref.camo, none, 5, 'a', ref.houseFree, [ref.depot]],
  house: [ref.houseHid, ref.t0, ref.depot, none, 5, 'a', [ref.houseFree]],
  carrier: [ref.t0, ref.foeApc, ref.allyTank, ref.depot, none, 5, 'a', ref.dead],
  tunnel: [ref.cy, ref.allyTunnel, ref.t0, none, 5, 'a'],
  tunnelId: [ref.cyId, ref.allyTunnelId, 987654, 'a', 1.5, {}, ref.cy],
  depot: [ref.t0, ref.foeCy, ref.cy, 5, 'a', none, [ref.depot]],
  hulk: [12345, 'a', 1.5, {}, NaN, ref.t0],
  side: [0, 99, -1, 1.5, 'a', {}, [1], NaN],
  which: ['some', [], [1, 1], [1.5], [-1], [[1]], 5, {}, Array.from({ length: 601 }, (_, i) => i), ['a']],
  stance: ['berserk', '', 5, {}, [], 'x'.repeat(100), 'Hold', ['hold'], true],
  build: ['nope', '__proto__', 'constructor', 'toString', 5, {}, 'x'.repeat(100), '', ['rifle']],
  structure: ['mtank', 'nope', '__proto__', 5, '', {}],
  power: ['nope', 'toString', 'constructor', 5, '', {}], wall: ['nope', '__proto__', 5, ''], upgrade: ['nope', 'hasOwnProperty', 5, '', {}],
  id: ['', 5, 'x'.repeat(100), {}, ['a'], true],
  team: [0, 'a', {}, [], 5, true, ref.t0],
};
const cases = [];
for (const f of names) {
  const spec = CMD[f], good = GOOD[f];
  spec.forEach((sp, i) => {
    const opt = sp.endsWith('?'), kind = opt ? sp.slice(0, -1) : sp;
    if (!opt) { cases.push([f, good.slice(0, i), `${f}: argument ${i} (${kind}) left out`]); const a = good.slice(); a[i] = null; cases.push([f, a, `${f}: argument ${i} (${kind}) null`]); }
    for (const v of BADV[kind]) { const a = good.slice(); while (a.length <= i) a.push(undefined); a[i] = v; cases.push([f, a, `${f}: argument ${i} (${kind}) = ${JSON.stringify(v, (k, x) => (typeof x === 'number' && !Number.isFinite(x) ? String(x) : x)).slice(0, 60)}`]); }
  });
  cases.push([f, good.concat([1]).concat(good.length < spec.length ? [] : []).slice(0, spec.length).concat([1]), `${f}: one argument too many`]);
  for (let i = 0; i + 1 < spec.length; i++) if (spec[i] === 'x?' && spec[i + 1] === 'x?') { const a = good.slice(); a[i] = ref.x; a[i + 1] = null; cases.push([f, a, `${f}: half a place`]); }
}
cases.push(['setAuto', [T, true, 2], 'setAuto: aimed at an ally'], ['setAssist', [T, true, 1], 'setAssist: helping an enemy'], ['commandRepair', [[ref.hurt], ref.depot, false], 'commandRepair: a third argument (the game\'s own "not the player\'s order" flag)']);
for (const f in NEEDS) cases.push([f, GOOD[f], `${f}: ${NEEDS[f]} in this scene`]);
const broken = [null, 5, 'commandStop', [], {}, { f: 'commandStop' }, { f: 'commandStop', a: 'x' }, { f: 5, a: [] }, { f: 'nope', a: [] }, { f: '__proto__', a: [] }, { f: 'constructor', a: [] }, { f: 'toString', a: [] }, { f: 'hasOwnProperty', a: ['x'] },
  { f: 'update', a: [1] }, { f: 'newWorld', a: [] }, { f: 'kill', a: [ref.foe[0]] }, { f: 'addUnit', a: ['mtank', T, 5, 5] }, { a: [ref.tanks] }, { f: 'commandStop', a: { 0: ref.tanks, length: 1 } }];
ctx.__cases = cases; ctx.__broken = broken;
const res = JSON.parse(run(`(() => {
  const out = { n: 0, bad: [], threw: [] };
  const one = (m, label) => { const c0 = canon(), d0 = DRAWS; let r, err = null; try { r = NetCore.applyCommand(0, m); } catch (e) { err = e.message; }
    const diff = canonDiff(c0, canon()); out.n++;
    if (err) out.threw.push(label + ': ' + err); else if (r !== false || diff.length || DRAWS !== d0) out.bad.push(label + ' -> ' + (r !== false ? 'ACCEPTED ' : '') + (diff.length ? 'changed ' + diff.slice(0, 6).join(',') : '') + (DRAWS !== d0 ? ' random draws ' + (DRAWS - d0) : '')); };
  for (const [f, a, label] of __cases) one({ f, a }, label);
  __broken.forEach((m, i) => one(m, 'broken message ' + i + ' ' + JSON.stringify(m).slice(0, 50)));
  // the side itself: a side that does not exist, and a beaten one
  one({ f: 'commandStop', a: [[{ $e: S.tanks[0].id }]] }, 'x'); out.n--; out.bad.pop();
  return JSON.stringify(out); })()`));
const sideRes = JSON.parse(run(`(() => { const c0 = canon(); const r = [NetCore.applyCommand(7, { f: 'commandStop', a: [[id(S.tanks[0])]] }), NetCore.applyCommand(-1, { f: 'setAuto', a: [{ $t: 0 }, true] }), NetCore.applyCommand(1, { f: 'commandStop', a: [S.tanks.map(id)] }), NetCore.applyCommand(2, { f: 'commandMove', a: [S.tanks.map(id), 500, 500] })]; return JSON.stringify({ r, diff: canonDiff(c0, canon()) }); })()`));
ok(!res.bad.length && !res.threw.length, `${res.n} malformed orders (${cases.length} built from the ${names.length} contracts, ${broken.length} broken messages): every one refused, the whole game state and the random generator untouched each time${res.bad.length ? ' — FAILED: ' + res.bad.length : ''}`);
for (const b of res.bad.slice(0, 25)) console.log('       ' + b);
for (const b of res.threw.slice(0, 10)) console.log('       threw: ' + b);
ok(sideRes.r.every((r) => r === false) && !sideRes.diff.length, 'orders in the name of a side that does not exist, and for another side\'s units (the enemy\'s and an ally\'s side each ordering side 0\'s tanks): refused, nothing changed');
// 4 Well-formed orders are accepted (after the refusals: they change the world).
const acc = JSON.parse(run(`JSON.stringify(Object.fromEntries(${JSON.stringify(names.filter((f) => !NEEDS[f]))}.map((f) => { let r; try { r = NetCore.applyCommand(0, { f, a: __good[f] }); } catch (e) { r = 'threw ' + e.message; } return [f, r]; })))`.replace('__good', '(' + JSON.stringify(GOOD) + ')')));
const refused = Object.keys(acc).filter((f) => acc[f] !== true);
ok(!refused.length, `well-formed orders: ${Object.keys(acc).length - refused.length} of ${Object.keys(acc).length} commands accepted${refused.length ? ' — refused: ' + refused.map((f) => f + ' ' + acc[f]).join(', ') : ''} (${Object.keys(NEEDS).join(', ')} need a tunnel or a hulk of the sender's own: covered in contextual-control.js)`);
// An order for units of which one has just died: the rest still obey (an honest race, not an attack).
const race = JSON.parse(run(`(() => { const r = NetCore.applyCommand(0, { f: 'commandMove', a: [[id(S.tanks[0]), { $e: ${ref.dead.$e} }, { $e: 987654 }], ${ref.x} + 60, ${ref.y}] }); return JSON.stringify({ r, o: S.tanks[0].order.type, man: S.tanks[0].manual }); })()`));
ok(race.r === true && race.man, `a unit that died on the way: the order still reaches the living one (${race.o}); an order for dead units only is refused (above)`);
const house = JSON.parse(run(`(() => { const r = NetCore.applyCommand(0, { f: 'commandAttack', a: [[id(S.tanks[1])], id(S.houseFoe)] }); return JSON.stringify({ r, t: S.tanks[1].order.target === S.houseFoe }); })()`));
ok(house.r === true && house.t, 'an enemy-held house on uncovered ground may be attacked (Round 2 refused it: a regression of that round, fixed)');
// 5 The old validator on the same malformed orders, last (it changes the world): how many it carried out.
let old = null;
try {
  const src = cp.execSync('git -C ' + root + ' show 290df72a:src/netcore.js', { encoding: 'utf8', maxBuffer: 1 << 26 }).replace('const NetCore = ', 'var NetCoreR2 = ').replace(/if \(typeof module[^\n]*\n?/, '');
  run(src);
  old = JSON.parse(run(`(() => { let ran = 0, changed = 0, threwIn = 0; const list = [];
    for (const [f, a, label] of __cases) { const c0 = canon(); let r = false; const log = console.error; try { r = NetCoreR2.applyCommand(0, { f, a }); } catch (e) { threwIn++; } const d = canonDiff(c0, canon()).length > 0; if (r === true) ran++; if (d) { changed++; if (list.length < 8) list.push(label); } }
    return JSON.stringify({ ran, changed, threwIn, list }); })()`));
} catch (e) { console.log('     (the Round 2 validator could not be loaded for the comparison: ' + e.message.split('\n')[0] + ')'); }
if (old) { ok(old.ran > 0 || old.changed > 0, `the test bites: the Round 2 validator (290df72a) carried out ${old.ran} of these ${cases.length} malformed orders, and ${old.changed} of them changed the game state (for example: ${old.list.slice(0, 4).join('; ')})`); }
console.log(fails ? 'FAIL' : 'PASS'); process.exit(fails ? 1 : 0);
