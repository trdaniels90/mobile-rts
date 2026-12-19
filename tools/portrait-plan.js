#!/usr/bin/env node
// The HUD portrait production plan (Phase 2.2, updated Phases 2.3 to 2.7): every entry of the roster (src/data.js, as tools/portrait-status.js) with
// its source class, its priority and its state, and the completion counts. Writes portraits/PLAN.md.
//   node tools/portrait-plan.js <repo>
// Source classes (the owner's, Phase 2.2):
//   HD        approved HD source available (the RA2 branch's locked vehicles: portraits/MODELS.md)
//   DETAIL    existing model requires detailing (the normal game's Blender model, below the HD standard as it is)
//   NEW       new portrait model required (only the voxel model in src/models.js exists)
//   APPROVAL  awaiting owner design approval
//   INFANTRY  illustrated infantry (owner-approved, imported Phase 2.4; portraits/INFANTRY.md)
// Priority: 1 the standard production menus from the start (no tech building needed), 2 after a mid-tier building (radar,
// depot, operations compound, helipad, airfield), 3 tech-tier, and naval (water maps only).
const fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || '.');
const src = fs.readFileSync(path.join(root, 'src/data.js'), 'utf8');
const { UNIT_DEFS, BUILD_DEFS } = new Function('location', src + ';return { UNIT_DEFS, BUILD_DEFS };')({ search: '' });
const MAN = JSON.parse(fs.readFileSync(path.join(root, 'portraits/manifest.json'), 'utf8')), man = MAN.items, REMOVED = MAN.removed || {};

const HD = { 'allies/mtank': 'mtank.py (Revision 7)', 'allies/ltank': 'ltank_hd.py (Revision 2)', 'allies/ranger': 'ranger_hd.py (Revision 2, armour B)',
  'allies/apc': 'apc_hd.py (Gate 2 Revision 2)', 'allies/harv': 'harv_hd.py', 'soviets/htank': 'htank_hd.py (Revision 2)',
  'soviets/mammoth': 'mammoth_hd.py (Revision 2 geometry)', 'soviets/btr': 'btr_hd.py', 'soviets/harv': 'harv_sov_hd.py (tracked)',
  'soviets/ccar': 'Revision 2 (btr_hd.py chassis, unarmed command superstructure: models/ccar.py; approved Phase 2.3)' };
const APPROVAL = { 'allies/mcv': 'mcv_hd.py: Gate 2 approved, Gate 3 approved (Phase 2.8)', 'soviets/mcv': 'mcv_sov_hd.py: Gate 2 approved, Gate 3 approved (Phase 2.8)' };
const DETAIL = { 'soviets/power': 'power_soviet.py (saved/refinery/power_soviets.blend)', 'soviets/apower': 'apower_soviet.py (saved/refinery/apower_soviets.blend)',
  'allies/refinery': 'refinery.py (saved/refinery/refinery_allies.blend)', 'soviets/refinery': 'refinery.py (saved/refinery/refinery_soviets.blend)',
  'soviets/tesla': 'tesla.py', 'soviets/ftur': 'ftur.py', 'allies/aagun': 'aagun.py', 'rebels/factory': 'rebels/vehicleworks.blend (vehicleworks.py)',
  'rebels/skirm': 'rebels/skirmisher_*.blend (skirmisher.py)', 'rebels/rtruck': 'rebels/radartruck_*.blend (radartruck.py)',
  'rebels/route': 'rebels/routepost_*.blend (routepost.py)', 'rebels/remp': 'rebels/rocketemp_*.blend (rocketemp.py)' };
