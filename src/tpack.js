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
  trees: [[0, 165, 211, -15.28, -42.61], [167, 135, 173, -12.53, -34.94], [304, 190, 243, -17.57, -49.0], [496, 183, 217, -16.44, -44.0], [681, 150, 178, -13.48, -36.08], [833, 210, 250, -18.91, -50.6], [1045, 159, 198, -14.13, -39.83], [1206, 130, 162, -11.59, -32.66], [1338, 183, 228, -16.25, -45.8], [1523, 157, 211, -13.43, -42.61], [1682, 129, 173, -11.01, -34.94], [1813, 181, 243, -15.44, -49.0], [1996, 157, 193, -11.81, -38.91], [2155, 129, 158, -9.68, -31.91], [2286, 181, 222, -13.58, -44.75], [2469, 232, 222, -20.15, -44.93], [2703, 197, 189, -17.13, -38.19], [2902, 250, 209, -17.6, -42.15], [3154, 212, 178, -14.96, -35.83], [3368, 165, 202, -14.36, -40.76], [3535, 135, 166, -11.78, -33.42], [3672, 190, 232, -16.51, -46.87], [3864, 191, 191, -17.14, -38.44], [4057, 162, 162, -14.57, -32.67], [4221, 165, 211, -15.28, -42.61], [4388, 135, 173, -12.53, -34.94], [4525, 190, 243, -17.57, -49.0], [4717, 183, 217, -16.44, -44.0], [4902, 150, 178, -13.48, -36.08], [5054, 210, 250, -18.91, -50.6], [5266, 159, 198, -14.13, -39.83], [5427, 130, 162, -11.59, -32.66], [5559, 183, 228, -16.25, -45.8], [5744, 157, 211, -13.43, -42.61], [5903, 129, 173, -11.01, -34.94], [6034, 181, 243, -15.44, -49.0]],
  pine: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 19, 20, 21, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35], tree: [15, 16, 17, 18, 22, 23],
  rocks: [[0, 243, 175, -31.11, -41.32], [245, 236, 141, -22.75, -32.96], [483, 180, 110, -21.12, -25.54], [665, 102, 59, -13.0, -13.46], [769, 106, 65, -12.3, -14.86], [877, 80, 43, -7.43, -9.29]],
};
Object.assign(TREE_PICS, { items: TPACK_DEFS.trees, tree: TPACK_DEFS.tree, pine: TPACK_DEFS.pine });
ROCK_PICS.items = TPACK_DEFS.rocks;

// The cliff face (tpack/cliff.js, 470 x 96 RGB) put into CLIFF_TEX (src/cliffpic.js), which look.js cliffRock3D reads.
(() => {
  const s = atob(TPACK_CLIFF.b64), d = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) d[i] = s.charCodeAt(i);
  Object.assign(CLIFF_TEX, { w: TPACK_CLIFF.w, h: TPACK_CLIFF.h, d });
})();

// Every tree in the tables gets its own sprite (2026-11-29: each V2 pine at three sizes, each leafy tree at two), not only
// as many as models.js buildScenery makes (6 and 5): art.js groundPainter calls this after buildScenery. The tune
// (art.js TERRAIN_TUNE canopyW): each canopy drawn narrower, about its trunk.
function tpackNarrow(s) {
  const f = TERRAIN_TUNE.canopyW;
  if (f === 1 || !s.img || s.narrow) return s;
  const c = mkCanvas(Math.max(1, Math.round(s.img.width * f)), s.img.height), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.drawImage(s.img, 0, 0, c.width, c.height);
  if (s.img._k) c._k = s.img._k;
  return Object.assign(s, { img: c, ox: s.ox * f, narrow: true });
}
function tpackScenery() {
  for (const [arr, list] of [[scenery.trees, TREE_PICS.tree], [scenery.pines, TREE_PICS.pine]]) {
    if (!arr.length) continue;
    const base = arr.length;
    while (arr.length < list.length) arr.push(Object.assign({}, arr[arr.length % base]));
    if (treePicImg) arr.forEach((s, i) => { delete s.narrow; tpackNarrow(Object.assign(s, treePicSprite(list[i % list.length]))); });
  }
  if (!treePicImg) setTimeout(tpackScenery, 500);   // (the pictures not in yet: again when they are)
  else if (typeof treeBlocks !== 'undefined') treeBlocks = null;
}
// A tree's size class for the tune's groups (art.js groundPainter): 0 small, 1 middle, 2 big. The tables hold each pine at
// 1, 0.82 and 1.15 of its size and each leafy tree at 1 and 0.85, in that order (tools/tpack/tree_sizes.py).
const tpackTreeClass = (pine, j) => (pine ? [1, 0, 2][j % 3] : [1, 0][j % 2]);
// A rock pile turned the other way (the tune's banks and cliff feet: ui.js draws rockpic items with flip so).
const tpackFlipCache = new Map();
function tpackRockFlip(v, sc) {
  const s = rockSprite(v, sc), key = v + ':' + sc + ':' + (s.img && s.img.width);
  let f = tpackFlipCache.get(key);
  if (f) return f;
  if (!s.img) return s;
  const c = mkCanvas(s.img.width, s.img.height), g = c.getContext('2d');
  g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(s.img, 0, 0);
  const k = s.img._k || 1; if (s.img._k) c._k = s.img._k;
  f = { img: c, ox: -(s.ox + s.img.width / k), oy: s.oy };
  if (s.img.width > 1 && rockPicImg) tpackFlipCache.set(key, f);
  return f;
}

