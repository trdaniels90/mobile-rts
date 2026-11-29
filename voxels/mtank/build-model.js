'use strict';
// The Allied Medium Tank, built voxel by voxel from approved_concept.png (the master reference; original work, nothing
// traced or copied): writes mtank_hull.vox, mtank_turret.vox and mtank_barrel.vox, the files model.json imports.
//   node voxels/mtank/build-model.js        then   node tools/import-voxels.js .
// About 4 voxels to a game pixel of length (the hull is 96 long for the unit's 24 px), drawn at 1 voxel a screen pixel
// with HD graphics (model.json detail 4). +X is the front, Z up. Colours are flat (the game lights them): silver-grey
// for exposed armour, dark gunmetal for what is recessed; team colour is palette 16-31 (royal blue, kept as painted for
// the Allies: model.json native). Slopes are 45 degrees (one voxel in for one up), so they read as clean bevelled faces
// rather than stairs, and model.json's sharp normals light their edges.
const fs = require('fs'), path = require('path');
const F = require(path.join(__dirname, '../../tools/voxel-formats.js'));

// ---- Palette ----
const P = {
  GROOVE: 1, LINK: 2, TYRE: 3, RIM: 4, HUB: 5, BOLT: 6, SPROCKET: 7,
  DEEP: 8, GUN: 9, ARMOUR: 10, LIGHT: 11, BRIGHT: 12, SEAM: 13, SLAT_D: 14, SLAT_L: 15,
  TEAM_L: 17, TEAM: 18, TEAM_D: 20,
  WHITE: 32, LAMP: 33, HOLE: 34, MAST: 35, BELLY: 36, GLASS: 37, CLEAT: 38, GUN_L: 39,
};
const RGB = {
  1: '1d1c1a', 2: '57514a', 3: '1c1c1e', 4: 'c9cdd3', 5: '2c2f34', 6: '8f949b', 7: '595e65',
  8: '2e3136', 9: '474c54', 10: 'a4a9b1', 11: 'c7cbd1', 12: 'e3e6ea', 13: '26282c', 14: '141517', 15: '9a9fa6',
  16: '7f98ff', 17: '5a78f2', 18: '3a5bd9', 19: '3350c4', 20: '2a43aa', 21: '233a94', 22: '1d307e', 23: '17266a',
  32: 'f1f2f4', 33: 'ffe7a0', 34: '0f0f11', 35: 'c6cad0', 36: '2a2c30', 37: '1e2a33', 38: '7d766a', 39: '666c75',
};
const palette = [[0, 0, 0]];
for (let i = 1; i < 256; i++) { const h = RGB[i] || '808080'; palette.push([0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16))); }

// ---- A voxel grid ----
function grid(X, Y, Z) {
  const g = new Map(), key = (x, y, z) => (z * Y + y) * X + x;
  const ok = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < X && y < Y && z < Z;
  return {
    X, Y, Z,
    set(x, y, z, c) { if (ok(x, y, z)) { if (c) g.set(key(x, y, z), [x, y, z, c]); else g.delete(key(x, y, z)); } },
    get(x, y, z) { const v = ok(x, y, z) && g.get(key(x, y, z)); return v ? v[3] : 0; },
    box(x0, y0, z0, x1, y1, z1, c) { for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) this.set(x, y, z, c); },
    each(fn) { for (const v of [...g.values()]) fn(v[0], v[1], v[2], v[3]); },
    voxels() { return [...g.values()]; },
    // Raised edges: an armour voxel open above and open to a side whose voxel below is open too (the top of a wall or a
    // plate's rim, not a step of a slope) is painted lighter.
    bevel(from, to) {
      this.each((x, y, z, c) => {
        if (c !== from || this.get(x, y, z + 1)) return;
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !this.get(x + a, y + b, z) && !this.get(x + a, y + b, z - 1))) this.set(x, y, z, to);
      });
    },
  };
}
// A recessed seam along a line of the surface: the surface voxel cut away and the one under it dark.
function seamDown(G, x, y, ztop) { for (let z = ztop; z >= 0; z--) if (G.get(x, y, z)) { G.set(x, y, z, 0); G.set(x, y, z - 1, P.SEAM); return; } }
// A slatted grille set into a deck at height top: a gunmetal frame, recessed inside, slats across it (along y) every
// second voxel one below the deck, dark gaps two below.
function grille(G, x0, y0, x1, y1, top) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (x === x0 || x === x1 - 1 || y === y0 || y === y1 - 1) { G.set(x, y, top, P.GUN); continue; }
    G.set(x, y, top, 0);
    if ((x - x0) % 2) G.set(x, y, top - 1, P.SLAT_L); else { G.set(x, y, top - 1, 0); G.set(x, y, top - 2, P.SLAT_D); }
  }
}

