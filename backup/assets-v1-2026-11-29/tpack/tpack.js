'use strict';
// The terrain pack (owner, 2026-11-29: a Red Horizon terrain prototype made to the game's spec, built by
// tools/tpack/build.py; made the standard look the same day, "It should be the standard going forward"; notes: "Terrain
// pack" in docs/NOTES.md). Its ground textures, trees and rocks are the game's own files now (textures/, pics/trees.webp,
// pics/rocks.webp; the earlier ones are in backup/assets-2026-11-29/). Here: the trees' and rocks' tables, and the cliff face.
// Elsewhere, marked TPACK.on: rocky banks and narrow tracks (art.js groundPixels), faint foam (look.js drawWater) and the
// grade (look.js TPACK_MOOD).

// The trees' and rocks' tables (tpack/defs.json): [x, w, h, ox, oy] at 4 px a screen px, set over models.js TREE_PICS and
// ROCK_PICS before their pictures load (here, not there: the sprite bake hashes models.js).
const TPACK_DEFS = {
  trees: [[0, 163, 211, -15.28, -42.61], [165, 183, 217, -16.44, -44.0], [350, 157, 196, -14.13, -39.83], [509, 157, 211, -13.43, -42.61], [668, 157, 193, -11.81, -38.91], [827, 232, 222, -20.15, -44.93], [1061, 250, 209, -17.6, -42.15], [1313, 165, 202, -14.36, -40.76], [1480, 189, 191, -17.14, -38.44]],
  pine: [0, 1, 2, 3, 4, 7], tree: [5, 6, 8],
  rocks: [[0, 234, 175, -31.11, -41.32], [236, 227, 141, -22.75, -32.96], [465, 173, 110, -21.12, -25.54], [640, 100, 59, -13.0, -13.46], [742, 102, 65, -12.3, -14.86], [846, 76, 43, -7.43, -9.29]],
};
Object.assign(TREE_PICS, { items: TPACK_DEFS.trees, tree: TPACK_DEFS.tree, pine: TPACK_DEFS.pine });
ROCK_PICS.items = TPACK_DEFS.rocks;

// The cliff face (tpack/cliff.js, 470 x 96 RGB) put into CLIFF_TEX (src/cliffpic.js), which look.js cliffRock3D reads.
(() => {
  const s = atob(TPACK_CLIFF.b64), d = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) d[i] = s.charCodeAt(i);
  Object.assign(CLIFF_TEX, { w: TPACK_CLIFF.w, h: TPACK_CLIFF.h, d });
})();
