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

// One recipe for every faction, its look set by a style (STYLES, below): the same pictures at the same sizes and slices, so
// style.css draws every faction with one set of rules. Sizes in image pixels (2x).
const RECIPE = (L, S) => {
  {
    const steel = L.metalTile(S.steel);
    const plate = L.metalTile(S.plate);
    const paint = S.rimMetal ? L.metalTile(S.rimMetal) : L.paintTile(S.paint);
    const T = {};
    T.steel = steel;
    // a machined chamfer round a rectangle: a bright facet on the top and left, a dark one on the bottom and right, and a
    // thin specular line along the lit corner (the light from the upper left, as on every picture here)
    const chamfer = (g, x, y, w, h, lw, hiA, loA) => {
      g.save(); g.lineWidth = lw;
      const t = g.createLinearGradient(x, y, x + w, y + h); t.addColorStop(0, `rgba(255,244,226,${hiA})`); t.addColorStop(0.6, `rgba(255,244,226,${hiA * 0.45})`); t.addColorStop(1, `rgba(255,244,226,${hiA * 0.2})`);
      g.strokeStyle = t; g.beginPath(); g.moveTo(x + lw / 2, y + h - lw); g.lineTo(x + lw / 2, y + lw / 2); g.lineTo(x + w - lw, y + lw / 2); g.stroke();
      g.strokeStyle = `rgba(0,0,0,${loA})`; g.beginPath(); g.moveTo(x + w - lw / 2, y + lw); g.lineTo(x + w - lw / 2, y + h - lw / 2); g.lineTo(x + lw, y + h - lw / 2); g.stroke();
      g.restore(); };
    // a hex bolt on a washer, lit from the upper left
    // the faction's fasteners. bolt: the big one (corners); small: screws and rivets along edges and in bezels.
    // hex: a hex bolt on a washer (Soviets); flush: a countersunk cross-head screw (Allies); rivet: a domed rivet (Rebels)
    const F = S.fast;
    const flush = (g, x, y, r) => { g.save();
      g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.arc(x, y, r * 1.12, 0, 7); g.fill();
      const d = g.createLinearGradient(x - r, y - r, x + r, y + r); d.addColorStop(0, F.hi); d.addColorStop(0.5, F.mid); d.addColorStop(1, F.lo);
      g.fillStyle = d; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 0.6; g.beginPath(); g.arc(x, y, r - 0.4, Math.PI * 1.05, Math.PI * 1.75); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineWidth = Math.max(0.9, r * 0.22); g.beginPath(); g.moveTo(x - r * 0.55, y); g.lineTo(x + r * 0.55, y); g.moveTo(x, y - r * 0.55); g.lineTo(x, y + r * 0.55); g.stroke();
      g.restore(); };
    const rivet = (g, x, y, r) => { g.save();
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.arc(x + r * 0.35, y + r * 0.45, r * 1.15, 0, 7); g.fill();
      const d = g.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.08, x, y, r); d.addColorStop(0, F.hi); d.addColorStop(0.5, F.mid); d.addColorStop(1, F.lo);
      g.fillStyle = d; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 0.7; g.stroke(); g.restore(); };
    const bolt = (g, x, y, r) => {
      if (F.type === 'flush') return flush(g, x, y, r * 1.1);
      if (F.type === 'rivet') return rivet(g, x, y, r * 1.15);
      g.save(); g.fillStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.arc(x + r * 0.3, y + r * 0.4, r * 1.45, 0, 7); g.fill();
      const w = g.createLinearGradient(x - r, y - r, x + r, y + r); w.addColorStop(0, '#9b9184'); w.addColorStop(1, '#2b2723');
      g.fillStyle = w; g.beginPath(); g.arc(x, y, r * 1.3, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 0.8; g.stroke();
      g.restore(); L.screw(g, x, y, r * 0.95, { hex: true, hi: '#c7bdae', mid: '#5c554c', lo: '#1a1714' }); };
    const small = (g, x, y, r, o) => (F.type === 'flush' ? flush(g, x, y, r) : F.type === 'rivet' ? rivet(g, x, y, r) : L.screw(g, x, y, r, o));
    // the outer rim: worn crimson paint over heavy steel, a machined chamfer outside and a stepped lip inside, a steel gusset
    // with a bolt in each corner, a rivet half way along each side (repeated along the edge). Slice 16 = 8 CSS px.
    T.rim = L.frame({ size: 256, draw(g, N) {
      const s = 16; g.fillStyle = L.pat(g, paint); g.fillRect(0, 0, N, N);
      g.clearRect(s, s, N - 2 * s, N - 2 * s);
      // scuffs along the outer edge, where hands and boots wear the paint through
      const r = L.rng(41); g.fillStyle = L.pat(g, plate);
      for (let k = 0; k < 60; k++) { const t = r() * N, len = 3 + r() * 10, d = r() * 2.5, side = Math.floor(r() * 4);
        if (side === 0) g.fillRect(t, d, len, 1 + r() * 1.5); else if (side === 1) g.fillRect(d, t, 1 + r() * 1.5, len); else if (side === 2) g.fillRect(t, N - d - 2, len, 1 + r() * 1.5); else g.fillRect(N - d - 2, t, 1 + r() * 1.5, len); }
      chamfer(g, 0, 0, N, N, 2.5, 0.42, 0.75);
      // the inner lip: a light step, then a dark groove where the rim meets the panel
      g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 1; g.strokeRect(s - 4.5, s - 4.5, N - 2 * s + 9, N - 2 * s + 9);
      chamfer(g, s - 4, s - 4, N - 2 * s + 8, N - 2 * s + 8, 1.2, 0.2, 0.5);
      g.strokeStyle = 'rgba(0,0,0,0.95)'; g.lineWidth = 2.5; g.strokeRect(s - 1.25, s - 1.25, N - 2 * s + 2.5, N - 2 * s + 2.5);
      // corner gussets and bolts
      for (const [x, y] of [[0, 0], [N - s, 0], [0, N - s], [N - s, N - s]]) {
        g.fillStyle = L.pat(g, plate); g.fillRect(x + 1, y + 1, s - 2, s - 2); chamfer(g, x + 1, y + 1, s - 2, s - 2, 1.2, 0.35, 0.8);
        bolt(g, x + s / 2, y + s / 2, 3.6); }
      // a rivet half way along each side: with 'round' the sides repeat, so a rivet comes every side length (112 CSS px)
      for (const [x, y] of [[N / 2, s / 2], [N / 2, N - s / 2], [s / 2, N / 2], [N - s / 2, N / 2]]) small(g, x, y, 2.4, { hex: false, a: 0.7, hi: '#b0a493', mid: '#5a3a30', lo: '#1a0c08' });
    } });
    // an equipment plate (the head, Repair and Sell, the tabs, Auto Dispatch, the arrows): raised steel, a machined chamfer,
    // a faint sheen from the upper left. Drawn round its row (border-image-outset) so each row reads as its own plate.
    // Slice 10 = 5 CSS px.
    T.plate = L.frame({ size: 64, draw(g, N) {
      g.fillStyle = '#020101'; g.fillRect(0, 0, N, N);
      g.fillStyle = L.pat(g, plate); g.fillRect(2, 2, N - 4, N - 4);
      const sh = g.createLinearGradient(0, 0, N, N); sh.addColorStop(0, 'rgba(255,240,220,0.12)'); sh.addColorStop(0.5, 'rgba(255,240,220,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.2)');
      g.fillStyle = sh; g.fillRect(2, 2, N - 4, N - 4);
      chamfer(g, 2, 2, N - 4, N - 4, 2.4, 0.52, 0.85);
    } });
    // the radar's housing: a heavy instrument bezel, two steps down to the screen, graduation ticks round the inner edge
    // (repeated along each side), a hex bolt on a gusset in each corner. Slice 28 = 14 CSS px.
    T.radar = L.frame({ size: 160, draw(g, N) {
      const s = 28; g.fillStyle = '#030202'; g.fillRect(0, 0, N, N);
      g.fillStyle = L.pat(g, plate); g.fillRect(1, 1, N - 2, N - 2);
      const sh = g.createLinearGradient(0, 0, N, N); sh.addColorStop(0, 'rgba(255,240,220,0.1)'); sh.addColorStop(0.55, 'rgba(255,240,220,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.22)'); g.fillStyle = sh; g.fillRect(1, 1, N - 2, N - 2);
      chamfer(g, 1, 1, N - 2, N - 2, 2.5, 0.4, 0.85);
      // first step: a sloped inner bezel, dark at the top (in its own shadow), lit along the bottom
      const i1 = 12; g.fillStyle = '#141210'; g.fillRect(i1, i1, N - 2 * i1, N - 2 * i1);
      chamfer(g, i1, i1, N - 2 * i1, N - 2 * i1, 2, 0.08, 0.9);
      g.strokeStyle = 'rgba(255,236,210,0.16)'; g.lineWidth = 1; g.beginPath(); g.moveTo(i1 + 2, N - i1 - 1.5); g.lineTo(N - i1 - 1.5, N - i1 - 1.5); g.lineTo(N - i1 - 1.5, i1 + 2); g.stroke();
      // graduation ticks on the inner bezel, every 8 px, a long one every 32
      g.fillStyle = S.tick;
      for (let t = s; t < N - s; t += 8) { const l = (t - s) % 32 === 0 ? 4 : 2; g.fillRect(t, i1 + 4, 1, l); g.fillRect(t, N - i1 - 4 - l, 1, l); g.fillRect(i1 + 4, t, l, 1); g.fillRect(N - i1 - 4 - l, t, l, 1); }
      // the screen's own seat: black, with a hard inner shadow
      const i2 = 22; g.fillStyle = '#020101'; g.fillRect(i2, i2, N - 2 * i2, N - 2 * i2);
      chamfer(g, i2 - 1, i2 - 1, N - 2 * i2 + 2, N - 2 * i2 + 2, 1.5, 0.14, 1);
      for (const [x, y] of [[7.5, 7.5], [N - 7.5, 7.5], [7.5, N - 7.5], [N - 7.5, N - 7.5]]) bolt(g, x, y, 3.2);
    } });
    // a strip bay: a steel bezel with a chamfer and a screw in each corner round a deep recess (drawn partly outside the
    // module, with border-image-outset, so the module keeps its size). Slice 14 = 7 CSS px.
    T.bay = L.frame({ size: 96, draw(g, N) {
      const r = 4; g.fillStyle = '#030202'; L.rr(g, 0, 0, N, N, r + 1); g.fill();
      g.fillStyle = L.pat(g, plate); L.rr(g, 1, 1, N - 2, N - 2, r); g.fill();
      chamfer(g, 1, 1, N - 2, N - 2, 1.6, 0.36, 0.85);
      g.fillStyle = '#080706'; L.rr(g, 9, 9, N - 18, N - 18, 2); g.fill();
      const ig = g.createLinearGradient(0, 9, 0, 24); ig.addColorStop(0, 'rgba(0,0,0,0.85)'); ig.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ig; g.fillRect(9, 9, N - 18, 15);
      chamfer(g, 8, 8, N - 16, N - 16, 1.4, 0.05, 0.95);
      g.strokeStyle = 'rgba(255,236,210,0.14)'; g.lineWidth = 1; g.beginPath(); g.moveTo(10, N - 8.5); g.lineTo(N - 8.5, N - 8.5); g.lineTo(N - 8.5, 10); g.stroke();
      for (const [x, y] of [[5, 5], [N - 5, 5], [5, N - 5], [N - 5, N - 5]]) small(g, x, y, 2.6, { a: 0.3 + (x + y) * 0.01, hi: '#c0b6a8' });
    } });
    // a recessed module (the production grid): a steel bezel with a chamfer and a bolt in each corner, a dark recess.
    // Slice 18 = 9 CSS px.
    T.panel = L.frame({ size: 72, draw(g, N) {
      const r = 4; g.fillStyle = '#030202'; L.rr(g, 0, 0, N, N, r + 1); g.fill();
      g.fillStyle = L.pat(g, plate); L.rr(g, 1, 1, N - 2, N - 2, r); g.fill();
      chamfer(g, 1, 1, N - 2, N - 2, 2, 0.36, 0.85);
      g.fillStyle = '#0a0908'; L.rr(g, 9, 9, N - 18, N - 18, 2); g.fill();
      const ig = g.createLinearGradient(0, 9, 0, 22); ig.addColorStop(0, 'rgba(0,0,0,0.9)'); ig.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ig; g.fillRect(9, 9, N - 18, 13);
      chamfer(g, 8, 8, N - 16, N - 16, 1.5, 0.05, 0.95);
      g.strokeStyle = 'rgba(255,236,210,0.14)'; g.lineWidth = 1; g.beginPath(); g.moveTo(10, N - 8.5); g.lineTo(N - 8.5, N - 8.5); g.lineTo(N - 8.5, 10); g.stroke();
      for (const [x, y] of [[4.6, 4.6], [N - 4.6, 4.6], [4.6, N - 4.6], [N - 4.6, N - 4.6]]) bolt(g, x, y, 2.6);
    } });
    // display glass (credits, clock): a heavy bezel, black glass, a faint reflection along the top. Slice 12 = 6 CSS px.
    T.glass = L.frame({ size: 48, draw(g, N) {
      g.fillStyle = '#030202'; L.rr(g, 0, 0, N, N, 4); g.fill();
      g.fillStyle = L.pat(g, plate); L.rr(g, 1, 1, N - 2, N - 2, 3.5); g.fill(); chamfer(g, 1, 1, N - 2, N - 2, 1.6, 0.34, 0.85);
      g.fillStyle = '#030202'; L.rr(g, 5, 5, N - 10, N - 10, 2.5); g.fill(); chamfer(g, 4.5, 4.5, N - 9, N - 9, 1.4, 0.16, 1);
      const rf = g.createLinearGradient(0, 6, 0, 20); rf.addColorStop(0, S.glassTint); rf.addColorStop(1, S.glassEnd || S.glassTint.replace(/[\d.]+\)$/, '0)')); g.fillStyle = rf; g.fillRect(6, 6, N - 12, 14);
    } });
    // buttons: a machined key in a recessed seat. The seat: a dark ring, lit along its lower edge (it is sunk into the plate);
    // the key: a chamfered cap, a bright line along its top edge, a darker lip below. Slice 14 = 7 CSS px.
    // States: normal, hover, down (pushed into its seat), on (crimson, lit from inside), off (unavailable: flat, unlit).
    const slab = (top, mid, bot, hiA, edge, inner, down) => L.frame({ size: 56, draw(g, N) {
      const r = 4;
      g.fillStyle = '#020101'; L.rr(g, 0, 0, N, N, r + 1); g.fill();   // the seat
      g.strokeStyle = 'rgba(255,236,210,0.13)'; g.lineWidth = 1; g.beginPath(); g.moveTo(2, N - 0.5); g.lineTo(N - 0.5, N - 0.5); g.lineTo(N - 0.5, 2); g.stroke();
      const o = down ? 3 : 2, ob = down ? 2 : 3;   // the key (lower when pushed: less lip showing below)
      const gr = g.createLinearGradient(0, o, 0, N - ob); gr.addColorStop(0, top); gr.addColorStop(0.5, mid); gr.addColorStop(1, bot);
      g.fillStyle = gr; L.rr(g, o, o, N - o - ob, N - o - ob, r); g.fill();
      g.save(); L.rr(g, o, o, N - o - ob, N - o - ob, r); g.clip(); g.globalAlpha = 0.5; g.globalCompositeOperation = 'overlay'; g.fillStyle = L.pat(g, steel); g.fillRect(0, 0, N, N); g.restore();
      if (inner) { const ig = g.createRadialGradient(N / 2, N * 0.35, 2, N / 2, N * 0.5, N * 0.6); ig.addColorStop(0, inner); ig.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ig; L.rr(g, o, o, N - o - ob, N - o - ob, r); g.fill(); }
      if (hiA > 0) {
        chamfer(g, o, o, N - o - ob, N - o - ob, 1.8, hiA, 0.8);
        g.fillStyle = `rgba(255,248,236,${Math.min(0.55, hiA * 1.6)})`; g.fillRect(o + r, o + 0.6, N - o - ob - 2 * r, 1);   // the top edge's specular line
        g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(o + 2, N - ob - 2.5, N - o - ob - 4, 2);   // the lip
      } else chamfer(g, o, o, N - o - ob, N - o - ob, 1.6, 0.04, 0.9);
      if (edge) { g.strokeStyle = edge; g.lineWidth = 1.2; L.rr(g, o + 0.6, o + 0.6, N - o - ob - 1.2, N - o - ob - 1.2, r); g.stroke(); }
    } });
    T['btn'] = slab(...S.btn.n);
    T['btn-hover'] = slab(...S.btn.hover);
    T['btn-down'] = slab(...S.btn.down, null, true);
    T['btn-on'] = slab(...S.btn.on);
    T['btn-off'] = slab(...S.btn.off);
    // a production card: a thin steel frame with a chamfer; the picture shows through the middle. Slice 10 = 5 CSS px.
    T.card = L.frame({ size: 40, draw(g, N) {
      const r = 4; g.fillStyle = '#030202'; L.rr(g, 0, 0, N, N, r + 1); g.fill();
      g.fillStyle = L.pat(g, plate); L.rr(g, 1, 1, N - 2, N - 2, r); g.fill();
      g.clearRect(5, 5, N - 10, N - 10);
      chamfer(g, 1, 1, N - 2, N - 2, 1.4, 0.34, 0.8);
      g.strokeStyle = 'rgba(0,0,0,0.95)'; g.lineWidth = 1.5; g.strokeRect(4.75, 4.75, N - 9.5, N - 9.5);
    } });
    // the selection's portrait: a heavier bezel with a rivet in each corner and an inner shadow line. Slice 14 = 7 CSS px.
    T.port = L.frame({ size: 64, draw(g, N) {
      const r = 3; g.fillStyle = '#030202'; L.rr(g, 0, 0, N, N, r + 1); g.fill();
      g.fillStyle = L.pat(g, plate); L.rr(g, 1, 1, N - 2, N - 2, r); g.fill();
      chamfer(g, 1, 1, N - 2, N - 2, 1.6, 0.38, 0.85);
      g.clearRect(9, 9, N - 18, N - 18);
      g.strokeStyle = '#000'; g.lineWidth = 2; g.strokeRect(8, 8, N - 16, N - 16);
      g.strokeStyle = 'rgba(255,236,210,0.16)'; g.lineWidth = 1; g.beginPath(); g.moveTo(7, N - 6.5); g.lineTo(N - 6.5, N - 6.5); g.lineTo(N - 6.5, 7); g.stroke();
      for (const [x, y] of [[4.6, 4.6], [N - 4.6, 4.6], [4.6, N - 4.6], [N - 4.6, N - 4.6]]) small(g, x, y, 2.3, { hex: false, a: 0.5, hi: '#c6bcae' });
    } });
    // indicator lamps: 28 x 28 (14 CSS px): a domed lens in a steel ring
    const lamp = (core, mid, glow, lit) => { const c = L.cv(28, 28), g = c.getContext('2d');
      g.fillStyle = '#060505'; g.beginPath(); g.arc(14, 14, 12.5, 0, 7); g.fill();
      const ring = g.createLinearGradient(0, 2, 0, 26); ring.addColorStop(0, '#8a8278'); ring.addColorStop(1, '#2a2622'); g.strokeStyle = ring; g.lineWidth = 2.2; g.beginPath(); g.arc(14, 14, 11, 0, 7); g.stroke();
      if (lit) { const gl = g.createRadialGradient(14, 14, 2, 14, 14, 12); gl.addColorStop(0, glow); gl.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gl; g.beginPath(); g.arc(14, 14, 12, 0, 7); g.fill(); }
      const lens = g.createRadialGradient(11.5, 11, 1, 14, 14, 8.5); lens.addColorStop(0, core); lens.addColorStop(0.55, mid); lens.addColorStop(1, '#0a0303'); g.fillStyle = lens; g.beginPath(); g.arc(14, 14, 8.5, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(11, 10.2, 2.6, 1.6, -0.5, 0, 7); g.fill();
      return c; };
    T['lamp-on'] = lamp(...S.lampOn, true);
    T['lamp-off'] = lamp(...S.lampOff, null, false);
    T['lamp-amber'] = lamp('#fff0c0', '#f0a020', 'rgba(255,180,40,0.5)', true);
    // placeholder insignia for the Allies and the Rebels (original drawings; hud/INSIGNIA.md for the finished ones). 192 x 192.
    const EMBLEMS = {
      // Allies: a four-pointed compass star, faceted white and steel blue, on a navy field inside a brushed aluminium ring
      // with countersunk screws, a thin inner ring of graduations
      allies: () => { const N = 192, c = L.cv(N, N), g = c.getContext('2d'), cx = N / 2, cy = N / 2 + 1;
        g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.arc(cx + 2, cy + 4, 86, 0, 7); g.fill();
        const al = g.createLinearGradient(0, 10, N, N - 10); al.addColorStop(0, '#e4e9ee'); al.addColorStop(0.4, '#9aa4ae'); al.addColorStop(0.75, '#5d6670'); al.addColorStop(1, '#2c333a');
        g.fillStyle = al; g.beginPath(); g.arc(cx, cy, 84, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 2; g.stroke();
        const field = g.createRadialGradient(cx - 22, cy - 26, 8, cx, cy, 72); field.addColorStop(0, '#1d3450'); field.addColorStop(1, '#08111d');
        g.fillStyle = field; g.beginPath(); g.arc(cx, cy, 70, 0, 7); g.fill();
        g.strokeStyle = 'rgba(190,220,255,0.45)'; g.lineWidth = 1; for (let k = 0; k < 48; k++) { const a = k * Math.PI / 24, r0 = k % 4 ? 64 : 60; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * 67, cy + Math.sin(a) * 67); g.stroke(); }
        for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + Math.PI / 8; flush(g, cx + Math.cos(a) * 77.5, cy + Math.sin(a) * 77.5, 3.2); }
        const star = (R1, R0, rot, light, dark) => { for (let k = 0; k < 4; k++) { const a = rot + k * Math.PI / 2, tip = [cx + Math.cos(a) * R1, cy + Math.sin(a) * R1];
          const l = [cx + Math.cos(a - Math.PI / 4) * R0, cy + Math.sin(a - Math.PI / 4) * R0], r = [cx + Math.cos(a + Math.PI / 4) * R0, cy + Math.sin(a + Math.PI / 4) * R0];
          g.fillStyle = light; g.beginPath(); g.moveTo(cx, cy); g.lineTo(l[0], l[1]); g.lineTo(tip[0], tip[1]); g.closePath(); g.fill();
          g.fillStyle = dark; g.beginPath(); g.moveTo(cx, cy); g.lineTo(tip[0], tip[1]); g.lineTo(r[0], r[1]); g.closePath(); g.fill(); } };
        g.save(); g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowOffsetX = 2; g.shadowOffsetY = 3; g.shadowBlur = 3;
        star(40, 11, -Math.PI / 4, '#6f8fb4', '#34506e'); g.restore();
        star(58, 13, -Math.PI / 2, '#f4f7fa', '#aab8c6');
        g.fillStyle = '#0d1a2a'; g.beginPath(); g.arc(cx, cy, 6, 0, 7); g.fill(); g.strokeStyle = '#dfe6ee'; g.lineWidth = 1.5; g.stroke();
        return c; },
      // Rebels: a stencilled spearhead in sand on a worn olive disc, a brass rim with domed rivets, a teal band behind the
      // spear (the faction's signal colour)
      rebels: () => { const N = 192, c = L.cv(N, N), g = c.getContext('2d'), cx = N / 2, cy = N / 2 + 1;
        g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.arc(cx + 2, cy + 4, 86, 0, 7); g.fill();
        const br = g.createLinearGradient(0, 10, 0, N - 10); br.addColorStop(0, '#c9ab6a'); br.addColorStop(0.4, '#8a7140'); br.addColorStop(1, '#3a2e16');
        g.fillStyle = br; g.beginPath(); g.arc(cx, cy, 84, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 2; g.stroke();
        g.save(); g.beginPath(); g.arc(cx, cy, 70, 0, 7); g.clip();
        g.fillStyle = L.pat(g, L.paintTile({ paint: '#4a4b30', metal: '#8c7b57', mottle: 0.22, wear: 0.7, seed: 71, size: 128 })); g.fillRect(0, 0, N, N);
        g.fillStyle = 'rgba(31,140,128,0.85)'; g.fillRect(0, cy + 10, N, 18); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, cy + 28, N, 2);
        const sh = g.createRadialGradient(cx - 24, cy - 28, 6, cx, cy, 74); sh.addColorStop(0, 'rgba(255,240,200,0.12)'); sh.addColorStop(1, 'rgba(0,0,0,0.35)'); g.fillStyle = sh; g.fillRect(0, 0, N, N);
        g.restore();
        for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 + Math.PI / 10; rivet(g, cx + Math.cos(a) * 77.5, cy + Math.sin(a) * 77.5, 3.4); }
        // the jackal (Phase 2.1, the Rebels' concept): a jackal's head in profile, stencil-cut in sand on the olive, bridges
        // left in the paint across the ears and the neck. Original drawing.
        g.save(); g.translate(cx - 4, cy - 2); g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowOffsetX = 2; g.shadowOffsetY = 2; g.fillStyle = '#d6c08c';
        const J = [[-30, 46], [-36, 14], [-30, -14], [-24, -22], [-30, -60], [-12, -30], [-4, -31], [4, -58], [10, -27], [18, -19], [34, -12], [48, -6], [54, 0], [52, 6],
          [38, 8], [26, 12], [16, 18], [8, 30], [6, 46]];
        g.beginPath(); J.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill();
        g.shadowColor = 'transparent'; g.fillStyle = '#3e4128';
        g.beginPath(); g.moveTo(10, -14); g.lineTo(22, -11); g.lineTo(11, -8); g.closePath(); g.fill();                  // the eye
        g.save(); g.rotate(-0.12); g.fillRect(-27, -33, 13, 3); g.fillRect(-2, -36, 12, 3); g.restore();               // bridges: the ears
        g.fillRect(-36, 28, 46, 3);                                                                                 // and the neck
        g.fillStyle = '#d6c08c'; g.fillRect(-34, 50, 44, 4);                                                        // a stencilled bar under it
        g.restore();
        return c; },
    };
    // the insignia: a five-pointed star, each arm cut in a light and a dark facet, on a brass roundel riveted to the plate,
    // a hammer and sickle in brass at its heart. Original drawing. 192 x 192 (96 CSS px).
    T.emblem = S.emblem !== 'soviets' ? EMBLEMS[S.emblem]() : (() => { const N = 192, c = L.cv(N, N), g = c.getContext('2d'), cx = N / 2, cy = N / 2 + 2;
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
  }
};