// ---- Hull: 96 x 56 x 26 ----
const H = grid(96, 56, 26), W = 56, TW = 11;
// Tracks: a band round a stadium (centre line z 7.5, x 8 to 88, radius 7.5) of links 3 long: two voxels of plate with a
// raised cleat across the outer face, then a dark groove. Pins show on the band's sides.
const TR = 7.5, TZ = 7.5, TX0 = 8, TX1 = 88;
for (const side of [0, 1]) {
  const y0 = side ? W - TW : 0, outer = side ? W - 1 : 0, sgn = side ? -1 : 1;
  for (let x = 0; x < 96; x++) for (let z = 0; z < 16; z++) {
    const cx = Math.max(TX0, Math.min(TX1, x + 0.5)), d = Math.hypot(x + 0.5 - cx, z + 0.5 - TZ);
    if (d > TR) continue;
    const s = x + 0.5 < TX0 || x + 0.5 > TX1 ? Math.atan2(z + 0.5 - TZ, x + 0.5 - cx) * TR + 300 : z > TZ ? 600 - x : x;
    const ph = ((Math.floor(s) % 3) + 3) % 3;
    for (let y = y0; y < y0 + TW; y++) {
      let c = P.BELLY;
      if (d > TR - 2) {
        c = ph === 0 ? P.GROOVE : P.LINK;
        if (d > TR - 0.9 && ph === 1) c = P.CLEAT;                                   // the cleat
        if ((y === y0 || y === y0 + TW - 1) && ph === 2 && d < TR - 0.8) c = P.BOLT;   // a pin on the side
      }
      H.set(x, y, z, c);
    }
  }
  // Road wheels (diameter 11): dark tyre, a bright metal rim, a gunmetal dish with a bolt ring, a dark hub.
  const wheel = (wx, r, sprocket) => {
    for (let x = Math.floor(wx - r); x <= wx + r; x++) for (let z = Math.floor(TZ - r); z <= TZ + r; z++) {
      const rr = Math.hypot(x + 0.5 - wx, z + 0.5 - TZ);
      if (rr > r) continue;
      const a = Math.atan2(z + 0.5 - TZ, x + 0.5 - wx);
      let face;
      if (sprocket) face = rr > r - 1.3 ? (Math.floor((a + Math.PI) / (Math.PI / 5)) % 2 ? P.RIM : P.GROOVE) : rr < 1.6 ? P.HUB : P.SPROCKET;
      else if (rr > r - 1.1) face = P.TYRE;
      else if (rr > r - 2.2) face = P.RIM;
      else if (rr > 1.7) face = (rr < 2.6 && Math.floor((a + Math.PI) / (Math.PI / 3)) % 2 === 0) ? P.BOLT : P.GUN_L;
      else face = P.HUB;
      for (let k = 0; k < 4; k++) H.set(x, outer + sgn * k, z, k === 0 ? face : rr > r - 1.1 ? P.TYRE : P.GUN);
    }
  };
  for (let i = 0; i < 7; i++) wheel(17 + i * 10.3, 5.4, false);
  wheel(TX1 + 0.5, 5.8, true); wheel(TX0 - 0.5, 5.4, true);
}
H.box(TW, TW, 3, 92, W - TW, 15, P.BELLY);
// Upper hull. Side skirts (faces at y 1 and W - 2) from z 14 to 22 with raised rails at y 0 / W - 1 (top and bottom), a 45
// degree shoulder up to the deck (z 25). Front: a vertical nose plate, the lower glacis at 45 degrees, a ledge, the upper
// glacis at 45 degrees. Rear: vertical, chamfered at the top.
const DECK = 25;
const front = (z) => (z <= 16 ? 95 : z <= 21 ? 95 - (z - 16) : z === 22 ? 88 : 88 - (z - 22));
const rear = (z) => (z <= 22 ? 1 : z - 21);
const side = (z) => (z <= 22 ? 1 : z - 21);
for (let z = 14; z <= DECK; z++) for (let y = 0; y < W; y++) for (let x = 0; x < 96; x++) {
  if (x < rear(z) || x > front(z) || y < side(z) || y > W - 1 - side(z)) continue;
  H.set(x, y, z, P.ARMOUR);
}
for (let x = 2; x <= 94; x++) for (const [y, z, c] of [[0, 21, P.LIGHT], [0, 22, P.LIGHT], [0, 14, P.GUN], [W - 1, 21, P.LIGHT], [W - 1, 22, P.LIGHT], [W - 1, 14, P.GUN]]) H.set(x, y, z, c);   // rails
// Skirt panels: vertical recessed seams every 16 voxels.
for (const xs of [18, 34, 62, 78]) for (let z = 15; z <= 20; z++) { H.set(xs, 1, z, P.SEAM); H.set(xs, W - 2, z, P.SEAM); }
// Deck panels: recessed seams across and along it.
for (const xs of [28, 72]) for (let y = 4; y < W - 4; y++) seamDown(H, xs, y, DECK);
for (const ys of [17, W - 18]) for (let x = 3; x < 28; x++) seamDown(H, x, ys, DECK);
// The glacis in segments: a seam along the ledge and two down each plate, splitting it into a centre and two cheeks.
for (let y = 2; y < W - 2; y++) H.set(88, y, 22, P.SEAM);
for (const ys of [16, W - 17]) for (let z = 15; z <= DECK; z++) { const x = front(z); if (H.get(x, ys, z)) { H.set(x, ys, z, 0); H.set(x - 1, ys, z, P.SEAM); } }
// Royal-blue corner armour (raised to the rail line), front and rear.
const corner = (x0, x1) => { for (let z = 14; z <= 23; z++) for (let x = x0; x < x1; x++) for (let y = 0; y < W; y++) { if (!(y < 9 || y > W - 10)) continue; const c = H.get(x, y, z); if (c === P.ARMOUR || c === P.LIGHT || c === P.GUN || ((y === 0 || y === W - 1) && z <= 22 && x >= rear(z) && x <= front(z))) H.set(x, y, z, z >= 22 ? P.TEAM_L : P.TEAM); } };
corner(86, 96); corner(1, 9);
// Headlights on the lower glacis, in recessed housings.
for (const yc of [12, W - 13]) for (let y = yc - 2; y <= yc + 2; y++) for (const z of [18, 19, 20]) {
  const x = front(z);
  H.set(x, y, z, 0); H.set(x - 1, y, z, Math.abs(y - yc) <= 1 && z === 19 ? P.LAMP : P.DEEP);
}
// Engine grilles: three on the rear deck, two small ahead of the turret.
grille(H, 5, 6, 25, 15, DECK); grille(H, 5, W - 15, 25, W - 6, DECK); grille(H, 5, 20, 25, W - 20, DECK);
grille(H, 76, 6, 85, 15, DECK); grille(H, 76, W - 15, 85, W - 6, DECK);
// Rear: exhaust boxes and tail lights.
for (const yc of [14, W - 15]) { H.box(0, yc - 3, 17, 1, yc + 3, 21, P.GUN); H.box(0, yc - 1, 18, 1, yc + 2, 20, P.DEEP); }
// The white winged star on a royal roundel, a raised badge on both skirts.
const STAR_PTS = [...Array(10).keys()].map((i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 1.6 : 3.9; return [Math.cos(a) * r, Math.sin(a) * r]; });
const STAR = (u, v) => { let ins = false; for (let i = 0, j = 9; i < 10; j = i++) { const [xi, yi] = STAR_PTS[i], [xj, yj] = STAR_PTS[j]; if ((yi > v) !== (yj > v) && u < (xj - xi) * (v - yi) / (yj - yi) + xi) ins = !ins; } return ins; };
for (const y of [0, W - 1]) for (let x = 35; x < 62; x++) for (let z = 15; z <= 21; z++) {
  const u = x - 48.5, v = z - 18, oval = (u / 13) ** 2 + (v / 3.8) ** 2;
  if (oval > 1) continue;
  let c = oval > 0.75 ? P.TEAM_D : P.TEAM;
  const au = Math.abs(u), wing = (v > 0.5 && v < 1.5 && au > 4.5 && au < 11.5) || (v > -1 && v < 0 && au > 5 && au < 10.5) || (v > -2.5 && v < -1.5 && au > 5.5 && au < 9);
  if (STAR(u, v) || wing) c = P.WHITE;
  H.set(x, y, z, c);
}
H.bevel(P.ARMOUR, P.LIGHT);

