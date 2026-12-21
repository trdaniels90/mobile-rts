'use strict';
// Anonymous match reports and the leaderboard, kept on Supabase (see supabase/schema.sql).
// A match is saved when it starts (a random id, side, difficulty and a random id for this
// device), kept alive by a heartbeat while it runs, and finished with the result and the
// debrief's numbers. None of it may ever get in the way of the game: every call is wrapped,
// times out quickly and fails silently, so offline play is exactly as before.
// The Supabase project, shared with player profiles (profile.js).
const SUPABASE = {
  url: 'https://yorrgemlhoxbxvyvzcwe.supabase.co/',
  key: 'sb_publishable_FkCzdcgsEyqNy_UwmajBiQ_kp8V2Vi6',   // the public key: only allows what the table rules allow
};
const Report = (() => {
  const API = SUPABASE.url + 'rest/v1/', KEY = SUPABASE.key;
  const TIMEOUT = 5000, BEAT = 60 * 1000;
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

  function uuid() {
    try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (_) {}
    let b;
    try { b = crypto.getRandomValues(new Uint8Array(16)); } catch (_) { b = Array.from({ length: 16 }, () => (Math.random() * 256) | 0); }
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (_) {} return null; };
  // Copies run from a computer for development or testing (localhost, a local file) report nothing,
  // so test runs never show up in the stats.
  let local = true;
  try { local = location.protocol === 'file:' || /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0)$/.test(location.hostname); } catch (_) {}
  if (typeof window !== 'undefined' && window.RH_BUILD && (window.RH_BUILD.diag || window.RH_BUILD.offline)) local = true;   // (offline: a private preview, build-single-file.py --offline)
  // (diag: the diagnostics build, its own telemetry, diag.js; kept off the stats page)
  let device = store('ps-device');
  if (!device || !UUID.test(device)) { device = uuid(); store('ps-device', device); }

  // One request: resolves to the parsed answer (or true), or null on any failure.
  // keepalive: the request may finish after the page is closed (browsers allow it under 64 KB).
  function post(path, body, parse, keepalive) {
    try {
      if (typeof fetch !== 'function') return Promise.resolve(null);
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = setTimeout(() => { try { ctl && ctl.abort(); } catch (_) {} }, TIMEOUT);
      const json = JSON.stringify(body);
      const headers = { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' };
      // Signed in: the request carries the account, so a match started now belongs to it.
      const token = typeof Account !== 'undefined' ? Account.token() : null;
      if (token) headers.Authorization = 'Bearer ' + token;
      return fetch(API + path, {
        method: 'POST', signal: ctl ? ctl.signal : undefined, keepalive: !!keepalive && json.length < 60000,
        headers,
        body: json,
      }).then((r) => (!r.ok ? null : parse ? r.json() : true))
        .catch(() => null)
        .then((v) => { clearTimeout(timer); return v; });
    } catch (_) { return Promise.resolve(null); }
  }

  let match = null;   // { id, row, saved: promise of true/null, ended }
  const insert = (m) => post('matches', m.row);
  // mode: 'skirmish' against the computer, or 'pvp' online, with the opponent's name.
  // Errors during a match (the main loop catches them so the game keeps going): the first few
  // distinct ones, with how often each came back, go into the match's stats so a freeze or glitch
  // a player reports can be traced to the line that broke.
  let errs = [];
  function oops(where, e) {
    try {
      const msg = String((e && e.message) || e).slice(0, 200);
      const old = errs.find((x) => x.where === where && x.msg === msg);
      if (old) { old.n++; return; }
      if (errs.length >= 6) return;
      const stack = String((e && e.stack) || '').split('\n').slice(0, 6).map((l) => l.trim().replace(/^.*\/(src\/)/, '$1')).join(' | ').slice(0, 600);
      try { crumb('err ' + where + ': ' + msg); } catch (_) {}
      errs.push({ where, msg, stack, t: G ? Math.round(G.t) : null, n: 1, v: typeof VERSION === 'string' ? VERSION : null });
      try { console.error('[' + where + ']', e); } catch (_) {}
    } catch (_) {}
  }
  try {
    window.addEventListener('error', (ev) => oops('window', ev.error || ev.message));
    window.addEventListener('unhandledrejection', (ev) => oops('promise', ev.reason));
  } catch (_) {}
  function start(side, difficulty, mode = 'skirmish', opponent = null) {
    errs = [];
    try {
      quit();
      if (local) return;
      const row = { id: uuid(), device_id: device, mode, side, difficulty, version: typeof VERSION === 'string' ? VERSION : null };
      if (opponent) row.opponent = String(opponent).slice(0, 20);
      match = { id: row.id, row, ended: false };
      match.saved = insert(match);
      crumbs = []; crumb('start ' + mode);
    } catch (_) {}
  }
  // A saved skirmish continued: carry on its match rather than start another, so one game is one
  // match however often it is saved and continued (and its play time counts once). The insert makes
  // sure the match exists (it may have started offline); if it already does, it is refused, which
  // is fine.
  // Also a saved online co-op battle continued on the phone that played it (mode 'pve', opponent: teammates).
  function resume(id, side, difficulty, mode = 'skirmish', opponent = null) {
    errs = [];
    try {
      if (!id || !UUID.test(id)) return start(side, difficulty, mode, opponent);
      quit();
      if (local) return;
      const row = { id, device_id: device, mode, side, difficulty, version: typeof VERSION === 'string' ? VERSION : null };
      if (opponent) row.opponent = String(opponent).slice(0, 20);
      match = { id, row, ended: false };
      match.saved = insert(match).then(() => true);
      crumbs = []; crumb('resume ' + mode);
    } catch (_) {}
  }
  function finish(result, seconds, stats) {
    const m = match;
    if (!m || m.ended) return Promise.resolve(null);
    m.ended = true;
    m.endedAt = Date.now(); saveCrumb(true);
    const send = () => post('rpc/match_end', { p_id: m.id, p_device: device, p_result: result, p_duration: Math.max(0, Math.round(seconds || 0)), p_stats: stats || null });
    // Started offline? Save the start now, so the result still counts.
    return (m.done = m.saved.then((ok) => (ok ? send() : insert(m).then((ok2) => (ok2 ? send() : null)))));
  }
  // The end-of-game numbers: both sides' stats and the debrief's log (without the graph if it is too big).
  // Everything the debrief shows: the player's surviving units with kills sit beside the fallen ones,
  // and unit names come along so the stats page can show them.
  function stats() {
    const alive = unitsOf(G.me).filter((u) => u.kills).map((u) => ({ type: u.type, faction: u.faction, kills: u.kills, worth: u.killWorth, born: u.born, died: null }));
    const names = {};
    const fallen = G.log.fallen.filter((u) => u.team === G.me).map(({ team, ...u }) => u);   // this device's side, as the stats page expects
    for (const u of alive.concat(fallen)) names[u.type] = UNIT_DEFS[u.type].name;
    const out = { player: G.me, teams: G.teams.map((t) => ({ faction: t.faction, ai: t.isAI, ally: t.ally, style: t.isAI ? t.style || null : undefined, waves: t.waves || 0, stats: t.stats, ...(t.isAI ? { exp2: t.exp2, evac: t.evac } : null) })),
      log: { samples: G.log.samples, events: G.log.events, fallen, alive, waves: G.log.waves }, names, map: G.mapId || null };
    if (errs.length) out.errors = errs;
    if (G.mapViewUsed) out.mapView = true;
    if (G.log.pt) out.pt = G.log.pt;   // (the private playtest record, rank.js)   // the owner's whole-map view was on (ui.js): not a fair game
    // Team battles: sides per alliance (2 for 2 v 2 and co-op, 3 for 3 v 3 and 3 v AI), so boards can tell them apart.
    if (G.teams.length > 2) out.size = G.teams.filter((t) => t.ally === G.teams[G.me].ally).length;
    // Online: the battle's id, the same on every phone in it, so the co-op board shows a team's win once.
    try { const b = typeof Net !== 'undefined' && Net.lobby && Net.role && Net.lobby.match; if (b) out.battle = String(b).slice(0, 64); } catch (_) {}
    try { const n = typeof Net !== 'undefined' && Net.netStats(); if (n) out.net = n; } catch (_) {}
    try { const f = frameStats(); if (f) out.frames = f; } catch (_) {}
    try { out.settings = settings(); } catch (_) {}
    return fit(out);
  }
  // The database refuses stats over 100,000 bytes as it stores them (jsonb text puts a space after every ':' and
  // ','), and an hour-long battle went over (match c723a785 kept nothing). Trim, least missed first, until it fits.
  const STATS_MAX = 92000;
  function size(o) { const s = JSON.stringify(o); return s.length + (s.match(/[:,]/g) || []).length; }
  function fit(out) {
    const L = out.log, F = out.frames;
    const steps = [
      () => { if (F && F.minutes.some((m) => m.lf.length)) { F.minutes.forEach((m) => { m.lf = []; }); return true; } },   // long-frame details
      () => { if (L.samples && L.samples.length > 40) { L.samples = L.samples.filter((_, i) => i % 2 === 0); return true; } },   // a coarser graph
      () => {   // the fallen with fewest kills (the debrief's lists keep the best)
        const all = L.fallen.concat(L.alive);
        if (all.length <= 20) return;
        const cut = all.map((u) => u.kills).sort((a, b) => a - b)[Math.floor(all.length / 4)];
        const n = L.fallen.length;
        L.fallen = L.fallen.filter((u) => u.kills > cut);
        if (L.fallen.length === n) L.fallen = L.fallen.sort((a, b) => b.kills - a.kills).slice(0, Math.ceil(n * 0.75));
        out.trimmed = true;
        return L.fallen.length < n;
      },
      () => { if (out.net && out.net.minutes) { delete out.net.minutes; return true; } },
      () => { if (F && F.minutes.some((m) => m.dp)) { F.minutes.forEach((m) => { delete m.dp; }); return true; } },   // drawing parts' averages (the slowest frame's stay): after the graph and the fallen, as they tell where an
      // ordinary frame's time goes (2026.11.24.1: a 38-minute match lost them at 76 KB)
      () => { if (F) { delete out.frames; return true; } },
      () => { if (L.samples) { delete L.samples; return true; } },
      () => { if (L.events.length > 50) { L.events = L.events.slice(-50); return true; } },
    ];
    for (const step of steps) {
      while (size(out) > STATS_MAX) if (!step()) break;
      if (size(out) <= STATS_MAX) break;
    }
    return out;
  }
  // How smoothly the battle ran on this device, per minute of battle: frames per second, frames over 50 and 100 ms
  // (stutters), the worst frame, the average time a frame spent in the simulation and in drawing, camera jumps
  // (more than half a screen in one frame, as from a minimap tap), frames with ground still painting on screen
  // (art.js makeGround, the stand-in colours), and units alive. Kept in G.perf, so a saved game keeps its minutes.
  // Freezes (`fz`): frames that came 0.4 s or more after the one before, also while loading (`st` 'load': the
  // Deploying forces card) or paused, none hidden in the minutes (they leave out gaps over a second, as a pause looks
  // the same); not when the phone was locked or the app put away in between. `load`: how long the card held the
  // battle (`full`: LOAD_MAX ran out first).
  let frameAt = 0, prev = null, hidAt = 0, gWas = null;
  try { document.addEventListener('visibilitychange', () => { hidAt = performance.now(); }); } catch (_) {}
  function noteFrame(now, upd, drw, camJump, other, state, load) {
    try {
      const gap = (now - frameAt) / 1000, away = hidAt > frameAt || gWas !== G;
      frameAt = now; gWas = G;
      // This frame's parts. A long gap before this frame was spent in the previous frame's work (or outside the
      // game's code after it), so long frames are put down to `prev`.
      const gm = G && G.ground ? G.ground.ms || 0 : 0;
      const cur = { upd, drw, gnd: gm, spr: typeof spriteMs === 'number' ? spriteMs : 0, sprN: typeof spriteN === 'number' ? spriteN : 0,
        oth: other || 0, tiles: G && G.ground ? G.ground.made || 0 : 0, dp: drw > 100 && typeof drawParts === 'object' ? { ...drawParts } : null, ge: glEv() };
      const p = prev; prev = cur;
      if (!G || G.over) return;
      const P = G.perf || (G.perf = { min: [] });
      if (load && !P.load) P.load = load;
      if (gap >= 0.4 && p && !away && !document.hidden) {
        if (!P.fz) P.fz = [];
        P.fzN = (P.fzN || 0) + 1; P.fzMs = (P.fzMs || 0) + Math.round(gap * 1000);
        if (P.fz.length < 8) {
          const r = (v) => Math.round(v);
          P.fz.push({ t: r(G.t), st: state || '', gap: r(gap * 1000), upd: r(p.upd), drw: r(p.drw), gnd: r(p.gnd), spr: r(p.spr), sprN: p.sprN, oth: r(p.oth),
            tiles: p.tiles, miss: G.ground ? G.ground.missing || 0 : 0, gl: typeof GLR === 'object' && GLR && GLR.on ? 1 : 0, dp: p.dp ? partsOf(p.dp, 1) : undefined, ge: p.ge || undefined });
        }
      }
      if (state || G.paused || G.hold || G.boot || gap > 1 || document.hidden) return;   // a gap over a second is a pause
      const i = Math.min(180, Math.floor(G.t / 60));
      const m = P.min[i] || (P.min[i] = { m: i, f: 0, ft: 0, slow: 0, long: 0, worst: 0, upd: 0, drw: 0, jumps: 0, wait: 0, units: 0 });
      m.f++; m.ft += gap; m.upd += upd; m.drw += drw;
      // The worst of each part, the ground's share of drawing and the tiles it finished: a stutter none of these
      // explains happened outside the game's own code (the browser collecting memory, or putting the frame on screen).
      m.wu = Math.max(m.wu || 0, upd); m.wd = Math.max(m.wd || 0, drw); m.wg = Math.max(m.wg || 0, gm); m.wo = Math.max(m.wo || 0, other || 0);
      m.gnd = (m.gnd || 0) + gm; m.tiles = (m.tiles || 0) + cur.tiles;
      // Drawing by part (art.js drawParts): the minute's totals (averaged in frameStats) and its slowest drawing frame.
      if (typeof drawParts === 'object') {
        const t = m.dp || (m.dp = {});
        for (const k in drawParts) t[k] = (t[k] || 0) + drawParts[k];
        if (drw > (m.dwT || 0)) { m.dwT = drw; m.dw = { ...drawParts, t: Math.round(G.t) }; }
      }
      const pk = G.ground && G.ground.peak;   // the ground's worst single steps: a tile's pixels put in, its scenery, one mark
      if (pk) { m.gp = Math.max(m.gp || 0, pk.put); m.gd = Math.max(m.gd || 0, pk.dec); if (pk.mark > (m.gm || 0)) { m.gm = pk.mark; m.gmk = pk.mk; } }
      if (G.ground && G.ground.blocky) m.blk = (m.blk || 0) + 1;
      // The drawing resolution (pixels a CSS pixel: ui.js autoRes steps it down when frames run slow) and the zoom, the lowest of each
      // in the minute (owner's co-op 24a2bd9e: 17 fps on an iPad with 800 trees in view, and neither was known).
      try {
        const cv = document.getElementById('game'), res = cv && cv.clientWidth ? +(cv.width / cv.clientWidth).toFixed(2) : null, z = window.__ps ? +window.__ps.cam.z.toFixed(2) : null;
        if (res && !(m.res <= res)) m.res = res;
        if (z && !(m.z <= z)) m.z = z;
      } catch (_) {}
      if (gap > 0.1 && p) {
        const mine = p.upd + p.drw + p.oth;
        if (gap * 1000 - mine > 50) m.lx = (m.lx || 0) + 1;   // long frames mostly outside the game's code
        // The first few long frames of each minute, part by part (ms): gap, simulation, draw (of which the ground,
        // and new sprites made and how many), sidebar and radar, tiles finished, units alive.
        if (!m.lf) m.lf = [];
        if (m.lf.length < 4) {
          const r = (v) => Math.round(v);
          m.lf.push({ t: r(G.t), gap: r(gap * 1000), upd: r(p.upd), drw: r(p.drw), gnd: r(p.gnd), spr: r(p.spr), sprN: p.sprN, oth: r(p.oth), tiles: p.tiles,
            units: G.entities.filter((e) => e.alive && e.kind === 'unit').length });
        }
      }
      if (gap > 0.05) m.slow++;
      if (gap > 0.1) m.long++;
      m.worst = Math.max(m.worst, gap * 1000);
      if (camJump) m.jumps++;
      // WebGL's parts (gl.js listEnd, CPU ms: rec the frame handed over, light the light pass, over what goes over it), the
      // GPU's own time where the browser has a timer (gl.js R.gpuMs), and the light layer's scale (gl.js lightScale).
      if (typeof GLR === 'object' && GLR && GLR.lit && GLR.ms) {
        const q = m.q || (m.q = { n: 0, rec: 0, light: 0, over: 0, wr: 0, wl: 0, wv: 0, gn: 0, gpu: 0, wg: 0, ls: 0, calls: 0, quads: 0, rs: 0 });
        q.calls += GLR.calls || 0; q.quads += GLR.quads || 0; q.rs += GLR.rs || 1;   // (WebGL draw calls and pictures a frame; the frame's scale, gl.js frameTick)
        q.n++; q.rec += GLR.ms.rec; q.light += GLR.ms.light; q.over += GLR.ms.over; q.ls += GLR.lightScale || 1;
        q.wr = Math.max(q.wr, GLR.ms.rec); q.wl = Math.max(q.wl, GLR.ms.light); q.wv = Math.max(q.wv, GLR.ms.over);
        if (GLR.gpuMs != null) { q.gn++; q.gpu += GLR.gpuMs; q.wg = Math.max(q.wg, GLR.gpuMs); }
      }
      if (G.ground && G.ground.missing) m.wait++;
      if (!m.units) m.units = G.entities.filter((e) => e.alive && e.kind === 'unit').length;
    } catch (_) {}
  }
  // What WebGL handed the GPU in this frame (gl.js R.ev), taken and emptied; null when nothing.
  function glEv() {
    const ev = typeof GLR === 'object' && GLR && GLR.ev;
    if (!ev) return null;
    let any = false; const o = {};
    for (const k in ev) { if (ev[k]) { any = true; o[k] = k.endsWith('MB') ? Math.round(ev[k] * 10) / 10 : Math.round(ev[k]); } ev[k] = 0; }
    return any ? o : null;
  }
  // Drawing parts as ms (one decimal), counts (nTree, nUnit, nFx) whole; `n` frames to average over.
  function partsOf(p, n) {
    if (!p) return null;
    const o = {};
    for (const k in p) {
      if (k === 't') continue;
      const v = /^n[A-Z]/.test(k) ? Math.round(p[k] / n) : +(p[k] / n).toFixed(1);
      if (v) o[k] = v;   // (zeros left out)
    }
    return o;
  }
  function frameStats() {
    if (!G || !G.perf) return null;
    let sc = {};
    try { sc = { cores: navigator.hardwareConcurrency || null, w: innerWidth, h: innerHeight, dpr: devicePixelRatio || 1 }; } catch (_) {}
    try { if (typeof GLR === 'object' && GLR && GLR.liteN) sc.liteN = GLR.liteN; } catch (_) {}   // (times gl.js went to its lighter light)
    try { if (typeof GLR === 'object' && GLR && GLR.gpu) sc.gpu = GLR.gpu; } catch (_) {}   // (the graphics chip's name, as the browser gives it)
    try { if (typeof GLR === 'object' && GLR && GLR.rsDown) sc.rsDown = GLR.rsDown; } catch (_) {}   // (gl.js frameTick: when the HD frame stepped down)
    try { sc.gl = typeof GLR === 'object' && GLR && GLR.on ? 1 : 0; if (GLR.crashed || GLR.crashedAt()) sc.glCrash = GLR.crashedAt() || 1; } catch (_) {}
    // WebGL lost during play (gl.js `lose`): game time, why, how many times; `before` if it went in an earlier battle on this page
    try { const L = typeof GLR === 'object' && GLR && GLR.lost; if (L) sc.glLost = L.match && L.match === (match && match.id) ? { t: L.t, why: L.why, n: L.n } : { before: 1, why: L.why }; } catch (_) {}
    if (G.perf.load) sc.load = G.perf.load;
    if (G.perf.fzN) { sc.fzN = G.perf.fzN; sc.fzMs = G.perf.fzMs; sc.fz = G.perf.fz; }
    return { ...sc, minutes: G.perf.min.filter(Boolean).map((m) => ({ m: m.m, fps: m.ft ? Math.round(m.f / m.ft) : null, slow: m.slow, long: m.long,
      worst: Math.round(m.worst), upd: +(m.upd / m.f).toFixed(1), drw: +(m.drw / m.f).toFixed(1), jumps: m.jumps, wait: m.wait, units: m.units,
      wu: Math.round(m.wu || 0), wd: Math.round(m.wd || 0), wg: Math.round(m.wg || 0), wo: Math.round(m.wo || 0), gnd: +((m.gnd || 0) / m.f).toFixed(1), tiles: m.tiles || 0, lx: m.lx || 0, lf: m.lf || [],
      gp: Math.round(m.gp || 0), gd: Math.round(m.gd || 0), gm: Math.round(m.gm || 0), gmk: m.gmk || '', blk: m.blk || 0,
      res: m.res, z: m.z, dp: partsOf(m.dp, m.f), dw: m.dw ? { ...partsOf(m.dw, 1), t: m.dw.t } : null,
      gq: m.q && m.q.n ? { rec: +(m.q.rec / m.q.n).toFixed(1), light: +(m.q.light / m.q.n).toFixed(1), over: +(m.q.over / m.q.n).toFixed(1),
        wr: Math.round(m.q.wr), wl: Math.round(m.q.wl), wv: Math.round(m.q.wv), ls: +(m.q.ls / m.q.n).toFixed(2),
        calls: Math.round(m.q.calls / m.q.n), quads: Math.round(m.q.quads / m.q.n), rs: +(m.q.rs / m.q.n).toFixed(2),
        gpu: m.q.gn ? +(m.q.gpu / m.q.gn).toFixed(1) : null, wg: m.q.gn ? Math.round(m.q.wg) : null } : undefined })) };
  }
  function end(won) {
    try { return finish(won ? 'win' : 'loss', G.over ? G.over.t : G.t, stats()); } catch (_) { return Promise.resolve(null); }
  }
  // Leaving a match before it is decided (Quit mission, or a new mission from the pause menu),
  // with the debrief numbers so far.
  // A co-op battle saved to be continued: stop following it without a result (resume picks it up again).
  function park() {
    try { if (match && !match.ended) { progress(true); saveCrumb(false); match = null; } } catch (_) {}
  }
  function quit() {
    try {
      if (!match || match.ended) return;
      let s = null;
      try { s = stats(); } catch (_) {}
      finish('quit', G ? G.t : 0, s);
    } catch (_) {}
  }
  // The heartbeat lets the stats page count who is playing right now. It carries the debrief numbers
  // so far, so a match the app is closed on keeps them up to its last minute; leaving the app sends
  // one straight away.
  function progress(keepalive) {
    try {
      if (!match || match.ended || !G || G.over) return;
      const m = match, t = Math.round(G.t);
      let s = null;
      try { s = stats(); } catch (_) {}
      m.saved.then((ok) => { if (ok && !m.ended) post('rpc/match_progress', { p_id: m.id, p_device: device, p_duration: t, p_stats: s }, false, keepalive); });
    } catch (_) {}
  }
  setInterval(() => { try { if (!document.hidden) progress(false); } catch (_) {} }, BEAT);
  try { document.addEventListener('visibilitychange', () => { try { if (document.hidden) progress(true); } catch (_) {} }); } catch (_) {}

  // The name for the leaderboard, kept on this device. Resolves true when it reached the server.
  function submitName(name) {
    try {
      name = String(name || '').trim().slice(0, 20);
      if (!name || (G && G.mapViewUsed)) return Promise.resolve(false);   // map view on: kept off the leaderboard
      store('ps-name', name);
      const m = match;
      if (!m || !m.done) return Promise.resolve(false);
      return m.done.then((ok) => (ok ? post('rpc/match_name', { p_id: m.id, p_device: device, p_name: name }) : null)).then(Boolean);
    } catch (_) { return Promise.resolve(false); }
  }
  // A win's leaderboard score; the same sum as match_score in supabase/schema.sql (change both):
  // 10 a kill, 50 a building destroyed, 1 per 100 ore, plus a speed bonus of 5000 that shrinks
  // with time, all times the difficulty.
  function score(stats, seconds, difficulty) {
    const base = (stats.killed || 0) * 10 + (stats.bldKilled || 0) * 50 + (stats.harvested || 0) / 100 + 5000 * Math.exp(-Math.max(0, Math.round(seconds || 0)) / 900);
    return Math.round(base * (difficulty === 'hard' ? 1.5 : difficulty === 'easy' ? 0.5 : 1));
  }
  // Co-op: the team's numbers, every player's side added up (the same sum as team_score in schema.sql).
  function teamStats() {
    const t = { killed: 0, bldKilled: 0, harvested: 0 };
    for (const x of G.teams) if (!x.isAI) for (const k in t) t[k] += x.stats[k] || 0;
    return t;
  }
  // Leaderboard rows for a mode ('skirmish', or 'pve' for online co-op), or null when offline.
  function board(mode) {
    return post('rpc/get_leaderboard', { p_mode: mode || 'skirmish', p_limit: 5 }, true).then((v) => (Array.isArray(v) ? v : null));
  }
  // The online 1 v 1 ratings, best first (supabase/record.sql rating_board), or null when offline.
  function ratings() {
    return post('rpc/rating_board', { p_limit: 20 }, true).then((v) => (Array.isArray(v) ? v : null));
  }
  // Signed in: link this phone's matches that belong to nobody yet to the account (see claim_device).
  function claim() { return local ? Promise.resolve(null) : post('rpc/claim_device', { p_device: device }, true); }
  // The name for the leaderboard: the commander name of a signed-in player, else the last one typed here.
  const name = () => (typeof Account !== 'undefined' && Account.name) || store('ps-name') || '';
  // The black box (2026.11.20.4): a tester's PC (RTX 5080, Windows app) went black a minute into battles, before the first
  // beat, and left nothing. While a match runs, its last moments (events, the frame's state) are kept in localStorage every
  // second with open: true, set false when the page is hidden or closed. Found open at launch, the page died: it is sent
  // to the match's row (rpc/match_crash, stats.crash) with the Windows app's own crash log (desktop/main.js), if any.
  let crumbs = [], crumbAt = 0;
  // The device's drawing settings, in the match's stats and its black box (owner, 2026-12-02: to know what each tester ran).
  // hd: HD chosen; hdSprites: HD sprites this battle (phones: not in battles of more than two sides); hdGround; gl: WebGL on;
  // vis: unit visibility; fps: 60 or 30; roomy: the game took the device for a computer (more memory kept).
  function settings() {
    const ls = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
    return { hd: typeof HD === 'object' ? !!HD.on : null, hdSprites: typeof SpriteSheets === 'object' ? !!SpriteSheets.hd : null,
      hdGround: typeof HD === 'object' ? !!HD.ground : null, gl: typeof GLR === 'object' && GLR ? !!GLR.on : null,
      vis: typeof UNITVIS === 'object' ? UNITVIS.mode : null, fps: ls('rh-full60') === '1' ? 60 : 30,
      roomy: typeof GROUND_ROOMY !== 'undefined' ? !!GROUND_ROOMY : null };
  }
  function crumb(what) {
    try {
      crumbs.push([G ? Math.round(G.t * 10) / 10 : null, String(what).slice(0, 120)]);
      if (crumbs.length > 24) crumbs.shift();
      saveCrumb(true);
    } catch (_) {}
  }
  // After the match ends the box is still kept (2026-12-16): it used to stop with open: true still in it, so every
  // finished match the app was then closed on came back as a crash at the next launch (21 of the owner's 22 "crashes",
  // most of the phones'). Now it says when the match ended (`after`: seconds since), so a page that dies on the debrief
  // or the menu is still caught and told apart from one that died in battle.
  function saveCrumb(open) {
    try {
      if (!match) return;
      const g = typeof GLR === 'object' && GLR ? GLR : {};
      let mem = null; try { mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : null; } catch (_) {}
      const c = { id: match.id, v: typeof VERSION === 'string' ? VERSION : null, at: Date.now(), open: open && !document.hidden, t: G ? Math.round(G.t) : null,
        gl: g.on ? 1 : 0, lit: g.lit ? 1 : 0, glFrames: g.frames || 0, gpu: g.gpu || null, glq: g.quads || 0, glc: g.calls || 0, glms: g.ms || null,
        w: innerWidth, h: innerHeight, dpr: devicePixelRatio || 1, mem, ents: G ? G.entities.length : null, ev: crumbs, set: settings() };
      if (match.ended) c.after = Math.round((Date.now() - (match.endedAt || Date.now())) / 1000);
      store('rh-crumb', JSON.stringify(c));
    } catch (_) {}
  }
  try {
    setInterval(() => saveCrumb(true), 1000);
    addEventListener('pagehide', () => saveCrumb(false));
    document.addEventListener('visibilitychange', () => saveCrumb(!document.hidden));
  } catch (_) {}
  // At launch: the last match's black box, if the page died during it.
  try {
    const last = JSON.parse(store('rh-crumb') || 'null');
    try { localStorage.removeItem('rh-crumb'); } catch (_) {}
    const desk = typeof window !== 'undefined' && window.rhDesktop && window.rhDesktop.crashLog ? window.rhDesktop.crashLog() : Promise.resolve(null);
    Promise.resolve(desk).catch(() => null).then((d) => {
      if (local || !last || !last.id || !UUID.test(last.id)) return;
      if (!last.open && !(d && d.log && d.log.length)) return;
      post('rpc/match_crash', { p_id: last.id, p_device: device, p_crash: { ...last, desktop: d || undefined, glNow: typeof GLR === 'object' && GLR ? { on: GLR.on, crashed: !!GLR.crashed } : null } });
    });
  } catch (_) {}
  return { crumb, start, resume, park, end, quit, get device() { return device; }, oops, noteFrame, get errors() { return errs; }, submitName, board, ratings, claim, score, teamStats, get name() { return name(); }, get matchId() { return match && match.id; } };
})();

