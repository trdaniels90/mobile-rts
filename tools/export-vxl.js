'use strict';
// Exports one of the game's vehicles (its models.js voxel models) as VXL + HVA + PAL files and a model.json, ready for a
// VXL editor and for tools/import-voxels.js: a starting point for a custom model. The hull, the turret and its gun (cut
// from the turret as src/vxl.js does) are separate files. Voxels in the side's colours go in the remap range (16-31) so
// they still take each side's colours once imported; the rest share the other 239 palette entries.
//   node tools/export-vxl.js <repo> <unit type> <out folder> [allies|soviets]
// The materials (metal, glass, rough) are not kept (a VXL has none): imported models are metal, with `glow` and `matte`
// in model.json. Normals are written as 0 (see tools/voxel-formats.js).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const F = require('./voxel-formats.js');
const [root, type, outDir, fac] = process.argv.slice(2);
if (!root || !type || !outDir) { console.log('usage: node tools/export-vxl.js <repo> <unit type> <out folder> [faction]'); process.exit(2); }

(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  await p.route(/fonts|supabase|fly\.dev/, (r) => r.abort());
  await p.goto('file://' + path.resolve(root) + '/index.html'); await p.waitForTimeout(800);
  const r = await p.evaluate(([type, fac]) => {
    const def = UNIT_DEFS[type];
    if (!def) return { err: 'no unit type ' + type };
    const f = fac || def.factions[0], FA = FACTIONS[f];
    const palA = Object.assign({}, FA.alt, { key: f + '2' }), palB = { main: '#ff00ff', light: '#ff80ff', dark: '#800080', deep: '#400040', key: f + '9' };
    // The models a drawing call builds (model() wrapped while it runs).
    const grab = (fn) => { const o = model, got = []; model = (k, bld) => { const m = o(k, bld); got.push(m); return m; }; try { fn(); } finally { model = o; } return got[got.length - 1] || null; };
    const parts = (pal) => {
      spriteSpend = -1e9;   // (over the frame's sprite budget, a stand-in is given and no model built)
      const u = { def, faction: f, face: 0.123, tface: 0.123, load: 0 };
      const hull = grab(() => hullSprite(u, pal)), tur = grab(() => turretSprite(u, pal));
      const sp = tur && def.draw === 'tank' && def.size.barrel >= 6 && !def.size.tesla && !def.size.sam ? splitTurret(tur) : null;
      return { hull, turret: sp ? sp.body : tur, barrel: sp ? sp.barrel : null };
    };
    const A = parts(palA), B = parts(palB);
    const ramp = []; for (let i = 0; i < 16; i++) ramp.push(remapColour(palA, i / 15));
    const off = def.draw === 'jeep' ? -3 : def.draw === 'apc' ? 0 : def.draw === 'ship' ? def.size.fwd || 0 : -1;
    const dump = (ma, mb, dx, dz) => {
      if (!ma) return null;
      const same = mb && mb.w === ma.w && mb.h === ma.h && mb.d === ma.d, vox = [];
      for (let z = 0; z < ma.d; z++) for (let y = 0; y < ma.h; y++) for (let x = 0; x < ma.w; x++) {
        const i = (z * ma.h + y) * ma.w + x, c = ma.col[i];
        if (c < 0) continue;
        let team = -1;
        if (same && mb.col[i] !== c) {   // (a voxel in the side's colours: the nearest step of the remap ramp)
          let best = 1e9;
          ramp.forEach((q, j) => { const e = (((q >> 16) & 255) - ((c >> 16) & 255)) ** 2 + (((q >> 8) & 255) - ((c >> 8) & 255)) ** 2 + ((q & 255) - (c & 255)) ** 2; if (e < best) { best = e; team = j; } });
        }
        vox.push([x, y, z, c, team]);
      }
      return { x0: ma.x0 + dx, y0: ma.y0, z0: dz, size: [ma.w, ma.h, ma.d], vox };
    };
    const tz = def.draw === 'tank' || A.turret ? turretZ(def) || 0 : 0;
    return { f, off, tz, hull: dump(A.hull, B.hull, 0, 0), turret: dump(A.turret, B.turret, off, tz), barrel: dump(A.barrel, B.barrel, off, tz) };
  }, [type, fac]);
  await b.close();
  if (r.err) { console.log(r.err); process.exit(1); }
  // The palette: index 0 black, 16-31 the remap ramp, the model's other colours in 1-15 and 32-255 (fewer bits per
  // channel until they fit).
  const parts = ['hull', 'turret', 'barrel'].filter((k) => r[k]);
  const plain = parts.flatMap((k) => r[k].vox.filter((v) => v[4] < 0).map((v) => v[3]));
  const slots = [...Array(15).keys()].map((i) => i + 1).concat([...Array(224).keys()].map((i) => i + 32));
  let bits = 8, cols;
  for (;;) {
    const m = 0xff & (0xff << (8 - bits)), q = (c) => (c & ((m << 16) | (m << 8) | m));
    cols = [...new Set(plain.map(q))];
    if (cols.length <= slots.length) { cols.q = q; break; }
    bits--;
  }
  const palette = F.defaultPalette(), index = new Map();
  cols.forEach((c, i) => { palette[slots[i]] = [(c >> 16) & 255, (c >> 8) & 255, c & 255]; index.set(c, slots[i]); });
  fs.mkdirSync(outDir, { recursive: true });
  const names = { hull: type, turret: type + 'tur', barrel: type + 'barl' }, cfg = { unit: type, palette: type + '.pal', remap: [16, 31], fit: false, scale: 1 };
  for (const k of parts) {
    const P = r[k], [w, h, d] = P.size;
    const limb = { name: names[k], size: P.size, bounds: [P.x0, P.y0, P.z0, P.x0 + w, P.y0 + h, P.z0 + d], voxels: P.vox.map(([x, y, z, c, t]) => [x, y, z, t >= 0 ? 16 + t : index.get(cols.q(c)), 0]) };
    fs.writeFileSync(path.join(outDir, names[k] + '.vxl'), F.writeVXL([limb], palette));
    fs.writeFileSync(path.join(outDir, names[k] + '.hva'), F.writeHVA(names[k], [names[k]]));
    cfg[k] = names[k] + '.vxl';
  }
  if (r.turret) { cfg.turretX = r.off; cfg.turretZ = r.tz; }
  fs.writeFileSync(path.join(outDir, type + '.pal'), F.writePAL(palette));
  fs.writeFileSync(path.join(outDir, 'model.json'), JSON.stringify(cfg, null, 2) + '\n');
  console.log(`${type} (${r.f}): ${parts.map((k) => `${names[k]}.vxl ${r[k].vox.length} voxels (${r[k].vox.filter((v) => v[4] >= 0).length} team)`).join(', ')}; ${cols.length} colours at ${bits} bits -> ${outDir}`);
})();
