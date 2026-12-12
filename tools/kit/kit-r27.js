// Round 27 physical iPhone kit (PRIVATE TEST PACKAGE ONLY: never loaded by index.html or the game). The package's kit27.html is
// the single-file build with this script added last (tools/kit/pack-r27.py). Nothing in it changes the game's rules or looks:
// it stages a test, reads the game's own state and shows it in a box for a screenshot.
//  kit27.html?case=hold    Operator sidebar. A skirmish as the Soviets on the default map, the computer opponent switched off,
//                          $50,000; placed for you (finished): 4 Power Plants, Barracks, Refinery, Radar, Tech Center, two Signals
//                          Bureaus, and four Operators standing (set up). You train an Operator from the sidebar; "Lose a Bureau"
//                          destroys one Bureau (cap 8 -> 4: your Operator goes on hold); "Rebuild Bureau" places a finished one.
//                          The box follows the first Operator you queued (the same queue item): its progress, what was paid,
//                          held or training, and, once it trains again, where it resumed from. A cancel (press and hold the
//                          cameo) is recorded at the moment it happens: what that Operator had paid and what came back.
//  kit27.html?case=late    Late-army performance. The Round 25 save (Copper Bluffs, Hard v Hard, 100-unit cap, 24:00, 180 units,
//                          both sides computer-played) loads through Continue; the camera goes to the busiest fight. After 5 s
//                          to settle it measures 30 s: frames the game actually drew (WebGL, GLR.frames), their gaps, stutters
//                          (a gap over 50 ms; at the 30 fps phone target a frame is 33 ms) and long hitches (over 100 ms),
//                          then freezes the result for a screenshot. "Measure again" and "Go to the fight" buttons.
// window.KIT27 exposes the record for the package's own check (tools/kit/check-r27.js).
(() => {
  const q = new URLSearchParams(location.search), CASE = q.get('case');
  const SAVE = 'r27-saves/late-bluffs-1-soviets-rebels-100.json';
  const K = (window.KIT27 = { case: CASE, log: [] });
  const css = 'position:fixed;z-index:99999;background:#111e;color:#eee;font:11px/1.35 -apple-system,sans-serif;padding:6px 8px;border:1px solid #c84;border-radius:4px;';
  const box = document.createElement('div');
  box.id = 'kit27';
  box.style.cssText = css + 'left:6px;top:calc(env(safe-area-inset-top) + 40px);max-width:min(330px,46vw);white-space:pre-wrap;';
  // (the buttons are made once and never redrawn: a box redrawn 4 times a second could swallow a tap)
  const setBox = (text, buttons) => {
    if (!box.querySelector('.k-txt')) box.innerHTML = '<div class="k-txt"></div><div class="k-btns"></div>';
    const t = box.querySelector('.k-txt');
    t.innerHTML = box.dataset.min ? text.split('\n').filter((l, i) => i === 0 || /RESULT|RESUMED|CANCEL|Measuring|Settling|ON HOLD/.test(l)).slice(0, 3).join('\n') : text;
    const row = box.querySelector('.k-btns');
    if (buttons !== undefined && row.dataset.b !== buttons) { row.dataset.b = buttons; row.innerHTML = buttons; }
  };
  box.addEventListener('click', (e) => { if (e.target.id === 'k-min') { if (box.dataset.min) delete box.dataset.min; else box.dataset.min = '1'; } });
  const btn = (id, t) => `<button id="${id}" style="font:11px sans-serif;margin:3px 4px 0 0;padding:3px 7px">${t}</button>`;
  const add = () => document.body.appendChild(box);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
  const inBattle = () => typeof G !== 'undefined' && G && G.t > 0.5 && !document.querySelector('#menu:not([hidden])');
  const money = (n) => '$' + (Math.round(n * 100) / 100).toFixed(2);

  if (!CASE) {
    box.innerHTML = `<b>Round 27 iPhone kit</b>\n<a style="color:#fc6" href="?case=hold">1. Operator sidebar (hold, resume, cancel)</a>\n<a style="color:#fc6" href="?case=late">2. Late-army performance</a>`;
    return;
  }

  // ---------------- 1. Operator sidebar ----------------
  if (CASE === 'hold') {
    let S = null;
    box.innerHTML = '<b>Round 27 · Operator sidebar</b>\nStarting a skirmish as the Soviets…';
    const start = () => {
      if (typeof MapSelect === 'undefined' || !document.getElementById('startBtn')) return setTimeout(start, 300);
      document.getElementById('startBtn').click();
      setTimeout(() => {
        try { MapSelect.faction = 'soviets'; } catch (_) {}
        const sel = document.querySelector('#maps select[data-slot="0"][data-k="faction"]');
        if (sel && sel.value !== 'soviets') { sel.value = 'soviets'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
        setTimeout(() => { const go = document.querySelector('#maps [data-map-go]'); if (go) go.click(); }, 400);
      }, 600);
    };
    if (document.readyState === 'complete') start(); else addEventListener('load', start);
    const place = (T, type, d0) => {
      const cy = buildingsOf(T.id).find((x) => x.type === 'cy');
      for (let d = d0; d < 30; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
        if (canPlace(T, type, cy.cx + dx, cy.cy + dy, 1)) { const b = addBuilding(type, T, cy.cx + dx, cy.cy + dy); b.buildT = 1; updatePower(); return b; }
      }
      return null;
    };
    const stage = () => {
      if (!inBattle()) return setTimeout(stage, 300);
      const T = G.teams[G.me];
      if (T.faction !== 'soviets') { box.innerHTML = '<b>Round 27 · Operator sidebar</b>\nThe battle did not start as the Soviets: go back to the menu, pick Soviets in the skirmish lobby, and open this link again.'; return; }
      for (const t of G.teams) if (t !== T) { t.isAI = false; t.auto = false; }
      T.credits = 50000;
      for (let i = 0; i < 4; i++) place(T, 'power', 5);
      for (const k of ['barracks', 'refinery', 'dome', 'tech']) if (!buildingsOf(T.id).some((x) => x.type === k)) place(T, k, 4);
      const b1 = place(T, 'sigbureau', 2), b2 = place(T, 'sigbureau', 2);
      for (let i = 0; i < 4; i++) { const u = addUnit('sigop', T, b1.x - 30 + i * 16, b1.y + 44); u.sig = { st: 'on', t: 0 }; }
      if (typeof UIBridge !== 'undefined' && UIBridge.lookAt) UIBridge.lookAt(b1.x + 60, b1.y + 20);
      S = (K.hold = { b1: b1.id, b2: b2.id, item: null, heldAt: null, heldPaid: null, lostAt: null, rebuiltAt: null, resumedFrom: null, resumedTo: null, cancels: [], riflesBehind: 0 });
      // a cancel, recorded at the moment: what that queue item had paid, what the cash did
      const f = cancelProduction;
      cancelProduction = function (team, type) {
        const list = (team.queues && team.queues[catOf(type)]) || [], it = [...list].reverse().find((i) => i.type === type), c0 = team.credits;
        const r = f.apply(this, arguments);
        if (team === G.teams[G.me] && type === 'sigop' && it) S.cancels.push({ t: G.t, paid: it.spent, back: team.credits - c0, progress: it.progress, theOne: it === S.item, held: !!it.held || (S.heldAt !== null && it === S.item && S.resumedFrom === null) });
        return r;
      };
      const watch = () => { track(); requestAnimationFrame(watch); }; requestAnimationFrame(watch);
      setInterval(draw, 250);
    };
    stage();
    box.addEventListener('click', (e) => {
      if (!S) return;
      const T = G.teams[G.me];
      if (e.target.id === 'k-lose') { const b = G.byId.get(S.b2); if (b && b.alive) { kill(b); S.lostAt = G.t; } }
      if (e.target.id === 'k-build') { if (place(T, 'sigbureau', 2)) S.rebuiltAt = G.t; }
      if (e.target.id === 'k-again') location.reload();
    });
    // (every frame: the moment the item is held, and the first frame it trains again, so the resume point is exact)
    function track() {
      const T = G.teams[G.me], list = T.queues.infantry || [];
      if (!S.item) S.item = list.find((i) => i.type === 'sigop') || null;
      const it = S.item, inQ = it && list.includes(it);
      const held = inQ && opHeld(T, it);
      if (held && S.heldAt === null) { S.heldAt = it.progress; S.heldPaid = it.spent; }
      if (inQ && S.heldAt !== null && !held && S.resumedFrom === null) S.resumedFrom = it.progress;
      if (S.resumedFrom !== null && inQ) S.resumedTo = it.progress;
    }
    function draw() {
      track();
      const T = G.teams[G.me], list = T.queues.infantry || [];
      const it = S.item, inQ = it && list.includes(it);
      const held = inQ && opHeld(T, it);
      const behind = inQ ? list.slice(list.indexOf(it) + 1).filter((i) => i.type === 'rifle') : [];
      const rifleNow = behind.find((i) => i.progress > 0);
      const ops = unitsOf(T.id).filter((u) => u.type === 'sigop').length, cap = unitMax(T, 'sigop');
      const pct = (x) => (x * 100).toFixed(1) + '%';
      const L = ['<b>Round 27 · Operator sidebar</b>', `Operators standing ${ops}, cap ${cap} · cash ${money(T.credits)}`];
      if (!it) L.push('1. Tap the Signals Operator cameo once (train one).');
      else if (!inQ && S.cancels.some((c) => c.theOne)) L.push('Your Operator was cancelled (see below).');
      else if (!inQ) L.push(`Your Operator finished (it was not held). Tap "Start again".`);
      else {
        L.push(`Your Operator: ${pct(it.progress)} · paid ${money(it.spent)} · ${held ? 'ON HOLD' : 'training'}`);
        if (S.heldAt === null) L.push(it.progress < 0.3 ? '2. Let it train to about half…' : '2. Tap "Lose a Bureau" now.');
        else if (S.resumedFrom === null) L.push(`Held at ${pct(S.heldAt)} (${money(S.heldPaid)} paid).`, 'Check: ON HOLD on one line, amber bar.', behind.length ? `Riflemen behind it: ${behind.length}${rifleNow ? ', training ' + pct(rifleNow.progress) : ''}` : '3. Queue a Rifleman (resume check), or press and hold the Operator cameo (cancel check).', behind.length ? '4. When the Rifleman trains, tap "Rebuild Bureau".' : '');
        else L.push(`RESUMED: the same queue item, held at ${pct(S.heldAt)}, went on from ${pct(S.resumedFrom)} (now ${pct(S.resumedTo)}).`, Math.abs(S.resumedFrom - S.heldAt) < 0.02 ? 'Saved progress kept: YES' : 'Saved progress kept: NO (check)');
      }
      for (const c of S.cancels) L.push(`CANCEL at ${pct(c.progress)}: paid ${money(c.paid)}, refunded ${money(c.back)} · ${Math.abs(c.back - c.paid) < 0.005 ? 'EQUAL' : 'NOT EQUAL'}${c.theOne ? ' (your held Operator)' : ' (another Operator)'}`);
      setBox(L.filter(Boolean).join('\n'), btn('k-lose', 'Lose a Bureau') + btn('k-build', 'Rebuild Bureau') + btn('k-again', 'Start again') + btn('k-min', 'Hide / show'));
      K.state = { progress: it && it.progress, held, inQ, heldAt: S.heldAt, resumedFrom: S.resumedFrom, resumedTo: S.resumedTo, cancels: S.cancels, behind: behind.length };
    }
  }

  // ---------------- 2. Late-army performance ----------------
  if (CASE === 'late') {
    box.innerHTML = '<b>Round 27 · late-army performance</b>\nLoading the Round 25 save…';
    const put = (k, v) => new Promise((res) => {
      const r = indexedDB.open('red-horizon', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('save');
      r.onsuccess = () => { const t = r.result.transaction('save', 'readwrite'); t.objectStore('save').put(v, k); t.oncomplete = () => res(true); t.onerror = () => res(false); };
      r.onerror = () => res(false);
    });
    const load = async () => {
      if (typeof SaveGame === 'undefined' || typeof mapSize !== 'function') return setTimeout(load, 300);
      let rec;
      try { rec = await (await fetch(SAVE)).json(); } catch (e) { box.innerHTML += '\nCould not read the save: ' + e.message; return; }
      const meta = { at: Date.now(), t: rec.t, faction: 'soviets', foe: 'rebels', diffKey: 'hard', version: VERSION, map: rec.map, size: mapSize(rec.map), hbase: 1, match: null, slot: '1', gid: 'r27late', device: '', uid: '' };
      const ok = (await put('slot1', { meta, state: rec.state, cam: null, ms: 0 })) && (await put('slot1-meta', meta));
      if (!ok) { box.innerHTML += '\nCould not write the save.'; return; }
      document.getElementById('savesBtn').click();
      const t0 = Date.now(); const go = setInterval(() => { const b = document.querySelector('li[data-slot="1"] [data-sv="load"]'); if (b) { clearInterval(go); b.click(); waitBattle(); } else if (Date.now() - t0 > 20000) { clearInterval(go); box.innerHTML += '\nThe save did not appear in Saved games.'; } }, 200);
    };
    if (document.readyState === 'complete') load(); else addEventListener('load', load);
    const fight = () => {
      // the busiest fight: the unit with the most units of BOTH sides within 10 cells (the smaller side counted twice)
      const us = G.entities.filter((e) => e.alive && e.kind === 'unit');
      let best = null, bn = -1;
      for (const u of us) { let a = 0, b = 0; for (const v of us) if (Math.abs(v.x - u.x) < 10 * CELL && Math.abs(v.y - u.y) < 10 * CELL) { if (v.team === u.team) a++; else b++; } const n = a + b + 2 * Math.min(a, b); if (n > bn) { bn = n; best = u; } }
      if (best && UIBridge.lookAt) UIBridge.lookAt(best.x, best.y);
      return bn;
    };
    const gpu = (() => { try { const c = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl'); const x = c && c.getExtension('WEBGL_debug_renderer_info'); return c ? (x ? c.getParameter(x.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER)) : 'no WebGL context'; } catch (_) { return '?'; } })();
    const ios = (navigator.userAgent.match(/OS (\d+)_(\d+)(?:_(\d+))?/) || []).slice(1).filter(Boolean).join('.') || '(not iOS)';
    const settings = () => ['hdBtn', 'hdGroundBtn', 'unitVisBtn', 'styleBtn', 'fpsBtn'].map((id) => { const e = document.getElementById(id); return e && !e.hidden ? e.textContent.trim() : null; }).filter(Boolean).join(' · ');
    let M = null;
    function waitBattle() {
      const t0 = Date.now();
      const w = setInterval(() => { if (inBattle() && G.t >= 1400) { clearInterval(w); K.crowd = fight(); measure(); setInterval(show, 500); } else if (Date.now() - t0 > 30000) { clearInterval(w); box.innerHTML += '\nThe battle did not start.'; } }, 200);
    }
    function measure() {
      M = (K.late = { settle: performance.now() + 5000, end: null, gaps: [], last: null, f0: null, done: false, units: 0, gl: false });
      const tick = (now) => {
        if (M.done) return;
        if (now >= M.settle) {
          if (M.end === null) { M.end = now + 30000; M.f0 = GLR.frames; M.t0 = now; M.g0 = G.t; }
          if (GLR.frames !== M.lastF) { if (M.last !== null) M.gaps.push(now - M.last); M.last = now; M.lastF = GLR.frames; }
          if (now >= M.end) { M.done = true; M.frames = GLR.frames - M.f0; M.secs = (now - M.t0) / 1000; M.gameSecs = G.t - M.g0; }
        } else M.lastF = GLR.frames;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    box.addEventListener('click', (e) => { if (e.target.id === 'k-fight') K.crowd = fight(); if (e.target.id === 'k-again') measure(); });
    function show() {
      const s = M.gaps.slice().sort((a, b) => a - b), pq = (k) => (s.length ? s[Math.min(s.length - 1, Math.floor(k * s.length))] : 0);
      const glOn = typeof GLR !== 'undefined' && !!GLR.on && GLR.frames > 0, soft = /swiftshader|llvmpipe|software|basic render/i.test(gpu);
      const units = G.entities.filter((e) => e.alive && e.kind === 'unit').length;
      const L = ['<b>Round 27 · late-army performance</b>', `WebGL: ${!glOn ? 'NOT ACTIVE (2D drawing: label the result separately)' : soft ? 'ACTIVE on a SOFTWARE renderer (not a phone GPU: label the result separately)' : 'ACTIVE'} · GPU ${gpu}`, `iOS ${ios} · screen ${screen.width}x${screen.height} @${devicePixelRatio}x`, `Graphics: ${settings()}`, `Units on the map ${units} · battle time ${Math.floor(G.t / 60)}:${String(Math.floor(G.t % 60)).padStart(2, '0')}`];
      if (!M.end) L.splice(2, 9, 'Settling 5 s… keep the phone still, no touches.');
      else if (!M.done) L.splice(2, 9, `Measuring… ${Math.max(0, Math.ceil((M.end - performance.now()) / 1000))} s left. No touches.`);
      else {
        const fps = M.frames / M.secs, st = M.gaps.filter((g) => g > 50).length, hitch = M.gaps.filter((g) => g > 100).length;
        L.push(`RESULT (30 s, frames drawn): ${fps.toFixed(1)} fps · target 30 · ${fps >= 28.5 ? 'MEETS' : 'BELOW'} TARGET`,
          `frame gap median ${pq(0.5).toFixed(1)} ms · p95 ${pq(0.95).toFixed(1)} · worst ${s.length ? s[s.length - 1].toFixed(0) : 0} ms`,
          `stutters (gap > 50 ms) ${st} · hitches (> 100 ms) ${hitch}`, `game ran ${M.gameSecs.toFixed(1)} s in ${M.secs.toFixed(1)} s`, 'Screenshot this box now.');
        K.result = { fps, med: pq(0.5), p95: pq(0.95), worst: s[s.length - 1], st, hitch, glOn, soft, gpu, ios, settings: settings(), units, gameSecs: M.gameSecs, secs: M.secs };
      }
      setBox(L.join('\n'), btn('k-fight', 'Go to the fight') + btn('k-again', 'Measure again') + btn('k-min', 'Hide / show'));
    }
  }
})();
