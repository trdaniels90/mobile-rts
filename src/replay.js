'use strict';
// Replays (owner, 2026-11-30: "save and store replays that me or anyone can watch"). Picks: every battle is recorded,
// the player keeps it from the debrief (Save replay) or it is dropped; kept ones are on a public Replays page.
//
// A replay is the battle as a spectator sees it: NetCore snapshots of the whole map (a peer with `all`), 5 a second,
// as gzipped lines of JSON (.rhr): a header ({ k: 'rh-replay', v, mode, map, seed, sides, t0 }), the snapshots
// ({ k: 's', t, ... }) and { k: 'end', over } when the battle ended. Played back, a battle is made from the header (the
// map from its seed, as an online guest's copy is) and the snapshots are fed to it as a guest's are (net.js
// replayApply), against a clock with pause, speed and seeking.
// Who records: a skirmish (here, in step with the battle: tick), a phone hosting phone to phone (net.js hostTick, a peer
// with every = 2), and the game server for its battles (server.js: the phones ask it to keep one, { k: 'savereplay' }).
// Kept replays: Supabase storage, the public bucket `replays` (<id>.rhr), listed in the `replays` table (replay_add),
// supabase/replays.sql. Needs CompressionStream (iPhone: iOS 16.4 and later); without it nothing is recorded.
const Replay = (() => {
  const CAN = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
  // Seconds of battle between a skirmish's snapshots: 2 a second (owner, 2026-12-01: a 3 v 3 at 5 a second came to 31 MB and
  // was refused; at 2 it is about 2.5x smaller). Playback moves units in a straight line from one snapshot to the next
  // (net.js replayLerp), so they still move smoothly.
  const SNAP = 0.5;
  const URL0 = SUPABASE.url, KEY = SUPABASE.key;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const fmt = (t) => { t = Math.max(0, Math.round(t || 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  const uuid = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));

  // ---------------------------------------------------------------------------
  // Recording
  let rec = null;    // { P, w, chunks, done, enc, g, own, next, t0, info, buf, size }
  let kept = null;   // the last battle's: { blob, meta } (recorded here), { online: true } (the server has it), saved: id
  function sidesNow() {
    return G.teams.map((t, i) => ({ faction: t.faction, ally: t.ally, ai: !!t.isAI, diff: t.isAI ? (t.diffKey || G.diffKey) : undefined,
      name: t.name || (t.isAI ? null : i === G.me && typeof Account !== 'undefined' && Account.name ? Account.name : null) }));
  }
  // own: this copy takes the snapshots itself (a skirmish); else net.js hostTick does (Replay.peer, every second round).
  function start(mode, own = true) {
    stop(); kept = null;
    if (!CAN || !G) return;
    try {
      const cs = new CompressionStream('gzip'), w = cs.writable.getWriter(), rd = cs.readable.getReader(), chunks = [];
      const done = (async () => { try { for (;;) { const r = await rd.read(); if (r.done) break; chunks.push(r.value); } } catch (_) {} })();
      const P = NetCore.peer(G.me >= 0 ? G.me : 0, true);   // (resync: every ore cell, so a battle continued from a save starts right)
      P.watch = true; P.all = true;
      if (!own) P.every = 5;   // (a phone hosting sends 10 a second: every fifth, 2 a second)
      const info = { mode, map: G.mapId, seed: G.seed, sides: sidesNow() };
      rec = { P, w, chunks, done, enc: new TextEncoder(), g: G, own, next: G.t, t0: G.t, info, buf: [], size: 0 };
      NetCore.hook();
      if (own) NetCore.hosting = true;   // (the sounds and marks of battle are queued for the snapshots)
      line(Object.assign({ k: 'rh-replay', v: VERSION, t0: Math.round(G.t * 100) / 100 }, info));
    } catch (_) { rec = null; }
  }
  function line(o) {
    if (!rec) return;
    const s = JSON.stringify(o);
    rec.buf.push(s); rec.size += s.length;
    if (rec.size > 65536) flush();
  }
  function flush() {
    if (!rec || !rec.buf.length) return;
    const text = rec.buf.join('\n') + '\n';
    rec.buf = []; rec.size = 0;
    rec.w.write(rec.enc.encode(text)).catch(() => {});
  }
  function stop() {
    if (!rec) return;
    try { rec.w.abort(); } catch (_) {}
    if (rec.own && !Net.role) NetCore.hosting = false;
    rec = null;
  }
  // Every frame of a skirmish (ui.js), after the battle stepped.
  function tick() {
    if (!rec) return;
    if (rec.g !== G) { stop(); return; }   // (a new battle, or back to the menu)
    if (!rec.own || G.over || G.t < rec.next) return;
    rec.next = G.t + SNAP;
    try { NetCore.snapshots([rec.P], (P, s) => line(s)); } catch (_) { stop(); }
  }
  // The battle is over: the last snapshot and the result; the recording is kept for the debrief's Save replay.
  function finish() {
    if (!rec || rec.g !== G) { stop(); return Promise.resolve(); }
    const r = rec;
    try {
      if (r.own) NetCore.snapshots([r.P], (P, s) => line(s));
      if (G.over) line({ k: 'end', over: { winner: G.over.winner, t: Math.round(G.over.t * 100) / 100, how: G.over.how || null } });
    } catch (_) {}
    flush();
    rec = null;
    if (r.own && !Net.role) NetCore.hosting = false;
    const meta = { mode: r.info.mode, map: r.info.map, players: r.info.sides.map(({ name, faction, ally, ai, diff }) => ({ name, faction, ally, ai, diff })),
      duration_s: Math.round((G.over ? G.over.t : G.t) - r.t0), winner: G.over ? G.over.winner : null,
      battle: (Net.role && Net.lobby && Net.lobby.match) || Report.matchId || null };   // (the match it belongs to: the profile's recent battles)
    const g = r.g;
    const p = r.w.close().then(() => r.done).then(() => { if (kept && kept.g === g) Object.assign(kept, { blob: new Blob(r.chunks, { type: 'application/octet-stream' }), meta, pending: null }); }).catch(() => {});
    kept = { pending: p, g };
    return p;
  }
  // A battle the game server runs: it records it, and keeps it if a player asks (net.js saveReplay).
  function online() { stop(); kept = { online: true, g: G }; }

  const MAX_BYTES = 50 * 1048576;   // the storage bucket's limit (supabase/replays.sql)
  // Upload: the file to storage, then its row (replay_add).
  async function upload(blob, meta) {
    const id = uuid();
    const auth = typeof Account !== 'undefined' && Account.token ? Account.token() : null;
    const h = { apikey: KEY };
    if (auth) h.Authorization = 'Bearer ' + auth;
    if (blob.size > MAX_BYTES) throw new Error('too large');
    const r = await fetch(URL0 + 'storage/v1/object/replays/' + id + '.rhr', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/octet-stream' }, h), body: blob });
    if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error(/maximum allowed size|EntityTooLarge|too large/i.test(t) || r.status === 413 ? 'too large' : 'upload ' + r.status); }
    const device = typeof Report !== 'undefined' ? Report.device : null;
    const a = await fetch(URL0 + 'rest/v1/rpc/replay_add', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, h),
      body: JSON.stringify({ p: Object.assign({ id, version: VERSION, device_id: device }, meta) }) });
    if (!a.ok) throw new Error('list ' + a.status);
    return id;
  }
  // The debrief's Save replay (null when there is nothing to save).
  let onlineAnswer = null;
  function saveBox() {
    if (!kept || kept.g !== G) return null;   // (only this battle's)
    const el = document.createElement('div');
    el.className = 'rp-save';
    el.innerHTML = '<button type="button" class="pf-btn">Save replay</button><span class="rp-msg" role="status"></span>';
    const b = el.querySelector('button'), msg = el.querySelector('.rp-msg');
    const done = () => { b.disabled = true; b.textContent = 'Replay saved'; msg.textContent = 'Anyone can watch it on the Replays page.'; };
    if (kept.saved) done();
    b.addEventListener('click', async () => {
      if (!kept || kept.saved) return;
      b.disabled = true; b.textContent = 'Saving…'; msg.textContent = '';
      try {
        if (kept.pending) await kept.pending;
        if (kept.online) {
          const ok = await new Promise((res) => { onlineAnswer = res; if (!Net.saveReplay()) res(false); setTimeout(() => res(false), 30000); });
          onlineAnswer = null;
          if (!ok) throw new Error('server');
        } else if (kept.blob) await upload(kept.blob, kept.meta);
        else throw new Error('nothing');
        kept.saved = true; done();
      } catch (e) {
        b.disabled = false; b.textContent = 'Save replay';
        const m = String((e && e.message) || '');
        msg.textContent = m === 'too large' ? 'This replay is too large to keep (over 50 MB).'
          : e instanceof TypeError ? 'Could not save the replay. Check the connection and try again.'
          : m === 'server' ? 'The game server did not keep the replay. Try again in a moment.'
          : m === 'nothing' ? 'Nothing was recorded for this battle.'
          : 'Could not save the replay (' + m + '). Try again in a moment.';
      }
    });
    return el;
  }

  // ---------------------------------------------------------------------------
  // The Replays page (the main menu): everyone's kept replays, newest first.
  let root = null, list = null, rows = [], more = true, busy = false;
  const MODE = { skirmish: 'Skirmish', '1v1': 'Online 1 v 1', '2v2': 'Online 2 v 2', coop: 'Online 2 v AI', '3v3': 'Online 3 v 3', coop3: 'Online 3 v AI' };
  function build() {
    root = document.createElement('div');
    root.id = 'replays';
    root.hidden = true;
    root.innerHTML = `<div class="fm-book" role="dialog" aria-modal="true" aria-labelledby="rpTitle">
      <header class="fm-top"><span class="fm-brand">Replays</span><div class="fm-tabs"></div>
        <button type="button" class="fm-close" aria-label="Close">✕</button></header>
      <div class="fm-page"><h2 id="rpTitle">Replays</h2><p class="lb-intro">Battles kept by players, newest first. Every battle is recorded; to keep yours, tap Save replay after it.</p>
        <p class="rp-status" role="status"></p><ul class="rp-list"></ul><div class="on-btns"><button type="button" class="pf-btn" data-rp="more" hidden>More</button></div></div>
    </div>`;
    document.body.appendChild(root);
    list = root.querySelector('.rp-list');
    root.addEventListener('click', (e) => {
      if (e.target.closest('.fm-close') || e.target === root) { close(); return; }
      if (e.target.closest('[data-rp="more"]')) { load(); return; }
      const w = e.target.closest('[data-watch]');
      if (w) { const r = rows.find((x) => x.id === w.dataset.watch); if (r) watch(r); }
    });
  }
  function who(players) {
    const side = (a) => players.filter((p) => p.ally === a).map((p) => (p.ai ? `Computer${p.diff ? ' (' + p.diff + ')' : ''}` : esc(p.name || 'Commander')) +
      ` <small>${p.faction === 'soviets' ? 'Soviets' : 'Allies'}</small>`).join(' & ');
    return `${side(0)} <i>vs</i> ${side(1)}`;
  }
  function rowHtml(r) {
    const m = MAPS[validMap(r.map)], ago = (t) => { const s = Math.max(0, (Date.now() - Date.parse(t)) / 1000); return s < 3600 ? Math.round(s / 60) + ' min ago' : s < 172800 ? Math.round(s / 3600) + ' h ago' : Math.round(s / 86400) + ' days ago'; };
    const won = r.winner === 0 || r.winner === 1 ? (r.players || []).filter((p) => p.ally === r.winner).map((p) => (p.ai ? 'Computer' : p.name || 'Commander')).join(' & ') + ' won' : '';
    const bits = [MODE[r.mode] || r.mode, m ? m.name : r.map, fmt(r.duration_s), won, ago(r.created_at), r.plays ? r.plays + ' view' + (r.plays === 1 ? '' : 's') : '', r.version !== VERSION ? 'v' + r.version : ''].filter(Boolean);
    return `<li>${m && m.img ? `<img class="on-room-map" src="${esc(m.img)}" alt="" width="64" height="64" loading="lazy">` : '<span class="on-room-map"></span>'}
      <div><b>${who(r.players || [])}</b><small>${esc(bits.join(' · '))}</small></div>
      <button type="button" class="pf-btn on-go" data-watch="${esc(r.id)}">Watch</button></li>`;
  }
  async function load(first) {
    if (busy) return;
    busy = true;
    const st = root.querySelector('.rp-status');
    if (first) { rows = []; more = true; list.innerHTML = ''; }
    st.textContent = 'Looking…';
    try {
      const r = await fetch(URL0 + 'rest/v1/replays?select=*&order=created_at.desc&limit=25&offset=' + rows.length, { headers: { apikey: KEY } });
      if (!r.ok) throw new Error(r.status);
      const got = await r.json();
      rows = rows.concat(got); more = got.length === 25;
      list.insertAdjacentHTML('beforeend', got.map(rowHtml).join(''));
      st.textContent = rows.length ? '' : 'No replays yet. Finish a battle and tap Save replay to put the first one here.';
    } catch (_) { st.textContent = 'The replays cannot be reached right now. Check the connection and try again.'; }
    root.querySelector('[data-rp="more"]').hidden = !more || !rows.length;
    busy = false;
  }
  function open() {
    if (!root) build();
    root.hidden = false;
    if (!CAN) { root.querySelector('.rp-status').textContent = 'This browser cannot play replays (on iPhone, update to iOS 16.4 or later).'; return; }
    load(true);
  }
  function close() { if (root) root.hidden = true; }

  // ---------------------------------------------------------------------------
  // Playing one back
  let play = null;   // { text, starts, n, i, clock, t0, tEnd, speed, paused, head, end, g, row }
  let bar = null;
  async function watch(row) {
    const st = root && root.querySelector('.rp-status');
    if (st) st.textContent = 'Downloading the replay…';
    try {
      const r = await fetch(URL0 + 'storage/v1/object/public/replays/' + row.id + '.rhr');
      if (!r.ok) throw new Error(r.status);
      const text = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text();
      openText(text, row);
      fetch(URL0 + 'rest/v1/rpc/replay_played', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ rid: row.id }) }).catch(() => {});
      if (st) st.textContent = '';
    } catch (e) {
      if (st) st.textContent = 'That replay could not be loaded. Try again later.';
    }
  }
  // (also for tests: a replay's text straight in)
  function openText(text, row) {
    const starts = [0];
    for (let i = text.indexOf('\n'); i >= 0 && i < text.length - 1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
    const at = (k) => { const a = starts[k], b = k + 1 < starts.length ? starts[k + 1] - 1 : text.length; return JSON.parse(text.slice(a, b).trim() || 'null'); };
    const head = at(0);
    if (!head || head.k !== 'rh-replay') throw new Error('not a replay');
    let end = null, last = starts.length - 1;
    const tail = at(last);
    if (tail && tail.k === 'end') { end = tail; last--; }
    const tLast = (() => { for (let k = last; k > 0; k--) { const s = at(k); if (s && typeof s.t === 'number') return s.t; } return head.t0 || 0; })();
    close();
    play = { text, starts, at, n: last + 1, head, end, tEnd: end ? end.over.t : tLast, speed: 1, paused: false, row: row || null };
    begin(0);
  }
  // (Re)make the battle and run on to time t (from the start of the recording) without sound.
  function begin(t) {
    UIBridge.replayStart(play.head);
    play.g = G; play.i = 1; play.t0 = play.head.t0 || 0; play.clock = play.t0;
    play.over = false;
    if (t > 0) skipTo(play.t0 + t);
    showBar(true);
  }
  function skipTo(t) {
    while (play.i < play.n) {
      const s = play.at(play.i);
      if (!s || s.t > t) break;
      Net.replayApply(s, true);
      play.i++;
    }
    for (const x of G.entities) { x._lin = null; if (x._to) { Object.assign(x, x._to); x._to = {}; } }
    play.clock = t; G.t = t;
  }
  // Each frame while a replay plays (ui.js, instead of the battle's own step).
  function step(dt) {
    if (!play) return;
    if (play.g !== G) { stopPlay(); return; }
    if (!play.paused && !play.over) {
      play.clock += dt * play.speed;
      let last = null;
      while (play.i < play.n) {
        const s = play.at(play.i);
        if (!s || s.t > play.clock) break;
        Net.replayApply(s, play.speed > 4, LINEAR);
        play.i++; last = s;
      }
      // Each unit moves from where this snapshot put it to where the next one has it, over the time between them.
      if (last && LINEAR && play.i < play.n) { const nx = play.at(play.i); if (nx && typeof nx.t === 'number') Net.replayLerp(last.t, nx); }
      Net.guestStep(dt * play.speed);
      if (play.i >= play.n && play.clock >= play.tEnd) { play.over = true; play.clock = play.tEnd; }
    }
    syncBar();
  }
  let LINEAR = true;   // (false: the online easing, as replays played before 2026.12.01.2: tools/look/replay-compare.js)
  function stopPlay() { play = null; showBar(false); }
  function leave() { stopPlay(); UIBridge.replayLeave(); }
  function seek(t) {   // t: seconds from the start
    if (!play) return;
    const to = play.t0 + Math.max(0, Math.min(play.tEnd - play.t0, t));
    if (to >= play.clock) skipTo(to); else begin(to - play.t0);
    play.over = false;
  }
  // The bar along the bottom: play or pause, speed, where it is, leave.
  const SPEEDS = [1, 2, 4, 8];
  function showBar(on) {
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'rpBar';
      bar.innerHTML = `<button type="button" data-rb="play" aria-label="Pause">❚❚</button><button type="button" data-rb="speed">1x</button>
        <input type="range" min="0" max="100" step="1" value="0" aria-label="Replay position"><span class="rp-time">0:00 / 0:00</span>
        <span class="rp-who"></span><button type="button" data-rb="leave">Leave</button>`;
      document.body.appendChild(bar);
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-rb]');
        if (!b || !play) return;
        if (b.dataset.rb === 'play') { if (play.over) seek(0); else play.paused = !play.paused; }
        else if (b.dataset.rb === 'speed') play.speed = SPEEDS[(SPEEDS.indexOf(play.speed) + 1) % SPEEDS.length];
        else if (b.dataset.rb === 'leave') leave();
        syncBar(true);
      });
      const range = bar.querySelector('input');
      range.addEventListener('input', () => { bar.dragging = true; });
      range.addEventListener('change', () => { bar.dragging = false; if (play) seek(+range.value); });
    }
    bar.hidden = !on;
    document.body.classList.toggle('replaying', !!on);
    if (on && play) {
      const r = play.row, players = r && r.players ? r.players : play.head.sides;
      bar.querySelector('.rp-who').innerHTML = who(players || []);
      bar.querySelector('input').max = Math.max(1, Math.round(play.tEnd - play.t0));
      syncBar(true);
    }
  }
  let barT = 0;
  function syncBar(now) {
    if (!bar || !play || (!now && performance.now() - barT < 250)) return;
    barT = performance.now();
    const pos = play.clock - play.t0, len = play.tEnd - play.t0;
    if (!bar.dragging) bar.querySelector('input').value = Math.round(pos);
    let txt = `${fmt(pos)} / ${fmt(len)}`;
    if (play.over && play.end) {
      const w = (play.head.sides || []).filter((x) => x.ally === play.end.over.winner).map((x) => (x.ai ? 'Computer' : x.name || 'Commander')).join(' & ');
      txt += w ? ` · ${w} won` : '';
    }
    bar.querySelector('.rp-time').textContent = txt;
    const pb = bar.querySelector('[data-rb="play"]');
    pb.textContent = play.over ? '↺' : play.paused ? '▶' : '❚❚';
    pb.setAttribute('aria-label', play.over ? 'Watch again' : play.paused ? 'Play' : 'Pause');
    bar.querySelector('[data-rb="speed"]').textContent = play.speed + 'x';
  }

  return {
    start, tick, finish, stop, online, saveBox, open, close, watch, openText, step, leave, seek,
    get can() { return CAN; },
    get recording() { return !!rec; },
    get playing() { return !!play; },
    // the phone-to-phone host's recording peer (net.js hostTick), and its snapshots
    get peer() { return rec && !rec.own && rec.g === G ? rec.P : null; },
    write(s) { line(s); },
    // the game server's answer to Save replay (net.js)
    answered(ok) { if (onlineAnswer) onlineAnswer(!!ok); },
    get kept() { return kept; },
    set linear(v) { LINEAR = !!v; },
  };
})();