// Studio work so far: 'imported' (approved and in the HUD), 'proof' (a render for the owner's review), with the phase
const STUDIO = { 'soviets/htank': 'imported (Phase 2.3)', 'soviets/mammoth': 'imported (Phase 2.3)', 'allies/mtank': 'imported (Phase 2.3)',
  'allies/apc': 'imported (Phase 2.3)', 'soviets/harv': 'imported (Phase 2.3)', 'allies/ranger': 'imported (Phase 2.3)', 'allies/ltank': 'imported (Phase 2.3)',
  'allies/harv': 'imported (Phase 2.3)', 'soviets/btr': 'imported (Phase 2.3)', 'soviets/ccar': 'imported (Phase 2.3)',
  'rebels/skirm': 'imported (Phase 2.5)', 'soviets/power': 'imported (Phase 2.5, battlefield orientation)', 'rebels/factory': 'imported (Phase 2.5, battlefield orientation)',
  'soviets/msam': 'imported (Phase 2.5)', 'soviets/v2rl': 'imported (Phase 2.5)', 'soviets/fob': 'imported (Phase 2.5)', 'soviets/hind': 'imported (Phase 2.6)',
  'allies/tdest': 'imported (Phase 2.5)', 'allies/arty': 'imported (Phase 2.5)', 'allies/fob': 'imported (Phase 2.5)', 'allies/heli': 'imported (Phase 2.6)',
  'rebels/scrapjaw': 'imported (Phase 2.5)', 'rebels/mortar': 'imported (Phase 2.5)', 'rebels/rtruck': 'imported (Phase 2.5)',
  'rebels/sentinel': 'imported (Phase 2.5, gun truck; tracked design archived)', 'rebels/harv': 'imported (Phase 2.5)', 'rebels/fob': 'imported (Phase 2.5)',
  'allies/refinery': 'imported (Phase 2.5)', 'soviets/refinery': 'imported (Phase 2.5)', 'soviets/tesla': 'imported (Phase 2.5)',
  'soviets/ftur': 'imported (Phase 2.6)', 'allies/aagun': 'imported (Phase 2.5)', 'rebels/remp': 'imported (Phase 2.5)',
  'allies/power': 'imported (Phase 2.6)', 'allies/barracks': 'imported (Phase 2.6)', 'allies/factory': 'imported (Phase 2.6)', 'allies/turret': 'imported (Phase 2.6)',
  'allies/pillbox': 'imported (Phase 2.6, roof pass)', 'soviets/barracks': 'imported (Phase 2.6)', 'soviets/factory': 'imported (Phase 2.6)', 'soviets/sam': 'imported (Phase 2.6)',
  'soviets/ttank': 'imported (Phase 2.6)', 'rebels/barracks': 'imported (Phase 2.6)', 'rebels/refinery': 'imported (Phase 2.6)',
  'allies/dome': 'imported (Phase 2.7)', 'allies/depot': 'imported (Phase 2.7)', 'allies/helipad': 'imported (Phase 2.7)', 'allies/airfield': 'imported (Phase 2.7)', 'allies/apower': 'imported (Phase 2.7)', 'allies/comanche': 'imported (Phase 2.7)', 'allies/jet': 'imported (Phase 2.7)', 'soviets/dome': 'imported (Phase 2.7)', 'soviets/depot': 'imported (Phase 2.7)', 'soviets/helipad': 'imported (Phase 2.7)', 'soviets/airfield': 'imported (Phase 2.7)', 'soviets/apower': 'imported (Phase 2.7)', 'soviets/mig': 'imported (Phase 2.8, Revision 2)', 'rebels/ops': 'imported (Phase 2.8, Revision 2)', 'rebels/depot': 'imported (Phase 2.7)', 'rebels/tradedepot': 'imported (Phase 2.7)', 'rebels/route': 'imported (Phase 2.7)', 'rebels/sandstorm': 'imported (Phase 2.7)' };
