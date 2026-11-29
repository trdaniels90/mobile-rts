'use strict';
// The Allied Medium Tank, built voxel by voxel from approved_concept.png (the master reference; original work, nothing
// traced or copied): writes mtank_hull.vox, mtank_turret.vox and mtank_barrel.vox, the files model.json imports.
//   node voxels/mtank/build-model.js        then   node tools/import-voxels.js .
// About 4 voxels to a game pixel of length (the hull is 96 long for the unit's 24 px), drawn at 1 voxel a screen pixel
// with HD graphics (model.json detail 4). +X is the front, Z up. Colours are flat (the game lights them); team colour
// is palette 16-31 (royal blue, kept as painted for the Allies: model.json native).
const fs = require('fs'), path = require('path');
const F = require(path.join(__dirname, '../../tools/voxel-formats.js'));

// ---- Palette ----
const P = {
  TRACK: 1, TRACK_L: 2, TYRE: 3, RIM: 4, HUB: 5, BOLT: 6, SPROCKET: 7,
  DEEP: 8, DARK: 9, ARMOUR: 10, LIGHT: 11, BRIGHT: 12, SEAM: 13, SLAT_D: 14, SLAT_L: 15,
  TEAM_L: 17, TEAM: 18, TEAM_D: 20, TEAM_DD: 22,
  WHITE: 32, LAMP: 33, HOLE: 34, MAST: 35, BELLY: 36, GLASS: 37,
};
const RGB = {
  1: '3b3631', 2: '5e5649', 3: '2b2b2d', 4: '868a91', 5: 'b2b6bc', 6: '505359', 7: '6a6e74',
  8: '4b4f55', 9: '6e737a', 10: '9ca1a9', 11: 'bec2c8', 12: 'dadde1', 13: '41444a', 14: '262729', 15: '777b81',
  16: '7f98ff', 17: '5a78f2', 18: '3a5bd9', 19: '3350c4', 20: '2a43aa', 21: '233a94', 22: '1d307e', 23: '17266a',
  32: 'f1f2f4', 33: 'ffe7a0', 34: '121214', 35: 'c6cad0', 36: '33363a', 37: '1e2a33',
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
    // Bevels: an armour voxel open above and open to a side is a plate's edge: lighter, so plates read crisply.
    bevel(from, to) {
      this.each((x, y, z, c) => {
        if (c !== from || this.get(x, y, z + 1)) return;
        // (an open side whose voxel below is open too: the top of a wall, not a step of a sloped plate)
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !this.get(x + a, y + b, z) && !this.get(x + a, y + b, z - 1))) this.set(x, y, z, to);
      });
    },
  };
}

