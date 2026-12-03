// Headless: an Engineer captures an enemy structure when nothing can stop it (the bridges.js capture check also has armed units
// about, which can kill the Engineer first). Every unit on the map is removed; on open ground far from both bases stand an enemy
// Power Plant and Construction Yard. An Engineer walks to each from 6 cells away: the plant is its side's at once, the yard
// after CAPTURE_CY seconds of work beside it; both keep their health, the Engineers are used up, and nothing else changed sides.
// node tools/sim/engineer-capture.js <repo>   (exit code 1 on a failure)
const vm = require('vm');
const [root] = process.argv.slice(2);
const ctx = require(root + '/server/headless.js').load(), run = (s) => vm.runInContext(s, ctx);
let fails = 0;
const ok = (name, pass, info) => { console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${info !== undefined ? '  ' + JSON.stringify(info) : ''}`); if (!pass) fails++; };
run(`newWorld('allies', 'normal', 7, 0, false, 'bridge'); for (const t of G.teams) { t.isAI = false; t.auto = false; }
  for (const e of G.entities) if (e.kind === 'unit') { e.alive = false; }
  sweepDead();
  var T0 = G.teams[0], T1 = G.teams[1];
  // Open ground (16 x 10 cells, nothing on it) as far as can be from both bases.
  var spot = null, far = -1;
  for (let y = 4; y < MAP - 14; y += 2) for (let x = 4; x < MAP - 20; x += 2) {
    let open = true; for (let j = 0; j < 10 && open; j++) for (let i = 0; i < 16 && open; i++) { const c = idx(x + i, y + j); open = freeCell(c) && passableAt((x + i + 0.5) * CELL, (y + j + 0.5) * CELL); }
    if (!open) continue;
    const d = Math.min(...G.teams.map((t) => Math.hypot(x + 8 - t.start.cx, y + 5 - t.start.cy)));
    if (d > far) { far = d; spot = [x, y]; }
  }
  var pw = addBuilding('power', T0, spot[0] + 2, spot[1] + 2), cy = addBuilding('cy', T0, spot[0] + 9, spot[1] + 2);
  pw.buildT = cy.buildT = 1; pw.hp = Math.round(pw.maxHp * 0.6); cy.hp = Math.round(cy.maxHp * 0.6);
  var pwHp = pw.hp, cyHp = cy.hp, before = G.entities.filter((e) => e.kind === 'bld' && e.alive && e.team === 0).length; 0`);
ok('open ground far from both bases', run('far') > 20, Math.round(run('far')));
ok('no armed unit anywhere', run(`!G.entities.some((e) => e.alive && e.kind === 'unit')`));
const step = (s) => { for (let i = 0; i < s * 30; i++) ctx.get('update')(1 / 30); };

run(`var e1 = addUnit('engineer', T1, pw.x, pw.y + CELL * 6); commandEngineer([e1], pw); 0`);
ok('engineer takes the job on the Power Plant', run(`e1.order.type === 'engineer' && e1.order.target === pw`));
let t = 0;
while (run('e1.alive') && t < 30) { step(0.5); t += 0.5; }
ok('the Power Plant is captured on arrival', run('pw.alive && pw.team === T1.id && pw.faction === T1.faction'), { seconds: t, team: run('pw.team') });
ok('it keeps its health', run('pw.hp === pwHp'), [run('pw.hp'), run('pwHp')]);
ok('the engineer is used up', run('!e1.alive'));

run(`var e2 = addUnit('engineer', T1, cy.x, cy.y + CELL * 6); commandEngineer([e2], cy); 0`);
ok('engineer takes the job on the Construction Yard', run(`e2.order.type === 'engineer' && e2.order.target === cy`));
t = 0; let barSeen = 0, arrived = null;
while (run('cy.team') !== run('T1.id') && t < 40) { step(0.25); t += 0.25; const c = run('cy.capture || 0'); if (c > 0 && arrived === null) arrived = t; barSeen = Math.max(barSeen, c); }
ok('the Construction Yard is captured', run('cy.alive && cy.team === T1.id'), { seconds: t });
ok(`only after about ${run('CAPTURE_CY')} s of work beside it`, arrived !== null && t - arrived >= run('CAPTURE_CY') - 0.5, { started: arrived, done: t, bar: +barSeen.toFixed(2) });
ok('it keeps its health', run('cy.hp === cyHp'), [run('cy.hp'), run('cyHp')]);
ok('the engineer is used up', run('!e2.alive'));
ok('nothing else changed sides', run(`G.entities.filter((e) => e.kind === 'bld' && e.alive && e.team === 0).length === before - 2`));
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