// Phase 2.7 proofs, approved and imported in Phase 2.8 (the Operations Compound, Signals Bureau and Submarine after refinements)
for (const k of ['allies/tech', 'allies/supplypad', 'allies/navyard', 'soviets/tech', 'soviets/sigbureau', 'soviets/subpen', 'soviets/rbat', 'allies/destroyer', 'allies/gunboat', 'allies/lst', 'soviets/sub', 'soviets/lcu', 'allies/mcv', 'soviets/mcv', 'rebels/mcv']) if (!STUDIO[k]) STUDIO[k] = ['rebels/ops', 'soviets/sigbureau', 'soviets/sub'].includes(k) ? 'imported (Phase 2.8, refined)' : 'imported (Phase 2.8)';
for (const t of ['rifle', 'rocket', 'engineer', 'hmg', 'sniper', 'spec']) STUDIO['allies/' + t] = 'imported (Phase 2.4, illustrated)';
for (const t of ['rifle', 'rocket', 'engineer', 'hmg', 'flamer', 'grenadier', 'sigop', 'spec']) STUDIO['soviets/' + t] = 'imported (Phase 2.4, illustrated)';
for (const t of ['militia', 'rcrew', 'engineer', 'salvager', 'mob']) STUDIO['rebels/' + t] = 'imported (Phase 2.4, illustrated)';
const NOTE = { 'soviets/v2rl': 'one large rocket (the game model; the old crop was wrong)', 'rebels/scrapjaw': 'a tracked light tank (the game model)',
  'rebels/skirm': 'an armed pickup', 'soviets/htank': 'twin cannons', 'soviets/mammoth': 'twin cannons and missile pods',
  'allies/harv': 'the HD truck (owner, Phase 2.8); the battlefield truck differs (future graphics pass); battlefield-design version archived', 'soviets/harv': 'tracked (owner)',
  'allies/aagun': 'the HUD fallback now shows the gun head', 'allies/turret': 'the HUD fallback now shows the gun head' };

const KIND = (d, k) => (k === 'bld' ? (d.defense || /turret|tesla|pillbox|ftur|sam|aagun|remp/.test(d.id || '') ? 'Defence' : 'Structure') : d.naval ? 'Naval' : d.cls === 'inf' ? 'Infantry' : d.cls === 'air' ? 'Aircraft' : 'Vehicle');
const MID = new Set(['dome', 'depot', 'ops', 'helipad', 'airfield']), LATE = new Set(['tech', 'sigbureau', 'supplypad']);
function prio(k, d, kind) {
  if (kind === 'Naval' || ['navyard', 'subpen'].includes(k)) return 3;
  const req = [].concat(d.req || []);
  if (LATE.has(k) || req.some((r) => LATE.has(r))) return 3;
  if (MID.has(k) || req.some((r) => MID.has(r)) || ['helipad', 'airfield'].includes(d.producer) || ['apower', 'tradedepot', 'route', 'mcv'].includes(k)) return 2;
  return 1;
}
const rows = [];
const nameOf = (d, fac) => (d.names && d.names[fac]) || d.name;
for (const [kk, defs] of [['unit', UNIT_DEFS], ['bld', BUILD_DEFS]])
  for (const [k, d] of Object.entries(defs)) for (const fac of d.factions || []) {
    if (!['allies', 'soviets', 'rebels'].includes(fac) || REMOVED[`${fac}/${k}`]) continue;
    const kind = KIND(Object.assign({ id: k }, d), kk), id = `${fac}/${k}`;
    const cls = kind === 'Infantry' ? 'INFANTRY' : HD[id] ? 'HD' : APPROVAL[id] ? 'APPROVAL' : DETAIL[id] ? 'DETAIL' : 'NEW';
    const e = man[id] || man[`any/${k}`];
    const hud = !e ? 'game picture' : e.src === 'final' ? 'final' : 'temporary crop';
    rows.push({ fac, k, id, name: nameOf(d, fac), kind, cls, prio: prio(k, d, kind), hud, src: HD[id] || APPROVAL[id] || DETAIL[id] || (cls === 'INFANTRY' ? 'portraits/INFANTRY.md' : 'voxel model only (src/models.js)'), studio: STUDIO[id] || '' });
  }
