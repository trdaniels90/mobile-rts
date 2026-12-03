// Headless: path finding round sealed pockets and remembered dead ends (world.js findPath, pocketExit, pathMemo.fail).
//   two pockets  a goal in a one-cell pocket whose nearest open cell is a second one-cell pocket: the route must end outside
//                both, reachable, after a short search (before: the second pocket was the goal, 14,001 cells searched)
//   dead end     a goal in a sealed 9x9 yard, the unit outside: one search, then none from the same cell while the memo
//                lasts; after it expires one search renews it and the next call is answered without one (before: a search
//                every call after expiry); then the yard is opened and the unit drives in.
// node tools/sim/path-pockets.js <repo>   (exit code 1 on a failure)
const vm = require('vm');
const [root] = process.argv.slice(2);
const ctx = require(root + '/server/headless.js').load(), run = (s) => vm.runInContext(s, ctx);
run(`newWorld('allies', 'normal', 7, 0, false, 'bridge'); for (const t of G.teams) t.isAI = false; G.me = 0;
  globalThis.__open = (() => {   // open ground 30 x 20 cells, nothing on it
    for (let y = 8; y < MAP - 28; y++) for (let x = 8; x < MAP - 38; x++) {
      let ok = true; for (let j = 0; j < 20 && ok; j++) for (let i = 0; i < 30 && ok; i++) { const c = idx(x + i, y + j); ok = freeCell(c) && passableAt((x + i + 0.5) * CELL, (y + j + 0.5) * CELL); }
      if (ok) return [x, y];
    }
    return null;
  })(); 0`);
const [ox, oy] = run('__open');
let fails = 0;
const check = (name, ok, info) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ': ' + info : ''}`); if (!ok) fails++; };
const fp = (sx, sy, tx, ty) => run(`PF.exp = -1; globalThis.__p = findPath(${sx}, ${sy}, ${tx}, ${ty}, 6); [PF.exp, __p ? __p.length : -1, __p && __p.length ? cellOfPos(__p[__p.length - 1].x, __p[__p.length - 1].y) : -1]`);
const C = (cx, cy) => [(cx + 0.5) * 24, (cy + 0.5) * 24];

// 1. Two pockets: rows ay-3..ay+1, columns ax-1..ax+1 blocked but for A (ax, ay) and B (ax, ay-2).
const ax = ox + 20, ay = oy + 8;
run(`for (let y = ${ay - 3}; y <= ${ay + 1}; y++) for (let x = ${ax - 1}; x <= ${ax + 1}; x++) G.block[idx(x, y)] = 1; G.block[idx(${ax}, ${ay})] = 0; G.block[idx(${ax}, ${ay - 2})] = 0; 0`);
const [exp1, n1, end1] = fp(...C(ox + 6, ay), ...C(ax, ay));
const A = run(`idx(${ax}, ${ay})`), B = run(`idx(${ax}, ${ay - 2})`);
const reach = run(`(() => { MOVER = null; const p = findPath(${C(ox + 6, ay)}, cellCenter(${end1}).x, cellCenter(${end1}).y, 6); return !!p && p.length > 0 && cellOfPos(p[p.length - 1].x, p[p.length - 1].y) === ${end1}; })()`);
check('two pockets: route ends outside both pockets', n1 > 0 && end1 !== A && end1 !== B, `end cell ${run(`cellX(${end1})`) - ax},${run(`cellY(${end1})`) - ay} from the goal`);
check('two pockets: the end is reachable from the unit', reach);
check('two pockets: short search', exp1 >= 0 && exp1 < 2000, `${exp1} cells searched`);
run(`for (let y = ${ay - 3}; y <= ${ay + 1}; y++) for (let x = ${ax - 1}; x <= ${ax + 1}; x++) G.block[idx(x, y)] = 0; 0`);

// 2. Dead end: a yard of 9 x 9 free cells (more than a pocket) walled in, the goal in its middle, the unit outside to the west.
const yx = ox + 14, yy = oy + 5;   // wall ring x yx..yx+10, y yy..yy+10
run(`for (let y = ${yy}; y <= ${yy + 10}; y++) for (let x = ${yx}; x <= ${yx + 10}; x++) if (x === ${yx} || x === ${yx + 10} || y === ${yy} || y === ${yy + 10}) G.block[idx(x, y)] = 1; 0`);
const goal = C(yx + 5, yy + 5), su = C(yx - 1, yy + 5);
const a = fp(...su, ...goal);
check('dead end: first call searches and finds no way in', a[0] > 0 && a[1] === 0, `${a[0]} cells, ${a[1]} points`);
const b = fp(...su, ...goal);
check('dead end: second call answered from the memo', b[0] === -1 && b[1] === 0, `searched ${b[0]}`);
run('G.t += 3.5; 0');
const c = fp(...su, ...goal);
check('dead end: after the memo expires, one fresh search', c[0] > 0 && c[1] === 0, `${c[0]} cells`);
const d = fp(...su, ...goal);
check('dead end: the fresh failure renews the memo (no search)', d[0] === -1 && d[1] === 0, `searched ${d[0]}`);
// Open the yard's west wall where the unit stands, wait out the memo, send the unit in.
run(`G.block[idx(${yx}, ${yy + 5})] = 0; G.block[idx(${yx}, ${yy + 4})] = 0; G.block[idx(${yx}, ${yy + 6})] = 0; G.t += 3.5;
  globalThis.__u = addUnit('mtank', G.teams[0], ${su[0]}, ${su[1]}); commandMove([__u], ${goal[0]}, ${goal[1]}); 0`);
const up = ctx.get('update');
for (let i = 0; i < 30 * 8; i++) up(1 / 30);
const [ux, uy] = run('[__u.x, __u.y]'), inside = ux > (yx + 1) * 24 && ux < (yx + 10) * 24 && uy > (yy + 1) * 24 && uy < (yy + 10) * 24;
check('dead end: once a way opens, the unit drives in', inside, `unit at ${Math.round(ux / 24 - yx)},${Math.round(uy / 24 - yy)} cells from the yard's corner`);
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