// The observer panel (owner, 2026-11-30: "in the replays and while spectating i want to see the players ore amount, kills,
// building kills and their build order and what they are currently building", as Command & Conquer's observers have):
// in spectator mode (a replay, an online spectator, Watch AI vs AI) the sidebar under the radar holds a card per side:
// its colour and name, credits and power, units and structures destroyed, what each of its queues is making (with how
// far along), and its latest builds; tapping a card opens its whole build order with times. The data is the sides'
// own (G.teams, which spectators and replays get whole: netcore.js `all`); the build order is worked out here from the
// structures and units that appear (bornT: when a snapshot brought it, net.js; else when first seen), less what each side
// started with.
const Observer = (() => {
  let el = null, g = null, seen = null, log = null, t0 = 0, open = -1, at = 0, hold = false;
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const fmt = (t) => { t = Math.max(0, Math.round(t || 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  const money = (n) => '$' + Math.max(0, Math.round(n || 0)).toLocaleString('en-US');
  const icon = (type, team) => { try { return cameoURL(type, team.faction, team.variant); } catch (_) { return ''; } };
  const nameOf = (type) => { const d = BUILD_DEFS[type] || UNIT_DEFS[type]; return d ? d.name : type; };
  function build() {
    el = document.createElement('div');
    el.id = 'obsPanel';
    el.setAttribute('aria-label', 'Players');
    document.getElementById('sidebar').appendChild(el);
    // (no redrawing while a finger is on the panel, so a tap or a scroll is never lost to a card being redrawn)
    el.addEventListener('pointerdown', () => { hold = true; });
    for (const k of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(k, () => { setTimeout(() => { hold = false; }, 50); });
    el.addEventListener('click', (e) => {
      const c = e.target.closest('[data-obs]');
      if (!c) return;
      open = open === +c.dataset.obs ? -1 : +c.dataset.obs;
      hold = false; draw();
    });
  }
  // New structures and units since the last look, into each side's build order.
  function note() {
    if (g !== G) {
      // (what each side had when the battle, or the recording, began is not part of its build order: the earliest
      // snapshot's, even when a replay has just been run on to a later time)
      g = G; seen = new Set(); log = G.teams.map(() => []); open = -1;
      t0 = G.t;
      for (const x of G.entities) if (x.bornT !== undefined && x.bornT < t0) t0 = x.bornT;
      for (const x of G.entities) if (!(x.bornT > t0 + 0.5)) seen.add(x.id);
    }
    // A late spectator: the build order from before they came (G.obsBuilt, from the server); what is on the map then is in it.
    if (G.obsBuilt && G.entities.length) {
      for (const [t, side, type, kind] of G.obsBuilt) {
        const L = log[side], d = kind === 'bld' ? BUILD_DEFS[type] : UNIT_DEFS[type];
        if (!L || !d || d.scripted) continue;
        const last = L[L.length - 1];
        if (last && last.type === type && kind === 'unit') last.n++;
        else L.push({ type, kind, t, n: 1 });
      }
      for (const x of G.entities) seen.add(x.id);
      G.obsBuilt = null;
    }
    for (const x of G.entities) {
      if (seen.has(x.id)) continue;
      seen.add(x.id);
      if ((x.kind !== 'unit' && x.kind !== 'bld') || !x.def || x.def.scripted || !log[x.team]) continue;
      const L = log[x.team], last = L[L.length - 1];
      if (last && last.type === x.type && x.kind === 'unit') last.n++;   // (a run of the same unit: one line, "x 5")
      else L.push({ type: x.type, kind: x.kind, t: x.bornT !== undefined ? x.bornT : G.t, n: 1 });
    }
  }
  // What a side is making: each queue's first item (structures, defences, infantry, vehicles, aircraft, ships) and research.
  function making(t) {
    const out = [], Q = t.queues || {};
    for (const k of ['structure', 'defense', 'infantry', 'vehicle', 'heli', 'jet', 'naval']) {
      const q = Q[k], it = Array.isArray(q) ? q[0] : q;
      if (it && it.type) out.push({ type: it.type, p: it.ready ? 1 : Math.max(0, Math.min(1, it.progress || 0)), n: Array.isArray(q) ? q.filter((i) => i.type === it.type).length : 1, ready: !!it.ready });
    }
    const r = t.research;
    if (r && r.id && typeof UPGRADES !== 'undefined' && UPGRADES[r.id]) out.push({ research: UPGRADES[r.id].name || r.id, p: Math.max(0, Math.min(1, r.progress || 0)) });
    return out;
  }
  function card(t, i) {
    const s = t.stats || {}, pw = t.power || { prod: 0, use: 0 }, low = pw.use > pw.prod;
    const name = t.name || (t.isAI ? 'Computer' : 'Commander');
    const now = making(t).map((m) => m.research
      ? `<span class="ob-now ob-res" title="${esc(m.research)}">R<i style="width:${Math.round(m.p * 100)}%"></i></span>`
      : `<span class="ob-now${m.ready ? ' ob-ready' : ''}" title="${esc(nameOf(m.type))}"><img alt="" src="${icon(m.type, t)}">${m.n > 1 ? `<b>${m.n}</b>` : ''}<i style="width:${Math.round(m.p * 100)}%"></i></span>`).join('');
    const L = log[i] || [], full = open === i;
    const order = (full ? L : L.slice(-4)).slice().reverse().map((b) => `<li${b.kind === 'bld' ? ' class="ob-bld"' : ''}><span>${fmt(b.t)}</span> ${esc(nameOf(b.type))}${b.n > 1 ? ' ×' + b.n : ''}</li>`).join('');
    return `<div class="ob-name"><span class="rl-crest" data-faction="${t.faction}"></span><b>${esc(name)}</b>${t.out ? '<small>beaten</small>' : ''}</div>
      <div class="ob-row"><span title="Credits">${money(t.credits)}</span><span class="${low ? 'ob-low' : ''}" title="Power: made / used">⚡${Math.round(pw.prod)}/${Math.round(pw.use)}</span></div>
      <div class="ob-row"><span title="Units destroyed">Kills ${s.killed || 0}</span><span title="Structures destroyed">Bldgs ${s.bldKilled || 0}</span></div>
      <div class="ob-row ob-small"><span title="Units and structures lost">Lost ${s.lost || 0}/${s.bldLost || 0}</span><span title="Ore and gems mined">Ore ${money(s.harvested)}</span></div>
      ${now ? `<div class="ob-making">${now}</div>` : '<div class="ob-making ob-idle">Building nothing</div>'}
      ${order ? `<ul class="ob-order">${order}</ul>` : ''}${!full && L.length > 4 ? `<div class="ob-more">Build order (${L.length}) ▾</div>` : full && L.length ? '<div class="ob-more">Close ▴</div>' : ''}`;
  }
  // Each side's card element stays; only what changed inside it is put in again.
  function draw() {
    if (!G || !el || hold) return;
    if (el.children.length !== G.teams.length || el._g !== G) {
      el._g = G;
      el.innerHTML = G.teams.map((t, i) => `<div class="ob-card" data-obs="${i}" role="button" tabindex="0"></div>`).join('');
    }
    G.teams.forEach((t, i) => {
      const c = el.children[i], html = card(t, i), full = open === i;
      c.style.setProperty('--pc', (t.pal && t.pal.main) || '#888');
      c.className = 'ob-card' + (t.out ? ' ob-out' : '') + (full ? ' ob-open' : '');
      c.setAttribute('aria-expanded', String(full));
      if (c._html !== html) { c._html = html; c.innerHTML = html; }
    });
  }
  // Each frame (ui.js): shown in spectator mode with a battle under way; refreshed a few times a second.
  function tick() {
    const on = !!(G && G.spectate && !G.editing && G.entities.length && document.body.classList.contains('spectate'));
    if (!on) { if (el && !el.hidden) el.hidden = true; return; }
    if (!el) build();
    el.hidden = false;
    note();
    const now = performance.now();
    if (now - at < 400) return;
    at = now;
    draw();
  }
  return { tick };
})();