// ---- Hull: 96 x 56 x 28 ----
const H = grid(96, 56, 28), W = 56, TW = 11;   // track width
// Tracks and running gear, both sides. The track is a band round a stadium (centre line z 6.5 from x 7 to 89, radius 6.5).
const TR = 7.5, TZ = 7.5, TX0 = 8, TX1 = 88;
for (const side of [0, 1]) {
  const y0 = side ? W - TW : 0, outer = side ? W - 1 : 0, sgn = side ? -1 : 1;
  for (let x = 0; x < 96; x++) for (let z = 0; z < 16; z++) {
    const cx = Math.max(TX0, Math.min(TX1, x + 0.5)), d = Math.hypot(x + 0.5 - cx, z + 0.5 - TZ);
    if (d > TR) continue;
    // where along the track (for the links): the straight runs by x, the ends by angle
    const s = x + 0.5 < TX0 || x + 0.5 > TX1 ? Math.atan2(z + 0.5 - TZ, x + 0.5 - cx) * TR + 200 : z > TZ ? 400 - x : x;
    for (let y = y0; y < y0 + TW; y++) {
      let c;
      if (d > TR - 2) {   // the track: links of 3, a groove between them; the outer face has the treads' cleats
        const link = Math.floor(s / 3) % 2, groove = Math.floor(s) % 3 === 0;
        c = groove ? P.TRACK : link ? P.TRACK_L : P.TRACK;
        if ((y === y0 || y === y0 + TW - 1) && !groove) c = P.TRACK_L;   // link ends catch the light
      } else c = P.BELLY;   // inside: dark
      H.set(x, y, z, c);
    }
  }
  // Seven road wheels (diameter 9) on the outer face, a drive sprocket at the front and an idler at the back.
  const wheel = (wx, r, sprocket) => {
    for (let x = Math.floor(wx - r); x <= wx + r; x++) for (let z = Math.floor(TZ - r); z <= TZ + r; z++) {
      const rr = Math.hypot(x + 0.5 - wx, z + 0.5 - TZ);
      if (rr > r) continue;
      const a = Math.atan2(z + 0.5 - TZ, x + 0.5 - wx);
      let face;
      if (sprocket) face = rr > r - 1.2 ? (Math.floor((a + Math.PI) / (Math.PI / 5)) % 2 ? P.SPROCKET : P.TRACK) : rr < 1.2 ? P.BOLT : P.RIM;
      else if (rr > r - 1.1) face = P.TYRE;                                                 // rubber tyre
      else if (rr > 2.9) face = P.RIM;                                                      // dished rim
      else if (rr > 1.9 && Math.floor((a + Math.PI) / (Math.PI / 3)) % 2 === 0) face = P.BOLT;   // bolt ring
      else face = rr < 0.9 ? P.BOLT : P.HUB;                                                // hub cap
      for (let k = 0; k < 4; k++) {
        const y = outer + sgn * k;
        H.set(x, y, z, k === 0 ? face : rr > r - 1.1 ? P.TYRE : P.RIM);
      }
      if (rr < 1.9 && !sprocket) H.set(x, outer - sgn, z, P.HUB);   // the hub stands out
    }
  };
  for (let i = 0; i < 7; i++) wheel(17 + i * 10.3, 5.4, false);
  wheel(TX1 + 0.5, 5.6, true); wheel(TX0 - 0.5, 5.2, true);
}
// Lower hull between the tracks.
H.box(TW, TW, 3, 92, W - TW, 15, P.BELLY);
for (let z = 3; z < 15; z++) for (let x = 88; x < 96; x++) for (let y = TW; y < W - TW; y++) if (x - 88 > (z - 3) * 0.8) H.set(x, y, z, 0);   // lower glacis slope
// Upper hull: sponsons over the tracks, vertical side skirts (z 14-22), sloped shoulders, a long sloped glacis; deck z 25.
const DECK = 25, glacis = (z) => (z <= 16 ? 95 : 95 - Math.round((z - 16) * 1.6));
const upper = (x, y, z) => {
  const sideIn = z <= 22 ? 0 : z - 22, rearIn = z <= 23 ? 1 : z - 22;
  return z >= 14 && z <= DECK && y >= sideIn && y <= W - 1 - sideIn && x >= rearIn && x <= glacis(z);
};
for (let z = 14; z <= DECK; z++) for (let y = 0; y < W; y++) for (let x = 0; x < 96; x++) if (upper(x, y, z)) H.set(x, y, z, P.ARMOUR);
// Skirt's lower lip, darker.
for (let x = 1; x < 96; x++) for (const y of [0, W - 1]) if (H.get(x, y, 14) === P.ARMOUR) H.set(x, y, 14, P.DARK);
// Royal-blue corner armour, front and rear, both sides.
const corner = (x0, x1) => { for (let z = 14; z <= 23; z++) for (let x = x0; x < x1; x++) for (let y = 0; y < W; y++) if ((y < 9 || y > W - 10) && H.get(x, y, z) === P.ARMOUR) H.set(x, y, z, z >= 22 ? P.TEAM_L : P.TEAM); };
corner(84, 96); corner(0, 9);
// Headlights on the glacis, in dark housings.
for (const yc of [12, W - 13]) for (let y = yc - 2; y <= yc + 2; y++) for (let z = 17; z <= 20; z++) {
  const x = glacis(z), lamp = Math.abs(y - yc) <= 1 && (z === 18 || z === 19);
  H.set(x, y, z, lamp ? P.LAMP : P.DEEP); H.set(x - 1, y, z, P.DEEP);
}
// Deck: panel seams across it and along the shoulders.
for (const xs of [33, 58]) for (let y = 3; y < W - 3; y++) H.set(xs, y, DECK, P.SEAM);
// Engine vents: framed grilles of slats (a gap between each), three on the rear deck, two ahead of the turret.
const vent = (x0, y0, x1, y1) => {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const edge = x === x0 || x === x1 - 1 || y === y0 || y === y1 - 1;
    if (edge) { H.set(x, y, DECK, P.DARK); continue; }
    H.set(x, y, DECK, 0); H.set(x, y, DECK - 1, (x - x0) % 3 === 0 ? P.SLAT_L : P.SLAT_D);   // recessed: dark, light slats every third voxel
    if ((x - x0) % 3 === 0) H.set(x, y, DECK, P.SLAT_L);
  }
};
vent(5, 6, 20, 22); vent(5, W - 22, 20, W - 6); vent(21, 20, 31, W - 20);
vent(62, 8, 74, 19); vent(62, W - 19, 74, W - 8);
// Rear plate: an exhaust box each side and the tail lights.
for (const yc of [14, W - 15]) { H.box(0, yc - 3, 17, 1, yc + 3, 22, P.DEEP); H.set(0, yc, 19, P.SLAT_D); }
// The white winged star on a royal-blue roundel, on both skirts (x 36-60, z 12-18).
// A five-pointed star (outer radius 3.4, inner 1.4) pointing up, round (0, 0): inside its ten-sided outline.
const STAR_PTS = [...Array(10).keys()].map((i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 1.6 : 3.9; return [Math.cos(a) * r, Math.sin(a) * r]; });
const STAR = (u, v) => {
  let inside = false;
  for (let i = 0, j = 9; i < 10; j = i++) {
    const [xi, yi] = STAR_PTS[i], [xj, yj] = STAR_PTS[j];
    if ((yi > v) !== (yj > v) && u < (xj - xi) * (v - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
for (const y of [0, W - 1]) for (let x = 34; x < 63; x++) for (let z = 14; z <= 22; z++) {
  const u = x - 48, v = z - 18, oval = (u / 13.5) ** 2 + (v / 4.6) ** 2;
  if (oval > 1) continue;
  let c = oval > 0.78 ? P.TEAM_D : P.TEAM;
  if (STAR(u, v)) c = P.WHITE;
  const au = Math.abs(u), wing = (v > 0.5 && v < 1.5 && au > 4.5 && au < 11.5) || (v > -1 && v < 0 && au > 5 && au < 10.5) || (v > -2.5 && v < -1.5 && au > 5.5 && au < 9);
  if (wing) c = P.WHITE;
  H.set(x, y, z, c);
}
H.bevel(P.ARMOUR, P.LIGHT);

// ---- Turret: 48 x 36, a low angular wedge (body 14 high), antenna to 35 ----
const T = grid(48, 36, 35), ROOF = 13;
const hw = (x, z) => { const back = 16.5 - z * 0.26, tipX = 44 - z * 0.6; if (x > tipX) return -1; return x < 26 ? back : back - (x - 26) / (tipX - 26) * (back - 8 + z * 0.1); };
for (let z = 0; z <= ROOF; z++) for (let x = Math.round(z * 0.35); x < 48; x++) {
  const h = hw(x, z);
  if (h < 0) continue;
  for (let y = 0; y < 36; y++) if (Math.abs(y + 0.5 - 18) <= h) T.set(x, y, z, z === 0 ? P.DARK : P.ARMOUR);
}
// Royal-blue panels on the turret's front cheeks and its rear corners.
T.each((x, y, z, c) => {
  if (c !== P.ARMOUR || z < 2 || z > 10) return;
  const outer = !T.get(x, y - 1, z) || !T.get(x, y + 1, z);
  if (outer && ((x >= 27 && x <= 36) || x <= 5)) T.set(x, y, z, P.TEAM);
});
// The gun's mantlet with a royal-blue collar.
for (let x = 35; x < 47; x++) for (let y = 13; y < 23; y++) for (let z = 1; z < 12; z++) {
  const r = Math.hypot(y + 0.5 - 18, z + 0.5 - 6.5);
  if (r > 4.6) continue;
  T.set(x, y, z, x >= 42 ? (r > 2.6 ? P.TEAM : P.DARK) : P.DARK);
}
// Commander's cupola (rear right) and the loader's hatch (rear left), a periscope block between them.
const disc = (cx, cy, z0, z1, r, c) => { for (let z = z0; z < z1; z++) for (let y = 0; y < 36; y++) for (let x = 0; x < 48; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) T.set(x, y, z, c); };
disc(14, 24.5, 14, 16, 4.5, P.DARK); disc(14, 24.5, 16, 17, 3.5, P.LIGHT); T.box(13, 23, 17, 16, 26, 18, P.ARMOUR);
for (let a = 0; a < 6; a++) T.set(Math.round(14 + Math.cos(a) * 4.2), Math.round(24.5 + Math.sin(a) * 4.2), 15, P.GLASS);   // vision blocks
disc(15, 11.5, 14, 15, 3.3, P.DARK); disc(15, 11.5, 15, 16, 2.5, P.LIGHT);
T.box(23, 14, 14, 30, 22, 17, P.ARMOUR); T.box(29, 15, 15, 30, 21, 17, P.GLASS);
// A small vent on the rear roof.
for (let x = 5; x < 11; x++) for (let y = 13; y < 23; y++) T.set(x, y, ROOF, (x === 5 || x === 10 || y === 13 || y === 22) ? P.DARK : (x % 2 ? P.SLAT_L : P.SLAT_D));
// The antenna at the rear right: a base, a thin mast and a knob.
T.box(6, 27, 14, 9, 30, 16, P.DARK); T.box(7, 28, 16, 8, 29, 33, P.MAST); T.box(7, 28, 33, 8, 29, 35, P.LIGHT);
T.bevel(P.ARMOUR, P.LIGHT);

// ---- Barrel: 56 x 6 x 6, thin (3 across), a fume extractor, a royal-blue band, a ported muzzle brake ----
const B = grid(56, 6, 6), BC = 3;
for (let x = 0; x < 56; x++) for (let y = 0; y < 6; y++) for (let z = 0; z < 6; z++) {
  const r = Math.hypot(y + 0.5 - BC, z + 0.5 - BC);
  let R = 1.6, c = P.ARMOUR;
  if (x < 4) { R = 2.4; c = P.DARK; }                       // root, in the mantlet
  else if (x >= 22 && x < 28) { R = 2.2; c = P.ARMOUR; }    // fume extractor
  else if (x >= 13 && x < 18) { R = 1.9; c = P.TEAM; }      // royal-blue band
  else if (x >= 47) { R = 2.5; c = P.DARK; }                // muzzle brake
  if (r > R) continue;
  if (x >= 47 && (x === 49 || x === 50 || x === 53 || x === 54) && Math.abs(z + 0.5 - BC) < 1.2 && r > 1.4) c = P.HOLE;   // its side ports
  if (x === 55 && r < 1.1) c = P.HOLE;                       // the bore
  if (c === P.ARMOUR && z + 0.5 > BC + 1) c = P.LIGHT;       // the top of the tube catches the light
  B.set(x, y, z, c);
}

const write = (f, g) => fs.writeFileSync(path.join(__dirname, f), F.writeVOX([{ size: [g.X, g.Y, g.Z], voxels: g.voxels() }], palette));
write('mtank_hull.vox', H); write('mtank_turret.vox', T); write('mtank_barrel.vox', B);
console.log(`hull ${H.voxels().length}, turret ${T.voxels().length}, barrel ${B.voxels().length} voxels`);
