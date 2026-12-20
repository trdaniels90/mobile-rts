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
async function sampleInPage([b64, patch, shoreK, shorePatch]) {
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
  // SHORELINE (Phase 2.12): every cell on screen sampled on a shoreK x shoreK grid of points (a shorePatch px per-channel
  // median at each), for shoreJudge. A point is left out when the HUD covers it (both probes, as above), when its cell is a
  // tree, rock, bridge, building or crag cell, when something busy stands within 2 cells (as above), or when a tree, rock,
  // building or crag stands 1-2 cells south of it (drawn standing up, it covers this cell on screen).
  let shore = null;
  if (shoreK) {
    const sp = shorePatch >> 1, P = { u: [], v: [], r: [], g: [], b: [], x: [], y: [] };
    const tall = (d) => G.terr[d] === 2 || G.terr[d] === 3 || G.bld[d] || (G.cliff && G.cliff[d]);
    for (let cI = 0; cI < NCELLS; cI++) {
      const t = G.terr[cI], X = cellX(cI), Y = cellY(cI);
      if (t === 2 || t === 3 || t === 5 || G.bld[cI] || (G.cliff && G.cliff[cI]) || busy.has(cI)) continue;
      let cover = false; for (let j = 1; j <= 2 && !cover; j++) for (let i = -1; i <= 1; i++) if (inMap(X + i, Y + j) && tall(idx(X + i, Y + j))) { cover = true; break; }
      if (cover) continue;
      for (let j = 0; j < shoreK; j++) for (let i = 0; i < shoreK; i++) {
        const [sx, sy] = EditorHooks.w2s((X + (i + 0.5) / shoreK) * CELL, (Y + (j + 0.5) / shoreK) * CELL);
        if (sx < f.x0 + 20 || sy < f.y0 + 20 || sx > f.x1 - 20 || sy > f.y1 - 20) continue;
        const cx = Math.round(sx * sc), cy = Math.round(sy * sc), hs = Math.round(sp * sc), R = [], Gc = [], B = [];
        for (let jj = -hs; jj <= hs; jj++) for (let ii = -hs; ii <= hs; ii++) { const o = ((cy + jj) * c.width + cx + ii) * 4; R.push(px[o]); Gc.push(px[o + 1]); B.push(px[o + 2]); }
        const m = (a) => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
        P.u.push(X * shoreK + i); P.v.push(Y * shoreK + j); P.r.push(m(R)); P.g.push(m(Gc)); P.b.push(m(B)); P.x.push(sx); P.y.push(sy);
      }
    }
    const pl = P.x.map((x, i) => [x, P.y[i]]), a2 = hit(pl), st2 = document.createElement('style'); st2.textContent = '*{pointer-events:auto!important}'; document.head.appendChild(st2);
    const b2 = hit(pl); st2.remove();
    const keep = pl.map((_, i) => a2[i] && b2[i]);
    shore = { K: shoreK, u: P.u.filter((_, i) => keep[i]), v: P.v.filter((_, i) => keep[i]), rgb: P.r.flatMap((r, i) => (keep[i] ? [r, P.g[i], P.b[i]] : [])), hud: keep.filter((k) => !k).length };
  }
  return { W, D, cells, covers, field: f, shore };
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

// ---- Shoreline alignment (Phase 2.12) ----
// The two checks above judge cells at least one cell from the shore (open water) or two (dry ground), so a ground drawn
// a little off the map hides inside those margins: Phase 2.11's drill D4 "1 cell" (1 cell in screen space, about 2 cells
// along the map's x and 0.6 along y) passed both on Lakeside. This one looks AT the shore. Every point of a shoreK x shoreK
// grid per cell (sampleInPage, shore) within SHORE_BAND cells of the map's shoreline (open water, terr 4, against land,
// terr 0-3; a bridge cell, terr 5, counts as the water it spans, and points within 2 cells of one are left out: the deck
// stands up off the water; a ford, G.ford, the fen's shallows, is neither and is left out) is read as water or not by the framing's own classifier (judge().isWater: hue,
// chroma, blueness against dry). The map's water (G.terr) is then slid over what is drawn, first in whole cells up to
// SHORE_R each way, then in 1/shoreK-cell steps within a cell of the best, and the shift whose water best matches the drawn
// water (balanced accuracy: the mean of water-read-as-water and land-read-as-land over the band) is where the ground is
// drawn (among near-equal matches, SHORE_TIE, the one nearest no shift). Pass: that shift is within SHORE_TOL (half a
// cell, less than one) on each axis that the shoreline in view constrains (the other axis is not searched). An axis is constrained when a 1-cell shift along it moves at
// least SHORE_AXIS points across the map's shoreline (2 cells of shore facing that way). SKIP: too few points of either
// side, no axis constrained, or a best match under SHORE_BA_MIN (no shift makes the drawn edge distinct: a wide wet margin,
// Heron Fen's banks; a shifted ground keeps its best match, only moved, so a shift cannot hide this way). A sand beach or foam drawn on one side of the line moves it uniformly inward or outward, which
// over a lake or a river cancels out and along one straight shore is a fraction of a cell; a shifted ground moves every
// shore the same way.
const SHORE_K = 6, SHORE_PATCH = 5, SHORE_R = 6, SHORE_BAND = 7, SHORE_TOL = 0.5, SHORE_MIN = 150, SHORE_AXIS = 72, SHORE_TIE = 0.002;
const SHORE_BA_MIN = 0.80;   // (fixed from the unmodified tree before any drill: Phase 2.12 report)

// terr: G.terr (array), M: MAP, ford: G.ford (or null); returns per cell the Chebyshev distance to the nearest cell of the
// other side (water and bridges, terr 4-5, against land; fords are neither), and in .bridge the distance to the nearest
// bridge cell (terr 5 that is not a ford)
function shoreDist(terr, M, ford) {
  const N = M * M, side = (c) => (ford && ford[c] ? -1 : terr[c] >= 4 ? 1 : 0), d = new Int16Array(N).fill(32767), q = [];
  for (let c = 0; c < N; c++) { const s = side(c); if (s < 0) continue; const x = c % M, y = (c / M) | 0; let b = false;
    for (let j = -1; j <= 1 && !b; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= M || Y >= M) continue; const s2 = side(Y * M + X); if (s2 >= 0 && s2 !== s) { b = true; break; } }
    if (b) { d[c] = 0; q.push(c); } }
  for (let k = 0; k < q.length; k++) { const c = q[k], x = c % M, y = (c / M) | 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= M || Y >= M) continue; const e = Y * M + X; if (d[e] > d[c] + 1) { d[e] = d[c] + 1; q.push(e); } } }
  const br = new Int16Array(N).fill(32767), qb = [];
  for (let c = 0; c < N; c++) if (terr[c] === 5 && !(ford && ford[c])) { br[c] = 0; qb.push(c); }
  for (let k = 0; k < qb.length; k++) { const c = qb[k], x = c % M, y = (c / M) | 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= M || Y >= M) continue; const e = Y * M + X; if (br[e] > br[c] + 1) { br[e] = br[c] + 1; qb.push(e); } } }
  d.bridge = br;
  return d;
}

