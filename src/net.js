'use strict';
// Online play (PvP), host-runs-the-battle. Both phones build the same map from the same seed. The
// host's phone runs the whole battle with the guest as the other side, and several times a second
// sends what changed (a snapshot). The guest's phone draws those snapshots, smoothing movement in
// between, runs the eye candy itself (smoke, debris, bodies) and sends its taps to the host as orders.
//
// Players meet with a 4-letter room code over Supabase Realtime (signalling only: a few messages
// per match), then talk phone to phone over a WebRTC data channel.
const Net = (() => {
  const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const SNAP = 0.1;            // seconds between snapshots
  const ORE_EVERY = 5;         // ore changes go out with every fifth snapshot
  const CHUNK = 16000;         // the largest piece sent at once (every browser takes 16 KB)
  const CONNECT_TIMEOUT = 25000;

  const PING = 1000, SILENT = 6000;   // a heartbeat every second; this long without a word is a drop
  let WAIT_LIMIT = 120;               // seconds to wait for a dropped player before they lose

  let role = null;             // 'host' or 'guest' once a battle has started; null otherwise
  let link = null;             // the connection: { id, to, sig, pc, dc, timer }
  // lobby: { code, me: 'host' | 'guest', gid (the guest's id, kept across reconnects), host: { name, faction },
  //   guest: { name }, connected, status, match (this battle's key), failed (a message) }
  let lobby = null;
  let listener = () => {};     // the online page's redraw
  let heard = 0, rtt = 0, resyncs = 0;      // when the other phone was last heard from; ping time in ms
  // Connection quality for the match report (Report adds netStats() to the stats): the ping over the
  // whole battle and minute by minute, beside this phone's frame rate and the number of units alive,
  // so high ping can be told apart from a phone struggling in a big fight. Starts afresh with each G.
  let pl = null;
  function plFor() {
    if (!pl || pl.g !== G) pl = { g: G, n: 0, sum: 0, max: 0, slow: 0, bad: 0, min: [] };
    return pl;
  }
  function plMinute() {
    const p = plFor(), i = Math.min(120, Math.floor(G.t / 60));
    return p.min[i] || (p.min[i] = { p: 0, c: 0, max: 0, f: 0, ft: 0, u: 0 });
  }
  function notePing(ms) {
    if (!inBattle() || G.hold || G.boot) return;
    const p = plFor(), m = plMinute();
    p.n++; p.sum += ms; p.max = Math.max(p.max, ms);
    if (ms > 250) p.slow++;
    if (ms > 500) p.bad++;
    m.p += ms; m.c++; m.max = Math.max(m.max, ms);
    if (!m.u) m.u = G.entities.filter((e) => e.alive && e.kind === 'unit').length;
  }
  let lastFrameAt = 0;
  function noteFrame() {   // real time between frames (the game's own dt is capped)
    const now = performance.now(), gap = (now - lastFrameAt) / 1000;
    lastFrameAt = now;
    if (!inBattle() || G.hold || G.boot || gap > 1) return;   // a gap over a second is a pause or the phone asleep
    const m = plMinute(); m.f++; m.ft += gap;
    if (gap > 0.1) m.long = (m.long || 0) + 1;
  }
  function netStats() {
    if (!pl || pl.g !== G || !pl.n) return null;
    return { role, avg: Math.round(pl.sum / pl.n), max: pl.max, n: pl.n, over250: +(pl.slow / pl.n).toFixed(3), over500: +(pl.bad / pl.n).toFixed(3), resyncs,
      // Per minute of battle: average and worst ping (ms), this phone's frames per second, frames over
      // 100 ms (stutters), units alive.
      minutes: pl.min.map((m, i) => m && { m: i, ping: m.c ? Math.round(m.p / m.c) : null, max: m.max, fps: m.ft ? Math.round(m.f / m.ft) : null, long: m.long || 0, units: m.u }).filter(Boolean) };
  }
  let wait = null;             // { since, peerAway } while a battle waits for the other player
  let side = 0;               // the side this phone commands (phone to phone: the host 0, the guest 1)
  // A new battle loading in the lobby (owner, 2026-11-30): { mine, done, peer, peerDone, prog, sent, timer }. G.boot holds it
  // until everyone has loaded: the server sends 'run' (server.js R.boot); phone to phone the host does, once both have.
  let boot = null;
  const BOOT_LIMIT = 60;
  const mySide = () => side;
  const peerSide = () => 1 - side;
  const inBattle = () => !!(role && G && !G.over);

  // ---------------------------------------------------------------------------
  // Signalling: a Supabase Realtime broadcast channel per room code (Phoenix protocol, by hand).
  function signal(code, onMsg) {
    const url = SUPABASE.url.replace(/^http/, 'ws') + 'realtime/v1/websocket?apikey=' + encodeURIComponent(SUPABASE.key) + '&vsn=1.0.0';
    const topic = 'realtime:pvp-' + code;
    let ref = 1, joined = false, beat = null, closed = false;
    const queue = [];
    const ws = new WebSocket(url);
    const raw = (o) => { try { ws.send(JSON.stringify(o)); } catch (_) {} };
    ws.onopen = () => {
      raw({ topic, event: 'phx_join', payload: { config: { broadcast: { self: false }, presence: { key: '' }, private: false } }, ref: '1', join_ref: '1' });
      beat = setInterval(() => raw({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++ref) }), 25000);
    };
    ws.onmessage = (m) => {
      let d;
      try { d = JSON.parse(m.data); } catch (_) { return; }
      if (d.event === 'phx_reply' && d.ref === '1') {
        if (d.payload && d.payload.status && d.payload.status !== 'ok') { if (!closed) { closed = true; clearInterval(beat); try { ws.close(); } catch (_) {} onMsg('signal-lost', {}); } return; }   // refused: not a room
        joined = true; while (queue.length) send(...queue.shift());
      }
      else if (d.event === 'broadcast' && d.payload) onMsg(d.payload.event, d.payload.payload || {});
    };
    ws.onclose = () => { clearInterval(beat); if (!closed) onMsg('signal-lost', {}); };
    function send(event, payload) {
      if (!joined) { queue.push([event, payload]); return; }
      raw({ topic, event: 'broadcast', payload: { type: 'broadcast', event, payload }, ref: String(++ref), join_ref: '1' });
    }
    return { send, close() { closed = true; clearInterval(beat); try { ws.close(); } catch (_) {} } };
  }

  // ---------------------------------------------------------------------------
  // The data channel: JSON messages, cut into pieces when large. It is ordered and reliable,
  // so pieces arrive whole and in turn.
  let partBuf = '';
  function send(o) {
    const dc = link && link.dc;
    if (!dc || dc.readyState !== 'open') return false;
    const s = JSON.stringify(o);
    try {
      if (s.length <= CHUNK) dc.send(s);
      else for (let i = 0; i < s.length; i += CHUNK) dc.send((i + CHUNK >= s.length ? '\u0002' : '\u0001') + s.slice(i, i + CHUNK));
    } catch (_) { return false; }
    return true;
  }
  function receive(data) {
    if (typeof data !== 'string') return;
    heard = performance.now();
    const c = data.charCodeAt(0);
    if (c === 1) { partBuf += data.slice(1); return; }
    if (c === 2) { data = partBuf + data.slice(1); partBuf = ''; }
    let m;
    try { m = JSON.parse(data); } catch (_) { return; }
    onMessage(m);
  }
  function wire(dc) {
    link.dc = dc;
    const opened = () => {
      clearTimeout(link.timer);
      if (link.sig) { link.sig.close(); link.sig = null; }   // Realtime is only for introductions
      lobby.connected = true; lobby.status = 'connected';
      heard = performance.now(); partBuf = '';
      send({ k: 'hi', name: myName(), v: VERSION, match: role ? lobby.match : null });
      if (lobby.me === 'host') send({ k: 'lobby', faction: lobby.host.faction, map: lobby.host.map });
      if (inBattle()) resumed();
      listener();
    };
    dc.onmessage = (e) => receive(e.data);
    dc.onclose = () => { if (link && link.dc === dc) lost(); };
    if (dc.readyState === 'open') opened(); else dc.onopen = opened;   // (the guest's may arrive open)
  }
  function peer() {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    link.pc = pc;
    link.pending = [];
    pc.onicecandidate = (e) => { if (e.candidate && link && link.sig) link.sig.send('ice', { to: link.to, from: link.id, c: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState !== 'failed' || !link || link.pc !== pc) return;
      if (lobby && lobby.me === 'host' && !lobby.connected && !inBattle()) retryable(link); else lost();
    };
    return pc;
  }
  async function remote(sdp) {
    await link.pc.setRemoteDescription(sdp);
    for (const c of link.pending.splice(0)) link.pc.addIceCandidate(c).catch(() => {});
  }
  function candidate(c) {
    if (!link.pc || !link.pc.remoteDescription) link.pending.push(c);
    else link.pc.addIceCandidate(c).catch(() => {});
  }
  const myName = () => (typeof Account !== 'undefined' && Account.name) || 'Commander';
  const newId = () => Math.random().toString(36).slice(2, 10);

  // An attempt that did not connect (a guest whose phone could not be reached, or who gave up): the
  // host drops it and keeps the room open for the next try, instead of making the host start over.
  function dropAttempt(L) {
    clearTimeout(L.timer);
    const dc = L.dc, pc = L.pc;
    L.dc = null; L.pc = null; L.to = null; L.pending = [];
    if (dc) { dc.onclose = null; dc.onopen = null; dc.onmessage = null; try { dc.close(); } catch (_) {} }
    if (pc) { pc.onicecandidate = null; pc.onconnectionstatechange = null; try { pc.close(); } catch (_) {} }
  }
  function retryable(L) {
    dropAttempt(L);
    if (lobby) { lobby.status = 'waiting'; lobby.gid = null; }
    listener();
  }

  // The host listens on its room code, for the guest's first hello and for it coming back.
  function listen() {
    link = { id: newId(), to: null };
    const L = link;
    L.sig = signal(lobby.code, async (ev, p) => {
      if (link !== L) return;
      if (ev === 'signal-lost') { if (!lobby.connected && !inBattle()) fail('No connection. Check it and try again.'); else if (inBattle()) setTimeout(() => { if (link === L && !lobby.connected) { close(); listen(); } }, 3000); return; }
      if (ev === 'hello') {
        if (p.v !== VERSION) { L.sig.send('version', { to: p.from, v: VERSION }); return; }
        if (L.to === p.from) return;   // the same guest knocking again
        // Someone else while a guest is connected (or the battle is on): the room is taken. While an
        // attempt has not connected, a new hello (the guest trying again, perhaps from a reloaded
        // page) replaces it.
        if ((lobby.connected || inBattle()) && lobby.gid && p.gid !== lobby.gid) { L.sig.send('full', { to: p.from }); return; }
        if (L.to && lobby.connected) return;
        if (L.to) dropAttempt(L);
        L.to = p.from; lobby.gid = p.gid;
        lobby.status = 'connecting'; listener();
        const pc = peer();
        wire(pc.createDataChannel('game', { ordered: true }));
        await pc.setLocalDescription(await pc.createOffer());
        L.sig.send('offer', { to: L.to, from: L.id, sdp: pc.localDescription.toJSON() });
        // No connection after all: listen again for another try.
        L.timer = setTimeout(() => { if (link === L && !lobby.connected) { if (inBattle()) { close(); listen(); } else retryable(L); } }, CONNECT_TIMEOUT);
      } else if (p.to === L.id && p.from === L.to) {
        if (ev === 'answer') await remote(p.sdp).catch(() => {});
        else if (ev === 'ice') candidate(p.c);
      }
    });
  }
  // The guest says hello on the room code until the host answers (every few seconds, as the host
  // may itself be reconnecting).
  function knock() {
    link = { id: newId(), to: null };
    const L = link;
    L.sig = signal(lobby.code, async (ev, p) => {
      if (link !== L) return;
      if (ev === 'signal-lost') { if (!lobby.connected && !inBattle()) fail('No connection. Check it and try again.'); else if (inBattle()) setTimeout(() => { if (link === L && !lobby.connected) { close(); knock(); } }, 3000); return; }
      if (p.to !== L.id) return;
      if (ev === 'full') fail('That game already has two players.');
      else if (ev === 'version') fail('Your friend has a different version of the game. Both of you restart the game to update, then try again.');
      else if (ev === 'offer' && !L.to) {
        L.to = p.from; clearInterval(L.hello);
        lobby.status = 'connecting'; listener();
        const pc = peer();
        pc.ondatachannel = (e) => wire(e.channel);
        for (const e of L.early || []) if (e.from === p.from) link.pending.push(e.c);   // sent before the offer arrived
        L.early = null;
        await remote(p.sdp).catch(() => {});
        await pc.setLocalDescription(await pc.createAnswer());
        L.sig.send('answer', { to: L.to, from: L.id, sdp: pc.localDescription.toJSON() });
        L.timer = setTimeout(() => { if (link === L && !lobby.connected) { if (inBattle()) { close(); knock(); } else fail('Could not connect to your friend. Try again, or try another network.'); } }, CONNECT_TIMEOUT);
      } else if (ev === 'ice') {
        if (L.to === null) (L.early = L.early || []).push({ from: p.from, c: p.c });
        else if (p.from === L.to) candidate(p.c);
      }
    });
    const hello = () => L.sig.send('hello', { from: L.id, gid: lobby.gid, name: myName(), v: VERSION });
    hello();
    L.hello = setInterval(() => { if (link === L && !L.to) hello(); }, 3000);
    // Nobody answering a first join: a wrong code, or the host has gone.
    if (!inBattle()) L.timer = setTimeout(() => { if (link === L && !L.to) fail(`No game found with the code ${lobby.code}. Check it with your friend.`); }, 10000);
  }

  // ---------------------------------------------------------------------------
  // The dedicated server (server/server.js): the battle runs there and both phones are its guests.
  // Hosting and joining try it first; if it cannot be reached (or runs another version), the phones
  // play phone to phone as before.
  const SERVER = (() => {
    const q = typeof location !== 'undefined' && new URLSearchParams(location.search).get('server');
    if (q === 'off') return null;
    return q || 'wss://red-horizon-rts.fly.dev';
  })();
  const SERVER_TIMEOUT = 7000;   // long enough for a sleeping server machine to wake
  // Opens a connection to the server and says the first word; then(ok, reply) once it answers.
  function viaServer(first, then) {
    if (!SERVER || typeof WebSocket === 'undefined') { then(false); return; }
    let ws, done = false;
    const finish = (ok, m) => { if (done) return; done = true; clearTimeout(t); if (!ok) { try { ws.close(); } catch (_) {} } then(ok, m, ws); };
    const t = setTimeout(() => finish(false), SERVER_TIMEOUT);
    try { ws = new WebSocket(SERVER); } catch (_) { finish(false); return; }
    ws.onopen = () => ws.send(JSON.stringify(Object.assign({ name: myName(), v: VERSION, gid: lobby && lobby.gid, pids: myPids() }, first)));
    ws.onerror = () => finish(false);
    ws.onclose = () => finish(false);
    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch (_) { return; }
      if (m.k === 'room') finish(true, m);
      else finish(false, m);
    };
  }
  // A server connection looks like a data channel to the rest of this file.
  function wireServer(ws, room) {
    link = { id: newId(), to: 'server', via: 'server' };
    const L = link;
    L.dc = { get readyState() { return ws.readyState === 1 ? 'open' : 'closed'; }, get bufferedAmount() { return ws.bufferedAmount; }, send: (d) => ws.send(d), close: () => ws.close() };
    ws.onmessage = (e) => receive(e.data);
    ws.onclose = () => { if (link === L) lost(); };
    ws.onerror = () => {};
    lobby.via = 'server'; lobby.code = room.code; lobby.connected = true; lobby.status = 'connected';
    lobby.me = room.lead ? 'host' : 'guest';
    heard = performance.now(); partBuf = '';
    if (inBattle()) resumed();
    listener();
  }
  // Back to the server after a dropped connection, into the same seat.
  function rejoinServer() {
    const L = link = { id: newId(), via: 'server', waiting: true };
    viaServer({ k: 'join', code: lobby.code, spec: !!lobby.spec }, (ok, m, ws) => {
      if (link !== L) return;
      if (ok) { wireServer(ws, m); return; }
      if (m && (m.k === 'err')) { if (inBattle()) { endWait(); endBattle(otherAlly(side), 'left'); } else lost('The game has closed. Host or join a new game.'); return; }
      setTimeout(() => { if (link === L) rejoinServer(); }, 2000);   // no answer yet: keep trying
    });
  }

  // This player's ids for the server's saved co-op battles: a signed-in account's and this phone's.
  function myPids() {
    const a = [];
    try { if (typeof Account !== 'undefined' && Account.uid) a.push(Account.uid); } catch (_) {}
    try { if (Report.device) a.push(Report.device); } catch (_) {}
    return a;
  }
  function host(faction) {
    leave();
    lobby = { code: null, me: 'host', gid: newId(), host: { name: myName(), faction, map: DEFAULT_MAP }, guest: null, connected: false, status: 'starting' };
    listener();
    const L = lobby;
    viaServer({ k: 'create', faction, map: DEFAULT_MAP, pace: typeof GEN_PACE !== 'undefined' ? GEN_PACE.pick : undefined, drop: typeof GEN_DROP !== 'undefined' ? GEN_DROP.pick : undefined }, (ok, m, ws) => {   // (pace: General Rank pacing, ?pace=; only a private test server takes it)
      if (lobby !== L) { if (ws) try { ws.close(); } catch (_) {} return; }
      if (ok) { wireServer(ws, m); return; }
      // No server: host phone to phone. (why: the server answered that it runs another version, so the page says so instead of
      // "cannot be reached": Phase 2.12)
      let code = '';
      for (let i = 0; i < 4; i++) code += LETTERS[(Math.random() * LETTERS.length) | 0];
      Object.assign(lobby, { code, via: 'p2p', gid: null, status: 'waiting', why: m && m.k === 'err' && m.why === 'version' ? 'version' : null });
      listen();
      listener();
    });
  }
  // The server browser: the server's open rooms, { version, rooms } (server.js openRooms), or null if it cannot be reached.
  function browse() {
    if (!SERVER || typeof fetch === 'undefined') return Promise.resolve(null);
    const url = SERVER.replace(/^ws/, 'http').replace(/\/+$/, '') + '/rooms';
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = setTimeout(() => ctl && ctl.abort(), SERVER_TIMEOUT);
    return fetch(url, { cache: 'no-store', signal: ctl && ctl.signal }).then((r) => (r.ok ? r.json() : null))
      .then((j) => (j && Array.isArray(j.rooms) ? j : null)).catch(() => null).finally(() => clearTimeout(t));
  }
  // listed: picked in the server browser, so the room is on the server (no phone to phone search when it is gone).
  // spec: as a spectator (a server room's Watch: up to two, the whole map, live; server.js R.specs).
  function join(code, listed, spec) {
    leave();
    code = String(code).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    lobby = { code, me: 'guest', gid: newId(), host: null, guest: { name: myName() }, connected: false, status: 'joining', spec: !!spec };
    listener();
    const L = lobby;
    viaServer({ k: 'join', code, spec: !!spec }, (ok, m, ws) => {
      if (lobby !== L) { if (ws) try { ws.close(); } catch (_) {} return; }
      if (ok) { wireServer(ws, m); return; }
      if (m && m.k === 'err' && m.why === 'full') { fail(spec ? 'That game has no spectator place free.' : 'That game is already full.'); return; }
      if (spec) { fail('That game has just started or closed. Pick another.'); return; }
      if (listed) { fail(m && m.k === 'err' && m.why === 'version' ? 'The game server runs a different version. Restart the game to update, then try again.' : 'That game has just started or closed. Pick another, or host one.'); return; }
      lobby.via = 'p2p';   // not a server game: look for a phone hosting it
      knock();
    });
  }
  function fail(msg) { const code = lobby && lobby.code; close(); lobby = { failed: msg, code }; listener(); }
  function close() {
    if (!link) return;
    clearTimeout(link.timer); clearInterval(link.hello);
    if (link.sig) link.sig.close();
    try { link.dc && link.dc.close(); } catch (_) {}
    try { link.pc && link.pc.close(); } catch (_) {}
    link = null;
  }
  function leave() {
    if (link && link.dc && link.dc.readyState === 'open') send({ k: 'bye' });
    const was = role;
    endBoot();
    close(); lobby = null; role = null; endWait(); NetCore.hosting = false;
    if (was && G) { G.remote = false; G.hold = false; }
    hud();
  }
  // The connection dropped. In a battle: hold it and get the connection back through the room
  // code. Anywhere else: say so.
  function lost(why) {
    if (!link && !inBattle()) return;
    close();
    if (lobby) lobby.connected = false;
    if (inBattle()) {
      startWait(false);
      if (lobby.via === 'server') rejoinServer(); else if (lobby.me === 'host') listen(); else knock();
      return;
    }
    role = null;
    if (G) G.remote = false;
    lobby = { failed: why || 'The connection to your friend was lost.' };
    hud();
    listener();
  }

  // ---------------------------------------------------------------------------
  // Waiting for the other player: the battle holds on both phones.
  function startWait(peerAway) {
    if (!inBattle()) return;
    if (!wait) wait = { since: performance.now() };
    wait.peerAway = peerAway;
    G.hold = true;
    hud();
  }
  function endWait() { wait = null; if (G) G.hold = false; hud(); }
  function resumed() {
    if (role === 'host') { resetHost(true); send({ k: 'resume' }); }
    endWait();
    if (role === 'guest') send({ k: 'resume' });
  }
  // A phone going to sleep says so first, where it can; coming back after too long, it has lost.
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (!role) return;
    if (document.hidden) { hiddenAt = performance.now(); send({ k: 'away' }); return; }
    if (!inBattle()) return;
    if ((performance.now() - hiddenAt) / 1000 > WAIT_LIMIT) { close(); endBattle(otherAlly(side), 'left'); return; }
    if (performance.now() - heard > SILENT) lost();
    else { send({ k: 'back' }); if (wait && !wait.peerAway) endWait(); }
  });
  setInterval(() => {
    if (link && link.dc && link.dc.readyState === 'open') send({ k: 'ping', t: performance.now() });
    if (inBattle() && !boot && lobby && lobby.connected && performance.now() - heard > SILENT && !document.hidden) lost();
    if (wait && inBattle() && !(lobby.via === 'server' && lobby.connected) && (performance.now() - wait.since) / 1000 > WAIT_LIMIT) {   // (on the server, the server decides)
      const w = allyOf(side); endWait(); close(); endBattle(w, 'left'); }
    hud();
  }, PING);

  // ---------------------------------------------------------------------------
  // Lobby, start, surrender and rematch.
  function swapSides() {
    if (!lobby || lobby.me !== 'host') return;
    lobby.host.faction = lobby.host.faction === 'allies' ? 'soviets' : 'allies';
    send({ k: 'lobby', faction: lobby.host.faction, map: lobby.host.map });
    listener();
  }
  function setMap(id) {
    if (!lobby || lobby.me !== 'host' || !lobby.host || MAPS[validMap(id)].custom) return;   // (maps made on this device: not online)
    if (onServer() && lobby.mode !== '1v1') { send({ k: 'setup', map: validMap(id) }); return; }
    lobby.host.map = validMap(id);
    send({ k: 'lobby', faction: lobby.host.faction, map: lobby.host.map });
    listener();
  }
  // On the server: the battle (a mode in BATTLES: '1v1', '2v2', 'coop', '3v3', 'coop3'), the computer's difficulty in co-op, a
  // side's faction (your own; the leader also the computer's), and moving to the other team.
  const onServer = () => lobby && lobby.via === 'server' && lobby.connected;
  // A battle the room's map is not made for (3 v AI on a 2 v 2 map) moves the room to the first map that is (sent together,
  // so the server checks them together), as the skirmish map screen does: every battle is always offered (testers, 2026-11-29,
  // could not find 3 v AI, as it showed only once a 3 v 3 map was picked).
  function setMode(mode) {
    if (!onServer() || lobby.me !== 'host' || !BATTLES[mode]) return;
    const cur = validMap(lobby.host && lobby.host.map);
    const map = battleFits(cur, mode) ? cur : MAP_LIST.find((id) => !MAPS[id].custom && battleFits(id, mode));
    send(map && map !== cur ? { k: 'setup', mode, map } : { k: 'setup', mode });
  }
  function setDiff(diff) { if (onServer() && lobby.me === 'host') send({ k: 'setup', diff }); }
  function setFaction(slot, faction) { if (onServer()) send({ k: 'faction', slot, faction }); }
  function switchTeam() { if (onServer()) send({ k: 'team' }); }
  // Saved co-op battles (server only): the leader lists them and picks one to continue (id null: a new battle instead).
  function listSaves() { if (onServer() && lobby.me === 'host') { lobby.saves = 'wait'; send({ k: 'saves' }); listener(); } }
  function loadSave(id) { if (onServer() && lobby.me === 'host') { lobby.saves = null; lobby.saveErr = null; send({ k: 'load', id: id || null }); listener(); } }
  // In a co-op battle on the server: save it and end it for everyone, to be continued from the lobby later.
  const canSave = () => inBattle() && lobby && lobby.via === 'server' && !!lobby.save;
  // Chat and map pings (chat.js): to the server, which passes them on, or straight to the other phone.
  function talk(m) { if (inBattle() && lobby && lobby.connected) send(m); }
  function saveAndLeave() { if (canSave()) send({ k: 'savequit' }); }
  function setMate(slot) { if (onServer() && lobby.me === 'host') send({ k: 'mate', slot }); }   // co-op: computer teammate in an open place
  function startBattle() {
    if (lobby && lobby.via === 'server' && lobby.me === 'host' && lobby.connected) { if (lobby.ready) send({ k: 'go' }); return; }   // the server starts it
    if (!lobby || lobby.me !== 'host' || !lobby.connected || !lobby.guest) return;
    const seed = (Math.random() * 1e9) | 0, match = newId();
    const map = validMap(lobby.host.map);
    send({ k: 'start', seed, faction: lobby.host.faction, match, map, pace: typeof GEN_PACE !== 'undefined' ? GEN_PACE.pick : undefined, drop: typeof GEN_DROP !== 'undefined' ? GEN_DROP.pick : undefined });
    begin('host', seed, lobby.host.faction, match, map);
  }
  // hostFaction: side 0's. me: this phone's side (given by the server; phone to phone the host is 0).
  // sides (from the server, team games): every side's { faction, ally, ai, name }; diff, mode likewise.
  // spec: a spectator (the server's): no side of their own, the whole map.
  // pace: the battle's General Rank pacing (rank.js GEN_PACES), the host's: from the server or the hosting phone's start; this phone's own
  // address when it hosts phone to phone.
  function begin(r, seed, hostFaction, match, map, me, sides, diff, mode, spec, pace, drop, land) {
    role = r;
    side = me !== undefined ? me : r === 'host' ? 0 : 1;
    lobby.match = match;
    NetCore.hosting = r === 'host';
    resetHost();
    endWait();
    const other = hostFaction === 'allies' ? 'soviets' : 'allies';
    let opp = lobby.me === 'host' ? lobby.guest && lobby.guest.name : lobby.host && lobby.host.name;
    let faction = side === 0 ? hostFaction : other;
    if (Array.isArray(sides) && sides[side]) {
      faction = sides[side].faction;
      const mine = sides[side].ally, names = (f) => sides.filter(f).map((x) => (x.ai ? 'Computer' : x.name || 'Commander'));
      opp = names((x) => x.ally !== mine).join(' & ');
      lobby.team = { sides, mode, mates: names((x, i) => x.ally === mine && i !== side), watch: names((x) => x.ally === 0).join(' & ') + ' vs ' + names((x) => x.ally === 1).join(' & ') };
    } else { sides = null; lobby.team = null; }
    lobby.oppName = sides ? opp : null;
    endBoot();
    UIBridge.start({ seed, land, faction, me: side, opponent: opp || 'Commander', partner: lobby.team ? lobby.team.mates.join(' & ') : null, map: validMap(map), sides, diff, mode,
      save: lobby.save || null, resume: lobby.resume, spec: !!spec });
    if (typeof genPaceSet === 'function' && G) G.pace = genPaceSet(pace || (r === 'host' && !onServer() ? GEN_PACE.pick : 'control'));
    if (typeof genDropSet === 'function' && G) G.drop = genDropSet(drop || (r === 'host' && !onServer() ? GEN_DROP.pick : '32'));   // (the drop rule, the same way)
    // A replay: the game server records its battles (a phone asks it to keep one); a phone hosting phone to phone records.
    if (onServer()) Replay.online(); else if (r === 'host') Replay.start('1v1', false); else Replay.stop();
    // Loading in the lobby: the battle waits (G.boot) while the bars fill.
    boot = { mine: 0, done: false, peer: 0, peerDone: false, prog: null, sent: -1, timer: null };
    G.boot = true;
    BattleBoot.hook = { progress: bootProg, done: bootDone };
    if (r === 'host' && !onServer()) boot.timer = setTimeout(() => runNow(), BOOT_LIMIT * 1000);   // (phone to phone: never longer)
    if (r === 'guest') {
      // The battle is the host's: start from an empty field and fill it from the snapshots.
      G.remote = true;
      clearCopy();
    }
    hud();
    listener();
  }
  function bootProg(f) {
    if (!boot) return;
    const p = Math.min(99, Math.floor(f * 100));
    boot.mine = Math.max(boot.mine, p);
    if (boot.mine - boot.sent >= 5) { boot.sent = boot.mine; send({ k: 'prog', p: boot.mine }); listener(); }
  }
  function bootDone() {
    if (!boot) return;
    boot.done = true; boot.mine = 100;
    send({ k: 'loaded' });
    listener();
    maybeRun();
  }
  function maybeRun() { if (boot && role === 'host' && !onServer() && boot.done && boot.peerDone) runNow(); }
  // Everyone has loaded (or waited long enough): the battle begins.
  function runNow() {
    if (!boot) return;
    if (role === 'host' && !onServer()) send({ k: 'run' });
    endBoot();
    heard = performance.now();
    listener();
    UIBridge.ran();
  }
  function endBoot() {
    if (boot) { clearTimeout(boot.timer); BattleBoot.hook = null; }
    boot = null;
    if (G) G.boot = false;
  }
  // A replay's snapshot (replay.js): applied as a guest's is. quiet: no sounds or effects (skipping ahead), marks kept.
  // linear: units take the snapshot's place at once (replayLerp then moves them on to the next one), not eased toward it.
  function replayApply(s, quiet, linear) {
    if (quiet) { s = Object.assign({}, s); delete s.fx; if (s.ev) s.ev = s.ev.filter((v) => v[0] === 'd'); }
    noGlide = !!linear;
    try { applySnapshot(s); } finally { noGlide = false; }
  }
  // A replay knows the next snapshot: each unit it moves goes in a straight line from where it is now (time t0) to its
  // place there (time next.t), in guestStep. (Replays are recorded 2 a second: eased like an online copy they would
  // stop and go.) A jump of more than 6 cells is left to the next snapshot (it appears there).
  function replayLerp(t0, next) {
    if (!next.e || !(next.t > t0)) return;
    for (const id in next.e) {
      const x = G.byId.get(+id), d = next.e[id];
      if (!x || x.kind !== 'unit') continue;
      let L = null;
      for (const k of LERP) {
        if (!(k in d)) continue;
        const v = unpack(d[k]);
        if (typeof v !== 'number' || typeof x[k] !== 'number') continue;
        if ((k === 'x' || k === 'y') && Math.abs(v - x[k]) > CELL * 6) continue;
        (L || (L = {}))[k] = [x[k], v];
      }
      x._lin = L; x._lt0 = t0; x._lt1 = next.t; if (L && x._to) for (const k in L) delete x._to[k];
    }
  }
  // Ask the game server to keep the battle just played as a replay (the debrief's Save replay); false: not on the server.
  function saveReplay() { if (!onServer()) return false; send({ k: 'savereplay' }); return true; }
  function clearCopy() { G.entities = []; G.byId.clear(); registerSpans(); clearWalls(); G.bld.fill(0); G.resv.fill(0); G.projectiles = []; G.selection = []; }
  // Quitting an online battle is surrendering. The host's battle decides; the guest asks it.
  // how: 'quit', or 'out' when their side was already beaten in a team game and they leave for the debrief.
  function surrender(how = 'quit') {
    if (!inBattle()) return;
    if (role === 'host' || !lobby.connected) { endWait(); endBattle(otherAlly(side), how); return; }
    send({ k: 'quit', how });
    setTimeout(() => { if (inBattle()) endBattle(otherAlly(side), how); }, 3000);   // no answer: lose anyway
  }
  // Beaten in a team game, staying to watch: the server sends the whole map from now on.
  function watch() { if (inBattle()) send({ k: 'watch' }); }
  // After the debrief: back to the lobby, still connected, for another battle.
  function rematch() {
    endBoot();
    const was = role;
    role = null; endWait(); NetCore.hosting = false;
    if (was && G) G.remote = false;
    if (!lobby || !lobby.connected) lobby = { failed: 'Your friend has left. Host or join a new game.' };
    hud();
    listener();
  }

  function onMessage(m) {
    if (m.k === 'ping') { send({ k: 'pong', t: m.t }); return; }
    if (m.k === 'pong') { rtt = Math.round(performance.now() - m.t); notePing(rtt); return; }
    if (m.k === 'hi') {
      if (lobby.me === 'host') lobby.guest = { name: String(m.name || 'Commander').slice(0, 20) };
      else lobby.host = Object.assign(lobby.host || { faction: 'allies' }, { name: String(m.name || 'Commander').slice(0, 20) });
      listener();
    } else if (m.k === 'lobby' && lobby.via === 'server') {
      // The server's room: who is in it, and the leader's choices.
      lobby.host = { name: String((m.host && m.host.name) || 'Commander').slice(0, 20), faction: m.faction, map: validMap(m.map) };
      lobby.guest = m.guest ? { name: String(m.guest.name || 'Commander').slice(0, 20) } : null;
      lobby.mode = m.mode || '1v1'; lobby.diff = m.diff || 'normal'; lobby.slots = Array.isArray(m.slots) ? m.slots : null; lobby.rebels = !!m.rebels; lobby.random = !!m.random;
      lobby.mine = m.mine; lobby.ready = !!m.ready; lobby.players = m.players || 0; lobby.resumeOf = m.resume || null;
      lobby.spec = !!m.spec; lobby.specs = Array.isArray(m.specs) ? m.specs.map((n) => String(n || 'Commander').slice(0, 20)) : []; lobby.specMax = m.specMax || 0;
      if (lobby.resumeOf) lobby.saves = null;
      listener();
    } else if (m.k === 'lobby' && lobby.me === 'guest') { lobby.host = Object.assign(lobby.host || { name: 'Commander' }, { faction: m.faction, map: validMap(m.map) }); listener(); }
    else if (m.k === 'start' && (lobby.me === 'guest' || lobby.via === 'server')) { lobby.save = m.save || null; lobby.resume = m.resume; begin('guest', m.seed, m.faction, m.match, m.map, m.side, m.sides, m.diff, m.mode, !!m.spec, m.pace, m.drop, m.land); }
    else if (m.k === 'replay') Replay.answered(m.ok);   // (the server kept this battle's replay, or could not)
    else if (m.k === 'boot' && boot) { boot.prog = Array.isArray(m.prog) ? m.prog : null; listener(); }   // (the server: everyone's loading)
    else if (m.k === 'run' && boot) runNow();
    else if (m.k === 'prog' && boot) { boot.peer = Math.max(0, Math.min(100, +m.p || 0)); listener(); }   // (phone to phone: the other's loading)
    else if (m.k === 'loaded' && boot) { boot.peerDone = true; boot.peer = 100; listener(); maybeRun(); }
    else if (m.k === 'built' && role === 'guest' && Array.isArray(m.list)) obsBuilt = m.list;   // (a late spectator: the build order so far, for replay.js Observer once the whole map is in)
    else if (m.k === 'marks' && role === 'guest' && Array.isArray(m.list)) { for (const x of m.list) if (Array.isArray(x)) playEvent(['d', x[0], x[1]]); }   // a continued co-op battle's scars
    else if (m.k === 'saves') { lobby.saves = Array.isArray(m.list) ? m.list : []; lobby.savesFailed = !!m.failed; listener(); }
    else if (m.k === 'err' && m.why === 'save') {
      if (inBattle()) hooks.eva('The battle could not be saved');
      else { lobby.saveErr = 'That saved battle could not be loaded.'; listener(); }
    } else if (m.k === 'saved' && inBattle()) {
      // Saved and closed by the server: back to the menu, no result (continue it from a co-op lobby).
      const by = String(m.by || 'A player').slice(0, 20);
      endBoot();
      close(); lobby = null; role = null; endWait(); NetCore.hosting = false;
      if (G) { G.remote = false; G.hold = false; }
      hud();
      UIBridge.saved(by);
    }
    else if ((m.k === 'chat' || m.k === 'mark') && inBattle() && typeof Chat !== 'undefined') Chat.receive(m);   // chat and map pings (chat.js)
    else if (m.k === 'left' && inBattle()) hooks.eva(`${String(m.name || 'A player').slice(0, 20)} has left: the computer takes over`);
    else if (m.k === 's' && role === 'guest') applySnapshot(m);
    else if (m.k === 'end' && role === 'guest') applyEnd(m);
    else if (m.k === 'c' && role === 'host' && !G.hold) applyCommand(m);
    else if (m.k === 'away') startWait(true);
    else if (m.k === 'back' || m.k === 'resume') { if (inBattle()) endWait(); }
    else if (m.k === 'quit' && role === 'host' && inBattle()) { endWait(); endBattle(allyOf(side), 'quit'); }
    else if (m.k === 'bye') { if (inBattle()) { endWait(); close(); endBattle(allyOf(side), 'quit'); } else lost('Your friend has left. Host or join a new game.'); }
  }

  // ---------------------------------------------------------------------------
  // In battle: the opponent's name and ping, and the waiting notice.
  let hudEl = null, waitEl = null;
  function hud() {
    if (!hudEl) {
      hudEl = document.createElement('div'); hudEl.id = 'netHud'; hudEl.hidden = true;
      waitEl = document.createElement('div'); waitEl.id = 'netWait'; waitEl.hidden = true;
      waitEl.innerHTML = '<div class="nw-card" role="alert"><p class="nw-title"></p><p class="nw-sub"></p><button type="button" class="pf-btn">Leave battle (you lose)</button></div>';
      waitEl.querySelector('button').addEventListener('click', () => surrender());
      document.body.append(hudEl, waitEl);
    }
    const on = inBattle();
    hudEl.hidden = !on;
    if (on) {
      const opp = lobby && (lobby.oppName ? { name: lobby.oppName } : lobby.me === 'host' ? lobby.guest : lobby.host);
      hudEl.textContent = `${lobby.spec && lobby.team ? 'Watching ' + lobby.team.watch : 'vs ' + (opp ? opp.name : '…')}${lobby.connected && rtt ? ` · ${rtt} ms` : ''}`;
      hudEl.classList.toggle('slow', rtt > 250);
    }
    waitEl.hidden = !(on && wait);
    if (on && wait) {
      const left = Math.max(0, Math.ceil(WAIT_LIMIT - (performance.now() - wait.since) / 1000));
      const who = lobby.team ? 'A player' : 'Your opponent';
      waitEl.querySelector('.nw-title').textContent = wait.peerAway && lobby.connected ? `${who} left the game for a moment` : lobby.via === 'server' && !lobby.connected ? 'Reconnecting to the game server…' : lobby.team ? 'Waiting for a player…' : 'Waiting for your opponent…';
      const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      waitEl.querySelector('.nw-sub').textContent = lobby.team ? `The battle is paused. If they are not back in ${clock}, the computer takes over their side.` : `The battle is paused. If they are not back in ${clock}, you win.`;
    }
  }

  // ---------------------------------------------------------------------------
  // Host (a phone hosting phone to phone): the snapshot engine is NetCore's, with one peer, the guest.
  const { pack, unpack, isEnt, round } = NetCore;
  let peerState = null;
  function resetHost(resync) { const was = peerState; peerState = NetCore.peer(peerSide(), resync); if (resync && was && was.markWait) peerState.markWait = was.markWait; NetCore.reset(); snapT = 0; }   // (R3: marks still waiting for the guest keep waiting across a resync)
  let snapT = 0;
  function hostTick(dt) {
    if (role === 'host') noteFrame(dt);
    if (role !== 'host' || !link || !link.dc) return;
    if ((snapT -= dt) > 0) return;
    snapT = SNAP;
    // (and this battle's replay, every second round: replay.js)
    const rp = Replay.peer, peers = rp ? [peerState, rp] : [peerState];
    NetCore.snapshots(peers, (P, s) => (P === rp ? Replay.write(s) : send(s)), () => link.dc.bufferedAmount <= 512 * 1024);   // a slow link: skip one rather than pile up
  }
  function hookHost() {
    NetCore.hook();
    NetCore.onOver = () => {
      if (role !== 'host') return;
      const rp = Replay.peer;
      NetCore.snapshots(rp ? [peerState, rp] : [peerState], (P, s) => (P === rp ? Replay.write(s) : send(s)));
      send(NetCore.endMsg());
    };
  }

  // ---------------------------------------------------------------------------
  // Guest: orders go to the host. The sidebar's own answers (queue full, cannot place) are worked
  // out here on the copy of the battle, which the next snapshot then puts right.
  const { COMMANDS, ORIGC } = NetCore;
  const packArg = (v) => (Array.isArray(v) ? v.map(packArg) : isEnt(v) ? { $e: v.id } : v && typeof v === 'object' && v.queues ? { $t: v.id } : v);
  for (const f of COMMANDS) {
    window[f] = (...a) => (role === 'guest' ? order(f, a) : ORIGC[f](...a));
  }
  function order(f, a) {
    const go = () => send({ k: 'c', f, a: a.map(packArg) });
    if (f === 'startProduction' || f === 'cancelProduction' || f === 'startResearch' || f === 'cancelResearch') { go(); return ORIGC[f](...a); }
    if (f === 'placeStructure') {
      const [team, type, cx, cy] = a, q = team.queues[catOf(type)];
      const ok = !!(q && q.ready && q.type === type && canPlace(team, type, cx, cy, 0));
      if (ok) go();
      return ok;
    }
    if (f === 'launchPower') { const ok = powerReady(a[0], a[1]); if (ok) go(); return ok; }
    if (f === 'commandAirAssault') { const ok = typeof assaultPlan(a[0]) !== 'string'; if (ok) go(); return ok; }
    if (f === 'setAuto') { a[0].auto = !!a[1]; if (a[1]) a[0].focusSide = a[2] == null ? null : a[2]; }
    if (f === 'setAssist') { a[0].assist = !!a[1]; if (a[1] && a[2] != null) a[0].assistSide = a[2]; }
    if (f === 'recallAlly') { a[0].assist = false; if (!a[1]) a[0].auto = false; }
    if (f === 'setRepair') a[0].repairing = !!a[1];
    if (f === 'setPrimary' || f === 'setRally') ORIGC[f](...a);   // shown at once; the host's snapshot confirms it
    go();
    return f === 'deployFob' ? null : undefined;
  }
  const applyCommand = (m) => NetCore.applyCommand(peerSide(), m);

  const LERP = ['x', 'y', 'alt', 'face', 'tface'];
  // A/B for motion tests (?glide=lin, or ?glide=lin150 for 150 ms; off otherwise): instead of easing toward each snapshot
  // (fast just after it, slow before the next: 0.5x to 1.8x the real speed ten times a second), a unit goes in a straight
  // line from where it is drawn to the new place over GLIDE_LIN seconds (a little over the 0.1 s between snapshots), so
  // a steady drive is drawn at a steady speed. Looks only: the copy is still put right by every snapshot.
  // (#glide=ease: off, but with the switch shown in online battles, ui.js glideBtn; Net.glide reads and sets it live.)
  const GLIDE_Q = typeof location !== 'undefined' && /[?&#]glide[=-]lin(\d*)\b/.exec(location.search + location.hash);   // (#glide-lin: an artifact's plain #name)
  const GLIDE_MS = GLIDE_Q && +GLIDE_Q[1] ? +GLIDE_Q[1] : 120;
  let GLIDE_LIN = GLIDE_Q ? GLIDE_MS / 1000 : 0;
  let noGlide = false;   // (replayApply with linear)
  let obsBuilt = null;   // (the 'built' message: given to G with the next whole snapshot, so the observer panel counts nothing twice)
  function applySnapshot(s) {
    G.t = s.t;
    if (s.full) { clearCopy(); resyncs++; }
    if (s.full && obsBuilt) { G.obsBuilt = obsBuilt; obsBuilt = null; }
    // First every new entity, so references between them (a unit's target) can be resolved.
    const fresh = new Set();
    for (const id in s.e) {
      if (G.byId.has(+id)) continue;
      const d = s.e[id];
      const x = { id: +id, kind: d.kind, type: d.type, def: d.kind === 'bld' ? BUILD_DEFS[d.type] : UNIT_DEFS[d.type], _to: {}, anim: 0, bornT: s.t };   // (bornT: the observer panel's build order, replay.js)
      G.entities.push(x); G.byId.set(x.id, x); fresh.add(x);
    }
    for (const id in s.e) {
      const d = s.e[id], x = G.byId.get(+id), glide = !noGlide && x.kind === 'unit' && !fresh.has(x);
      if (noGlide) x._lin = null;   // (a replay: this snapshot's place, then replayLerp)
      if (GLIDE_LIN && glide) { const F = x._from || (x._from = {}); for (const f in x._to) F[f] = x[f]; x._tg = G.t; }
      for (const k in d) {
        const v = unpack(d[k]);
        // A new shot: the muzzle flash, timed here (fireT itself is not sent: a 0.1 s flash often
        // ended between two snapshots and was never seen).
        if (k === 'shots' && v !== x.shots && !fresh.has(x)) { x.fireT = x.type === 'grenadier' ? 0.35 : 0.1; x.shotAt = G.t; }
        if (glide && LERP.includes(k) && typeof v === 'number' && typeof x[k] === 'number') { x._to[k] = v; if (GLIDE_LIN) x._from[k] = x[k]; }
        else x[k] = v;
      }
    }
    for (const x of fresh) if (x.kind === 'bld') {
      for (let y = x.cy; y < x.cy + x.h; y++) for (let c = x.cx; c < x.cx + x.w; c++) G.bld[idx(c, y)] = x.id;
      if (x.def.exit) { x.exitCell = idx(x.cx + Math.floor(x.w / 2), x.cy + x.h); G.resv[x.exitCell] = 1; }
    }
    for (const id of s.r) {
      const x = G.byId.get(id);
      if (!x) continue;
      x.alive = false;
      if (x.kind === 'bld') for (let y = x.cy; y < x.cy + x.h; y++) for (let c = x.cx; c < x.cx + x.w; c++) if (G.bld[idx(c, y)] === x.id) G.bld[idx(c, y)] = 0;
    }
    sweepDead();
    G.projectiles = s.p.map(unpack);
    if (s.fx) for (const f of s.fx) G.effects.push(unpack(f));
    if (s.tm) s.tm.forEach((t, i) => { if (t) { const shown = G.teams[i].shown; Object.assign(G.teams[i], unpack(t)); G.teams[i].shown = shown; } });
    if (s.rt && G.teams[G.me]) G.teams[G.me].route = s.rt;   // (this player's own Hidden Route: netcore routeView; shown by routeStatus)
    if (s.fog) { const fog = G.fog[G.me]; for (const i of s.fog) fog[i] = 1; G.shroudDirty = true; }
    if (s.sw) G.sweeps = s.sw;   // (reconnaissance live sight: dynamic fog, netcore)
    if (s.ore) for (let i = 0; i < s.ore.length; i += 3) { G.ore[s.ore[i]] = s.ore[i + 1]; G.gem[s.ore[i]] = s.ore[i + 2]; }
    if (s.sp) applySpans(s.sp);
    if (s.hv) applyHouses(s.hv);
    if (s.wl) applyWalls(s.wl);
    if (s.ev) for (const ev of s.ev) playEvent(ev);
    if (s.pt && G.log) G.log.pt = s.pt;   // (the playtest record, at the end: rank.js)
    if (s.log) {   // the host's debrief log, as it grows
      const L = G.log, [a, b, c] = s.log.at;
      L.samples.length = Math.min(L.samples.length, a); L.samples.push(...s.log.s);
      L.events.length = Math.min(L.events.length, b); L.events.push(...s.log.e);
      L.fallen.length = Math.min(L.fallen.length, c); L.fallen.push(...s.log.f.map(unpack));
      if (s.log.w) L.waves = s.log.w;
    }
  }
  function playEvent(ev) {
    try {
      if (ev[0] === 's') hooks.sfx(ev[1], ev[2], ev[3]);
      else if (ev[0] === 'k') hooks.shake(ev[1], ev[2], ev[3]);
      else if (ev[0] === 'e') hooks.eva(ev[1], ev[2], ev[3]);   // (a combat alert carries its spot: Jump to alert)
      else if (ev[0] === 'c') cashFx(ev[1], ev[2], ev[3]);   // a kill bounty this side earned (world.js bountyText)
      else if (ev[0] === 'd' && NetCore.ORIG[ev[1]]) {
        const a = ev[2].map((v) => (v && v.$c ? (v.$c === 't' ? G.tctx : G.dctx) : unpack(v)));
        NetCore.ORIG[ev[1]](...a);
        if (ev[1] === 'crater' && a[5]) digCrater(a[1], a[2], a[3]);   // a crater that digs the ground (world.js digCrater)
      }
    } catch (_) {}
  }
  function applyEnd(m) {
    if (G.over) return;
    endWait();
    G.log = unpack(m.log);
    G.over = { winner: m.over.winner, won: allyOf(G.me) === m.over.winner, t: m.over.t, how: m.over.how };
    hooks.gameOver(G.over.won);
  }
  // Each frame on the guest: glide toward the latest positions and run the eye candy.
  // Shots in flight between snapshots: carried on along their course, as the host's updateProjectiles
  // does, without its damage, blasts or smoke (those come from the host). Before, they only moved
  // with each snapshot, ten times a second, so shells jumped along.
  function flyShots(dt) {
    for (const p of G.projectiles) {
      if (p.delay > 0) { p.delay -= dt; continue; }
      if (p.kind === 'bomb' || p.kind === 'lob' || p.kind === 'grenade') {
        if (!(p.dur > 0)) continue;
        p.t = Math.min(p.dur, p.t + dt);
        const k = p.t / p.dur;
        if (p.kind === 'bomb') { p.x = p.tx; p.y = p.ty - p.z * (1 - k * k); continue; }
        const px = p.x, py = p.y;
        p.gx = p.sx + (p.tx - p.sx) * k; p.gy = p.sy + (p.ty - p.sy) * k;
        p.x = p.gx; p.y = p.gy - (p.z * (1 - k) + p.h * 4 * k * (1 - k));
        p.a = p.kind === 'grenade' ? (p.a || 0) + dt * 14 : Math.atan2(p.y - py, p.x - px);
        continue;
      }
      if (p.drop > 0 && p.dropV && dropStep(p, dt)) continue;   // a Comanche missile still falling from its bay
      const t = p.target;
      if (!t || !(p.speed > 0) || typeof t.x !== 'number') continue;
      const ty = aimY(t), dx = t.x - p.x, dy = ty - p.y, d = Math.hypot(dx, dy), step = p.speed * dt;
      if (d < 1) continue;
      p.a = Math.atan2(dy, dx);
      const m = Math.min(step, Math.max(0, d - 3));   // stops at the target; the host's next snapshot ends it
      p.x += (dx / d) * m; p.y += (dy / d) * m;
    }
  }
  function guestStep(dt) {
    if (!G || G.over || G.hold || G.boot) return;
    noteFrame(dt);
    G.t += dt;
    const k = 1 - Math.exp(-dt * 14);
    for (const x of G.entities) {
      if (x._lin) {   // a replay: straight from one snapshot's place to the next (replayLerp)
        const L = x._lin, f = Math.max(0, Math.min(1, (G.t - x._lt0) / (x._lt1 - x._lt0))), ox = x.x, oy = x.y;
        for (const c in L) { const [a, b] = L[c]; x[c] = c === 'face' || c === 'tface' ? a + angDiff(b, a) * f : a + (b - a) * f; }
        const moved = Math.hypot(x.x - ox, x.y - oy);
        if (moved < CELL) x.anim += moved;
      }
      const to = x._to;
      if (!to) continue;
      const ox = x.x, oy = x.y;
      if (x.hs === 'mine') x.anim += dt * 6;
      const lf = GLIDE_LIN && x._from ? Math.min(1, (G.t - x._tg) / GLIDE_LIN) : -1;
      for (const f in to) {
        const v = to[f];
        if (lf >= 0 && f in x._from) { const a = x._from[f]; x[f] = f === 'face' || f === 'tface' ? a + angDiff(v, a) * lf : Math.abs(v - a) > CELL * 6 ? v : a + (v - a) * lf; continue; }
        if (f === 'face' || f === 'tface') x[f] += angDiff(v, x[f]) * k;
        else x[f] = Math.abs(v - x[f]) > CELL * 6 ? v : x[f] + (v - x[f]) * k;
      }
      const moved = Math.hypot(x.x - ox, x.y - oy);
      if (moved < CELL) x.anim += moved;
    }
    for (const x of G.entities) if (x.fireT > 0) x.fireT = Math.max(0, x.fireT - dt);
    flyShots(dt);
    updateEffects(dt);
    sweepDead();
    rollCredits(dt);
  }

  return {
    get glide() { return GLIDE_LIN > 0; }, set glide(on) { GLIDE_LIN = on ? GLIDE_MS / 1000 : 0; if (G) for (const x of G.entities) x._from = null; }, glideMs: GLIDE_MS,
    host, join, browse, leave, swapSides, setMap, setMode, setDiff, setFaction, switchTeam, setMate, startBattle, listSaves, loadSave, saveAndLeave, get canSave() { return canSave(); }, surrender, watch, rematch, talk, hostTick, guestStep, hookHost, netStats,
    get role() { return role; }, get lobby() { return lobby; }, get waiting() { return !!wait; },
    get booting() { return !!boot; }, get boot() { return boot; }, get side() { return side; },
    replayApply, replayLerp, saveReplay, clearCopy,
    replayEvent: (ev) => playEvent(ev),   // (a replay's sound, shake or mark at its own time: replay.js harvest)
    replayFx: (f) => { if (G) G.effects.push(unpack(f)); },
    // For tests: drop the connection without a word, and a shorter wait.
    test: { raw(o) { return send(o); }, drop() { const L = link; if (L) { try { L.pc.close(); } catch (_) {} } lost(); }, waitLimit(s) { WAIT_LIMIT = s; }, get resyncs() { return resyncs; } },
    onChange(f) { listener = f; },
    sendProg(p) { if (onServer()) send({ k: 'prog', p }); },   // (the lobby's downloads, Preload)
  };
})();

