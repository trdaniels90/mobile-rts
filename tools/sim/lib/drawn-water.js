// The drawn-water check of tools/sim/terrain-bakes.js (Phase 2.11): is open water drawn as water and dry ground as not, as a
// computer draws the map? Two measurements of the same screenshots, reported side by side:
//
//  ORIGINAL (2026.12.12.3, kept unchanged for comparison; informational since Phase 2.11): at one framing per view, the
//  median over the 5x5 pixels round each cell's middle of (blue - red) / brightness; a cut halfway between the water and
//  dry medians; at least 85% of water above it and at most 15% of dry. It samples cells under the HUD's command strip and is
//  moved across the 15% bound by a camera shift of 2 px (Phase 2.10 Marsh diagnosis), so it is not the verdict any more.
//
//  NEW (Phase 2.11, the verdict), three changes, each for a measured reason:
//   1. HUD cells left out: a cell is sampled only if the game canvas is the topmost element at the middle, the corners and
//      the edge middles of its sample square (document.elementFromPoint, once as the page is and once with every element
//      made hit-testable, so a decorative overlay with pointer-events: none counts too).
//   2. Several framings: each view is shot at OFFSETS (fixed screen-pixel camera shifts) and every framing is judged on its
//      own (all views of the map pooled per framing, as the original pools its views).
//   3. A hue- and brightness-aware classifier over a larger sample: the per-channel median of the PATCH x PATCH pixels round
//      the cell's middle (a cell is 72 px across at the test's zoom 3; the original's 5x5 is 7% of it, so one tuft or one
//      painted puddle decided a cell), then in HSV terms a cell reads as water when
//        - its hue is in the water band [HUE_LO, HUE_HI] (cyan to blue), and
//        - its chroma (max - min channel, in 0-255) is at least CHROMA_MIN: a hue from a few grey levels is noise, and
//          dark peat or night-graded grass is dark AND near grey, whatever its HSV "saturation" says (S = chroma / V
//          blows up as V falls, so S is not used), and
//        - it is bluer than the dry ground of the same framing at the same brightness: (b - r) / brightness above the dry
//          cells' median of that score by at least REL_MIN (the original's own scale), which keeps snow (blue-grey all over)
//          and the night grade (a blue cast over everything) from reading as water.
//      Rule per framing: water's median (b - r) / brightness at least MIN_SEP above dry's (else the whole ground has turned
//      one colour and the relative test above means nothing), at least 85% of water cells read as water and at most 15% of
//      dry cells do (the original's bounds and separation, not raised), with at least MIN_W water and MIN_D dry cells to judge (fewer: "too little open water in view").
//      Pass rule: EVERY framing must pass. A real fault (water drawn as land, land drawn blue, the wrong or a missing ground
//      sheet, the ground shifted against the map) shows in every framing; a verdict that flips with a few pixels of camera
//      is the measurement, not the art, and a median of framings would hide a fault that shows in only some of them.
//      The spread across framings is printed, so a marginal map is visible even while it passes.
//
// The constants were chosen from the per-cell colours of every map, standard and HD, all framings (Phase 2.11 report:
// scratchpad p211/marsh/REPORT.md), before the fault drills were run, and are the same for every map.
const OFFSETS = [[0, 0], [7, 0], [-7, 0], [0, 7], [0, -7]];   // screen px (CSS), the camera shifted by them / zoom
const PATCH = 15;          // px a side of the sample square (odd)
const HUE_LO = 165, HUE_HI = 250;
const CHROMA_MIN = 18;
const REL_MIN = 0.12;
const MIN_SEP = 0.15;      // water's median (b - r) / brightness at least this far above dry's (the original's own minimum)
const BOUND_W = 0.85, BOUND_D = 0.15, MIN_W = 10, MIN_D = 50;