// pts: [{ K, u, v, rgb }] (one or more views' shore samples of one framing); isWater: that framing's classifier
function shoreJudge(pts, terr, M, isWater, dist, ford) {
  dist = dist || shoreDist(terr, M, ford);
  const K = pts.length ? pts[0].K : SHORE_K, U = [], V = [], O = [];
  for (const p of pts) for (let i = 0; i < p.u.length; i++) {
    const c = ((p.v[i] / K) | 0) * M + ((p.u[i] / K) | 0); if (dist[c] > SHORE_BAND || dist.bridge[c] <= 2 || (ford && ford[c])) continue;   // (a bridge's deck, ends and piers drawn standing up: 2 cells round it left out; a ford, shallows, neither water nor land)
    U.push(p.u[i]); V.push(p.v[i]); O.push(isWater({ rgb: [p.rgb[3 * i], p.rgb[3 * i + 1], p.rgb[3 * i + 2]] }) ? 1 : 0);
  }
  const n = U.length, memo = new Map();
  // the map's class at point i shifted by (a, b) sub-cells: 1 water (a bridge cell counts as the water it spans), 0 land, -1
  // neither (a ford, off the map)
  const cls = (i, a, b) => { const x = Math.floor((U[i] - a) / K), y = Math.floor((V[i] - b) / K); if (x < 0 || y < 0 || x >= M || y >= M) return -1; const c = y * M + x; return ford && ford[c] ? -1 : terr[c] >= 4 ? 1 : 0; };
  const BA = (a, b) => { const k = a + ',' + b; if (memo.has(k)) return memo.get(k);
    let pw = 0, pwo = 0, pl = 0, plo = 0;
    for (let i = 0; i < n; i++) { const t = cls(i, a, b); if (t === 1) { pw++; pwo += O[i]; } else if (t === 0) { pl++; plo += 1 - O[i]; } }
    const r = { pw, pl, v: pw >= SHORE_MIN && pl >= SHORE_MIN ? (pwo / pw + plo / pl) / 2 : NaN }; memo.set(k, r); return r; };
  const r0 = BA(0, 0), base = { n, nW: r0.pw, nL: r0.pl, K };
  if (r0.pw < SHORE_MIN || r0.pl < SHORE_MIN) return Object.assign(base, { verdict: 'SKIP', why: `too little shoreline in view (${r0.pw} water and ${r0.pl} land points by the map, ${SHORE_MIN} of each needed)` });
  // how much shoreline in view faces each axis: points whose class changes with a 1-cell shift along it (the fewer way)
  const moved = (a, b) => { let m = 0; for (let i = 0; i < n; i++) { const t0 = cls(i, 0, 0), t1 = cls(i, a, b); if (t0 >= 0 && t1 >= 0 && t0 !== t1) m++; } return m; };
  const nx = Math.min(moved(K, 0), moved(-K, 0)), ny = Math.min(moved(0, K), moved(0, -K)), cx = nx >= SHORE_AXIS, cy = ny >= SHORE_AXIS;
  const pick = (cands) => { let mx = -1; for (const [a, b] of cands) { const v = BA(a, b).v; if (v > mx) mx = v; }
    let best = null, bd = Infinity; for (const [a, b] of cands) { const v = BA(a, b).v; if (!(v >= mx - SHORE_TIE)) continue; const d = Math.hypot(a, b); if (d < bd) { bd = d; best = [a, b]; } } return best; };
  if (!cx && !cy) return Object.assign(base, { nx, ny, consX: cx, consY: cy, verdict: 'SKIP', why: `the shoreline in view constrains neither axis (${nx} and ${ny} points cross it with a 1-cell shift, ${SHORE_AXIS} needed)` });
  // (an axis the shore in view does not constrain is not searched: its best shift is noise and would pull the other's)
  const RX = cx ? SHORE_R : 0, RY = cy ? SHORE_R : 0, FX = cx ? K : 0, FY = cy ? K : 0;
  const coarse = []; for (let b = -RY; b <= RY; b++) for (let a = -RX; a <= RX; a++) coarse.push([a * K, b * K]);
  const c0 = pick(coarse), fine = []; for (let b = -FY; b <= FY; b++) for (let a = -FX; a <= FX; a++) fine.push([c0[0] + a, c0[1] + b]);
  const [a0, b0] = pick(fine), v0 = BA(a0, b0).v, sx = a0 / K, sy = b0 / K;
  const out = Object.assign(base, { sx, sy, ba: v0, ba0: r0.v, nx, ny, consX: cx, consY: cy });
  // (a shore that no shift makes distinct: the drawn edge is a wide wet margin, not a line (Heron Fen's reed-and-peat banks):
  // where it lies cannot be told to a cell. Not judged; a shifted ground keeps its best match, only moved, so this is not
  // how a shift escapes)
  if (!(v0 >= SHORE_BA_MIN)) return Object.assign(out, { verdict: 'SKIP', why: `the shore in view is not drawn as a distinct edge (best match ${isNaN(v0) ? '-' : v0.toFixed(3)}, ${SHORE_BA_MIN} needed)` });
  const off = (cx && Math.abs(sx) > SHORE_TOL) || (cy && Math.abs(sy) > SHORE_TOL);
  return Object.assign(out, { verdict: off ? 'FAIL' : 'PASS', why: off ? `drawn ${sx.toFixed(2)},${sy.toFixed(2)} cells off the map (tolerance ${SHORE_TOL})` : '' });
}

// Verdict words for a judged set (framings, views): FAIL if any fails, PASS if any passes and none fails, else SKIP (never a pass)
function verdictOf(list) { return list.some((v) => v === 'FAIL') ? 'FAIL' : list.some((v) => v === 'PASS') ? 'PASS' : 'SKIP'; }

module.exports = { SHORE_K, SHORE_PATCH, SHORE_R, SHORE_BAND, SHORE_TOL, SHORE_MIN, SHORE_AXIS, SHORE_BA_MIN, shoreDist, shoreJudge, verdictOf, OFFSETS, PATCH, HUE_LO, HUE_HI, CHROMA_MIN, REL_MIN, MIN_SEP, BOUND_W, BOUND_D, MIN_W, MIN_D, sampleInPage, original, judge, hsv, rel, med };