// The factions' looks. steel and plate: the sidebar's material and the frames' (metalTile); paint or rimMetal: the outer rim;
// fast: fasteners; btn: the key colours per state [top, middle, bottom, highlight, edge, inner glow]; lamps [core, middle, glow].
const STYLES = {
  // heavy blackened steel, worn oxblood paint, hex bolts, crimson keys, red lamps (rounds 4 and 4.1)
  soviets: { emblem: 'soviets',
    steel: { base: '#1d1c1b', mottle: 0.09, grain: 0.035, stain: 0.18, scratches: 70, seed: 11 },
    plate: { base: '#262422', mottle: 0.1, grain: 0.04, stain: 0.2, scratches: 90, seed: 12 },
    paint: { paint: '#4e130f', metal: '#2a2724', mottle: 0.2, wear: 0.745, seed: 13 },
    fast: { type: 'hex' }, tick: 'rgba(234,223,200,0.55)', glassTint: 'rgba(255,200,140,0.09)', glassEnd: 'rgba(255,190,120,0)',
    btn: { n: ['#46423d', '#2c2a27', '#1b1918', 0.3, null], hover: ['#55504a', '#36332f', '#211f1d', 0.36, 'rgba(240,180,110,0.5)'], down: ['#141312', '#1c1a18', '#262421', -1, 'rgba(0,0,0,0.6)'],
      on: ['#b42c20', '#74160f', '#400a07', 0.36, 'rgba(255,130,100,0.6)', 'rgba(255,120,80,0.38)'], off: ['#201f1d', '#1b1a19', '#161514', 0.07, null] },
    lampOn: ['#ffd2b8', '#e8261a', 'rgba(255,60,40,0.55)'], lampOff: ['#7a3a32', '#3c0c09'] },
  // precision equipment: dark navy steel, a brushed aluminium rim, flush cross-head screws, cool blue lit keys and lamps
  allies: { emblem: 'allies',
    steel: { base: '#151c26', mottle: 0.05, grain: 0.06, stain: 0.06, scratches: 25, seed: 21, tint: [0.9, 1, 1.2] },
    plate: { base: '#222d3b', mottle: 0.05, grain: 0.08, stain: 0.05, scratches: 30, seed: 22, tint: [0.9, 1, 1.2] },
    rimMetal: { base: '#8794a3', mottle: 0.05, grain: 0.2, stain: 0.03, scratches: 40, seed: 23, tint: [0.96, 1, 1.08] },   // (2.1: brighter machined blue steel)
    fast: { type: 'flush', hi: '#f2f6fa', mid: '#9faab6', lo: '#3e4752' }, tick: 'rgba(185,222,255,0.72)', glassTint: 'rgba(140,200,255,0.1)',
    btn: { n: ['#33414f', '#222c38', '#161d26', 0.34, null], hover: ['#3e4f60', '#2a3644', '#1a232d', 0.4, 'rgba(120,190,255,0.55)'], down: ['#10161d', '#161d26', '#1f2833', -1, 'rgba(0,0,0,0.6)'],
      on: ['#2f78c8', '#1a4f8e', '#0d2d55', 0.4, 'rgba(150,210,255,0.7)', 'rgba(120,200,255,0.35)'], off: ['#1a2029', '#161b22', '#12161c', 0.07, null] },
    lampOn: ['#e0f2ff', '#2e8ae6', 'rgba(60,150,255,0.55)'], lampOff: ['#3a5068', '#0f1c2a'] },
  // weathered field equipment: olive paint worn to sand, exposed domed rivets, khaki keys, teal lamps
  // (2.1: closer to the field-radio concept: greener olive worn to sand, brass rivets and ticks, the jackal)
  rebels: { emblem: 'rebels',
    steel: { base: '#2b2d1e', mottle: 0.12, grain: 0.03, stain: 0.24, scratches: 60, seed: 31 },
    plate: { base: '#3c3f29', mottle: 0.13, grain: 0.03, stain: 0.22, scratches: 70, seed: 32 },
    paint: { paint: '#4c5031', metal: '#a48f5f', mottle: 0.24, wear: 0.71, seed: 33 },   // (2.1: olive worn to sand)
    fast: { type: 'rivet', hi: '#f0d590', mid: '#a07c3a', lo: '#3a2a10' }, tick: 'rgba(222,196,130,0.66)', glassTint: 'rgba(120,230,210,0.08)',
    btn: { n: ['#5b5f3e', '#41442c', '#2a2c1d', 0.3, null], hover: ['#6a6e4b', '#4a4d33', '#303221', 0.36, 'rgba(110,230,210,0.5)'], down: ['#1c1d14', '#24251a', '#2e2f21', -1, 'rgba(0,0,0,0.6)'],
      on: ['#2a9a8c', '#17675d', '#0b3a34', 0.36, 'rgba(140,255,235,0.6)', 'rgba(110,240,220,0.35)'], off: ['#26271c', '#212218', '#1b1c14', 0.07, null] },
    lampOn: ['#d8fff6', '#22c2ac', 'rgba(40,220,190,0.5)'], lampOff: ['#3a5a52', '#0f2420'] },
};

