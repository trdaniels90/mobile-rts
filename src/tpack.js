'use strict';
// The experimental terrain pack (owner, 2026-11-29: a Red Horizon terrain prototype made to the game's spec; built into tpack/
// by tools/tpack/build.py; notes: "Terrain pack" in docs/NOTES.md). Switched by TPACK (look.js): off, nothing here changes
// anything. On:
//  - the seven ground textures come from tpack/textures/ (gl.js texUrl), same names, sizes and repeats as textures/;
//  - trees and rock piles are the pack's (tpack/trees.webp, rocks.webp), in place of pics/trees.webp and rocks.webp;
//  - the crags wear the pack's cliff face where crags were baked with it (look.js cliffBakeStart, tpackCliff);
//  - the ground is painted with rocky banks and narrow, soft-edged tracks (art.js groundPixels, extra.pack), the shore foam
//    is fainter (look.js drawWater) and the colours are graded toward the owner's target picture (look.js TPACK_MOOD).
// Ore, gems and the bridge keep the game's own pictures (the pack's were not usable: one tile each, and a bridge too small).

// The trees' and rocks' tables (tools/tpack/build.py, tpack/defs.json): [x, w, h, ox, oy] at 4 px a screen px.
const TPACK_DEFS = {
  trees: [[0, 163, 211, -15.28, -42.61], [165, 183, 217, -16.44, -44.0], [350, 157, 196, -14.13, -39.83], [509, 157, 211, -13.43, -42.61], [668, 157, 193, -11.81, -38.91], [827, 232, 222, -20.15, -44.93], [1061, 250, 209, -17.6, -42.15], [1313, 165, 202, -14.36, -40.76], [1480, 189, 191, -17.14, -38.44]],
  pine: [0, 1, 2, 3, 4, 7], tree: [5, 6, 8],
  rocks: [[0, 234, 175, -31.11, -41.32], [236, 227, 141, -22.75, -32.96], [465, 173, 110, -21.12, -25.54], [640, 100, 59, -13.0, -13.46], [742, 102, 65, -12.3, -14.86], [846, 76, 43, -7.43, -9.29]],
};
const tpackImg = { trees: null, rocks: null };
if (TPACK.on && typeof PIC_ON !== 'undefined' && PIC_ON) {
  Object.assign(TREE_PICS, { items: TPACK_DEFS.trees, tree: TPACK_DEFS.tree, pine: TPACK_DEFS.pine });
  ROCK_PICS.items = TPACK_DEFS.rocks;
  for (const k of ['trees', 'rocks']) fetch('tpack/' + k + '.webp').then((r) => (r.ok ? r.blob() : Promise.reject(new Error(k)))).then((b) => createImageBitmap(b)).then((im) => { tpackImg[k] = im; tpackEnforce(); }).catch(() => {});
  // models.js loads the game's own pictures too, and may finish after the pack's: the pack's are put back each second.
  setInterval(tpackEnforce, 1000);
}
function tpackEnforce() {
  if (tpackImg.trees && treePicImg !== tpackImg.trees) {
    treePicImg = tpackImg.trees;
    if (scenery.trees.length) {
      scenery.trees.forEach((s, i) => Object.assign(s, treePicSprite(TREE_PICS.tree[i % TREE_PICS.tree.length])));
      scenery.pines.forEach((s, i) => Object.assign(s, treePicSprite(TREE_PICS.pine[i % TREE_PICS.pine.length])));
      if (typeof treeBlocks !== 'undefined') treeBlocks = null;
    }
  } else if (tpackImg.trees && scenery.trees.length && !scenery.trees[0].tpack) {   // (scenery built after the swap)
    scenery.trees.forEach((s, i) => Object.assign(s, treePicSprite(TREE_PICS.tree[i % TREE_PICS.tree.length]), { tpack: true }));
    scenery.pines.forEach((s, i) => Object.assign(s, treePicSprite(TREE_PICS.pine[i % TREE_PICS.pine.length]), { tpack: true }));
    if (typeof treeBlocks !== 'undefined') treeBlocks = null;
  }
  if (tpackImg.rocks && rockPicImg !== tpackImg.rocks) { rockPicImg = tpackImg.rocks; rockPicCache.clear(); }
}

// The cliff face: the game's own (src/cliffpic.js) or the pack's (tpack/cliff.js), swapped in place in CLIFF_TEX (look.js
// cliffRock3D reads it). look.js cliffBakeStart picks: the pack's only where the map's crags were baked with it.
const CLIFF_OWN = { w: CLIFF_TEX.w, h: CLIFF_TEX.h, d: CLIFF_TEX.d };
let CLIFF_PACK = null;
function tpackCliff(pack) {
  if (pack && !CLIFF_PACK && typeof TPACK_CLIFF !== 'undefined') {
    const s = atob(TPACK_CLIFF.b64), d = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) d[i] = s.charCodeAt(i);
    CLIFF_PACK = { w: TPACK_CLIFF.w, h: TPACK_CLIFF.h, d };
  }
  Object.assign(CLIFF_TEX, pack && CLIFF_PACK ? CLIFF_PACK : CLIFF_OWN);
}
if (TPACK.on) tpackCliff(true);   // (a bake with --pack, and play where crags are made as you go)

// Settings > Graphics: the switch (it takes effect when the page loads again).
function setTerrainPack(on) {
  try { localStorage.setItem('rh-tpack', on ? '1' : '0'); } catch (_) {}
  const u = new URL(location.href); u.searchParams.delete('tpack'); location.replace(u.toString());
}
