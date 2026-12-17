#!/usr/bin/env node
// Bakes the PC HUD's authored artwork (round 4): tileable material textures, nine-slice frames (panels, wells, buttons in
// every state, display glass, the outer rim), indicator lamps and the faction insignia, as WebP files in hud/<faction>/.
// Drawn once here with seeded noise and lighting, so the game only shows pictures: no texture is generated in the page.
// Everything is at 2x (one CSS pixel = two image pixels), so it stays crisp at 100%, 150% and 4K. style.css's round 4 block
// (body.hud4) uses them through border-image and background-image.
//   node tools/bake-hud.js <repo> [faction ...]      (default: every faction with a recipe below)
//   node tools/bake-hud.js <repo> --check            (exit 1 if a file would change)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { chromium } = require('playwright');
const root = path.resolve(process.argv[2] || '.');
const check = process.argv.includes('--check');
const only = process.argv.slice(3).filter((a) => !a.startsWith('--'));

// Everything below runs in the page: one function per picture, each returning a canvas.
function pageLib() {
  const S = 2;   // image pixels per CSS pixel
  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // periodic value noise: a grid of gx x gy random values, wrapped, smoothly interpolated (so tiles repeat seamlessly)
  function noiseGrid(gx, gy, r) { const a = new Float32Array(gx * gy); for (let i = 0; i < a.length; i++) a[i] = r(); return (x, y) => {
    const fx = ((x % gx) + gx) % gx, fy = ((y % gy) + gy) % gy, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), x1 = (x0 + 1) % gx, y1 = (y0 + 1) % gy;
    const v = (i, j) => a[j * gx + i];
    return (v(x0, y0) * (1 - sx) + v(x1, y0) * sx) * (1 - sy) + (v(x0, y1) * (1 - sx) + v(x1, y1) * sx) * sy; }; }
  function fbm(size, base, oct, r) { const g = []; for (let o = 0; o < oct; o++) g.push(noiseGrid(base << o, base << o, r)); return (x, y) => {
    let s = 0, a = 0.5, n = 0; for (let o = 0; o < oct; o++) { s += a * g[o](x / size * (base << o), y / size * (base << o)); n += a; a *= 0.5; } return s / n; }; }
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

  // a tileable metal: base colour, broad mottling, brushed grain along x, faint scratches, a few darker stains
  function metalTile(o) {
    const N = o.size || 256, c = cv(N, N), g = c.getContext('2d'), r = rng(o.seed || 1), d = g.createImageData(N, N);
    const mot = fbm(N, 4, 4, r), grain = noiseGrid(4, 128, r), stain = fbm(N, 2, 3, r), [br, bg, bb] = hex(o.base);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const m = (mot(x, y) - 0.5) * o.mottle + (grain(x / N * 4, y / N * 128) - 0.5) * o.grain - Math.max(0, stain(x, y) - 0.58) * o.stain;
      const i = (y * N + x) * 4; d.data[i] = br + m * 255 * (o.tint ? o.tint[0] : 1); d.data[i + 1] = bg + m * 255 * (o.tint ? o.tint[1] : 1); d.data[i + 2] = bb + m * 255 * (o.tint ? o.tint[2] : 1); d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    for (let k = 0; k < (o.scratches || 0); k++) {   // drawn at nine offsets, so a scratch over an edge comes round the other side
      const x = r() * N, y = r() * N, len = 6 + r() * 40, a = (r() - 0.5) * 0.7 + (r() < 0.5 ? 0 : Math.PI), lw = 0.5 + r() * 0.7, al = 0.04 + r() * 0.09;
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) {
        g.strokeStyle = `rgba(255,248,235,${al})`; g.lineWidth = lw; g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * len, y + oy + Math.sin(a) * len); g.stroke();
        g.strokeStyle = `rgba(0,0,0,${al * 0.8})`; g.beginPath(); g.moveTo(x + ox, y + oy + 1); g.lineTo(x + ox + Math.cos(a) * len, y + oy + 1 + Math.sin(a) * len); g.stroke();
      }
    }
    return c;
  }
  // worn paint over metal: the paint (mottled), chips where it has worn through to dark steel, a light lip on each chip's edge
  function paintTile(o) {
    const N = o.size || 256, c = cv(N, N), g = c.getContext('2d'), r = rng(o.seed || 2), d = g.createImageData(N, N);
    const mot = fbm(N, 4, 4, r), chip = fbm(N, 6, 4, r), fine = fbm(N, 16, 2, r), [pr, pg, pb] = hex(o.paint), [mr, mg, mb] = hex(o.metal);
    const worn = (x, y) => chip(x, y) * 0.75 + fine(x, y) * 0.25 > o.wear;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4, m = (mot(x, y) - 0.5) * o.mottle;
      let R, G2, B;
      if (worn(x, y)) { const n = (fine(x, y) - 0.5) * 0.25; R = mr + n * 255; G2 = mg + n * 255; B = mb + n * 255; }
      else { R = pr * (1 + m); G2 = pg * (1 + m); B = pb * (1 + m);
        if (worn(x + 1, y + 1)) { R += 26; G2 += 18; B += 14; }      // the paint's broken edge catches the light
        else if (worn(x - 1, y - 1)) { R *= 0.7; G2 *= 0.7; B *= 0.7; } }
      d.data[i] = R; d.data[i + 1] = G2; d.data[i + 2] = B; d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    return c;
  }
  const pat = (g, tile, scale) => { const p = g.createPattern(tile, 'repeat'); if (scale && p.setTransform) p.setTransform(new DOMMatrix().scale(scale)); return p; };
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // a domed screw head with a slot (or a hex bolt), lit from the top left
  function screw(g, x, y, rad, o = {}) {
    g.save();
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.arc(x + rad * 0.25, y + rad * 0.35, rad * 1.18, 0, 7); g.fill();   // its seat and shadow
    const gr = g.createRadialGradient(x - rad * 0.4, y - rad * 0.45, rad * 0.1, x, y, rad);
    gr.addColorStop(0, o.hi || '#a49c90'); gr.addColorStop(0.45, o.mid || '#5e5850'); gr.addColorStop(1, o.lo || '#1d1b18');
    g.fillStyle = gr; g.beginPath();
    if (o.hex) { for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + 0.3; g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rad, y + Math.sin(a) * rad); } g.closePath(); } else g.arc(x, y, rad, 0, 7);
    g.fill(); g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 0.8; g.stroke();
    if (!o.hex) { const a = o.a == null ? 0.6 : o.a; g.strokeStyle = 'rgba(10,8,6,0.85)'; g.lineWidth = Math.max(1, rad * 0.28); g.beginPath(); g.moveTo(x - Math.cos(a) * rad * 0.7, y - Math.sin(a) * rad * 0.7); g.lineTo(x + Math.cos(a) * rad * 0.7, y + Math.sin(a) * rad * 0.7); g.stroke(); }
    g.restore();
  }
  // bevels: light on the top and left edges, dark on the bottom and right (raised); the reverse for a recess
  function bevel(g, x, y, w, h, r, lw, raised, hiA, loA) {
    g.save(); rr(g, x + lw / 2, y + lw / 2, w - lw, h - lw, r); g.clip();
    g.lineWidth = lw * 2;
    const top = raised ? `rgba(255,246,230,${hiA})` : `rgba(0,0,0,${loA})`, bot = raised ? `rgba(0,0,0,${loA})` : `rgba(255,246,230,${hiA})`;
    g.strokeStyle = top; g.beginPath(); g.moveTo(x, y + h - r); g.lineTo(x, y); g.lineTo(x + w, y); g.stroke();
    g.strokeStyle = bot; g.beginPath(); g.moveTo(x + w, y); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.stroke();
    g.restore();
  }
  // nine-slice pictures. size: the whole picture (image px); slice: the corner (image px); what CSS shows: slice / S
  function frame(o) {
    const N = o.size, c = cv(N, N), g = c.getContext('2d');
    o.draw(g, N);
    return c;
  }
  return { S, rng, cv, metalTile, paintTile, pat, rr, screw, bevel, frame, hex };
}