const CLS = { HD: 'Approved HD source available', DETAIL: 'Existing model requires detailing', NEW: 'New portrait model required', APPROVAL: 'Awaiting owner design approval', INFANTRY: 'Illustrated infantry (owner-approved)' };
const ORDER = ['HD', 'APPROVAL', 'DETAIL', 'NEW', 'INFANTRY'];
const count = (f) => rows.filter(f).length;
let md = `# HUD portrait production plan (Phase 2.6)\n\nGenerated by \`node tools/portrait-plan.js <repo>\` from \`src/data.js\`, \`portraits/manifest.json\` and the tables in the script.
Private work: nothing here is published or in a build. "Final" counts only portraits the owner has approved into \`portraits/\`.\n\n`;
const fin = count((r) => r.hud === 'final'), tmp = count((r) => r.hud === 'temporary crop'), pic = count((r) => r.hud === 'game picture');
const imp = count((r) => /^imported/.test(r.studio)), proof = count((r) => /^proof/.test(r.studio));
md += `## Completion\n\n| | Count |\n|---|---|\n| Roster entries (3 factions) | ${rows.length} |\n| Final (approved, in the HUD) | ${fin} |\n`
  + `| of which imported (studio Phases 2.3 and 2.5 to 2.8; illustrated infantry Phase 2.4, Contrast B Phase 2.6) | ${imp} |\n| Studio proofs for review | ${proof} |\n`
  + `| Temporary concept crops still in the HUD (to be replaced) | ${tmp} |\n| Showing the game picture (no portrait yet) | ${pic} |\n`
  + `| Wrong concept crops removed (Phase 2.1; they stay removed) | 13 (14 files: the Heavy Tank had two) |\n\n`;
md += `| Source class | All | Priority 1 | Priority 2 | Priority 3 | Studio work done |\n|---|---|---|---|---|---|\n`;
for (const c of ORDER) md += `| ${CLS[c]} | ${count((r) => r.cls === c)} | ${count((r) => r.cls === c && r.prio === 1)} | ${count((r) => r.cls === c && r.prio === 2)} | ${count((r) => r.cls === c && r.prio === 3)} | ${count((r) => r.cls === c && r.studio)} |\n`;
md += `\nPriority 1: in the standard production menus from the start; 2: after a mid-tier building (radar, depot, operations compound,
helipad, airfield); 3: tech tier, and naval (water maps only). Work order: priority 1 first in every class.\n`;
md += `\n**Completion: ${Math.round(100 * fin / rows.length)}% of the roster has its final portrait; ${Math.round(100 * (fin + proof) / rows.length)}% with the proofs awaiting review.**\n`;
md += `\n## Production order\n\n1. Done: all 96. Phase 2.3's ten, the 19 illustrated infantry (Phase 2.4; Contrast B in Phase 2.6), 20 in Phase 2.5, 14 in Phase 2.6,
   16 in Phase 2.7 and 17 in Phase 2.8 imported.
2. The Allied Ore Truck: the HD truck (harv_hd) is final (owner, Phase 2.8); the battlefield-design truck is archived
   (art/portraits/archive/allies-harv-battlefield-design.png, models/harvbf_hd.py). The battlefield's own Ore Truck model still
   differs from the portrait: for a future battlefield graphics pass, not changed here.
3. Next: only revisions the owner asks for.\n`;
for (const c of ORDER) {
  const rs = rows.filter((r) => r.cls === c).sort((a, b) => a.prio - b.prio || a.fac.localeCompare(b.fac) || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  md += `\n## ${CLS[c]} (${rs.length})\n\n| P | Faction | Entry | Kind | Source | Studio | HUD now | Note |\n|---|---|---|---|---|---|---|---|\n`;
  for (const r of rs) md += `| ${r.prio} | ${r.fac} | ${r.name} (\`${r.k}\`) | ${r.kind} | ${r.src} | ${r.studio || '-'} | ${r.hud} | ${NOTE[r.id] || ''} |\n`;
}
md += `\n## Missing model sources\n\nEntries with no model beyond the game's voxel model (a new portrait model is needed before a studio portrait):\n\n`;
for (const fac of ['allies', 'soviets', 'rebels']) md += `- **${fac[0].toUpperCase() + fac.slice(1)}** (${count((r) => r.fac === fac && r.cls === 'NEW')}): ${rows.filter((r) => r.fac === fac && r.cls === 'NEW').map((r) => r.name).join(', ')}\n`;
md += `\nAwaiting a decision: ${Object.keys(APPROVAL).map((id) => rows.find((r) => r.id === id).name + ' (' + id.split('/')[0] + ')').join(', ')}.\n`;
fs.writeFileSync(path.join(root, 'portraits/PLAN.md'), md);
console.log(ORDER.map((c) => `${c} ${count((r) => r.cls === c)}`).join(', '), '| total', rows.length);
