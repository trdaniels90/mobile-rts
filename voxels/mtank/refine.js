'use strict';
// Refines the owner's Allied Tank V2 package (original/) toward approved_concept.png and writes the files model.json
// uses. Run from the repository: node voxels/mtank/refine.js, then node tools/import-voxels.js .
//  - Turret: rebuilt from its footprint as a sloped wedge (the concept's), not a box with straight walls: the sides and
//    front step in as it rises, to a narrower roof. Same height (8 layers), footprint, hatch, antenna and the barrel's
//    attachment (turret 20,8,4: the mantlet is kept round it). Team colour on the gun collar and the turret's corners.
//  - Hull: the road wheels light grey with a dark hub (they were dark grey on darker grey and merged into the track).
//  - Barrel: unchanged.
const fs = require('fs'), path = require('path');
const F = require(path.join(__dirname, '../../tools/voxel-formats.js'));
const dir = __dirname, src = (f) => F.readVOX(fs.readFileSync(path.join(dir, 'original', f)));
const WALL = 4, ROOF = 5, HUB = 3, WHEEL = 5, TEAM = 18;

// ---- Turret ----
const T = src('tank_turret.vox'), tm = T.models[0];
const plan = new Array(16).fill(-1);   // the front edge (largest x) of each row of the bottom layer
for (const [x, y, z] of tm.voxels) if (z === 0) plan[y] = Math.max(plan[y], x);
const keep = tm.voxels.filter(([, , z]) => z >= 8);   // hatch and antenna, on the roof
// Per layer: [inset from each side, from the front, from the rear].
const STEP = [[0, 0, 0], [0, 0, 0], [1, 1, 0], [1, 1, 0], [2, 2, 1], [2, 3, 1], [3, 4, 2], [4, 5, 2]];
const tur = new Map(), put = (x, y, z, c) => tur.set(`${x},${y},${z}`, [x, y, z, c]);
STEP.forEach(([si, fi, ri], z) => {
  for (let y = si; y <= 15 - si; y++) {
    const x1 = plan[y] - fi;
    for (let x = ri; x <= x1; x++) put(x, y, z, z >= 6 ? ROOF : WALL);
  }
});
for (let z = 1; z <= 6; z++) for (let y = 5; y <= 10; y++) for (let x = 16; x <= 21; x++) put(x, y, z, x >= 19 ? TEAM : WALL);   // mantlet, its collar in team colour
for (const z of [2, 3]) for (const y of [1, 14]) for (let x = 12; x <= 15; x++) if (tur.has(`${x},${y},${z}`)) put(x, y, z, TEAM);   // front corners
for (const z of [4, 5]) for (const y of [2, 13]) for (let x = 2; x <= 6; x++) if (tur.has(`${x},${y},${z}`)) put(x, y, z, TEAM);    // rear bands, as before
for (const v of keep) put(...v);

// ---- Hull: wheels ----
const H = src('tank_hull.vox'), hm = H.models[0];
const at = new Map(hm.voxels.map((v) => [`${v[0]},${v[1]},${v[2]}`, v[3]]));
const hull = hm.voxels.map(([x, y, z, c]) => {
  if (c !== 3) return [x, y, z, c];
  const mid = z === 3 && at.get(`${x - 1},${y},${z}`) === 3 && at.get(`${x + 1},${y},${z}`) === 3;   // the middle of a 3 x 3 wheel
  return [x, y, z, mid ? HUB : WHEEL];
});

const out = (f, m, voxels) => fs.writeFileSync(path.join(dir, f), F.writeVOX([{ size: m.size, voxels }], T.palette));
out('tank_turret.vox', tm, [...tur.values()]);
out('tank_hull.vox', hm, hull);
fs.copyFileSync(path.join(dir, 'original', 'tank_barrel.vox'), path.join(dir, 'tank_barrel.vox'));
console.log(`turret ${tm.voxels.length} -> ${tur.size} voxels; hull wheels recoloured; barrel copied`);
