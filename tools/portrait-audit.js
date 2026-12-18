#!/usr/bin/env node
// HUD portrait audit (round 4, Phase 2): a contact sheet per faction of every unit and structure it can build, each row
// the current HUD portrait (portraits/ or, when there is none, the production picture the HUD falls back to) beside the
// game's own model of it, drawn large from the same voxel model the battlefield uses (art.js tabCameoURL at 6x), and,
// where a studio render of an approved HD model exists in <studio dir>/<faction>-<type>.png, that render too.
//   node tools/portrait-audit.js <repo> <out dir> [studio dir]
// Writes <out>/audit-<faction>.png and <out>/audit.json (the roster with each row's facts).
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), http = require('http');
const root = path.resolve(process.argv[2] || '.'), out = path.resolve(process.argv[3] || '.'), studio = process.argv[4] && path.resolve(process.argv[4]);
fs.mkdirSync(out, { recursive: true });
const src = fs.readFileSync(path.join(root, 'src/data.js'), 'utf8');
const { UNIT_DEFS, BUILD_DEFS } = new Function('location', src + ';return { UNIT_DEFS, BUILD_DEFS };')({ search: '' });
const man = JSON.parse(fs.readFileSync(path.join(root, 'portraits/manifest.json'), 'utf8')).items;
const KIND = (d, k) => (k === 'bld' ? (d.defense || /turret|tesla|pillbox|ftur|sam|aagun|remp/.test(d.id || '') ? 'Defence' : 'Structure') : d.naval ? 'Naval' : d.cls === 'inf' ? 'Infantry' : d.cls === 'air' ? 'Aircraft' : 'Vehicle');
const ORDER = ['Infantry', 'Vehicle', 'Aircraft', 'Naval', 'Structure', 'Defence'];
const rows = { allies: [], soviets: [], rebels: [] };
const nameOf = (d, fac) => (d.names && d.names[fac]) || d.name;
for (const [k, d] of Object.entries(UNIT_DEFS)) for (const fac of d.factions || []) if (rows[fac]) rows[fac].push({ k, name: nameOf(d, fac), kind: KIND(d, 'unit'), draw: d.draw || '' });
for (const [k, d] of Object.entries(BUILD_DEFS)) for (const fac of d.factions || []) if (rows[fac]) rows[fac].push({ k, name: nameOf(d, fac), kind: KIND(Object.assign({ id: k }, d), 'bld'), draw: '' });
for (const list of Object.values(rows)) list.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.name.localeCompare(b.name));

(async () => {
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.css': 'text/css' };
  const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root)) { r.writeHead(403); r.end(); return; }
    fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); srv.unref();
  const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  await p.goto(base + '/index.html?hud=r4&gl=off');
  await p.waitForFunction(() => typeof tabCameoURL === 'function' && typeof UNIT_DEFS === 'object', null, { timeout: 60000 });
  await p.evaluate(() => { window.__big = (0, eval)('(' + tabCameoURL.toString().replace('X = 2', 'X = 6').replace("'tab:'", "'big:'") + ')'); });
  const all = [];
  for (const [fac, list] of Object.entries(rows)) {
    const items = [];
    for (const r of list) {
      const e = man[`${fac}/${r.k}`] || man[`any/${r.k}`];
      const cur = e ? base + '/portraits/' + e.file : await p.evaluate(([t, f]) => tabCameoURL(t, f, 0, true), [r.k, fac]);
      const ref = await p.evaluate(([t, f]) => __big(t, f, 0, true), [r.k, fac]);
      const sf = studio && path.join(studio, `${fac}-${r.k}.png`);
      const st = sf && fs.existsSync(sf) ? 'data:image/png;base64,' + fs.readFileSync(sf).toString('base64') : null;
      items.push({ ...r, cur, ref, st, status: !e ? 'missing' : e.src === 'final' ? 'final' : 'temporary' });
      all.push({ faction: fac, type: r.k, name: r.name, kind: r.kind, status: !e ? 'missing' : e.src === 'final' ? 'final' : 'temporary', studio: !!st });
    }
    const col = { allies: '#5aa0ff', soviets: '#ff6650', rebels: '#3cc8b4' }[fac];
    const html = `<html><body style="margin:0;background:#101214;color:#ddd;font:13px system-ui;width:1400px">
      <h2 style="margin:12px 16px;color:${col}">${fac[0].toUpperCase() + fac.slice(1)}: HUD portrait audit (${list.length})</h2>
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;padding:0 12px 12px">${items.map((r) => `
      <div style="display:grid;grid-template-columns:150px 200px 200px 1fr;gap:8px;align-items:center;background:#1a1d21;padding:6px;border-left:4px solid ${r.status === 'final' ? '#5c5' : r.status === 'temporary' ? '#d9a33a' : '#666'}">
        <div><b>${r.name}</b><br><code style="color:#999">${r.k}</code><br><span style="color:#999">${r.kind}</span><br><span style="color:${r.status === 'temporary' ? '#d9a33a' : '#888'}">${r.status === 'missing' ? 'no portrait (fallback)' : r.status === 'temporary' ? 'concept crop' : 'final'}</span></div>
        <div><img src="${r.cur}" style="width:200px;height:100px;object-fit:cover;background:#000"><div style="color:#888;font-size:11px">current HUD</div></div>
        <div><img src="${r.ref}" style="width:200px;height:100px;object-fit:contain;background:#000"><div style="color:#888;font-size:11px">game model (battlefield)</div></div>
        <div>${r.st ? `<img src="${r.st}" style="width:160px;height:100px;object-fit:cover"><div style="color:#888;font-size:11px">approved HD model, studio</div>` : ''}</div>
      </div>`).join('')}</div></body></html>`;
    const q = await b.newPage({ viewport: { width: 1400, height: 900 } });
    await q.setContent(html); await q.waitForTimeout(500);
    await q.screenshot({ path: path.join(out, `audit-${fac}.png`), fullPage: true }); await q.close();
    console.log(fac, list.length);
  }
  fs.writeFileSync(path.join(out, 'audit.json'), JSON.stringify(all, null, 1));
  await b.close();
})();