// Downloads in the lobby (owner, 2026-11-29: "download everything we need in the lobby", with a bar under each name):
// everything a battle on the lobby's map fetches as it starts (art.js GroundSheets.urls: the ground, the compressed sheets
// on a phone; look.js CliffSheets.urls: the crags; art.js SpriteSheets.urls: each side's colours and their normal maps),
// fetched one at a time while everyone waits, so the battle finds them in the cache (the service worker's or the
// browser's) at the same addresses. A smaller iPhone fetching Lakeside's ground as a 3 v AI began had gone silent for
// 42 s and frozen the battle. Progress goes to the server (Net.sendProg), which shows it to the whole lobby.
const Preload = (() => {
  let job = null;
  const steps = [];
  // The sprite sheets a lobby's sides use: faction and colour (world.js newWorld: a teammate of an earlier teammate's
  // faction takes the next colour), and the wrecks.
  function names(L) {
    const out = new Set(['burnt']);
    // (a Random side in the skirmish lobby: any faction, and as an earlier Random side may take any faction, the colours it
    // could push a later side to as well)
    if (L.slots) L.slots.forEach((x, i) => {
      const n = L.slots.slice(0, i).filter((o) => o.faction === x.faction).length, r = L.slots.slice(0, i).filter((o) => o.faction === 'random').length;
      for (const f of x.faction === 'random' ? ['allies', 'soviets', 'rebels'] : [x.faction]) for (let v = x.faction === 'random' ? 0 : n; v <= Math.min(2, (x.faction === 'random' ? i : n + r)); v++) out.add(f + v);
    });
    else { const f = (L.host && L.host.faction) || 'allies'; out.add(f + '0'); out.add((f === 'allies' ? 'soviets' : 'allies') + '0'); }
    return [...out].sort();
  }
  let sent = -1;
  function step(J) {
    const p = J.total ? Math.floor(J.done / J.total * 100) : 0;
    if (p === 100 || p - sent >= 5 || p < sent) { sent = p; Net.sendProg(p); }
    for (const f of steps) f(p);
  }
  async function want(L) {
    const map = validMap(L.host && L.host.map), key = map + '|' + names(L).join(',');
    if (job && job.key === key) return;
    const J = job = { key, done: 0, total: 0 };
    let list = [];
    try {
      // (phones and tablets: a battle of more than two sides uses the ordinary sprites, art.js newGround; fetch those)
      if (L.slots) SpriteSheets.setHd(!(typeof GROUND_ROOMY !== 'undefined' && !GROUND_ROOMY && L.slots.length > 2));
      list = GroundSheets.urls(map).concat(typeof CliffSheets !== 'undefined' ? CliffSheets.urls(map) : [], await SpriteSheets.urls(names(L)));
    } catch (_) {}
    if (job !== J) return;
    J.total = list.length; sent = -1; step(J);
    for (const u of list) {
      if (job !== J || Net.role) return;   // (another map or colours, or the battle began)
      try { const r = await fetch(u); if (r.ok) await r.arrayBuffer(); } catch (_) {}
      J.done++; step(J);
    }
  }
  return {
    want, onStep(f) { steps.push(f); },
    stop() { job = null; },   // (a skirmish started: its own loading takes over)
    // 0-100, or null before anything is known
    get progress() { return job && job.total ? Math.floor(job.done / job.total * 100) : job ? 0 : null; },
  };
})();