// ---- Turret: 48 x 36, body 11 high: vertical angular walls, a 45 degree bevel round the roof; antenna to 30 ----
const T = grid(48, 36, 31), WALL = 7, ROOF = 10, CY = 18;
// The plan's half width at x: rear corners cut at 45 degrees, straight sides, 45 degree front cheeks, a flat nose.
const hw = (x) => (x < 4 ? 13 + x : x <= 30 ? 17 : x <= 39 ? 17 - (x - 30) : x <= 43 ? 8 : -1);
for (let z = 0; z <= ROOF; z++) {
  const k = Math.max(0, z - WALL);   // the bevel's inset
  for (let x = k; x < 48; x++) {
    const h = hw(x + (x > 30 ? k : 0)) - k;
    if (h < 0 || hw(x + k) < 0) continue;
    for (let y = 0; y < 36; y++) if (Math.abs(y + 0.5 - CY) <= h) T.set(x, y, z, z === 0 ? P.GUN : P.ARMOUR);
  }
}
// Royal-blue panels on the front cheeks and the rear corners, on the walls.
T.each((x, y, z, c) => {
  if (c !== P.ARMOUR || z < 2 || z > WALL) return;
  const out = !T.get(x, y - 1, z) || !T.get(x, y + 1, z);
  if (out && ((x >= 31 && x <= 39) || x <= 3)) T.set(x, y, z, P.TEAM);
});
// A seam round the walls under the bevel.
T.each((x, y, z, c) => { if (z === WALL - 1 && c === P.ARMOUR && (!T.get(x, y - 1, z) || !T.get(x, y + 1, z) || !T.get(x - 1, y, z))) T.set(x, y, z, P.SEAM); });
// The gun's mantlet: a gunmetal drum across the nose with a royal-blue collar.
for (let x = 40; x < 48; x++) for (let y = 13; y < 23; y++) for (let z = 1; z < 9; z++) {
  const r = Math.hypot(y + 0.5 - CY, z + 0.5 - 4.5);
  if (r > 4.2) continue;
  T.set(x, y, z, x >= 44 && r > 2.4 ? P.TEAM : P.GUN);
}
// Commander's cupola (rear right) with vision blocks, the loader's hatch (rear left), a periscope block, a roof grille.
const disc = (cx, cy, z0, z1, r, c) => { for (let z = z0; z < z1; z++) for (let y = 0; y < 36; y++) for (let x = 0; x < 48; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) T.set(x, y, z, c); };
disc(13, 25, ROOF + 1, ROOF + 3, 4.4, P.GUN); disc(13, 25, ROOF + 3, ROOF + 4, 3.4, P.LIGHT); T.box(12, 24, ROOF + 4, 15, 27, ROOF + 5, P.GUN);
for (let a = 0; a < 6; a++) T.set(Math.round(13 + Math.cos(a) * 4.2), Math.round(25 + Math.sin(a) * 4.2), ROOF + 2, P.GLASS);
disc(15, 11, ROOF + 1, ROOF + 2, 3.3, P.GUN); disc(15, 11, ROOF + 2, ROOF + 3, 2.4, P.LIGHT);
T.box(23, 14, ROOF + 1, 30, 22, ROOF + 3, P.ARMOUR); T.box(29, 15, ROOF + 2, 30, 21, ROOF + 3, P.GLASS);
grille(T, 4, 14, 11, 23, ROOF);
// The antenna at the rear right.
T.box(5, 27, ROOF + 1, 8, 30, ROOF + 3, P.GUN); T.box(6, 28, ROOF + 3, 7, 29, 29, P.MAST); T.box(6, 28, 29, 7, 29, 31, P.LIGHT);
T.bevel(P.ARMOUR, P.LIGHT);