// The V4 cliff face (tpack/cliff_v4.js; owner, 2026-11-29: a test on Copper Bluffs first, MAPS `cliffTex: 'v4'`; ?cliffv4=0
// for the pack's face there too). look.js cliffLookFor calls this each battle, so the crags (in play and in the bake) of a
// map with cliffTex 'v4' wear it and every other map the pack's face. Returns whether it is V4 (its shading is in the
// picture, so cliffRock3D lights its blocks more gently).
const CLIFF_PACK_TEX = { w: CLIFF_TEX.w, h: CLIFF_TEX.h, d: CLIFF_TEX.d };
let CLIFF_V4 = null;
function tpackCliffFor(id) {
  const want = MAPS[validMap(id)].cliffTex === 'v4' && typeof TPACK_CLIFF_V4 !== 'undefined' && !(typeof location !== 'undefined' && /[?&]cliffv4=0\b/.test(location.search));
  if (want && !CLIFF_V4) { const s = atob(TPACK_CLIFF_V4.b64), d = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) d[i] = s.charCodeAt(i); CLIFF_V4 = { w: TPACK_CLIFF_V4.w, h: TPACK_CLIFF_V4.h, d }; }
  Object.assign(CLIFF_TEX, want ? CLIFF_V4 : CLIFF_PACK_TEX);
  return want;
}

// V5 cliff geometry (owner, 2026-11-29: Phase 1 on Copper Bluffs only, MAPS `cliffV5`; ?v5=0 for V4 as it was). look.js
// cliffLookFor asks this each battle. The colour: the V5 unlit band (TPACK_CLIFF_V5, when it comes) as it is, else V4 with
// its painted light and shade mostly taken out (CLIFF_TEX_FLAT: each texel pulled toward its blurred neighbourhood), so the
// geometry's own light is not laid over painted light. The relief (TPACK_RELIEF_V5, greyscale, the band's size) when it
// comes: look.js cliffRock3D sets the face in or out by it.
const V5_OFF = typeof location !== 'undefined' && /[?&]v5=0\b/.test(location.search);
const tpackV5For = (id) => !!MAPS[validMap(id)].cliffV5 && !V5_OFF;
let CLIFF_TEX_FLAT = null, CLIFF_RELIEF = null;
function tpackV5Tex() {   // after tpackCliffFor: the band in CLIFF_TEX made ready for V5
  const dec = (b64) => { const s = atob(b64), d = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) d[i] = s.charCodeAt(i); return d; };
  if (typeof TPACK_CLIFF_V5 !== 'undefined') Object.assign(CLIFF_TEX, { w: TPACK_CLIFF_V5.w, h: TPACK_CLIFF_V5.h, d: dec(TPACK_CLIFF_V5.b64), unlit: true });
  else {
    const T = CLIFF_TEX;
    if (!CLIFF_TEX_FLAT || CLIFF_TEX_FLAT.src !== T.d) {
      const w = T.w, h = T.h, d = T.d, out = new Uint8Array(d.length), R = 6;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) {
        let a = 0, n = 0;
        for (let j = -R; j <= R; j += 2) for (let i = -R; i <= R; i += 2) { const yy = Math.max(0, Math.min(h - 1, y + j)), xx = (x + i + w) % w; a += d[(yy * w + xx) * 3 + k]; n++; }
        const q = (y * w + x) * 3 + k; out[q] = Math.max(0, Math.min(255, a / n + (d[q] - a / n) * 0.42));   // (42% of its own light and shade kept: the grain and strata)
      }
      CLIFF_TEX_FLAT = { src: d, d: out };
    }
    Object.assign(CLIFF_TEX, { d: CLIFF_TEX_FLAT.d, unlit: false });
  }
  CLIFF_RELIEF = typeof TPACK_RELIEF_V5 !== 'undefined' ? { w: TPACK_RELIEF_V5.w, h: TPACK_RELIEF_V5.h, d: dec(TPACK_RELIEF_V5.b64) } : null;
}