// Runs in the page: takes the screenshot (base64 png), returns the original's scores and the new samples of every eligible cell.
// (Self-contained: passed to page.evaluate.)
async function sampleInPage([b64, patch]) {
  const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const px = x.getImageData(0, 0, c.width, c.height).data, f = __ps.fieldRect(), sc = c.width / innerWidth;
  const busy = new Set(); for (const e of G.entities) if (e.alive !== false) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x0 = Math.floor(e.x / CELL) + dx, y0 = Math.floor(e.y / CELL) + dy; if (inMap(x0, y0)) busy.add(idx(x0, y0)); }
  const near = (c, d, f2) => { for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) { const x0 = cellX(c) + i, y0 = cellY(c) + j; if (inMap(x0, y0) && f2(idx(x0, y0))) return true; } return false; };
  // ORIGINAL score, unchanged: blueness of the 5x5 pixels round a cell's middle, (blue - red) over brightness, their median
  const score = (sx, sy) => { const v = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const o = ((Math.round(sy * sc) + j) * c.width + Math.round(sx * sc) + i) * 4; v.push((px[o + 2] - px[o]) / Math.max(20, (px[o] + px[o + 1] + px[o + 2]) / 3)); } v.sort((p, q) => p - q); return v[12]; };
  // NEW: the per-channel median of a patch x patch square
  const h = patch >> 1;
  const medRGB = (sx, sy) => { const R = [], Gc = [], B = []; const cx = Math.round(sx * sc), cy = Math.round(sy * sc), hs = Math.round(h * sc);
    for (let j = -hs; j <= hs; j++) for (let i = -hs; i <= hs; i++) { const o = ((cy + j) * c.width + cx + i) * 4; R.push(px[o]); Gc.push(px[o + 1]); B.push(px[o + 2]); }
    const m = (a) => { a.sort((p, q) => p - q); return a[a.length >> 1]; }; return [m(R), m(Gc), m(B)]; };
  // HUD: the game canvas must be topmost at the square's middle, corners and edge middles, as the page is and with every
  // element hit-testable (an overlay with pointer-events: none still covers the picture)
  const canvas = document.getElementById('game');
  const pts = (sx, sy) => [[0, 0], [-h, -h], [h, -h], [-h, h], [h, h], [0, -h], [0, h], [-h, 0], [h, 0]].map(([a, b]) => [sx + a, sy + b]);
  const hit = (list) => list.map(([X, Y]) => { const e = document.elementFromPoint(X, Y); return e === canvas; });
  const pads = (typeof mapExtra === 'function' && (mapExtra(G.mapId, true) || {}).pads) || [], onPad = (x0, y0) => pads.some(([a, b, w, hh]) => x0 >= a - 1 && y0 >= b - 1 && x0 <= a + w && y0 <= b + hh);
  const W = [], D = [], cells = [];
  for (let cI = 0; cI < NCELLS; cI++) {
    const t = G.terr[cI]; if (busy.has(cI)) continue;
    const [sx, sy] = EditorHooks.w2s((cellX(cI) + 0.5) * CELL, (cellY(cI) + 0.5) * CELL);
    if (sx < f.x0 + 20 || sy < f.y0 + 20 || sx > f.x1 - 20 || sy > f.y1 - 20) continue;
    let k = null;
    if (t === 4) { if (near(cI, 1, (d) => G.terr[d] !== 4)) continue; k = 'W'; }
    else if (t === 0 || t === 1) { if (onPad(cellX(cI), cellY(cI)) || near(cI, 2, (d) => G.terr[d] >= 2 || G.block[d] || (G.hgt && Math.abs(G.hgt[d] - G.hgt[cI]) > 0.5))) continue; k = 'D'; }
    else continue;
    const s = score(sx, sy); (k === 'W' ? W : D).push(s);
    cells.push({ k, c: cI, sx: Math.round(sx), sy: Math.round(sy), s, rgb: medRGB(sx, sy), p: pts(sx, sy) });
  }
  // the HUD probe: as the page is, then with every element hit-testable
  const allPts = cells.flatMap((q) => q.p), a = hit(allPts);
  const st = document.createElement('style'); st.textContent = '*{pointer-events:auto!important}'; document.head.appendChild(st);
  const b = hit(allPts); st.remove();
  const covers = {};
  cells.forEach((q, i) => { let hud = false; for (let j = 0; j < 9; j++) if (!a[i * 9 + j] || !b[i * 9 + j]) { hud = true; const e = document.elementFromPoint(q.p[j][0], q.p[j][1]); const n = e ? e.tagName + (e.id ? '#' + e.id : '') : '-'; covers[n] = (covers[n] || 0) + 1; break; } q.hud = hud; delete q.p; });
  return { W, D, cells, covers, field: f };
}

const med = (a) => { const v = a.slice().sort((p, q) => p - q); return v.length ? v[v.length >> 1] : 0; };
const hsv = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), ch = mx - mn; let H = 0;
  if (ch > 0) { if (mx === r) H = 60 * (((g - b) / ch) % 6); else if (mx === g) H = 60 * ((b - r) / ch + 2); else H = 60 * ((r - g) / ch + 4); }
  if (H < 0) H += 360; return { H, ch, V: mx }; };
const rel = ([r, g, b]) => (b - r) / Math.max(20, (r + g + b) / 3);

// The original verdict, unchanged (W, D: scores)
function original(W, D) {
  const mw = med(W), md = med(D), cut = (mw + md) / 2, wr = W.length ? W.filter((v) => v > cut).length / W.length : 1, lr = D.length ? D.filter((v) => v > cut).length / D.length : 0;
  const judged = W.length >= 10 && D.length >= 50, fail = judged && (mw - md < 0.15 || wr < 0.85 || lr > 0.15);
  return { nW: W.length, nD: D.length, mw, md, wr, lr, judged, fail };
}

// The new verdict for one framing (cells: the samples of all views at that framing, HUD cells included and marked)
function judge(cells) {
  const use = cells.filter((q) => !q.hud), Wc = use.filter((q) => q.k === 'W'), Dc = use.filter((q) => q.k === 'D');
  const dRel = med(Dc.map((q) => rel(q.rgb)));
  const isWater = (q) => { const { H, ch } = hsv(q.rgb); return H >= HUE_LO && H <= HUE_HI && ch >= CHROMA_MIN && rel(q.rgb) - dRel >= REL_MIN; };
  const wRel = med(Wc.map((q) => rel(q.rgb))), sep = wRel - dRel;
  const wr = Wc.length ? Wc.filter(isWater).length / Wc.length : 1, lr = Dc.length ? Dc.filter(isWater).length / Dc.length : 0;
  const judged = Wc.length >= MIN_W && Dc.length >= MIN_D, fail = judged && (sep < MIN_SEP || wr < BOUND_W || lr > BOUND_D);
  return { nW: Wc.length, nD: Dc.length, hud: cells.length - use.length, dRel, wRel, sep, wr, lr, judged, fail, isWater };
}

module.exports = { OFFSETS, PATCH, HUE_LO, HUE_HI, CHROMA_MIN, REL_MIN, MIN_SEP, BOUND_W, BOUND_D, sampleInPage, original, judge, hsv, rel, med };
