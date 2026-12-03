// Building calibration (docs/building-art-template.md, section 2): every structure of both factions as the game draws it (the HD
// picture the game would use: painted where there is one, else the voxel model), measured over its opaque pixels on a 0-100
// scale: luminance (Rec. 709), contrast (standard deviation of luminance), saturation ((max - min) / max, averaged); its plot
// (cells), drawn size (game px) and so its overhang. The V13 assessment's method, kept so every building is measured alike.
// Served over http (python3 -m http.server 8765 --bind 127.0.0.1, from the repo). Not part of the game.
//   node tools/blender/preview/building_stats.js <out dir> [url, default http://127.0.0.1:8765/]
// Writes <out dir>/stats.json and each picture as <faction>-<type>.png.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const [out, url = 'http://127.0.0.1:8765/'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
  await pg.route(/fonts|supabase\.co|fly\.dev|googleapis/, (r) => r.abort());
  await pg.goto(url); await pg.waitForTimeout(6000);
  const res = await pg.evaluate(async () => {
    const out = [];
    for (const fac of ['allies', 'soviets']) for (const t of Object.keys(BUILD_DEFS).filter((k) => !BUILD_DEFS[k].wall && (BUILD_DEFS[k].factions || []).length !== 1 || (BUILD_DEFS[k].factions || []).includes(fac))) {
      const s = structureSprite(t, fac); if (!s || !s.img) { out.push({ t, fac, none: true }); continue; }
      const im = s.img, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0, L = 0, L2 = 0, Sat = 0, R = 0, Gr = 0, B = 0;
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const r = d[i] / 255, gg = d[i + 1] / 255, bb = d[i + 2] / 255, mx = Math.max(r, gg, bb), mn = Math.min(r, gg, bb), l = 0.2126 * r + 0.7152 * gg + 0.0722 * bb; n++; L += l; L2 += l * l; Sat += mx ? (mx - mn) / mx : 0; R += r; Gr += gg; B += bb; }
      const m = L / n; const D = BUILD_DEFS[t]; out.push({ t, fac, plot: [D.w, D.h], name: D.name, pic: !!s.pic, k: im._k || 1, w: +(im.width / (im._k || 1)).toFixed(1), h: +(im.height / (im._k || 1)).toFixed(1), lum: +(m * 100).toFixed(1), contrast: +(Math.sqrt(L2 / n - m * m) * 100).toFixed(1), sat: +(Sat / n * 100).toFixed(1), rgb: [R / n, Gr / n, B / n].map((v) => Math.round(v * 255)), png: c.toDataURL('image/png') });
    }
    return out;
  });
  fs.mkdirSync(out, { recursive: true });
  for (const r of res) { if (r.png) { fs.writeFileSync(`${out}/${r.fac}-${r.t}.png`, Buffer.from(r.png.split(',')[1], 'base64')); delete r.png; } }
  fs.writeFileSync(out + '/stats.json', JSON.stringify(res, null, 1)); for (const r of res) console.log([r.fac, r.t, (r.plot || []).join('x'), 'drawn', r.w + 'x' + r.h, 'lum', r.lum, 'contrast', r.contrast, 'sat', r.sat, r.pic ? 'painted' : 'voxel'].join(' ')); await b.close();
})();
