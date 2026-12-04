// node r3d/test-vox.js: triangle counts of the game's models as 3D meshes (r3d/vox.js), at the step and quantisation used.
const g = require('../server/headless.js').load(); const vm = require('vm'); const r = (s) => vm.runInContext(s, g);
const VOX3 = require('./vox.js');
r("newWorld('allies','normal',5,0,false,'copper')");
const P = (f) => r(`palFor('${f}')`);
const rows = [];
const T = (name, m, o) => { const t0 = Date.now(); const x = VOX3.mesh(m, o); rows.push(`${name.padEnd(22)} ${String(x.tris).padStart(6)} tris ${String(Date.now() - t0).padStart(4)} ms ${JSON.stringify(o)}`); };
for (const t of ['ltank', 'mtank', 'htank']) {
  const d = r(`UNIT_DEFS.${t}`), f = d.factions[0];
  T(t + ' hull', r(`model('T${t}'+palFor('${f}').key,()=>tankHull(palFor('${f}'),UNIT_DEFS.${t}.size))`), { quant: 6 });
  T(t + ' turret', r(`model('t${t}'+palFor('${f}').key,()=>tankTurret(palFor('${f}'),UNIT_DEFS.${t}.size))`), { quant: 6 });
}
T('rifle', r(`infModel(palFor('allies'),'allies','rifle',0)`), { quant: 6 });
T('harv', r(`harvModel(palFor('allies'),false)`), { quant: 6 });
for (const s of ['cy', 'power', 'refinery', 'factory', 'barracks', 'dome']) for (const o of [{ quant: 6 }, { step: 2, quant: 8 }])
  T(s, r(`model('S${s}'+palFor('allies').key,()=>STRUCTURES.${s}(palFor('allies'),'allies'))`), o);
console.log(rows.join('\n'));
