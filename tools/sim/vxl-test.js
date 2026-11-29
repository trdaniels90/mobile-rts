// RA2-style vehicles and imported voxel models (src/vxl.js): exports two of the game's vehicles to VXL/HVA/PAL
// (tools/export-vxl.js), imports them back (tools/import-voxels.js --dir/--out, so the repo's own files are not touched)
// and checks the round trip keeps every voxel; renders every vehicle's hull, turret and gun classic and RA2 and times
// them; draws one imported model in a battle; then plays a short battle with ?vox=ra2 and checks for errors.
//   node tools/sim/vxl-test.js <repo> [sheet.png]   (sheet: classic and RA2 side by side, every vehicle, 4x)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const root = path.resolve(process.argv[2] || '.'), sheet = process.argv[3];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vxl-'));
const fail = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fail.push(what); };

(async () => {
  // 1. Export and import back.
  for (const t of ['htank', 'ltank']) console.log(execFileSync('node', [path.join(root, 'tools/export-vxl.js'), root, t, path.join(tmp, 'voxels', t)]).toString().trim());
  execFileSync('node', [path.join(root, 'tools/import-voxels.js'), root, '--dir', path.join(tmp, 'voxels'), '--out', path.join(tmp, 'voxmodels.js')]);
  const IMPORTS = new Function(fs.readFileSync(path.join(tmp, 'voxmodels.js'), 'utf8') + '; return VOX_IMPORTS;')();
  const F = require(path.join(root, 'tools/voxel-formats.js'));
  for (const t of ['htank', 'ltank']) {
    const e = IMPORTS[t];
    for (const part of ['hull', 'turret', 'barrel']) {
      const f = path.join(tmp, 'voxels', t, { hull: t, turret: t + 'tur', barrel: t + 'barl' }[part] + '.vxl');
      if (!fs.existsSync(f)) { check(!e[part], `${t} ${part}: none exported, none imported`); continue; }
      const vx = F.readVXL(fs.readFileSync(f)).limbs[0].voxels, has = new Set(vx.map((v) => v.slice(0, 3).join(',')));
      const shell = vx.filter(([x, y, z]) => ![[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].every(([a, b, c]) => has.has(`${x + a},${y + b},${z + c}`))).length;
      const m = Buffer.from(e[part].v, 'base64').length / 4;   // (the import keeps the shell; the game fills the sealed inside)
      check(shell === m && m > 0, `${t} ${part}: ${vx.length} voxels exported, shell of ${shell}, ${m} imported`);
    }
  }

  const b = await chromium.launch(), p = await b.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });   // (file:// fetches of the sheets fail, as in every test)
  await p.route(/fonts|supabase|fly\.dev/, (r) => r.abort());
  await p.goto('file://' + root + '/index.html?vox=classic'); await p.waitForTimeout(800);

  // 2. Every vehicle, every facing, classic and RA2: timings, and the gun cut from tank turrets.
  const r = await p.evaluate(() => {
    const T = Math.PI * 2, out = { types: [], ms: {}, n: {}, split: [], noRim: true };
    for (const style of ['classic', 'ra2']) {
      setVoxStyle(style); spriteSpend = -1e9;
      const t0 = performance.now(); let n = 0;
      for (const [type, def] of Object.entries(UNIT_DEFS)) {
        if (def.cls !== 'veh') continue;
        const f = def.factions[0], pal = palFor(f);
        for (let i = 0; i < FACINGS; i++) {
          const a = i * T / FACINGS, u = { def, faction: f, face: a, tface: a, load: 0 };
          hullSprite(u, pal); n++;
          if (turretSprite(u, pal)) n++;
          if (barrelSprite(u, pal)) n++;
        }
        if (style === 'ra2' && turretSplit(def, pal)) out.split.push(type);
        if (style === 'classic') out.types.push(type);
      }
      out.ms[style] = Math.round(performance.now() - t0); out.n[style] = n;
    }
    // No dark rim: the edge pixels against the inside ones, RA2 against classic (classic darkens its edge to 62%).
    const rim = (style) => {
      setVoxStyle(style);
      const s = hullSprite({ def: UNIT_DEFS.htank, faction: 'soviets', face: 0.3 }, palFor('soviets'));
      const c = s.img, W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data;
      let edge = 0, ne = 0, inner = 0, ni = 0;
      const A = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : d[(y * W + x) * 4 + 3] >= 128);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (!A(x, y)) continue;
        const L = d[(y * W + x) * 4] + d[(y * W + x) * 4 + 1] + d[(y * W + x) * 4 + 2];
        if (!A(x - 1, y) || !A(x + 1, y) || !A(x, y - 1) || !A(x, y + 1)) { edge += L; ne++; } else { inner += L; ni++; }
      }
      return { ratio: edge / ne / (inner / ni), d };
    };
    const rc = rim('classic'), rr = rim('ra2');
    out.rim = [rr.ratio.toFixed(2), rc.ratio.toFixed(2)];
    const d = rr.d;
    out.alphaHard = [...d].filter((v, i) => i % 4 === 3 && v > 0 && v < 255).length;
    return out;
  });
  console.log(`vehicles: ${r.types.join(' ')}`);
  console.log(`render, every vehicle x ${32} facings: classic ${r.ms.classic} ms (${r.n.classic} pictures), RA2 ${r.ms.ra2} ms (${r.n.ra2} pictures)`);
  check(r.split.includes('ltank') && r.split.includes('mammoth') && !r.split.includes('ttank'), `guns cut from: ${r.split.join(' ')}`);
  check(r.rim[0] > r.rim[1] * 1.3, `no dark rim (edge/inside brightness: RA2 ${r.rim[0]}, classic ${r.rim[1]})`);
  check(r.alphaHard === 0, 'hard edges (no part-see-through pixels)');

  // 3. An imported model (the exported Heavy Tank, coloured differently) drawn in its place, both sides' colours.
  const imp = await p.evaluate((I) => {
    Object.assign(VOX_IMPORTS, { htank: I.htank });
    setVoxStyle('ra2'); spriteSpend = -1e9;
    const u = { def: UNIT_DEFS.htank, faction: 'soviets', face: 0.4, tface: 1.2, load: 0 };
    const h = hullSprite(u, palFor('soviets')), t = turretSprite(u, palFor('soviets')), g = barrelSprite(u, palFor('soviets'));
    drawVar = 1; const h2 = hullSprite(u, palFor('soviets')); drawVar = 0;
    const px = (s) => { const c = s.img, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; };
    const sum = (s) => { const c = s.img, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7; return n; };
    const r = { hull: px(h), tur: t ? px(t) : 0, gun: g ? px(g) : 0, teamDiff: sum(h) !== sum(h2), tz: turretZ(UNIT_DEFS.htank), off: turretOffset(u, -1) };
    delete VOX_IMPORTS.htank;
    return r;
  }, IMPORTS);
  check(imp.hull > 100 && imp.tur > 20, `imported Heavy Tank drawn: hull ${imp.hull} px, turret ${imp.tur}, gun ${imp.gun}; turret at ${imp.tz} up, ${imp.off} ahead`);
  check(imp.teamDiff, 'imported model takes the team colour');

  // 4. A side-by-side sheet (classic | RA2), every vehicle at 3 facings.
  if (sheet) {
    const png = await p.evaluate(() => {
      const types = Object.entries(UNIT_DEFS).filter(([, d]) => d.cls === 'veh' && d.draw !== 'ship').map(([t]) => t);
      const CW = 56, CH = 48, Z = 4, faces = [0.3, 1.9, 3.6];
      const c = document.createElement('canvas'); c.width = (faces.length * 2 * CW + 16) * Z; c.height = types.length * CH * Z;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#6f7a4a'; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = '#20251a'; g.fillRect(faces.length * CW * Z, 0, 16 * Z, c.height);
      spriteSpend = -1e9;
      types.forEach((type, row) => {
        const def = UNIT_DEFS[type], f = def.factions[0], pal = palFor(f);
        ['classic', 'ra2'].forEach((style, si) => {
          setVoxStyle(style);
          faces.forEach((a, fi) => {
            const u = { def, faction: f, face: a, tface: a + 0.5, load: 0 }, X = (si * (faces.length * CW + 16) + fi * CW + CW / 2) * Z, Y = (row * CH + CH * 0.62) * Z;
            const put = (s, dx, dy, sh) => { if (!s) return; if (sh && s.sh) { g.globalAlpha = 0.45; g.drawImage(s.sh, X + (s.sox + dx) * Z, Y + (s.soy + dy) * Z, s.sh.width * Z, s.sh.height * Z); g.globalAlpha = 1; } g.drawImage(s.img, X + (s.ox + dx) * Z, Y + (s.oy + dy) * Z, s.img.width * Z, s.img.height * Z); };
            put(hullSprite(u, pal), 0, 0, true);
            const ts = turretSprite(u, pal);
            if (ts) {
              const off = turretOffset(u, def.draw === 'jeep' ? -3 : def.draw === 'apc' ? 0 : -1), [lx, ly] = toView(Math.cos(a) * off, Math.sin(a) * off), z = turretZ(def) * VK;
              const bs = barrelSprite(u, pal), front = bs && toView(Math.cos(u.tface), Math.sin(u.tface))[1] > 0;
              if (bs && !front) put(bs, lx, ly - z);
              put(ts, lx, ly - z);
              if (front) put(bs, lx, ly - z);
            }
          });
        });
      });
      setVoxStyle('classic');
      return c.toDataURL('image/png');
    });
    fs.writeFileSync(sheet, Buffer.from(png.split(',')[1], 'base64'));
    console.log('sheet: ' + sheet);
  }

  // 5. A battle with RA2 vehicles: no errors, tanks drawn.
  await p.goto('file://' + root + '/index.html?vox=ra2'); await p.click('#startBtn'); await p.click('#maps [data-map-go]'); await p.waitForTimeout(1500);
  await p.evaluate(() => {
    const me = G.teams[G.me], cy = G.entities.find((e) => e.alive && e.team === G.me), T = ['htank', 'mammoth', 'ttank', 'v2rl', 'harv', 'ltank', 'apc'];
    T.forEach((t, j) => { for (let k = 0; k < 3; k++) { const u = addUnit(t, me, cy.x + 40 + k * 26, cy.y + 50 + j * 22); u.tface = k; u.shotAt = G.t; u.fireT = 0.1; } });
  });
  await p.waitForTimeout(4000);
  const bt = await p.evaluate(() => ({ style: VOX_STYLE, pct: [...spriteCache2.keys()].filter((k) => k[0] === '%').length })).catch((e) => ({ err: String(e) }));
  if (sheet) await p.screenshot({ path: sheet.replace(/\.png$/, '-battle.png') });
  check(!bt.err && bt.style === 'ra2', `battle with ?vox=ra2 ran (${bt.err || bt.pct + ' RA2 pictures'})`);
  check(errs.length === 0, `no page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
  await b.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(fail.length ? `${fail.length} FAILED` : 'all passed');
  process.exit(fail.length ? 1 : 0);
})();
