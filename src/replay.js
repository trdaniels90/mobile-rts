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
// The replay's event index (2026-12-03, desktop replays): what each side queued, started, finished and placed, worked out
// once from the whole recording, so the build-order panel (BuildPanel below) shows the same history at a moment however
// it was reached (watched from the start, jumped to, scrubbed back) and keeps what died before it. Replays carry no build
// events, but every snapshot that changes a side carries its whole state (`tm`: each queue's items with type, progress,
// ready) and each new entity, so the events come from comparing one snapshot with the next:
//   queued   a queue holds one more of a type          started  a queue's first item gets progress
//   ready    a structure is waiting to be placed
//   placed   a structure leaves its queue and a building of that type appears for that side (the same snapshot)
//   done     a unit leaves its queue and a unit of that type appears within W s (vehicles come out of the factory door a
//            snapshot later)
//   unknown  an item leaves its queue and nothing of that type appears: canceled, or its factory lost (no flag says which)
//   free     a unit or building that no queue made: crew from a wreck, survivors, paratroopers, a refinery's truck, the
//            Outpost an FOB unfolds into, reinforcements
// Times are the snapshot's (0.5 s apart in a skirmish, about 0.66 s from the game server). Queue items have no ids, so
// identical items are matched first in, first out. Each event keeps its own time (the panel groups runs only to draw them).
function makeReplayIndex(lines, head, done) {
  const W = 3, n = (head.sides || []).length || 2;
  const ev = [], seen = new Set(), prevQ = [], pend = [];
  for (let i = 0; i < n; i++) prevQ.push({});
  const ql = (q) => (Array.isArray(q) ? q : q ? [q] : []);
  const kindOf = (type) => (BUILD_DEFS[type] ? 'bld' : 'unit');
  let first = true, k = 1, lastT = head.t0 || 0;
  const X = { ev, ready: false, progress: 0, t0: head.t0 || 0, snaps: 0, ms: 0 };
  function snap(o) {
    const t = o.t;
    lastT = t;
    if (o.tm) o.tm.forEach((team, i) => {
      if (!team || !team.queues || i >= n) return;
      for (const cat in team.queues) {
        const cur = ql(team.queues[cat]), prev = prevQ[i][cat] || [];
        if (!first) {
          const pc = {}, cc = {};
          for (const x of prev) pc[x.type] = (pc[x.type] || 0) + 1;
          for (const x of cur) cc[x.type] = (cc[x.type] || 0) + 1;
          for (const ty of new Set(Object.keys(pc).concat(Object.keys(cc)))) {
            const d = (cc[ty] || 0) - (pc[ty] || 0);
            for (let j = 0; j < d; j++) ev.push({ t, side: i, type: ty, kind: kindOf(ty), ev: 'queued', cat });
            for (let j = 0; j < -d; j++) pend.push({ t, side: i, type: ty, cat });
          }
          const h = cur[0], ph = prev[0];
          if (h && h.progress > 0 && !(ph && ph.type === h.type && ph.progress > 0 && ph.progress <= h.progress)) ev.push({ t, side: i, type: h.type, kind: kindOf(h.type), ev: 'started', cat });
          if (h && h.ready && !(ph && ph.ready && ph.type === h.type)) ev.push({ t, side: i, type: h.type, kind: 'bld', ev: 'ready', cat });
        }
        prevQ[i][cat] = cur.map((x) => ({ type: x.type, progress: x.progress || 0, ready: !!x.ready }));
      }
    });
    for (const id in o.e) {
      if (seen.has(id)) continue;
      seen.add(id);
      const e = o.e[id];
      if (first || (e.kind !== 'unit' && e.kind !== 'bld') || e.team == null || e.team >= n) continue;
      const def = e.kind === 'bld' ? BUILD_DEFS[e.type] : UNIT_DEFS[e.type];
      if (!def || def.scripted) continue;
      const m = pend.findIndex((p) => p.side === e.team && p.type === e.type && t - p.t <= W);
      if (m >= 0) { const p = pend.splice(m, 1)[0]; ev.push({ t, side: e.team, type: e.type, kind: e.kind, ev: e.kind === 'bld' ? 'placed' : 'done', cat: p.cat, left: p.t, id: +id }); }
      else ev.push({ t, side: e.team, type: e.type, kind: e.kind, ev: 'free', id: +id });
    }
    for (let j = pend.length - 1; j >= 0; j--) if (t - pend[j].t > W) { const p = pend.splice(j, 1)[0]; ev.push({ t: p.t, side: p.side, type: p.type, kind: kindOf(p.type), ev: 'unknown', cat: p.cat }); }
    first = false;
  }
  // In slices of about 8 ms, so a long replay never stops the page (a 48-minute 2 v 2 is 80 MB of snapshots).
  function slice() {
    const a = performance.now();
    try {
      while (k < lines.n && performance.now() - a < 8) {
        const o = lines.at(k++);
        if (o && o.k === 's') { snap(o); X.snaps++; }
      }
    } catch (_) { k = lines.n; }
    X.ms += performance.now() - a;
    X.progress = Math.min(1, k / lines.n);
    if (k < lines.n) { X.timer = setTimeout(slice, 0); return; }
    for (const p of pend) ev.push({ t: p.t, side: p.side, type: p.type, kind: kindOf(p.type), ev: 'unknown', cat: p.cat });
    pend.length = 0;
    ev.sort((x, y) => x.t - y.t);
    X.ready = true; X.tEnd = lastT;
    if (done) done(X);
  }
  X.timer = setTimeout(slice, 0);
  X.stop = () => clearTimeout(X.timer);
  return X;
}