// The leaderboard page, on the same paper as What's New, and the name box in the debrief.
const Leaderboard = (() => {
  // One tab per kind of match (a PvP board can slot in here later).
  const MODES = [{ key: 'skirmish', label: 'Vs computer', intro: 'The five best scores against the computer at each difficulty, hardest first. A win scores 10 points a kill, 50 a building destroyed and 1 per 100 ore, plus a speed bonus of up to 5,000 that shrinks the longer the battle runs, times 1.5 on Hard and 0.5 on Easy. Each commander\'s best score at each difficulty counts.' },
    { key: 'pve', label: 'Co-op', team: true, intro: 'Online co-op, two players against two computers: the five best teams at each difficulty, hardest first. The team scores together, the same way as against the computer (10 a kill, 50 a building, 1 per 100 ore, the speed bonus, times the difficulty). Either teammate can enter a name after a win, and both names appear. Each team\'s best score at each difficulty counts.' },
    { key: 'rated', label: 'Online 1 v 1', rated: true, intro: 'Ratings from online 1 v 1 battles between signed-in players (sign in under Profile). Everyone starts at 1,000; a win takes points from the loser, more for beating a higher-rated player, fewer for beating a lower one. Surrendering or leaving counts as a loss.' }];
  const DIFF = { hard: 'Hard', normal: 'Normal', easy: 'Easy' }, SIDE = { allies: 'Allies', soviets: 'Soviets' };
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  let root = null, mode = MODES[0].key, req = 0;

  function build() {
    root = document.createElement('div');
    root.id = 'board';
    root.hidden = true;
    root.innerHTML = `<div class="fm-book" role="dialog" aria-modal="true" aria-labelledby="boardTitle">
      <header class="fm-top"><span class="fm-brand">Honour Roll</span>
        <div class="fm-tabs">${MODES.length > 1 ? MODES.map((m) => `<button type="button" data-mode="${m.key}">${esc(m.label)}</button>`).join('') : ''}</div>
        <button type="button" class="fm-close" aria-label="Close the leaderboard">✕</button></header>
      <div class="fm-page"><h2 id="boardTitle">Leaderboard</h2><p class="lb-intro"></p><div class="lb-body"></div></div>
    </div>`;
    document.body.appendChild(root);
    root.addEventListener('click', (e) => {
      const t = e.target.closest('[data-mode]');
      if (t) { mode = t.dataset.mode; load(); }
      if (e.target.closest('.lb-retry')) load();
      if (e.target.closest('.fm-close') || e.target === root) close();
    });
    document.addEventListener('keydown', (e) => { if (!root.hidden && e.key === 'Escape') { close(); e.stopPropagation(); } }, true);
  }
  function load() {
    const m = MODES.find((x) => x.key === mode), body = root.querySelector('.lb-body'), my = Report.name.toLowerCase(), n = ++req;
    for (const b of root.querySelectorAll('[data-mode]')) b.setAttribute('aria-current', String(b.dataset.mode === mode));
    root.querySelector('.lb-intro').textContent = m.intro;
    body.innerHTML = '<p class="lb-note">Loading the leaderboard…</p>';
    if (m.rated) {
      const me = (typeof Account !== 'undefined' && Account.name ? Account.name : '').toLowerCase();
      Report.ratings().then((rows) => {
        if (n !== req) return;
        if (!rows) { body.innerHTML = '<p class="lb-note">The leaderboard needs a connection. <button type="button" class="lb-retry">Try again</button></p>'; return; }
        if (!rows.length) { body.innerHTML = '<p class="lb-note">No ratings yet. Sign in under Profile, then play an online 1 v 1 against another signed-in player to be the first.</p>'; return; }
        body.innerHTML = `<div class="lb-scroll"><table class="fm-table lb-table"><thead><tr><th>#</th><th>Commander</th><th>Rating</th><th>Won</th><th>Lost</th></tr></thead><tbody>${rows.map((r) =>
          `<tr${me && String(r.name).toLowerCase() === me ? ' class="lb-me"' : ''}><td>${Number(r.rank)}</td><td>${esc(r.name)}</td><td class="lb-score">${Number(r.rating).toLocaleString('en-US')}</td><td>${Number(r.wins)}</td><td>${Number(r.losses)}</td></tr>`).join('')}</tbody></table></div>`;
      });
      return;
    }
    Report.board(mode).then((rows) => {
      if (n !== req) return;
      if (!rows) { body.innerHTML = '<p class="lb-note">The leaderboard needs a connection. <button type="button" class="lb-retry">Try again</button></p>'; return; }
      if (!rows.length) { body.innerHTML = `<p class="lb-note">No names yet. Win ${m.team ? 'a co-op battle' : 'a mission'} and enter your name in the debrief to be the first.</p>`; return; }
      // Ranks restart at each difficulty, so each gets its own short table.
      const row = (r) => `<tr${my && String(r.player_name).toLowerCase().split(' & ').includes(my) ? ' class="lb-me"' : ''}><td>${Number(r.rank)}</td><td>${esc(r.player_name)}</td><td>${String(r.side || '').split(' & ').map((x) => SIDE[x] || esc(x)).join(' & ')}</td><td class="lb-score">${r.score == null ? '' : Number(r.score).toLocaleString('en-US')}</td><td class="lb-time">${fmt(Number(r.duration_s))}</td><td>${esc(new Date(r.ended_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }))}</td></tr>`;
      const groups = [];
      for (const r of rows) { const g = groups[groups.length - 1]; if (g && g.d === r.difficulty) g.rows.push(r); else groups.push({ d: r.difficulty, rows: [r] }); }
      body.innerHTML = groups.map((g) => `<h4>${DIFF[g.d] || esc(g.d || '')}</h4><div class="lb-scroll"><table class="fm-table lb-table"><thead><tr><th>#</th><th>${m.team ? 'Team' : 'Commander'}</th><th>Side</th><th>Score</th><th>Time</th><th>Date</th></tr></thead><tbody>${g.rows.map(row).join('')}</tbody></table></div>`).join('');
    });
  }
  function open() { if (!root) build(); root.hidden = false; root.querySelector('.fm-page').scrollTop = 0; root.querySelector('.fm-close').focus(); load(); }
  function close() { if (root) root.hidden = true; }

  // After a win: a box in the debrief for the name to go on the board.
  function nameBox(points) {
    const box = document.createElement('form');
    box.className = 'db-name';
    box.innerHTML = `<label for="lbName">${points != null ? `Leaderboard score: ${Number(points).toLocaleString('en-US')}. ` : ''}Your name for the leaderboard</label>
      <div class="db-name-row"><input id="lbName" type="text" placeholder="Commander name" maxlength="20" autocomplete="nickname" enterkeyhint="send" spellcheck="false">
      <button type="submit">Submit</button></div><p class="db-name-msg" role="status"></p>`;
    const input = box.querySelector('input'), btn = box.querySelector('button'), msg = box.querySelector('.db-name-msg');
    input.value = Report.name;
    box.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name) { msg.textContent = 'Type a name first.'; return; }
      btn.disabled = true; msg.textContent = 'Sending…';
      Report.submitName(name).then((ok) => {
        btn.disabled = false;
        if (ok) { box.classList.add('sent'); msg.textContent = `On the leaderboard as ${name}.`; btn.textContent = 'Change'; }
        else msg.textContent = 'Could not reach the leaderboard. Check your connection and try again.';
      });
    });
    return box;
  }
  return { open, close, nameBox };
})();