// The online page: host a game or join one from the server browser (a 4-letter code only phone to phone, when the server
// cannot be reached), then the lobby.
const Online = (() => {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const SIDE = { allies: 'Allies', soviets: 'Soviets' };
  // The Rebels (released 2026-12-12, every battle size): offered when the room is on a game server that plays them (its lobby
  // says `rebels`; an older server does not, and turns `rebels` into `allies`). Phone-to-phone rooms stay Allies and Soviets.
  const sidesFor = (L) => (L.via === 'server' && L.rebels ? Object.assign({}, SIDE, { rebels: 'Rebels' }, L.random ? { random: 'Random' } : {}) : SIDE);
  let root = null, body = null, rlEl = null, faction = 'allies', noteMsg = null;
  // The server browser: what the server last said (null: not asked yet; 'off': it cannot be reached), refreshed every few seconds.
  let rooms = null, browseT = 0, asking = false;
  const BROWSE_EVERY = 4000;
  // This phone's own bar moves at once (the others' come with the server's lobby messages).
  Preload.onStep((p) => {
    const el = root && root.querySelector('[data-prog-mine]');
    if (!el) return;
    el.firstElementChild.style.width = p + '%';
    el.querySelector('small').textContent = p >= 100 ? 'Ready' : 'Downloading ' + p + '%';
    el.classList.toggle('on-prog-done', p >= 100);
  });
  function build() {
    root = document.createElement('div');
    root.id = 'online';
    root.hidden = true;
    root.innerHTML = `<div class="fm-book" role="dialog" aria-modal="true" aria-labelledby="onTitle">
      <header class="fm-top"><span class="fm-brand">Online</span><div class="fm-tabs"></div>
        <button type="button" class="fm-close" aria-label="Close">✕</button></header>
      <div class="fm-page"><h2 id="onTitle">Play online</h2><div class="on-body"></div></div>
    </div><div class="rl-screen on-rl" role="dialog" aria-modal="true" aria-label="Online lobby" hidden></div>`;
    document.body.appendChild(root);
    body = root.querySelector('.on-body');
    rlEl = root.querySelector('.on-rl');
    // The lobby's pickers (the RA2 rows): a side, a team, the 1 v 1 sides.
    root.addEventListener('change', (e) => {
      const t = e.target.closest('select[data-on-sel]');
      if (!t || Net.booting) return;
      const k = t.dataset.onSel;
      if (k === 'faction') Net.setFaction(+t.dataset.slot, t.value);
      else if (k === 'swap') Net.swapSides();
      else if (k === 'team') Net.switchTeam();
    });
    root.addEventListener('click', (e) => {
      if (Net.booting) return;   // (a battle loading: the page stays until it runs)
      if (e.target.closest('.fm-close') || (e.target === root && !rlOn)) { close(); return; }
      const m = e.target.closest('[data-map]');
      if (m) { Net.setMap(m.dataset.map); return; }
      const b = e.target.closest('[data-on]');
      if (!b) return;
      const act = b.dataset.on;
      if (act === 'host' || act === 'cancel') noteMsg = null;
      if (act === 'host') Net.host(faction);
      else if (act === 'joinroom') Net.join(b.dataset.v, true);
      else if (act === 'specroom') Net.join(b.dataset.v, true, true);   // (a spectator's place)
      else if (act === 'refresh') refresh();
      else if (act === 'swap') Net.swapSides();
      else if (act === 'start') Net.startBattle();
      else if (act === 'cancel') { Net.leave(); render(); }
      else if (act === 'mode') Net.setMode(b.dataset.v);
      else if (act === 'diff') Net.setDiff(b.dataset.v);
      else if (act === 'faction') Net.setFaction(+b.dataset.slot, b.dataset.v);
      else if (act === 'team') Net.switchTeam();
      else if (act === 'mate') Net.setMate(+b.dataset.slot);
      else if (act === 'saves') Net.listSaves();
      else if (act === 'load') Net.loadSave(b.dataset.v);
      else if (act === 'unload') Net.loadSave(null);
    });
    root.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = root.querySelector('#onCode').value;
      if (v.replace(/[^a-z]/gi, '').length === 4) Net.join(v);
      else root.querySelector('.pf-msg').textContent = 'The code is 4 letters.';
    });
    Net.onChange(render);
  }
  function render() {
    if (!root || root.hidden) return;
    root.classList.toggle('on-boot', Net.booting);
    if (Net.role && Net.booting) { showRl(true); bootView(Net.lobby, Net.boot); return; }   // the battle loading: everyone's bars
    if (Net.role) { close(); return; }   // the battle has started
    const L = Net.lobby;
    showRl(!!(L && !L.failed && L.connected && (L.via === 'server' ? L.slots : L.guest)));
    if (!L || L.failed) {
      const fallback = rooms === 'off' || (rooms && rooms.version !== VERSION);
      body.innerHTML = `${L && L.failed ? `<p class="on-error" role="alert">${esc(L.failed)}</p>` : ''}${noteMsg ? `<p class="lb-intro" role="status"><b>${esc(noteMsg)}</b></p>` : ''}
        <p class="lb-intro">Host a game for others to join, or join one of the open games below.</p>
        <div class="on-btns"><button type="button" class="pf-btn on-go" data-on="host">Host a game</button></div>
        <div class="on-browser"><div class="on-browse-top"><h3>Open games</h3><button type="button" class="pf-btn" data-on="refresh"${asking ? ' disabled' : ''}>${asking ? 'Looking…' : 'Refresh'}</button></div>
        ${roomsHtml()}</div>
        ${fallback ? `<form class="pf-form"><label for="onCode">Phone to phone: join a friend's game with its 4-letter code</label><div class="pf-row">
          <input id="onCode" type="text" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABCD" enterkeyhint="go">
          <button type="submit">Join</button></div><p class="pf-msg" role="status"></p></form>` : ''}`;
      return;
    }
    if (L.status === 'starting') {
      body.innerHTML = `<p class="lb-intro">Opening a game…</p><div class="on-btns"><button type="button" class="pf-btn" data-on="cancel">Cancel</button></div>`;
      return;
    }
    try { Preload.want(L); } catch (_) {}   // (everything the battle will fetch, while waiting)
    if (L.via === 'server' && L.connected && L.slots) { serverLobby(L); return; }
    if (!L.connected || !L.guest) {
      const msg = L.me === 'host'
        ? (L.status === 'connecting' ? 'Your friend is joining…' : L.why === 'version' ? 'The game server runs a different version of the game, so this game is phone to phone: tell your friend to tap Play online, then join with this code. Restart the game to update.' : 'The game server cannot be reached, so this game is phone to phone: tell your friend to tap Play online, then join with this code.')
        : (L.status === 'connecting' ? 'Found the game. Connecting…' : `Looking for game ${esc(L.code)}…`);
      body.innerHTML = `${L.me === 'host' ? `<p class="on-code" aria-label="Room code">${esc(L.code)}</p>` : ''}<p class="lb-intro">${msg}</p>
        <div class="on-btns"><button type="button" class="pf-btn" data-on="cancel">Cancel</button></div>`;
      return;
    }
    // Phone to phone: host and guest, the host's side picked (the guest gets the other), the map, Start.
    const hostF = (L.host && L.host.faction) || 'allies', guestF = hostF === 'allies' ? 'soviets' : 'allies';
    const me = L.me === 'host', map = validMap(L.host && L.host.map);
    const sideSel = (f) => `<select data-on-sel="swap" aria-label="Side">${Object.keys(SIDE).map((k) => `<option value="${k}"${k === f ? ' selected' : ''}>${SIDE[k]}</option>`).join('')}</select>`;
    const rows = [
      rlRow({ name: esc((L.host && L.host.name) || '…') + (me ? ' (you)' : ''), you: me, bar: me ? mineBar() : '', faction: hostF, side: me ? sideSel(hostF) : null, colour: FACTIONS[hostF].pal.main, team: 'Side 1' }),
      rlRow({ name: esc((L.guest && L.guest.name) || '…') + (me ? '' : ' (you)'), you: !me, bar: me ? '' : mineBar(), faction: guestF, colour: FACTIONS[guestF].pal.main, team: 'Side 2' }),
    ].join('');
    rlScreen({ title: me ? 'Host Screen' : 'Battle', intro: me ? 'Connected. Pick your side and the map, then start the battle.' : 'Connected. The host picks sides and starts the battle.',
      rows, after: me ? `<h3 class="rl-sub">Map</h3>${mapCardsHtml(map, '', null, false, true)}` : '', map, label: '1 v 1',
      btns: (me ? '<button type="button" class="rl-btn rl-go" data-on="start">Start Game</button>' : '<p class="rl-wait">Waiting for the host…</p>') +
        '<button type="button" class="rl-btn rl-back" data-on="cancel">Leave</button>' });
  }
  // The online lobby in Red Alert 2's layout, like the skirmish lobby (maps.js MapSelect; CSS "Skirmish lobby"):
  // a row per place (Players, Side, Color, Team) on the left, the map's picture, the battle and the buttons on the right.
  let rlOn = false;
  function showRl(on) {
    rlOn = on;
    root.classList.toggle('rl', on);
    rlEl.hidden = !on;
    root.querySelector('.fm-book').hidden = on;
  }
  function rlScreen(o) {
    const m = MAPS[validMap(o.map)];
    rlEl.innerHTML = `<div class="rl-main">
        <h2 class="rl-title">${esc(o.title)}</h2>
        ${o.intro ? `<p class="rl-intro">${o.intro}</p>` : ''}
        <div class="rl-head"><span>Players</span><span>Side</span><span>Color</span><span>Team</span></div>
        <div class="rl-rows">${o.rows}</div>${o.before || ''}${o.after || ''}
      </div>
      <div class="rl-side">
        <div class="rl-panel rl-mapbox"><div class="rl-cap">${esc(o.title)}</div><div class="rl-shot">${m.img ? `<img src="${esc(m.img)}" alt="" width="224" height="224">` : '<span class="rl-noimg">?</span>'}</div></div>
        <div class="rl-panel rl-battle"><b>Battle</b><span>${esc(m.name)}${o.label ? ' (' + esc(o.label) + ')' : ''}</span></div>
        <div class="rl-btns">${o.btns || ''}</div>
      </div>`;
  }
  // o: { name (html), extra (html), you, bar (html), faction, side (html: a picker, or null for the name), colour, team (html or text), off }
  function rlRow(o) {
    const side = o.faction ? `<span class="rl-crest" data-faction="${o.faction}"></span>${o.side || `<span class="rl-fixed">${SIDE[o.faction] || (o.faction === 'rebels' ? 'Rebels' : o.faction === 'random' ? 'Random' : '')}</span>`}` : '';
    const team = /^</.test(o.team || '') ? o.team : `<span class="rl-fixed">${esc(o.team || '')}</span>`;
    return `<div class="rl-row${o.you ? ' rl-me' : ''}${o.off ? ' rl-off' : ''}">
      <div class="rl-c rl-name"><div class="rl-you"><b>${o.name}</b>${o.extra || ''}${o.bar || ''}</div></div>
      <div class="rl-c">${side}</div>
      <div class="rl-c">${o.colour ? `<span class="rl-col" style="background:${o.colour}"></span>` : ''}</div>
      <div class="rl-c">${team}</div>
    </div>`;
  }
  // The bars: this phone's downloads (Preload), and a progress figure (0-100) under another name.
  const progBar = (p, word, mine) => `<div class="on-prog rl-prog${p >= 100 ? ' on-prog-done' : ''}"${mine ? ' data-prog-mine' : ''}><i style="width:${p}%"></i><small>${p >= 100 ? 'Ready' : word + ' ' + p + '%'}</small></div>`;
  const mineBar = () => Preload.progress === null ? '' : progBar(Preload.progress, 'Downloading', true);
  // Each slot's colours as newWorld gives them (a side of an earlier side's faction takes the next).
  const slotColours = (slots) => slots.map((x, i) => {
    const n = slots.slice(0, i).filter((o) => o.faction === x.faction).length, F = FACTIONS[x.faction];
    return F ? (n === 0 ? F.pal : n === 1 ? F.alt : F.alt2).main : null;
  });
  function roomsHtml() {
    if (rooms === null) return '<p class="pf-small">Looking for games…</p>';
    if (rooms === 'off') return '<p class="pf-small">The game server cannot be reached right now. You can still play a friend phone to phone: one of you hosts and gets a 4-letter code, the other joins with it below.</p>';
    if (rooms.version !== VERSION) return '<p class="pf-small">The game server runs a different version of the game. Restart the game to update. Until then you can play a friend phone to phone: one of you hosts and gets a 4-letter code, the other joins with it below.</p>';
    if (!rooms.rooms.length) return '<p class="pf-small">No open games right now. Host one, and it shows up here for everyone else.</p>';
    return `<ul class="on-rooms">${rooms.rooms.map((r) => {
      const map = MAPS[validMap(r.map)] ? MAPS[validMap(r.map)].name : r.map, B = BATTLES[r.mode];
      const live = typeof r.battle === 'number';   // a battle under way (server.js openRooms): Watch only
      const what = [(B && B.online) || r.mode, map, B && B.coop ? DIFF_NAME[r.diff] || '' : '', r.resume ? 'saved battle' : '',
        live ? 'in battle ' + Math.floor(r.battle / 60) + ':' + String(r.battle % 60).padStart(2, '0') : ''].filter(Boolean).join(' · ');
      const img = MAPS[validMap(r.map)] && MAPS[validMap(r.map)].img;
      return `<li>${img ? `<img class="on-room-map" src="${esc(img)}" alt="${esc(map)}" width="64" height="64" loading="lazy">` : '<span class="on-room-map"></span>'}<div><b>${esc(r.name || 'Commander')}</b><small>${esc(what)}</small></div><span class="on-count">${live ? r.players + ' playing' : r.players + ' / ' + r.max}</span>
        ${!live && r.players < r.max ? `<button type="button" class="pf-btn on-go" data-on="joinroom" data-v="${esc(r.code)}">Join</button>` : ''}${(r.spec || 0) < (r.specMax || 0) ? `<button type="button" class="pf-btn" data-on="specroom" data-v="${esc(r.code)}">Watch</button>` : ''}</li>`;
    }).join('')}</ul>`;
  }
  const DIFF_NAME = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
  function refresh() {
    if (asking) return;
    asking = true; browseT = performance.now();
    if (!Net.lobby || Net.lobby.failed) render();
    Net.browse().then((j) => { asking = false; rooms = j || 'off'; browseT = performance.now(); if (!Net.lobby || Net.lobby.failed) render(); });
  }
  // While the page is open with no game: ask the server again every few seconds.
  setInterval(() => {
    if (!root || root.hidden || (Net.lobby && !Net.lobby.failed) || asking) return;
    if (performance.now() - browseT > BROWSE_EVERY) refresh();
  }, 1000);
  // A room on the game server: the battle (1 v 1, 2 v 2 or 3 v 3, or two or three of you against the
  // computer), its sides and who sits where, the map, and Start once every player's place is taken.
  // Every battle is offered; one the room's map is not made for moves the room to a map that is (setMode).
  const modes = () => Object.keys(BATTLES).map((k) => [k, BATTLES[k].online]);
  const DIFFS = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']];
  function serverLobby(L) {
    const lead = L.me === 'host', mode = L.mode || '1v1', R = L.resumeOf;
    const need = L.slots.filter((x) => !x.ai).length, have = L.slots.filter((x) => !x.ai && x.name).length;
    const pick = (label, list, cur, act, can) => `<div class="rl-fill"><span>${label}</span>${list.map(([k, l]) => `<button type="button" class="rl-btn rl-small${k === cur ? ' rl-on' : ''}"${can ? ` data-on="${act}" data-v="${k}"` : ' disabled'} aria-pressed="${k === cur}">${l}</button>`).join('')}</div>`;
    const B = battleOf(mode);
    const mineAlly = L.slots[L.mine] && L.slots[L.mine].ally;
    const canMove = B.size > 1 && !B.coop && L.slots.some((x, i) => x.ally !== mineAlly && !x.ai && !x.name);
    const cols = slotColours(L.slots);
    const teamName = (a) => (mode === '1v1' ? 'Side ' : 'Team ') + (a + 1);
    const rows = L.slots.map((x, i) => {
      const you = i === L.mine, canFlip = !R && (you || (lead && x.ai));
      const had = x.had && x.had !== x.name ? ` <small>(${esc(x.had)}'s)</small>` : '';
      const who = (x.ai ? (x.mate ? 'Computer teammate' : 'Computer') : x.name ? esc(x.name) + (you ? ' (you)' : '') : '<i>Open</i>') + had;
      // Co-op: the leader can give an open place on the players' team to a computer teammate, and take it back
      // (a saved battle: any place whose player is not here).
      const mate = lead && B.coop && (i > 0 || R) && x.ally === 0 && !x.name && (x.mate || !x.ai)
        ? ` <button type="button" class="rl-btn rl-small" data-on="mate" data-slot="${i}">${x.mate ? 'Open for a friend' : 'Add computer'}</button>` : '';
      const pg = x.ai || !x.name ? null : you && Preload.progress !== null ? Preload.progress : x.prog;
      const bar = pg === null || pg === undefined ? '' : progBar(pg, 'Downloading', you);
      const SD = sidesFor(L);
      const side = canFlip ? `<select data-on-sel="faction" data-slot="${i}" aria-label="Side">${Object.keys(SD).map((k) => `<option value="${k}"${k === x.faction ? ' selected' : ''}>${SD[k]}</option>`).join('')}</select>` : null;
      const team = you && canMove ? `<select data-on-sel="team" aria-label="Team">${[0, 1].map((a) => `<option value="${a}"${a === x.ally ? ' selected' : ''}>${teamName(a)}</option>`).join('')}</select>` : teamName(x.ally);
      return rlRow({ name: who, extra: mate, you, bar, faction: x.faction, side, colour: cols[i], team, off: !x.ai && !x.name });
    }).join('');
    const map = validMap(L.host && L.host.map);
    // The spectators (server.js R.specs): an Observer row each, and the places still open (RA2's Open Observer).
    const obs = (L.specs || []).map((n) => rlRow({ name: esc(n), team: 'Observer' }))
      .concat(Array.from({ length: Math.max(0, (L.specMax || 0) - (L.specs || []).length) }, () => rlRow({ name: '<i>Open Observer</i>', team: 'Observer', off: true }))).join('');
    if (L.spec) {
      rlScreen({ title: 'Observer', intro: 'You are watching this game. When it starts you see the whole map, live, with no fog.', rows: rows + obs, map, label: B.online,
        btns: '<p class="rl-wait">Waiting for the leader…</p><button type="button" class="rl-btn rl-back" data-on="cancel">Leave</button>' });
      return;
    }
    const intro = have < need ? `Your game is listed under Open games for anyone to join (${have} of ${need} players here).` : L.slots.some((x, i) => !x.ai && x.name && ((i === L.mine && Preload.progress !== null ? Preload.progress : x.prog) || 0) < 100) ? 'Everyone is here. Wait until every bar says Ready: whoever is still downloading would have to finish during the battle.' : lead ? 'Everyone is here and ready. Start the battle.' : 'Everyone is here and ready. The leader starts the battle.';
    const before = (L.saveErr ? `<p class="rl-msg" role="alert">${esc(L.saveErr)}</p>` : '') +
      (R ? `<p class="rl-intro"><b>Continuing a saved battle</b> (${Math.floor((R.t || 0) / 60)} min in). Everyone takes their own place again; ${lead ? 'give the place of anyone who is not here to the computer, then start.' : 'the leader starts it.'}</p>
        ${lead ? '<div class="rl-fill"><button type="button" class="rl-btn rl-small" data-on="unload">New battle instead</button></div>' : ''}` : '') +
      pick('Battle:', modes(), mode, 'mode', lead && !R) + (B.coop ? pick('Difficulty:', DIFFS, L.diff || 'normal', 'diff', lead && !R) : '') +
      (lead && !R && Object.values(BATTLES).some((x) => x.coop) ? savesHtml(L) : '');
    rlScreen({ title: lead ? 'Host Screen' : 'Battle', intro, before, rows: rows + obs, map, label: B.online,
      after: lead && !R ? `<h3 class="rl-sub">Map</h3>${mapCardsHtml(map, '', mode, false, true)}` : '',
      btns: (lead ? `<button type="button" class="rl-btn rl-go" data-on="start"${L.ready ? '' : ' disabled'}>${R ? 'Continue Battle' : 'Start Game'}</button>` : '<p class="rl-wait">Waiting for the leader…</p>') +
        '<button type="button" class="rl-btn rl-back" data-on="cancel">Leave</button>' });
  }
  // A battle loading (Net.boot): a row per place with its loading bar, until everyone is ready (the server or host sends 'run').
  function bootView(L, B) {
    let rows;
    if (L && L.slots) {
      const cols = slotColours(L.slots), mode = L.mode || '1v1';
      rows = L.slots.map((x, i) => {
        const you = !L.spec && i === Net.side, p = you ? B.mine : B.prog && B.prog[i] !== null && B.prog[i] !== undefined ? B.prog[i] : null;
        const who = x.ai ? (x.mate ? 'Computer teammate' : 'Computer') : esc(x.name || 'Commander') + (you ? ' (you)' : '');
        return rlRow({ name: who, you, bar: x.ai || p === null ? '' : progBar(p, 'Loading', false), faction: x.faction, colour: cols[i], team: (mode === '1v1' ? 'Side ' : 'Team ') + (x.ally + 1) });
      }).join('') + (L.spec ? rlRow({ name: 'You', you: true, bar: progBar(B.mine, 'Loading', false), team: 'Observer' }) : '');
    } else {
      const me = L && L.me === 'host', other = L && (me ? L.guest : L.host), hostF = (L && L.host && L.host.faction) || 'allies', guestF = hostF === 'allies' ? 'soviets' : 'allies';
      const mine = rlRow({ name: 'You', you: true, bar: progBar(B.mine, 'Loading', false), faction: me ? hostF : guestF, colour: FACTIONS[me ? hostF : guestF].pal.main, team: me ? 'Side 1' : 'Side 2' });
      const theirs = rlRow({ name: esc((other && other.name) || 'Friend'), bar: progBar(B.peerDone ? 100 : B.peer, 'Loading', false), faction: me ? guestF : hostF, colour: FACTIONS[me ? guestF : hostF].pal.main, team: me ? 'Side 2' : 'Side 1' });
      rows = me ? mine + theirs : theirs + mine;
    }
    rlScreen({ title: 'Loading', intro: '<b>Loading the battle.</b> It begins when every bar says Ready.', rows, map: L && L.host && L.host.map,
      label: L && L.mode ? battleOf(L.mode).online : '', btns: '<p class="rl-wait">Loading…</p>' });
  }
  // Saved co-op battles this room's players were in: a button, then the list to pick from.
  const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(t)) / 60000)); return m < 60 ? m + ' min ago' : m < 2880 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };
  function savesHtml(L) {
    if (!Array.isArray(L.saves)) return `<div class="on-btns"><button type="button" class="rl-btn rl-small" data-on="saves"${L.saves === 'wait' ? ' disabled' : ''}>${L.saves === 'wait' ? 'Looking…' : 'Saved co-op battles'}</button></div>`;
    if (!L.saves.length) return `<p class="pf-small">${L.savesFailed ? 'Could not reach the saved battles. Try again later.' : 'No saved co-op battles with the players in this room.'}</p>`;
    const row = (x) => {
      const names = (x.players || []).filter((p) => !p.ai).map((p) => esc(p.name || 'Commander')).join(', ');
      const map = MAPS[validMap(x.map)] ? MAPS[validMap(x.map)].name : x.map;
      return `<li><button type="button" class="pf-btn" data-on="load" data-v="${esc(x.id)}">Continue</button>
        <b>${esc(map)}</b>, ${esc((BATTLES[x.mode] && BATTLES[x.mode].online) || x.mode)}, ${esc(x.difficulty || '')}: ${Math.floor((x.game_t || 0) / 60)} min in, saved ${ago(x.saved_at)}<br><small>${names}</small></li>`;
    };
    return `<p class="lb-intro">Saved co-op battles:</p><ul class="on-saves">${L.saves.map(row).join('')}</ul>`;
  }
  // note: a line to show above the choices (a saved battle).
  function open(f, note) {
    if (!root) build();
    faction = f || faction;
    if (note && !Net.lobby) noteMsg = note;
    root.hidden = false;
    refresh();
    render();
  }
  function close() { if (root) root.hidden = true; }
  return { open, close };
})();

// Filled in by ui.js: starting an online battle.
const UIBridge = { start() {} };
