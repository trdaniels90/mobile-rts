// Authoritative event trace of an online battle on the in-process game server, for tests (Phase 2.12). Nothing in src/ or
// server/ changes: a test that loads server/server.js in its own process attaches this to a room once its battle runs, and to
// each page. It sees every write to the state it watches (property accessors on the live objects, wrappers on the live
// functions), so an event cannot be missed between two polls, and it costs nothing when no test attaches it.
//
// Server (traceRoom(R)): every event { at (wall-clock ms, the same clock as the pages'), src: 'server', ev, t (server G.t), ... }:
//   loss          a seat's connection is gone (seat.ws set to null by server.js drop): cause 'close' (its socket closed) or
//                 'silent' (tick found it quiet for SILENT), with heardAgo (ms since the server last heard it) and the state;
//   takeover      a seat's new connection replaced one the server still had (it rejoined before the server noticed the loss);
//   reattach      the seat's connection is back (server.js join: the same phone takes its own seat again) = reconnection accepted;
//   held-on/-off  R.held (the battle is held, 'away' sent to the others / 'resume' sent), with what set it (drop, tick, away);
//   hold-start/-end  G.hold, written by every server tick: the first tick that holds, the first that runs again (with the state);
//   hold-tick     each tick that holds (G.hold written true), with G.t: the simulation ticks during a hold;
//   update-held   the simulation stepped (R.update) while a seat was missing or G.hold was set: must never happen;
//   peer          a seat's snapshot peer replaced (full: the next snapshot carries everything = resync scheduled);
//   resync-sent   a full snapshot sent to a seat, with the server's state of that side at that very step;
//   sent          other messages the server sends a seat: away, resume, room, run, err;
//   cmd-recv      a command ('c') arrived from a seat: hold at receipt, accepted (carried out) or not;
//   cmd-exec      a command carried out (NetCore.applyCommand), with its function and arguments;
//   away          a seat's away flag changed;
//   dead-drop     (silent cut only) a message to or from a seat the test made silent, dropped.
// Counters: T.updates (simulation steps), T.ticks (server ticks: writes of G.hold), T.snaps[side] (snapshots sent).
// T.hist: when an array, the state of every side after every simulation step (for comparing a copy with the server at the
// copy's own time); T.histOn(true|false).
// T.silence(side): the test's silent cut: from now on nothing passes on that seat's current connection either way and its
// close is not seen (the server finds it silent after SILENT, like a dead network); a new connection is unaffected.
//
// Page (pageInstall, then pageBattle once the battle runs): window.__nt.ev, the same shape with src: 'page':
//   ws-new (a connection attempt), ws-open, ws-close (code, clean), send (join, resume, away, back, quit, bye), send-c (a command
//   sent, its function and arguments, the socket's readyState), recv (room = reconnection accepted, away, resume, run, err),
//   resync-recv / resync-applied (a full snapshot received, and the copy's state right after it was applied), hold (the copy's
//   G.hold changed: the waiting card, with Net.waiting and whether it is connected).
'use strict';
const { performance } = require('perf_hooks');
const now = () => +(performance.timeOrigin + performance.now()).toFixed(2);

// A side's state on the server: credits, credits plus what its queues and labs have spent (wealth), queues, units.
function sideState(G, s) {
  const T = G.teams[s], q = [];
  let spent = 0;
  for (const k in T.queues) {
    const v = T.queues[k];
    for (const x of Array.isArray(v) ? v : v ? [v] : []) { q.push([k, x.type, +(+x.progress).toFixed(4), Math.round(x.spent || 0)]); spent += x.spent || 0; }
  }
  for (const k in T.labs || {}) spent += T.labs[k].spent || 0;
  const units = [];
  for (const e of G.entities) if (e.alive && e.team === s) units.push([e.id, e.type, Math.round(e.hp)]);
  units.sort((a, b) => a[0] - b[0]);
  return { credits: +T.credits.toFixed(3), wealth: Math.round((T.credits + spent) * 1000) / 1000, q, units };
}
function serverState(G) {
  const ids = [];
  for (const e of G.entities) if (e.alive) ids.push(e.id);
  return { t: +G.t.toFixed(3), sides: G.teams.map((_, s) => sideState(G, s)), n: ids.length, idsum: ids.reduce((a, b) => a + b, 0) };
}

