// The canonical gameplay state (Round 3, section 6): everything in G that the rules read, compared exactly, so that two runs
// which should be the same battle can be shown to be the same battle (cosmetic-isolation.js, command-contract.js,
// saa-timing.js). It walks the WHOLE of G: a key is in the comparison unless it is named below with the reason it is left
// out, so anything added to the game later is compared without this file being touched.
//
// canon() returns { section: hash }: one section for each key of G ("G.ore", "G.teams", ...), and for the entities one
// section per FIELD ("unit.x", "unit.order", "bld.hp", ...: the hash of every entity's id and that field, in id order), so a
// difference names the field it is in. Numbers are compared as they are (no rounding); typed arrays cell by cell; a reference
// to an entity as that entity's id; data.js tables by value. canonText(section) gives the text behind one hash.
//
// Left out, and why:
//   G.effects, G.aftermath, G.marks, G.keepMarks   what is drawn after the fact (the subject of the test)
//   G.ground, G.tctx, G.dctx, G.props, G.birds, G.folk, G.hens, G.weather, G.clearSky, G.stormT   the picture of the ground
//       and its wildlife (canvases and lists the drawing owns). The trees' own gameplay state (alight, burnt) is compared: G.treeFire, G.treeHot, G.block, G.terr
//       and the section "trees" (each tree's place and state)
//   G.selection, G.place, G.me, G.seen, G.shroudDirty, G.paused, G.groups   this device's view and its control groups
//       (G.seen is G.fog[G.me]; every side's G.fog is compared)
//   G.byId            an index of G.entities (a Map)
//   G.tests, G.inFx   test switches and a flag that is only set inside one call
//   per entity: only `def` (the entity's data.js table; its `type` names it and is compared). Every other field of every unit
//       and structure is compared, animation clocks included.
// Functions, canvases, Maps and Sets inside anything are skipped (not data).
//
// (Engine 0H) The AUTHORITATIVE simulation hash, canonAuth() / canonAuthHash(): the same sections without the two fields the
// drawing keeps on an entity, PRESENTATION_FIELDS: unit.idleFrom (art.js, when a soldier's idle pose began) and unit._key /
// bld._key (ui.js, the draw-order key). Measured in 0G (equiv runs, per-checkpoint section diff): a battle drawn and the same
// battle not drawn differ in these two fields only; no simulation, AI, net or save rule reads them (grep: they are written
// and read in art.js and ui.js alone). canon() stays the FULL state, every field: keep reporting both, so a difference in a
// presentation field is still seen, and named, rather than hidden.
const CANON_SRC = `
var CANON_SKIP = new Set(['effects', 'aftermath', 'marks', 'keepMarks', 'ground', 'tctx', 'dctx', 'props', 'birds', 'folk', 'hens', 'weather', 'clearSky', 'stormT',
  'selection', 'place', 'me', 'seen', 'shroudDirty', 'paused', 'groups', 'byId', 'tests', 'inFx', 'entities']);
var COSMETIC_FIELDS = new Set(['def']);
var canonHash = (s) => { let h = 2166136261 | 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
var canonVal = (v, depth, seen) => {
  if (v === null || v === undefined) return 'n';
  const t = typeof v;
  if (t === 'number') return Object.is(v, -0) ? '0' : String(v);
  if (t === 'string') return JSON.stringify(v);
  if (t === 'boolean') return v ? 'T' : 'F';
  if (t === 'function') return '';
  if (ArrayBuffer.isView(v)) { let h = 2166136261 | 0; for (let i = 0; i < v.length; i++) { h ^= (v[i] * 4096) | 0; h = Math.imul(h, 16777619); } return 'A' + v.length + ':' + (h >>> 0).toString(36); }
  if (v instanceof Map || v instanceof Set || (typeof HTMLElement !== 'undefined' && v instanceof HTMLElement) || (v.constructor && /Canvas|Context|Image/.test(v.constructor.name || ''))) return '';
  if (depth > 0 && v.id !== undefined && v.kind !== undefined && (v.def !== undefined || v.kind === 'spot')) return v.kind === 'spot' ? 'spot(' + v.x + ',' + v.y + ')' : '#' + v.id;
  if (seen.has(v)) return '~';
  if (depth > 12) return '^';
  seen.add(v);
  let out;
  if (Array.isArray(v)) out = '[' + v.map((x) => canonVal(x, depth + 1, seen)).join(',') + ']';
  else { const ks = Object.keys(v).sort(); out = '{' + ks.filter((k) => typeof v[k] !== 'function' && v[k] !== undefined).map((k) => k + ':' + canonVal(v[k], depth + 1, seen)).join(',') + '}'; }
  seen.delete(v);
  return out;
};
var canonSections = () => {
  const S = {};
  for (const k of Object.keys(G).sort()) if (!CANON_SKIP.has(k)) S['G.' + k] = canonVal(G[k], 0, new Set());
  const ents = G.entities.slice().sort((a, b) => a.id - b.id), F = {};
  for (const e of ents) for (const k of Object.keys(e)) { if (COSMETIC_FIELDS.has(k) || typeof e[k] === 'function' || e[k] === undefined) continue; (F[e.kind + '.' + k] || (F[e.kind + '.' + k] = [])).push(e.id + '=' + canonVal(e[k], 1, new Set())); }
  for (const k of Object.keys(F).sort()) S[k] = F[k].join(';');
  S['entities'] = ents.map((e) => e.id + e.kind + e.type).join(',');
  const T = G.ground && G.ground.trees;
  if (T) S['trees'] = T.map((t) => [t.x, t.y, t.dead ? 1 : 0, t.burnt ? 1 : 0, t.gone ? 1 : 0, t.hp === undefined ? '' : t.hp].join(',')).join(';');
  return S;
};
var canon = () => { const S = canonSections(), H = {}; for (const k in S) H[k] = canonHash(S[k]); return H; };
var canonText = (k) => canonSections()[k];
var PRESENTATION_FIELDS = new Set(['idleFrom', '_key']);
var canonAuth = () => { const H = canon(); for (const k of Object.keys(H)) { const f = k.slice(k.indexOf('.') + 1); if ((k.startsWith('unit.') || k.startsWith('bld.')) && PRESENTATION_FIELDS.has(f)) delete H[k]; } return H; };
var canonAuthHash = (H) => { H = H || canonAuth(); return canonHash(Object.keys(H).sort().map((k) => k + '=' + H[k]).join('|')); };
var canonPresentationDiff = (a, b) => canonDiff(a, b).filter((k) => PRESENTATION_FIELDS.has(k.slice(k.indexOf('.') + 1)));
var canonDiff = (a, b) => Object.keys(Object.assign({}, a, b)).filter((k) => a[k] !== b[k]).sort();
0`;
module.exports = { CANON_SRC };