// ---- Barrel: 56 x 6 x 6, a round tube (5 across), fume extractor, royal band, ported muzzle brake ----
const B = grid(56, 6, 6), BC = 3;
for (let x = 0; x < 56; x++) for (let y = 0; y < 6; y++) for (let z = 0; z < 6; z++) {
  const dy = y + 0.5 - BC, dz = z + 0.5 - BC, r = Math.hypot(dy, dz);
  let R = 2.1, c = P.ARMOUR;
  if (x < 4) { R = 2.8; c = P.GUN; }
  else if (x >= 22 && x < 28) { R = 2.6; c = P.GUN_L; }
  else if (x >= 13 && x < 18) { R = 2.4; c = P.TEAM; }
  else if (x >= 47) { R = 2.8; c = P.GUN; }
  if (r > R) continue;
  if (x >= 47 && (x === 49 || x === 50 || x === 53 || x === 54) && Math.abs(dz) < 1.2 && Math.abs(dy) > 1.2) c = P.HOLE;
  if (x === 55 && r < 1.2) c = P.HOLE;
  if (c === P.ARMOUR) c = dz > 1 ? P.BRIGHT : dz > 0 ? P.LIGHT : dz < -1 ? P.GUN : P.ARMOUR;   // (a tube: lit along its top)
  B.set(x, y, z, c);
}

const write = (f, g) => fs.writeFileSync(path.join(__dirname, f), F.writeVOX([{ size: [g.X, g.Y, g.Z], voxels: g.voxels() }], palette));
write('mtank_hull.vox', H); write('mtank_turret.vox', T); write('mtank_barrel.vox', B);
console.log(`hull ${H.voxels().length}, turret ${T.voxels().length}, barrel ${B.voxels().length} voxels`);