// Recipes, per faction. Each entry: name -> function (lib, tiles) returning a canvas. Sizes in image pixels (2x).
const RECIPES = {
  soviets: (L) => {
    const steel = L.metalTile({ base: '#1d1c1b', mottle: 0.09, grain: 0.035, stain: 0.18, scratches: 70, seed: 11 });
    const plate = L.metalTile({ base: '#262422', mottle: 0.1, grain: 0.04, stain: 0.2, scratches: 90, seed: 12 });
    const paint = L.paintTile({ paint: '#4e130f', metal: '#2a2724', mottle: 0.22, wear: 0.69, seed: 13 });
    const T = {};
    T.steel = steel; T.plate = plate; T.paint = paint;
    // the outer rim: worn crimson paint over heavy steel, a bolt in each corner. Slice 20 = 10 CSS px.
    T.rim = L.frame({ size: 256, draw(g, N) {
      const s = 16; g.fillStyle = L.pat(g, paint); g.fillRect(0, 0, N, N);
      g.clearRect(s, s, N - 2 * s, N - 2 * s);
      L.bevel(g, 0, 0, N, N, 0, 3, true, 0.22, 0.6);
      // the inner lip, where the rim meets the panel: a dark groove and a faint highlight
      g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineWidth = 3; g.strokeRect(s - 1.5, s - 1.5, N - 2 * s + 3, N - 2 * s + 3);
      g.strokeStyle = 'rgba(255,220,200,0.12)'; g.lineWidth = 1; g.strokeRect(s - 4, s - 4, N - 2 * s + 8, N - 2 * s + 8);
      for (const [x, y] of [[s / 2, s / 2], [N - s / 2, s / 2], [s / 2, N - s / 2], [N - s / 2, N - s / 2]]) L.screw(g, x, y, 3.6, { hex: true, hi: '#9a8f82', mid: '#4d4740' });
    } });
    // a strip bay: a narrow steel bezel with a screw in each corner around a dark recess (drawn partly outside the module, with
    // border-image-outset, so the module keeps its size). Slice 14 = 7 CSS px.
    T.bay = L.frame({ size: 96, draw(g, N) {
      const r = 4; g.fillStyle = '#050404'; L.rr(g, 0, 0, N, N, r + 1); g.fill();
      g.fillStyle = L.pat(g, plate); L.rr(g, 1, 1, N - 2, N - 2, r); g.fill();
      L.bevel(g, 1, 1, N - 2, N - 2, r, 1.5, true, 0.18, 0.7);
      g.fillStyle = '#0b0a09'; L.rr(g, 9, 9, N - 18, N - 18, 2); g.fill();
      const ig = g.createLinearGradient(0, 9, 0, 22); ig.addColorStop(0, 'rgba(0,0,0,0.75)'); ig.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ig; g.fillRect(9, 9, N - 18, 13);
      L.bevel(g, 8.5, 8.5, N - 17, N - 17, 2, 1.2, false, 0.09, 0.9);
      for (const [x, y] of [[5, 5], [N - 5, 5], [5, N - 5], [N - 5, N - 5]]) L.screw(g, x, y, 2.3, { a: 0.3 + (x + y) * 0.01 });
    } });
    // a recessed module: a steel bezel with a screw in each corner, a dark recess inside. Slice 18 = 9 CSS px.
    T.panel = L.frame({ size: 72, draw(g, N) {
      const s = 18, r = 5; g.fillStyle = L.pat(g, plate); L.rr(g, 0, 0, N, N, r); g.fill();
      L.bevel(g, 0, 0, N, N, r, 2, true, 0.16, 0.7);
      g.fillStyle = '#0a0908'; L.rr(g, 8, 8, N - 16, N - 16, 3); g.fill();
      const ig = g.createLinearGradient(0, 8, 0, 20); ig.addColorStop(0, 'rgba(0,0,0,0.9)'); ig.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ig; g.fillRect(8, 8, N - 16, 12);
      L.bevel(g, 7, 7, N - 14, N - 14, 3.5, 1.5, false, 0.1, 0.9);
      for (const [x, y] of [[4.5, 4.5], [N - 4.5, 4.5], [4.5, N - 4.5], [N - 4.5, N - 4.5]]) L.screw(g, x, y, 2.6, { a: 0.4 + x * 0.01 });
    } });
    // a well: a thin lip and a dark recess (cards, small readouts). Slice 10 = 5 CSS px.
    T.well = L.frame({ size: 40, draw(g, N) {
      const r = 4; g.fillStyle = '#070606'; L.rr(g, 0, 0, N, N, r); g.fill();
      L.bevel(g, 0, 0, N, N, r, 2, false, 0.13, 0.95);
      const ig = g.createLinearGradient(0, 0, 0, 10); ig.addColorStop(0, 'rgba(0,0,0,0.6)'); ig.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ig; g.fillRect(2, 2, N - 4, 9);
    } });
    // display glass (credits, clock): a heavy bezel, black glass, a faint reflection along the top. Slice 12 = 6 CSS px.
    T.glass = L.frame({ size: 48, draw(g, N) {
      g.fillStyle = L.pat(g, plate); L.rr(g, 0, 0, N, N, 4); g.fill(); L.bevel(g, 0, 0, N, N, 4, 2, true, 0.14, 0.7);
      g.fillStyle = '#030202'; L.rr(g, 5, 5, N - 10, N - 10, 2.5); g.fill(); L.bevel(g, 4.5, 4.5, N - 9, N - 9, 2.5, 1.5, false, 0.12, 0.95);
      const rf = g.createLinearGradient(0, 6, 0, 18); rf.addColorStop(0, 'rgba(255,190,120,0.07)'); rf.addColorStop(1, 'rgba(255,190,120,0)'); g.fillStyle = rf; g.fillRect(6, 6, N - 12, 12);
    } });
    // buttons, raised steel slabs. Slice 12 = 6 CSS px. States: normal, hover, down, on (crimson, lit), off (unavailable).
    const slab = (top, mid, bot, hiA, edge, inner) => L.frame({ size: 48, draw(g, N) {
      const r = 4;
      g.fillStyle = '#040303'; L.rr(g, 0, 0, N, N, r + 1); g.fill();   // its seat
      const gr = g.createLinearGradient(0, 2, 0, N - 2); gr.addColorStop(0, top); gr.addColorStop(0.45, mid); gr.addColorStop(1, bot);
      g.fillStyle = gr; L.rr(g, 2, 2, N - 4, N - 4, r); g.fill();
      g.save(); L.rr(g, 2, 2, N - 4, N - 4, r); g.clip(); g.globalAlpha = 0.45; g.globalCompositeOperation = 'overlay'; g.fillStyle = L.pat(g, steel); g.fillRect(0, 0, N, N); g.restore();
      if (inner) { const ig = g.createRadialGradient(N / 2, N * 0.3, 2, N / 2, N * 0.45, N * 0.55); ig.addColorStop(0, inner); ig.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ig; L.rr(g, 2, 2, N - 4, N - 4, r); g.fill(); }
      L.bevel(g, 2, 2, N - 4, N - 4, r, 1.5, hiA > 0, Math.abs(hiA), 0.75);
      if (edge) { g.strokeStyle = edge; g.lineWidth = 1.2; L.rr(g, 2.6, 2.6, N - 5.2, N - 5.2, r); g.stroke(); }
    } });
    T['btn'] = slab('#3c3935', '#292724', '#1a1817', 0.2, null);
    T['btn-hover'] = slab('#4a4640', '#33302c', '#1f1d1b', 0.26, 'rgba(232,170,110,0.45)');
    T['btn-down'] = slab('#141312', '#1c1a18', '#272522', -0.12, 'rgba(0,0,0,0.6)');
    T['btn-on'] = slab('#a3281e', '#6c140f', '#3e0a07', 0.3, 'rgba(255,120,90,0.55)', 'rgba(255,110,70,0.32)');
    T['btn-off'] = slab('#1f1e1c', '#1a1918', '#151413', 0.06, null);
    // a production card: a thin dark frame, the picture shows through the middle (fill is drawn by CSS). Slice 10 = 5 CSS px.
    T.card = L.frame({ size: 40, draw(g, N) {
      const r = 5; g.fillStyle = '#050404'; L.rr(g, 0, 0, N, N, r); g.fill();
      g.fillStyle = L.pat(g, plate); L.rr(g, 1, 1, N - 2, N - 2, r); g.fill();
      g.clearRect(5, 5, N - 10, N - 10);
      L.bevel(g, 1, 1, N - 2, N - 2, r, 1.5, true, 0.2, 0.7);
      g.strokeStyle = 'rgba(0,0,0,0.9)'; g.lineWidth = 1.5; g.strokeRect(4.75, 4.75, N - 9.5, N - 9.5);
    } });
    // indicator lamps: 28 x 28 (14 CSS px): a domed lens in a steel ring
    const lamp = (core, mid, glow, lit) => { const c = L.cv(28, 28), g = c.getContext('2d');
      g.fillStyle = '#060505'; g.beginPath(); g.arc(14, 14, 12.5, 0, 7); g.fill();
      const ring = g.createLinearGradient(0, 2, 0, 26); ring.addColorStop(0, '#8a8278'); ring.addColorStop(1, '#2a2622'); g.strokeStyle = ring; g.lineWidth = 2.2; g.beginPath(); g.arc(14, 14, 11, 0, 7); g.stroke();
      if (lit) { const gl = g.createRadialGradient(14, 14, 2, 14, 14, 12); gl.addColorStop(0, glow); gl.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gl; g.beginPath(); g.arc(14, 14, 12, 0, 7); g.fill(); }
      const lens = g.createRadialGradient(11.5, 11, 1, 14, 14, 8.5); lens.addColorStop(0, core); lens.addColorStop(0.55, mid); lens.addColorStop(1, '#0a0303'); g.fillStyle = lens; g.beginPath(); g.arc(14, 14, 8.5, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(11, 10.2, 2.6, 1.6, -0.5, 0, 7); g.fill();
      return c; };
    T['lamp-on'] = lamp('#ffd2b8', '#e8261a', 'rgba(255,60,40,0.55)', true);
    T['lamp-off'] = lamp('#7a3a32', '#3c0c09', null, false);
    T['lamp-amber'] = lamp('#fff0c0', '#f0a020', 'rgba(255,180,40,0.5)', true);
    // the insignia: a five-pointed star, each arm cut in a light and a dark facet, on a brass roundel riveted to the plate,
    // a hammer and sickle in brass at its heart. Original drawing. 192 x 192 (96 CSS px).
    T.emblem = (() => { const N = 192, c = L.cv(N, N), g = c.getContext('2d'), cx = N / 2, cy = N / 2 + 2;
      g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.arc(cx + 2, cy + 4, 86, 0, 7); g.fill();
      const brass = g.createLinearGradient(0, 10, 0, N - 10); brass.addColorStop(0, '#d8b46a'); brass.addColorStop(0.35, '#9c7a3a'); brass.addColorStop(0.7, '#6a4e22'); brass.addColorStop(1, '#3a2a12');
      g.fillStyle = brass; g.beginPath(); g.arc(cx, cy, 84, 0, 7); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 2; g.stroke();
      const field = g.createRadialGradient(cx - 20, cy - 26, 8, cx, cy, 72); field.addColorStop(0, '#3a0d0a'); field.addColorStop(1, '#140403');
      g.fillStyle = field; g.beginPath(); g.arc(cx, cy, 70, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,220,150,0.35)'; g.lineWidth = 1.2; g.beginPath(); g.arc(cx, cy, 70.5, 0, 7); g.stroke();
      for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6 + Math.PI / 12; L.screw(g, cx + Math.cos(a) * 77.5, cy + Math.sin(a) * 77.5, 3, { hex: false, hi: '#f0d590', mid: '#8a6a2c', lo: '#3a2a10', a }); }
      // the star: ten facets, lit from the top left
      const R1 = 64, R0 = 25, pts = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? R0 : R1; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + 2.5, y + 3.5)); g.closePath(); g.fill();
      for (let k = 0; k < 10; k++) { const a = pts[k], b = pts[(k + 1) % 10];
        const mx = (a[0] + b[0]) / 2 - cx, my = (a[1] + b[1]) / 2 - cy, lit = (-mx * 0.6 - my * 0.8) / Math.hypot(mx, my);
        const L0 = 0.5 + lit * 0.42; g.fillStyle = `rgb(${Math.round(110 + 150 * L0)},${Math.round(16 + 40 * L0)},${Math.round(12 + 30 * L0)})`;
        g.beginPath(); g.moveTo(cx, cy); g.lineTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.closePath(); g.fill(); }
      g.strokeStyle = '#e8c070'; g.lineWidth = 2.2; g.lineJoin = 'miter'; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.stroke();
      // hammer and sickle, brass, small, in the star's heart
      g.save(); g.translate(cx, cy + 2); const gold = g.createLinearGradient(-14, -14, 14, 14); gold.addColorStop(0, '#ffe7a0'); gold.addColorStop(1, '#a87a2a');
      g.fillStyle = gold; g.strokeStyle = 'rgba(40,10,0,0.8)'; g.lineWidth = 1;
      g.scale(1.55, 1.55); g.lineWidth = 0.7; g.beginPath(); g.arc(1, -1, 13, Math.PI * 0.95, Math.PI * 2.3, false); g.arc(3, -3, 9.5, Math.PI * 2.25, Math.PI * 0.98, true); g.closePath(); g.fill(); g.stroke();   // the sickle's blade
      g.save(); g.rotate(-Math.PI / 4); g.fillRect(-2, -4, 4, 20); g.strokeRect(-2, -4, 4, 20); g.fillRect(-7.5, -9, 15, 6); g.strokeRect(-7.5, -9, 15, 6); g.restore();   // the hammer
      g.save(); g.rotate(Math.PI / 4); g.fillRect(-11, 7, 6, 3); g.restore();   // the sickle's handle
      g.restore();
      return c; })();
    return T;
  },
};

