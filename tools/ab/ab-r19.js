// Round 19 quick human bridge A/B harness (PRIVATE TEST PACKAGE ONLY: never loaded by index.html or the game). The package's
// ab19.html is the single-file build with this script added last. Separate from the Trade Depot timing test: the trade timing
// here is the game's default.
//  ?game=1..4 picks the game: the save (you in the DEFENDING seat, the side behind when the ore ran out) and the income setting.
//  ?order=b swaps which setting comes first in each pair (alternate between sessions or testers).
//  The ore stays gone (no regrowth) and secondary income is x0 (off) or x1 ($600/min), as tools/sim/bridge-hold-r18.js does.
//  A panel on the main menu has one button, Play: the save goes into slot 1 and loads. In the battle a small box records, from
//  the load: defence spending (new defensive structures, rebuilds included), units bought, your successful crossings (units
//  reaching deep into their half; on Copper Bluffs also onto the far bank), theirs into yours, key structures lost on each side.
//  At 10:00 after the load it shows the 10-minute record to screenshot; it keeps counting if you play on.
(() => {
  const GAMES = {
    a: [['bluffs-soviets-rebels-s0-you0.json', 'Copper Bluffs hold (Soviets defending v Rebels, NW bank)'], ['village-allies-soviets-s1-you1.json', 'Crossroads Village control (Soviets defending v Allies)']],
  };
  const q = new URLSearchParams(location.search), game = Math.max(1, Math.min(4, +q.get('game') || 1)), swap = q.get('order') === 'b';
  const pair = game <= 2 ? 0 : 1, first = (game % 2 === 1) !== swap;   // order a: game 1 off, 2 on, 3 on, 4 off (alternating)
  const on = pair === 0 ? !first : first;
  const K = on ? 1 : 0, [file, title] = GAMES.a[pair];
  if (typeof growOre === 'function') { growOre = function () {}; spreadOre = function () {}; }
  if (typeof incPay === 'function') {
    const pay = incPay;
    incPay = function (team, src, amt, at) { if (K > 0) pay(team, src, amt, at); else if (at && at.inc) at.inc.paid = null; };
  }
  const put = (k, v) => new Promise((res) => {
    const r = indexedDB.open('red-horizon', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('save');
    r.onsuccess = () => { const t = r.result.transaction('save', 'readwrite'); t.objectStore('save').put(v, k); t.oncomplete = () => res(true); t.onerror = () => res(false); };
    r.onerror = () => res(false);
  });
  const label = `Game ${game} of 4 · ${title} · income ${on ? 'ON ($600/min)' : 'OFF'}`;
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;background:#111d;color:#eee;font:12px sans-serif;padding:8px;border:1px solid #c84;max-width:440px';
  box.innerHTML = `<b>Round 19 bridge A/B</b><br>${label}<br><button id="abplay" style="margin-top:4px">Play</button> <span id="abmsg"></span>`;
  box.addEventListener('click', async (e) => {
    if (!e.target.closest('#abplay')) return;
    const rec = await (await fetch('ab-saves/' + file)).json();
    rec.meta.at = Date.now(); rec.meta.version = VERSION; rec.meta.slot = '1';
    const ok = (await put('slot1', { meta: rec.meta, state: rec.state, cam: rec.cam, ms: 0 })) && (await put('slot1-meta', rec.meta));
    if (!ok) { box.querySelector('#abmsg').textContent = 'Could not write the save.'; return; }
    document.getElementById('savesBtn').click();
    const t0 = Date.now(); const go = setInterval(() => { const b = document.querySelector('li[data-slot="1"] [data-sv="load"]'); if (b) { clearInterval(go); b.click(); } else if (Date.now() - t0 > 15000) clearInterval(go); }, 200);
  });
  const rec = document.createElement('div');
  rec.style.cssText = 'position:fixed;right:8px;top:48px;z-index:99999;background:#111d;color:#eee;font:11px monospace;padding:6px;border:1px solid #c84;white-space:pre;pointer-events:none;display:none';
  const add = () => { document.body.appendChild(box); document.body.appendChild(rec); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();

  // The record, from the load.
  let W = null;
  const KEY = new Set(['cy', 'factory', 'barracks', 'refinery']);
  function begin() {
    const me = G.me, foe = G.teams.find((t) => t.id !== me).id, st = G.teams.map((t) => ({ x: (t.start.cx + 0.5) * CELL, y: (t.start.cy + 0.5) * CELL }));
    let bmid = null, half = 0;
    if (G.mapId === 'bluffs' && G.bridges && G.bridges.length) { const b = G.bridges[0]; bmid = { x: (b.a.x + b.b.x) / 2 }; half = Math.abs(b.a.x - b.b.x) / 2 + 3 * CELL; }
    W = { t0: G.t, me, foe, st, bmid, half, ids: new Set(G.entities.map((e) => e.id)), seen: new Set(), alive: new Map(), u: new Map(),
      side: [0, 1].map(() => ({ def: 0, units: 0, deep: 0, far: 0, key: [] })), shown10: false };
    for (const e of G.entities) if (e.alive) W.alive.set(e.id, e);
    // units already across at the load are not crossings: only a unit that gets there after the load counts
    for (const e of G.entities) if (e.alive && e.kind === 'unit' && (e.team === 0 || e.team === 1)) {
      const own = bmid ? (st[e.team].x < bmid.x ? -1 : 1) : 0, side = bmid ? (e.x < bmid.x ? -1 : 1) : 0;
      W.u.set(e.id, { deep: proj(e, e.team) > 0.8, far: !!bmid && side !== own && Math.abs(e.x - bmid.x) > half });
    }
  }
  function proj(e, s) { const a = W.st[s], b = W.st[1 - s], dx = b.x - a.x, dy = b.y - a.y; return ((e.x - a.x) * dx + (e.y - a.y) * dy) / (dx * dx + dy * dy); }
  function tick() {
    if (typeof G === 'undefined' || !G || G.over === undefined) return;
    if (!W || W.g !== G) { if (G.t < 1) return; begin(); W.g = G; }
    for (const e of G.entities) {
      if (!e.alive || (e.team !== 0 && e.team !== 1)) continue;
      const S = W.side[e.team];
      if (!W.alive.has(e.id)) W.alive.set(e.id, e);
      if (!W.ids.has(e.id) && !W.seen.has(e.id) && (e.kind === 'unit' || e.buildT >= 1)) {
        W.seen.add(e.id);
        if (e.kind === 'bld') { if (e.def.defense || e.def.antiAir) S.def += e.def.cost || 0; } else if (!e.gen && !e.flight && e.type !== 'harv') S.units += e.def.cost || 0;
      }
      if (e.kind === 'unit' && !isAirborne(e) && e.type !== 'harv' && e.def.cost) {
        const u = W.u.get(e.id) || { deep: false, far: false };
        if (!u.deep && proj(e, e.team) > 0.8) { u.deep = true; S.deep++; }
        if (W.bmid && !u.far) { const own = W.st[e.team].x < W.bmid.x ? -1 : 1, side = e.x < W.bmid.x ? -1 : 1; if (side !== own && Math.abs(e.x - W.bmid.x) > W.half) { u.far = true; S.far++; } }
        W.u.set(e.id, u);
      }
    }
    for (const [id, e] of W.alive) if (!e.alive) { W.alive.delete(id); if (e.kind === 'bld' && KEY.has(e.type) && W.side[e.team]) W.side[e.team].key.push(e.type + '@' + mmss(G.t - W.t0)); }
    const m = W.side[W.me], f = W.side[W.foe], el = G.t - W.t0;
    const lines = `${label}\n${mmss(el)} since the load${el >= 600 ? '  (10-minute record: screenshot it at 10:00)' : ''}\n` +
      `YOU   defence built $${m.def}  units bought $${m.units}\n      deep crossings ${m.deep}${W.bmid ? '  far bank ' + m.far : ''}  key lost: ${m.key.join(', ') || 'none'}\n` +
      `THEM  defence built $${f.def}  units bought $${f.units}\n      deep crossings ${f.deep}${W.bmid ? '  far bank ' + f.far : ''}  key lost: ${f.key.join(', ') || 'none'}\n` +
      `credits now $${Math.round(G.teams[W.me].credits)}`;
    if (el < 600 || !W.shown10) rec.textContent = lines;
    if (el >= 600 && !W.shown10) { W.shown10 = true; rec.style.borderColor = '#9be36b'; W.at10 = lines; }
    if (W.shown10) rec.textContent = 'AT 10:00\n' + W.at10 + '\n\nNOW\n' + lines;
    rec.style.display = '';
  }
  const mmss = (s) => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  setInterval(() => { try { tick(); } catch (_) {} }, 500);
})();