function traceRoom(R, opts = {}) {
  const G = R.G, N = R.NetCore;
  const T = { ev: [], updates: 0, ticks: 0, holdTicks: 0, execN: 0, snaps: {}, hist: null, cmds: [] };
  const push = (ev, o) => { const e = Object.assign({ at: now(), src: 'server', ev, t: +(+R.G.t).toFixed(3) }, o); T.ev.push(e); if (opts.echo) console.log('TRACE', JSON.stringify(e).slice(0, 300)); return e; };
  T.push = push;
  T.state = () => serverState(R.G);
  const cause = () => { const s = new Error().stack || ''; return / at drop /.test(s) ? 'drop' : / at onMessage /.test(s) ? 'message' : / at tick /.test(s) ? 'tick' : / at start /.test(s) ? 'start' : 'other'; };
  const missing = () => R.seats.filter((s) => !s.left && (!s.ws || s.away)).map((s) => s.side);

  // G.hold: every server tick writes it.
  let hold = !!G.hold;
  Object.defineProperty(G, 'hold', { configurable: true, enumerable: true, get() { return hold; }, set(v) {
    T.ticks++;
    const b = !!v;
    if (b && !hold) push('hold-start', { missing: missing(), state: serverState(G) });
    else if (!b && hold) push('hold-end', { state: serverState(G) });
    if (b) { T.holdTicks++; push('hold-tick', { n: T.holdTicks }); }
    hold = v;
  } });
  // R.held: the battle is held ('away' sent) until the tick that sends 'resume'.
  let held = !!R.held;
  Object.defineProperty(R, 'held', { configurable: true, enumerable: true, get() { return held; }, set(v) {
    if (!!v !== !!held) push(v ? 'held-on' : 'held-off', { by: cause(), missing: missing() });
    held = v;
  } });
  // The simulation's steps.
  const upd = R.update;
  R.update = function (dt) {
    const miss = missing();
    if (miss.length || hold) push('update-held', { dt, missing: miss, hold: !!hold });
    T.updates++;
    const r = upd.apply(this, arguments);
    if (T.hist) { T.hist.push({ t: R.G.t, at: now(), s: R.G.teams.map((_, s) => sideState(R.G, s)) }); if (T.hist.length > 900) T.hist.splice(0, 300); }
    return r;
  };
  T.histOn = (on) => { T.hist = on ? [] : null; };
  // Commands carried out.
  const apply = N.applyCommand;
  N.applyCommand = function (side, m) {
    T.execN++;
    const ok = apply.apply(this, arguments);
    const c = { side, f: m && m.f, a: JSON.stringify(m && m.a).slice(0, 200), ok: ok !== false };
    T.cmds.push(Object.assign({ at: now(), t: +R.G.t.toFixed(3) }, c));
    push('cmd-exec', c);
    return ok;
  };

  // A connection of a seat: what the server sends it, what it receives.
  function wrapWs(ws, seat) {
    if (!ws || ws.__nt) return;
    ws.__nt = { side: seat.side, dead: false };
    const send = ws.send;
    ws.send = function (d) {
      const side = seat.side;
      if (ws.__nt.dead) { ws.__nt.deadOut = (ws.__nt.deadOut || 0) + 1; return; }
      if (typeof d === 'string') {
        if (d.startsWith('{"k":"s"')) {
          T.snaps[side] = (T.snaps[side] || 0) + 1;
          if (d.includes('"full":true')) { let full = false, st = null; try { const m = JSON.parse(d); full = !!m.full; st = m.t; } catch (_) {} if (full) push('resync-sent', { side, snapT: st, bytes: d.length, state: sideState(R.G, side) }); }
        } else if (/^\{"k":"(away|resume|room|run|err|left|end|bye)"/.test(d)) push('sent', { side, k: /^\{"k":"(\w+)"/.exec(d)[1] });
      }
      return send.apply(this, arguments);
    };
    const emit = ws.emit;
    ws.emit = function (name) {
      if (ws.__nt.dead && (name === 'message' || name === 'close')) { ws.__nt.deadIn = (ws.__nt.deadIn || 0) + 1; if (name === 'close') push('dead-drop', { side: seat.side, what: 'close' }); return false; }
      return emit.apply(this, arguments);
    };
    let pend = null;
    ws.prependListener('message', (data) => {
      const s = data.toString();
      if (!s.startsWith('{"k":"c"')) { pend = null; return; }
      let m = null; try { m = JSON.parse(s); } catch (_) {}
      pend = m && { side: seat.side, f: m.f, a: JSON.stringify(m.a).slice(0, 200), hold: !!hold, execBefore: T.execN };
    });
    ws.on('message', () => { if (pend) { pend.accepted = T.execN > pend.execBefore; delete pend.execBefore; push('cmd-recv', pend); pend = null; } });
  }
  function watchSeat(seat) {
    if (seat.__nt) return;
    seat.__nt = true;
    let ws = seat.ws, peer = seat.peer, away = seat.away;
    wrapWs(ws, seat);
    Object.defineProperty(seat, 'ws', { configurable: true, enumerable: true, get() { return ws; }, set(v) {
      if (v === ws) return;
      if (!v) push('loss', { side: seat.side, cause: / at tick /.test(new Error().stack || '') ? 'silent' : 'close', heardAgo: Date.now() - seat.heard, state: serverState(R.G) });
      else if (ws) push('takeover', { side: seat.side, state: serverState(R.G) });
      else push('reattach', { side: seat.side, state: serverState(R.G) });
      ws = v;
      wrapWs(v, seat);
    } });
    Object.defineProperty(seat, 'peer', { configurable: true, enumerable: true, get() { return peer; }, set(v) {
      if (v !== peer && peer) push('peer', { side: seat.side, full: !!(v && v.full) });
      peer = v;
    } });
    Object.defineProperty(seat, 'away', { configurable: true, enumerable: true, get() { return away; }, set(v) {
      if (!!v !== !!away) push('away', { side: seat.side, v: !!v });
      away = v;
    } });
  }
  for (const s of R.seats) watchSeat(s);
  T.seat = (side) => R.seats.find((s) => s.side === side);
  T.silence = (side) => { const s = T.seat(side); if (s && s.ws && s.ws.__nt) { s.ws.__nt.dead = true; push('silence', { side }); return true; } return false; };
  T.since = (i) => T.ev.slice(i);
  return T;
}

// The page side: call pageInstall before the page opens any connection (before Online), pageBattle once its battle runs.
const PAGE_INSTALL = () => {
  if (window.__nt) return;
  const NT = window.__nt = { ev: [], wsN: 0 };
  const now = () => +(performance.timeOrigin + performance.now()).toFixed(2);
  NT.push = (ev, o) => { let t = null; try { t = G ? +(+G.t).toFixed(3) : null; } catch (_) {} NT.ev.push(Object.assign({ at: now(), src: 'page', ev, t }, o)); };
  NT.state = () => {
    const me = G.me, T = G.teams[me], q = [];
    for (const k in T.queues) { const v = T.queues[k]; for (const x of Array.isArray(v) ? v : v ? [v] : []) q.push([k, x.type, +(+x.progress).toFixed(4)]); }
    const units = G.entities.filter((e) => e.alive && e.team === me).map((e) => [e.id, e.type, Math.round(e.hp)]).sort((a, b) => a[0] - b[0]);
    return { t: +(+G.t).toFixed(3), me, credits: Math.round(T.credits * 1000) / 1000, q, units, n: G.entities.length };
  };
  const Base = window.WebSocket;
  class TW extends Base {
    constructor(u, p) {
      super(u, p);
      const id = ++NT.wsN, self = this;
      this.__ntId = id;
      NT.push('ws-new', { id });
      this.addEventListener('open', () => NT.push('ws-open', { id }));
      this.addEventListener('close', (e) => NT.push('ws-close', { id, code: e.code, clean: e.wasClean }));
      let desc = null;
      for (let o = Object.getPrototypeOf(this); o && !desc; o = Object.getPrototypeOf(o)) desc = Object.getOwnPropertyDescriptor(o, 'onmessage');
      let wrapped = null;
      Object.defineProperty(this, 'onmessage', { configurable: true, get() { return wrapped; }, set(f) {
        wrapped = f && function (e) {
          const d = e.data;
          let full = false;
          if (typeof d === 'string') {
            if (d.startsWith('{"k":"s"')) { if (d.includes('"full":true')) { full = true; const m = /"t":([\d.]+)/.exec(d.slice(0, 40)); NT.push('resync-recv', { id, snapT: m ? +m[1] : null }); } }
            else { const m = /^\{"k":"(\w+)"/.exec(d); if (m && /^(room|away|resume|run|err|left|end|bye)$/.test(m[1])) NT.push('recv', { id, k: m[1] }); }
          }
          const r = f.call(this, e);
          if (full) NT.push('resync-applied', { id, resyncs: Net.test.resyncs, state: NT.state() });
          return r;
        };
        if (desc && desc.set) desc.set.call(self, wrapped);
      } });
    }
    send(d) {
      if (typeof d === 'string' && !d.startsWith('{"k":"ping"') && !d.startsWith('{"k":"pong"') && !d.startsWith('{"k":"prog"')) {
        let m = null; try { m = JSON.parse(d); } catch (_) {}
        if (m && m.k === 'c') NT.push('send-c', { id: this.__ntId, f: m.f, a: JSON.stringify(m.a).slice(0, 200), rs: this.readyState });
        else if (m && /^(join|resume|away|back|quit|bye|loaded)$/.test(m.k)) NT.push('send', { id: this.__ntId, k: m.k, rs: this.readyState });
      }
      return super.send(d);
    }
  }
  window.WebSocket = TW;
};
const PAGE_BATTLE = () => {
  const NT = window.__nt;
  if (!NT || NT.battle === G) return;
  NT.battle = G;
  let h = G.hold;
  Object.defineProperty(G, 'hold', { configurable: true, enumerable: true, get() { return h; }, set(v) {
    if (!!v !== !!h) { h = v; NT.push('hold', { v: !!v, waiting: Net.waiting, connected: !!(Net.lobby && Net.lobby.connected) }); } else h = v;
  } });
};
const pageInstall = (page) => page.evaluate(PAGE_INSTALL);
const pageBattle = (page) => page.evaluate(PAGE_BATTLE);
const pageDrain = (page) => page.evaluate(() => (window.__nt ? window.__nt.ev.splice(0) : []));
const pageState = (page) => page.evaluate(() => window.__nt.state());

module.exports = { traceRoom, sideState, serverState, pageInstall, pageBattle, pageDrain, pageState, now };
