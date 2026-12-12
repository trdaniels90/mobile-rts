// Round 19-20 quick human bridge A/B harness (PRIVATE TEST PACKAGE ONLY: never loaded by index.html or the game). The package's
// ab20.html is the single-file build with this script added last. Separate from the Trade Depot timing test: the trade timing
// here is the game's default.
//  ?game=1..4 picks the game: the save (you in the DEFENDING seat, the side behind when the ore ran out) and the income setting.
//  ?order=b swaps which setting comes first in each pair (alternate between sessions or testers).
//  The ore stays gone (no regrowth) and secondary income is x0 (off) or x1 ($600/min), as tools/sim/bridge-hold-r18.js does.
//  A panel on the main menu has one button, Play: the save goes into slot 1 and loads. In the battle a small box records, from
//  the load: defence spending (new defensive structures, rebuilds included), units bought, your successful crossings (units
//  reaching deep into their half; on Copper Bluffs also onto the far bank), theirs into yours, key structures lost on each side.
//  At 10:00 after the load, or when the battle ends first, it freezes the record with the outcome: HELD 10 MINUTES (your
//  Construction Yard or War Factory still standing and no enemy key structure destroyed), BROKE OUT (you destroyed an enemy
//  key structure or won) or OVERRUN (you lost, or both your Construction Yard and War Factory are gone). Round 20: it also
//  shows the load check (map, seat, $ each side, ore left, income, Trade Depot timing) and window.AB20 exposes the record for
//  the package's load test.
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
  box.innerHTML = `<b>Round 20 bridge A/B</b><br>${label}<br><button id="abplay" style="margin-top:4px">Play</button> <span id="abmsg"></span>`;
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
  rec.style.cssText = 'position:fixed;left:8px;top:48px;z-index:99999;background:#111d;color:#eee;font:11px monospace;padding:6px;border:1px solid #c84;white-space:pre;pointer-events:none;display:none';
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
      side: [0, 1].map(() => ({ def: 0, units: 0, deep: 0, far: 0, key: [] })), shown10: false, frozen: null };
    let ore = 0; if (G.ore) for (let i = 0; i < G.ore.length; i++) ore += G.ore[i];
    W.check = { map: G.mapId, me, faction: G.teams[me].faction, foe: G.teams[foe].faction, credits: G.teams.map((t) => Math.round(t.credits)),
      ore, income: K ? '$600/min' : 'off', tradeTiming: G.tradeUp ? 'CANDIDATE 175 s (wrong for this test)' : 'default 25 s', game, order: swap ? 'b' : 'a' };
    for (const e of G.entities) if (e.alive) W.alive.set(e.id, e);
    box.style.display = 'none';   // (the menu panel is done once the battle is on; the record box takes over)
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
    for (const [id, e] of W.alive) if (!e.alive) {
      W.alive.delete(id);
      if (e.kind !== 'bld' || !KEY.has(e.type) || !W.side[e.team]) continue;
      // a loss first seen in the tick that passes 10:00 happened after it (the record is read every 0.5 s): it stands at 10:00
      if (!W.frozen && !G.over && G.t - W.t0 > 600) { (W.late = W.late || []).push(e.team + ':' + e.type); continue; }
      W.side[e.team].key.push(e.type + '@' + mmss(G.t - W.t0));
    }
    const m = W.side[W.me], f = W.side[W.foe], el = G.t - W.t0, c = W.check;
    const standing = (side, type) => (W.late || []).includes(side + ':' + type) || G.entities.some((e) => e.alive && e.kind === 'bld' && e.team === side && e.type === type);
    const outcome = () => {
      if (G.over) return G.over.won ? 'BROKE OUT (battle won at ' + mmss(G.over.t - W.t0) + ')' : 'OVERRUN (battle lost at ' + mmss(G.over.t - W.t0) + ')';
      if (!standing(W.me, 'cy') && !standing(W.me, 'factory')) return 'OVERRUN (Construction Yard and War Factory gone)';
      if (f.key.length) return 'BROKE OUT (enemy ' + f.key[0] + ')';
      return 'HELD 10 MINUTES';
    };
    const lines = `${label}\n` +
      `check: ${c.map} · you ${c.faction} (seat ${c.me}) v ${c.foe} · start $${c.credits.join(' / $')}\n       ore ${c.ore} · income ${c.income} · trade ${c.tradeTiming}\n` +
      `${mmss(Math.min(el, 600))} since the load\n` +
      `YOU   defence built $${m.def}  units bought $${m.units}\n      deep crossings ${m.deep}${W.bmid ? '  far bank ' + m.far : ''}  key lost: ${m.key.join(', ') || 'none'}\n` +
      `THEM  defence built $${f.def}  units bought $${f.units}\n      deep crossings ${f.deep}${W.bmid ? '  far bank ' + f.far : ''}  key lost: ${f.key.join(', ') || 'none'}\n` +
      `credits now $${Math.round(G.teams[W.me].credits)}`;
    if (!W.frozen && (el >= 600 || G.over)) {
      const o = outcome();
      W.frozen = { el: Math.min(el, 600), outcome: o, me: { ...m, key: m.key.slice() }, them: { ...f, key: f.key.slice() }, credits: Math.round(G.teams[W.me].credits), early: !!G.over && el < 600 };
      W.shown10 = true; rec.style.borderColor = '#9be36b';
      W.at10 = (W.frozen.early ? 'BATTLE ENDED AT ' + mmss(el) + ' (record frozen)\n' : 'AT 10:00 (record frozen: screenshot it)\n') + lines + '\nOUTCOME: ' + o +
        (o.startsWith('HELD') ? '\nHeld: did the money mostly REPLACE DEFENCES, or give you enough to COUNTERATTACK? (write it down)' : '');
    }
    rec.textContent = W.frozen ? W.at10 : lines;
    rec.style.display = '';
  }
  const mmss = (s) => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  window.AB20 = { record: () => W && { check: W.check, frozen: W.frozen, t0: W.t0, me: W.side[W.me], them: W.side[W.foe] }, shift: (s) => { if (W) W.t0 -= s; }, text: () => rec.textContent };
  setInterval(() => { try { tick(); } catch (_) {} }, 500);
})();