(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const lib = pageLib.toString();
  let changed = 0, wrote = 0;
  for (const fac of Object.keys(RECIPES)) {
    if (only.length && !only.includes(fac)) continue;
    const out = await p.evaluate(([lib, recipe]) => {
      const L = (0, eval)('(' + lib + ')')(), T = (0, eval)('(' + recipe + ')')(L), res = {};
      for (const [k, c] of Object.entries(T)) res[k] = c.toDataURL('image/webp', /^(steel|plate|paint)$/.test(k) ? 0.86 : 0.95);
      return res;
    }, [lib, RECIPES[fac].toString()]);
    const dir = path.join(root, 'hud', fac); fs.mkdirSync(dir, { recursive: true });
    for (const [k, url] of Object.entries(out)) {
      const buf = Buffer.from(url.split(',')[1], 'base64'), f = path.join(dir, k + '.webp');
      const same = fs.existsSync(f) && crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex') === crypto.createHash('sha1').update(buf).digest('hex');
      if (!same) { changed++; if (!check) { fs.writeFileSync(f, buf); wrote++; } }
    }
    console.log(fac, Object.keys(out).length, 'pictures');
  }
  await b.close();
  if (check) { console.log(changed ? `${changed} out of date` : 'up to date'); process.exit(changed ? 1 : 0); }
  console.log('wrote', wrote);
})();