const Replay = (() => {
  const CAN = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
  // Seconds of battle between a skirmish's snapshots: 2 a second (owner, 2026-12-01: a 3 v 3 at 5 a second came to 31 MB and
  // was refused; at 2 it is about 2.5x smaller). Playback moves units in a straight line from one snapshot to the next
  // (net.js replayLerp), so they still move smoothly.
  const SNAP = 0.5;
  const URL0 = SUPABASE.url, KEY = SUPABASE.key;
  // A private preview build (build-single-file.py --replays): its replays are files beside the page, listed in RH_BUILD.
  const PREVIEW = typeof window !== 'undefined' && window.RH_BUILD && Array.isArray(window.RH_BUILD.replays) ? window.RH_BUILD.replays : null;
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
    if (PREVIEW) {   // (the preview's own replays, no network)
      rows = PREVIEW.slice(); more = false;
      list.innerHTML = rows.map(rowHtml).join('');
      st.textContent = 'Preview build: these replays come with the page.';
      root.querySelector('[data-rp="more"]').hidden = true;
      busy = false;
      return;
    }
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
      const r = await fetch(row.file || URL0 + 'storage/v1/object/public/replays/' + row.id + '.rhr');
      if (!r.ok) throw new Error(r.status);
      let body = r.body;
      if (row.file && /\.b64\.txt$/.test(row.file)) {   // (a preview's replay as base64 text: an artifact serves no .rhr)
        const b = atob((await r.text()).trim()), u = new Uint8Array(b.length);
        for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
        body = new Blob([u]).stream();
      }
      const text = await new Response(body.pipeThrough(new DecompressionStream('gzip'))).text();
      openText(text, row);
      if (!row.file) fetch(URL0 + 'rest/v1/rpc/replay_played', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ rid: row.id }) }).catch(() => {});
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
    if (play && play.index) play.index.stop();
    play = { text, starts, at, n: last + 1, head, end, tEnd: end ? end.over.t : tLast, speed: 1, paused: false, row: row || null };
    play.index = makeReplayIndex({ n: last + 1, at }, head);
    begin(0);
  }
  // (Re)make the battle and run on to time t (from the start of the recording) without sound.
  function begin(t, keepCam) {
    UIBridge.replayStart(play.head, keepCam);
    play.g = G; play.i = 1; play.t0 = play.head.t0 || 0; play.clock = play.t0;
    play.over = false;
    if (t > 0) skipTo(play.t0 + t);
    showBar(true);
    play.seeks = (play.seeks || 0) + 1;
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
  function stopPlay() { if (play && play.index) play.index.stop(); play = null; showBar(false); BuildPanel.off(); }
  function leave() { stopPlay(); UIBridge.replayLeave(); }
  function seek(t, keepCam) {   // t: seconds from the start
    if (!play) return;
    const to = play.t0 + Math.max(0, Math.min(play.tEnd - play.t0, t));
    if (to >= play.clock) skipTo(to); else begin(to - play.t0, keepCam);
    play.over = false;
  }
  // The build-order panel's rows: paused at that moment of the battle (match time), the camera where it was.
  function jump(t) {
    if (!play) return;
    seek(t - play.t0, true);
    play.paused = true;
    syncBar(true);
  }
  // The bar along the bottom: play or pause, speed, where it is, leave.
  const SPEEDS = [1, 2, 4, 8];
  function showBar(on) {
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'rpBar';
      bar.innerHTML = `<button type="button" data-rb="play" aria-label="Pause">❚❚</button><button type="button" data-rb="speed">1x</button>
        <input type="range" min="0" max="100" step="1" value="0" aria-label="Replay position"><span class="rp-time">0:00 / 0:00</span>
        <span class="rp-who"></span><button type="button" data-rb="compare" class="rp-compare" aria-pressed="false">Compare</button><button type="button" data-rb="leave">Leave</button>`;
      document.body.appendChild(bar);
      bar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-rb]');
        if (!b || !play) return;
        if (b.dataset.rb === 'play') { if (play.over) seek(0); else play.paused = !play.paused; }
        else if (b.dataset.rb === 'speed') play.speed = SPEEDS[(SPEEDS.indexOf(play.speed) + 1) % SPEEDS.length];
        else if (b.dataset.rb === 'leave') leave();
        else if (b.dataset.rb === 'compare') BuildPanel.compare();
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
    jump,
    // for the build-order panel: the replay's event index, its clock (match time) and whether it is paused
    get index() { return play ? play.index : null; },
    get clock() { return play ? play.clock : 0; },
    get paused() { return play ? play.paused || play.over : false; },
    get sides() { return play ? play.head.sides || [] : []; },
    get seeks() { return play ? play.seeks || 0 : 0; },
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
    // A replay in a wide desktop window: the larger build-order panel instead (BuildPanel below).
    if (on && BuildPanel.wanted()) { if (el && !el.hidden) el.hidden = true; BuildPanel.tick(); return; }
    BuildPanel.off();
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

// The build-order panel for desktop replays (2026-12-03; owner's review of the replay viewer: "the build order is too small
// to read on a monitor"). In a replay in a wide window with a mouse (WIDE below) the sidebar widens and holds, under the
// radar: the players (money, power, kills; click one for the rest), Producing now (each queue's first item with its
// progress, live) and Build history: one feed of every side's finished items up to the replay's clock, from the event
// index (makeReplayIndex), so it is the same however the moment was reached. Rows: icon, full name, player, clock and what
// the time means (structures placed, units completed; "unknown" for an item that left its queue with nothing to show for
// it). Free arrivals (crew, survivors, paratroopers, a refinery's truck) are left out unless asked for. The feed follows
// new rows; scrolling back pauses that, and a button brings it back. Clicking a row pauses the replay at that moment and
// keeps the camera. Compare (the playback bar) opens the build orders side by side in 30 s bands of match time, the future
// hidden unless Show full match is on; with more than 4 players, two chosen players. Phones, tablets and narrow windows
// keep the observer cards (Observer above).
const BuildPanel = (() => {
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const fmt = (t) => { t = Math.max(0, Math.floor(t || 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
  const money = (n) => '$' + Math.max(0, Math.round(n || 0)).toLocaleString('en-US');
  const nameOf = (type) => { const d = BUILD_DEFS[type] || UNIT_DEFS[type]; return d ? d.name : type; };
  const icon = (type, side) => { const t = G.teams[side]; try { return cameoURL(type, t.faction, t.variant); } catch (_) { return ''; } };
  const colour = (side) => (G.teams[side] && G.teams[side].pal && G.teams[side].pal.main) || '#888';
  const pname = (side) => { const t = G.teams[side], h = Replay.sides[side] || {}; return (t && t.name) || h.name || 'Computer ' + (side + 1); };
  const short = (side) => { const n = pname(side); return /^Computer/.test(n) ? 'AI ' + (side + 1) : n.split(' ')[0]; };
  const SHOWN = { placed: 1, done: 1, unknown: 1 };
  const LABEL = { placed: 'placed', done: 'completed', unknown: 'unknown', free: 'arrived' };
  const fine = typeof matchMedia === 'function' ? matchMedia('(hover: hover) and (pointer: fine)') : null;
  const WIDE = () => innerWidth >= 1280 && innerHeight >= 600 && !!(fine && fine.matches);
  let el = null, on = false, at = 0, g = null;
  let follow = true, seenGroups = 0, keyH = '', groups = [], sel = null, ownScroll = false, open = -1;
  const F = { side: -1, bld: false, free: false };
  let cmp = null, cmpKey = '', full = false, picks = null, MAXCOLS = 4, draws = 0;   // (more players than MAXCOLS: two chosen ones)

  function wanted() { return Replay.playing && WIDE(); }
  function build() {
    el = document.createElement('div');
    el.id = 'bpPanel';
    el.innerHTML = `<section class="bp-sec"><div class="bp-h"><span>Players</span><small>click a player for more</small></div><div class="bp-players"></div></section>
      <section class="bp-sec bp-live"><div class="bp-h"><span>Producing now</span><small class="bp-livetag">● live</small></div><div class="bp-now"></div></section>
      <section class="bp-sec bp-hist"><div class="bp-h"><span>Build history</span><small class="bp-follow"></small></div><div class="bp-chips"></div>
        <div class="bp-feed" tabindex="0" aria-label="Build history"></div><button type="button" class="bp-pill" hidden></button></section>`;
    document.getElementById('sidebar').appendChild(el);
    const feed = el.querySelector('.bp-feed');
    feed.addEventListener('scroll', () => {
      if (ownScroll) { ownScroll = false; return; }
      const bottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 6;
      if (bottom && !follow) { follow = true; sel = null; drawHist(true); }
      else if (!bottom && follow) { follow = false; seenGroups = groups.length; drawFollow(); }
    });
    feed.addEventListener('wheel', (e) => { if (e.deltaY < 0 && follow) { follow = false; seenGroups = groups.length; drawFollow(); } }, { passive: true });
    el.addEventListener('click', (e) => {
      const r = e.target.closest('[data-t]');
      if (r && r.closest('.bp-feed')) { follow = false; seenGroups = groups.length; sel = r.dataset.k; Replay.jump(+r.dataset.t); drawHist(true); return; }
      if (e.target.closest('.bp-pill')) { follow = true; sel = null; drawHist(true); return; }
      const c = e.target.closest('[data-f]');
      if (c) {
        const f = c.dataset.f;
        if (f === 'all') F.side = -1; else if (f === 'bld') F.bld = !F.bld; else if (f === 'free') F.free = !F.free; else F.side = F.side === +f ? -1 : +f;
        drawChips(); drawHist(true); return;
      }
      const p = e.target.closest('[data-p]');
      if (p) { open = open === +p.dataset.p ? -1 : +p.dataset.p; drawPlayers(); }
    });
  }
  function show(v) {
    if (v === on) return;
    on = v;
    document.body.classList.toggle('rp-wide', v);
    if (el) el.hidden = !v;
    if (!v && cmp) closeCompare();
    dispatchEvent(new Event('resize'));   // (the sidebar's width changed: the radar and the view are laid out again)
  }
  function off() { if (on) show(false); }

  // The players, alliance by alliance.
  const order = () => G.teams.map((t, i) => i).sort((a, b) => (G.teams[a].ally - G.teams[b].ally) || a - b);
  function drawPlayers() {
    const html = order().map((i) => {
      const t = G.teams[i], s = t.stats || {}, pw = t.power || { prod: 0, use: 0 }, low = pw.use > pw.prod;
      const more = open === i ? `<div class="bp-more"><span>Units destroyed <b>${s.killed || 0}</b></span><span>Structures destroyed <b>${s.bldKilled || 0}</b></span>
        <span>Units lost <b>${s.lost || 0}</b></span><span>Structures lost <b>${s.bldLost || 0}</b></span><span>Ore mined <b>${money(s.harvested)}</b></span><span>${t.faction === 'soviets' ? 'Soviets' : 'Allies'} · Team ${t.ally + 1}</span></div>` : '';
      return `<div class="bp-pl${t.out ? ' bp-out' : ''}${open === i ? ' bp-open' : ''}" data-p="${i}" role="button" tabindex="0" aria-expanded="${open === i}" style="--pc:${colour(i)}">
        <b>${esc(pname(i))}</b>${t.out ? '<small>beaten</small>' : ''}<span class="bp-c" title="Credits">${money(t.credits)}</span>
        <span class="${low ? 'bp-low' : ''}" title="Power: made / used">⚡${Math.round(pw.prod)}/${Math.round(pw.use)}</span><span title="Units destroyed">K ${s.killed || 0}</span></div>${more}`;
    }).join('');
    const box = el.querySelector('.bp-players');
    if (box._h !== html) { box._h = html; box.innerHTML = html; }
  }
  // Producing now: each queue's first item (with how many of it are queued) and research, from the sides' state now.
  function making(t) {
    const out = [], Q = t.queues || {};
    for (const k of ['structure', 'defense', 'infantry', 'vehicle', 'heli', 'jet', 'naval']) {
      const q = Q[k], it = Array.isArray(q) ? q[0] : q;
      if (it && it.type) out.push({ type: it.type, p: it.ready ? 1 : Math.max(0, Math.min(1, it.progress || 0)), n: Array.isArray(q) ? q.filter((x) => x.type === it.type).length : 1, ready: !!it.ready, stalled: !!it.stalled });
    }
    const r = t.research;
    if (r && r.id && typeof UPGRADES !== 'undefined' && UPGRADES[r.id]) out.push({ research: UPGRADES[r.id].name || r.id, p: Math.max(0, Math.min(1, r.progress || 0)) });
    return out;
  }
  const tile = (m, side) => m.research
    ? `<span class="bp-q bp-res" title="Research: ${esc(m.research)}">R<i style="width:${Math.round(m.p * 100)}%"></i></span>`
    : `<span class="bp-q${m.ready ? ' bp-ready' : ''}${m.stalled ? ' bp-stall' : ''}" title="${esc(nameOf(m.type))}${m.ready ? ' (ready to place)' : m.stalled ? ' (on hold: no money)' : ' ' + Math.round(m.p * 100) + '%'}"><img alt="" src="${icon(m.type, side)}">${m.n > 1 ? `<b>${m.n}</b>` : ''}<i style="width:${Math.round(m.p * 100)}%"></i></span>`;
  function drawNow() {
    const html = order().map((i) => {
      const m = making(G.teams[i]);
      return `<div class="bp-nrow" style="--pc:${colour(i)}"><span class="bp-who">${esc(short(i))}</span>${m.length ? m.map((x) => tile(x, i)).join('') : '<span class="bp-idle">idle</span>'}</div>`;
    }).join('');
    const box = el.querySelector('.bp-now');
    if (box._h !== html) { box._h = html; box.innerHTML = html; }
  }
  function drawChips() {
    const chip = (f, label, act, side, tip) => `<button type="button" class="bp-chip${act ? ' on' : ''}" data-f="${f}"${side !== undefined ? ` style="--pc:${colour(side)}"` : ''}${tip ? ` title="${esc(tip)}"` : ''} aria-pressed="${act}">${esc(label)}</button>`;
    el.querySelector('.bp-chips').innerHTML = chip('all', 'All', F.side < 0) + order().map((i) => chip(i, short(i), F.side === i, i, 'Only ' + pname(i))).join('') +
      chip('bld', 'Structures', F.bld, undefined, 'Structures only') +
      chip('free', '+ Free', F.free, undefined, 'Also show free arrivals: crew from wrecks, survivors, paratroopers, a refinery\'s truck, reinforcements (not built by a queue)');
  }
  function drawFollow() {
    const f = el.querySelector('.bp-follow'), pill = el.querySelector('.bp-pill');
    f.textContent = follow ? '● following' : '❚❚ paused';
    f.className = 'bp-follow' + (follow ? '' : ' bp-paused');
    const n = Math.max(0, groups.length - seenGroups);
    pill.hidden = follow;
    pill.textContent = n ? `↓ ${n} new · Resume following` : '↓ Resume following';
  }
  // The finished items up to a time, as rows: a run of the same item by the same side is one row (×n); each event keeps
  // its own time (shown on hover). split (Compare): a run never crosses a band of that many seconds, nor the time cut
  // (events after it are drawn dimmed, in their own rows), so every event is grouped inside its own band.
  function rowsAt(clock, keep, sides, split, cut) {
    const X = Replay.index, out = [];
    if (!X || !X.ready) return out;
    for (const e of X.ev) {
      if (e.t > clock + 1e-3) break;
      if (!(SHOWN[e.ev] || (F.free && e.ev === 'free') || (keep && keep(e)))) continue;
      if (sides && !sides(e)) continue;
      const last = out[out.length - 1];
      if (last && last.side === e.side && last.type === e.type && last.ev === e.ev && e.ev !== 'placed' &&
        !(split && Math.floor(e.t / split) !== Math.floor(last.ts[0] / split)) &&
        !(cut != null && (e.t > cut + 1e-3) !== (last.ts[0] > cut + 1e-3))) { last.ts.push(e.t); continue; }
      out.push({ side: e.side, type: e.type, kind: e.kind, ev: e.ev, ts: [e.t], k: e.side + ':' + e.type + ':' + e.t });
    }
    return out;
  }
  function rowHtml(r, cls) {
    const t0 = r.ts[0], t1 = r.ts[r.ts.length - 1], n = r.ts.length;
    const when = n > 1 ? `${fmt(t0)}–${fmt(t1)}` : fmt(t0);
    return `<div class="bp-row bp-${r.ev}${r.kind === 'bld' ? ' bp-bld' : ''}${sel === r.k ? ' bp-sel' : ''}${cls || ''}" data-t="${t0}" data-k="${esc(r.k)}" style="--pc:${colour(r.side)}"
      title="${esc(pname(r.side))}: ${esc(nameOf(r.type))}, ${LABEL[r.ev]} at ${r.ts.map(fmt).join(', ')}${r.ev === 'unknown' ? ' (it left its queue and nothing came of it: canceled, or its factory was lost)' : ''}. Click to watch from here.">
      <img alt="" src="${icon(r.type, r.side)}"><span class="bp-n">${esc(nameOf(r.type))}${n > 1 ? `<em>×${n}</em>` : ''}<small>${esc(short(r.side))}</small></span>
      <span class="bp-tm">${when}<small>${LABEL[r.ev]}</small></span></div>`;
  }
  function drawHist(force) {
    const X = Replay.index, feed = el.querySelector('.bp-feed');
    if (!X || !X.ready) {
      const h = `<p class="bp-wait">Reading the replay… ${Math.round(((X && X.progress) || 0) * 100)}%</p>`;
      if (feed._h !== h) { feed._h = h; feed.innerHTML = h; }
      return;
    }
    groups = rowsAt(Replay.clock, null, (e) => (F.side < 0 || e.side === F.side) && (!F.bld || e.kind === 'bld'));
    const key = [groups.length, groups.length && groups[groups.length - 1].ts.length, F.side, F.bld, F.free, sel].join('|');
    if (!force && key === keyH) { drawFollow(); return; }
    keyH = key;
    // Not following: the row being read stays where it is on the screen.
    let anchor = null;
    if (!follow) for (const r of feed.children) if (r.offsetTop + r.offsetHeight > feed.scrollTop) { anchor = { k: r.dataset.k, d: r.offsetTop - feed.scrollTop }; break; }
    if (sel) anchor = { k: sel, d: (anchor && anchor.k === sel ? anchor.d : null) };
    feed.innerHTML = groups.length ? groups.map((r) => rowHtml(r)).join('') : '<p class="bp-wait">Nothing finished yet.</p>';
    feed._h = null;
    ownScroll = true;
    if (follow) feed.scrollTop = feed.scrollHeight;
    else if (anchor) {
      const r = [...feed.children].find((x) => x.dataset.k === anchor.k);
      if (r) feed.scrollTop = r.offsetTop - (anchor.d == null ? feed.clientHeight / 2 : anchor.d);
    }
    if (seenGroups > groups.length) seenGroups = groups.length;   // (scrubbed back)
    drawFollow();
  }
  function tick() {
    if (!wanted()) { off(); return; }
    if (!el) build();
    if (g !== G) {   // (a new replay, or the same one made again by a seek backward: the panel's state stays)
      if (!g || Replay.seeks <= 1) { follow = true; sel = null; open = -1; F.side = -1; seenGroups = 0; picks = null; }
      g = G; keyH = ''; el.querySelector('.bp-chips')._done = false;
    }
    show(true);
    const chips = el.querySelector('.bp-chips');
    if (!chips._done && G.teams.length) { chips._done = true; drawChips(); }
    const now = performance.now();
    if (now - at < 250) return;
    at = now;
    drawPlayers(); drawNow(); drawHist(false);
    if (cmp) drawCompare(false);
  }

  // Compare: the build orders side by side, in 30 s bands of match time.
  const BAND = 30;
  function compare() { if (cmp) closeCompare(); else if (on) openCompare(); }
  function openCompare() {
    cmp = document.createElement('div');
    cmp.id = 'bpCompare';
    cmp.setAttribute('role', 'dialog'); cmp.setAttribute('aria-label', 'Compare build orders');
    document.body.appendChild(cmp);
    cmp.addEventListener('click', (e) => {
      if (e.target.closest('.bp-x')) { closeCompare(); return; }
      const r = e.target.closest('[data-t]');
      if (r) { sel = r.dataset.k; Replay.jump(+r.dataset.t); drawCompare(true, true); drawHist(true); }
    });
    cmp.addEventListener('change', (e) => {
      if (e.target.matches('.bp-full')) { full = e.target.checked; drawCompare(true, true); }
      const s = e.target.closest('[data-pick]');
      if (s) { picks[+s.dataset.pick] = +s.value; drawCompare(true, true); }
    });
    const b = document.querySelector('#rpBar .rp-compare'); if (b) b.setAttribute('aria-pressed', 'true');
    drawCompare(true, true);
  }
  function closeCompare() {
    if (cmp) cmp.remove();
    cmp = null; cmpKey = '';
    const b = document.querySelector('#rpBar .rp-compare'); if (b) b.setAttribute('aria-pressed', 'false');
  }
  addEventListener('keydown', (e) => { if (cmp && e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); closeCompare(); } }, true);
  function drawCompare(force, scroll) {
    const X = Replay.index, clock = Replay.clock, all = order();
    if (!picks) { const a = all.find((i) => G.teams[i].ally === 0), b = all.find((i) => G.teams[i].ally !== G.teams[all[0]].ally); picks = [a == null ? all[0] : a, b == null ? all[1] : b]; }
    const cols = all.length <= MAXCOLS ? all : picks.slice();
    // Each event goes in its own band first, then repeats within a band are grouped. The key counts events, not rows, so
    // a row that gains an event (×2 → ×3) is drawn again.
    const end = full ? Infinity : clock;
    const per = cols.map((side) => rowsAt(end, null, (e) => e.side === side, BAND, clock));
    let shown = 0;
    for (const L of per) for (const r of L) for (const t of r.ts) if (t <= clock + 1e-3) shown++;
    const key = [X && X.ready, full, cols.join(','), Math.floor(clock / BAND), shown, per.map((L) => L.length).join(','), sel].join('|');
    if (!force && key === cmpKey) return;
    cmpKey = key; draws++;
    const nb = Math.floor(((X && X.tEnd) || clock) / BAND), cur = Math.floor(clock / BAND);
    const gridCols = '72px ' + cols.map((s, k) => (k && G.teams[s].ally !== G.teams[cols[k - 1]].ally ? '10px ' : '') + 'minmax(0, 1fr)').join(' ');
    const cell = (k, html) => (k && G.teams[cols[k]].ally !== G.teams[cols[k - 1]].ally ? '<div class="bp-div"></div>' : '') + html;
    const pickers = all.length > MAXCOLS ? `<span class="bp-picks">${[0, 1].map((p) => `<select data-pick="${p}" aria-label="Player ${p + 1}">${all.map((i) => `<option value="${i}"${picks[p] === i ? ' selected' : ''}>${esc(pname(i))} (Team ${G.teams[i].ally + 1})</option>`).join('')}</select>`).join(' <i>vs</i> ')}</span>` : '';
    let bands = '';
    if (X && X.ready) for (let b = 0; b <= Math.max(nb, cur); b++) {
      const lists = per.map((L) => L.filter((r) => Math.floor(r.ts[0] / BAND) === b));
      if (!lists.some((l) => l.length) && b !== cur) continue;
      const fut = b * BAND > clock;
      bands += `<div class="bp-band${b === cur ? ' bp-cur' : ''}${fut ? ' bp-fut' : ''}" style="grid-template-columns:${gridCols}"${b === cur ? ' data-cur' : ''}>
        <div class="bp-bt">${fmt(b * BAND)}${b === cur ? `<small>now ${fmt(clock)}</small>` : ''}</div>
        ${lists.map((l, k) => cell(k, `<div class="bp-col">${l.map((r) => rowHtml(r, r.ts[0] > clock + 1e-3 ? ' bp-later' : '')).join('')}</div>`)).join('')}</div>`;
      if (b === cur && !full) break;
    }
    else bands = `<p class="bp-wait">Reading the replay… ${Math.round(((X && X.progress) || 0) * 100)}%</p>`;
    const heads = cols.map((i, k) => cell(k, `<div class="bp-ch" style="--pc:${colour(i)}"><b>${esc(pname(i))}</b><small>${G.teams[i].faction === 'soviets' ? 'Soviets' : 'Allies'} · Team ${G.teams[i].ally + 1} · ${money(G.teams[i].credits)}</small>
      <div class="bp-cnow">${making(G.teams[i]).map((m) => tile(m, i)).join('') || '<span class="bp-idle">idle</span>'}</div></div>`)).join('');
    const body = cmp.querySelector('.bp-cbody'), keepTop = body && !scroll ? body.scrollTop : null;
    cmp.innerHTML = `<header class="bp-ctop"><b>Build orders</b><small>aligned by match time · 30 s bands · click a row to pause there</small>${pickers}
        <label class="bp-tog"><input type="checkbox" class="bp-full"${full ? ' checked' : ''}> Show full match</label><button type="button" class="bp-x" aria-label="Close">✕</button></header>
      <div class="bp-chead" style="grid-template-columns:${gridCols}"><div class="bp-bt">Time<small class="bp-livetag">● now</small></div>${heads}</div>
      <div class="bp-cbody">${bands}</div>`;
    const nb2 = cmp.querySelector('.bp-cbody');
    if (keepTop != null) nb2.scrollTop = keepTop;
    else { const c = nb2.querySelector('[data-cur]'); if (c) nb2.scrollTop = Math.max(0, c.offsetTop - nb2.clientHeight + c.offsetHeight + 8); }
  }
  return {
    wanted, tick, off, compare,
    get on() { return on; },
    // for tests: the history rows as text, and the raw events up to the clock
    rowsText: () => (el ? [...el.querySelectorAll('.bp-feed .bp-row')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()) : []),
    eventsAt: (t) => rowsAt(t == null ? Replay.clock : t).map((r) => [r.side, r.type, r.ev, r.ts.join(',')].join(' ')),
    // Compare as drawn (tests): each band's start and its rows as [key side:type:first time, count, drawn as later]
    compareRows: () => (cmp ? [...cmp.querySelectorAll('.bp-band')].map((b) => ({ t: b.querySelector('.bp-bt').firstChild.textContent,
      rows: [...b.querySelectorAll('.bp-row')].map((r) => [r.dataset.k, r.querySelector('.bp-n em') ? +r.querySelector('.bp-n em').textContent.slice(1) : 1, r.classList.contains('bp-later')]) })) : []),
    get compareDraws() { return draws; },
    get follow() { return follow; },
    set maxCols(v) { MAXCOLS = v; cmpKey = ''; },   // (tests: the two-player comparison on a smaller battle)
  };
})();