(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const lib = pageLib.toString();
  let changed = 0, wrote = 0;
  for (const fac of Object.keys(STYLES)) {
    if (only.length && !only.includes(fac)) continue;
    // A finished insignia (art/insignia/<faction>.png, hud/INSIGNIA.md) takes the drawn placeholder's place as emblem.webp.
    const ins = path.join(root, 'art/insignia', fac + '.png'), insUrl = fs.existsSync(ins) ? 'data:image/png;base64,' + fs.readFileSync(ins).toString('base64') : null;
    const out = await p.evaluate(async ([lib, recipe, style, insUrl]) => {
      const L = (0, eval)('(' + lib + ')')(), T = (0, eval)('(' + recipe + ')')(L, style), res = {};
      if (insUrl) { const im = new Image(); im.src = insUrl; await im.decode(); const c = L.cv(256, 256), g = c.getContext('2d'), k = Math.min(256 / im.width, 256 / im.height);
        g.imageSmoothingQuality = 'high'; g.drawImage(im, (256 - im.width * k) / 2, (256 - im.height * k) / 2, im.width * k, im.height * k); T.emblem = c; }
      for (const [k, c] of Object.entries(T)) res[k] = c.toDataURL('image/webp', /^(steel|plate|paint)$/.test(k) ? 0.86 : 0.95);
      return res;
    }, [lib, RECIPE.toString(), STYLES[fac], insUrl]);
    if (insUrl) console.log(fac, 'insignia from', path.relative(root, ins));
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
