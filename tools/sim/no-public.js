// Private-test safeguard (Phase 2.11): no test may reach the public game server or open rooms on Supabase Realtime.
// Loaded into every test process with NODE_OPTIONS (tools/sim/run-suite.js always does this):
//   NODE_OPTIONS="--require <repo>/tools/sim/no-public.js" node tools/sim/<test>.js <repo> ...
// It needs no change to any test. Child node processes inherit NODE_OPTIONS, so they are covered too.
//
// In the browser (every Playwright context the test makes, through chromium/firefox/webkit .launch, browser.newContext,
// browser.newPage and launchPersistentContext):
//   - the public game server (red-horizon-rts.fly.dev, any scheme): WebSockets refused (closed at once) and HTTP aborted.
//     FATAL: any attempt fails the run.
//   - Supabase Realtime (wss://<project>.supabase.co/realtime/...), the phone-to-phone room codes (net.js signal): served
//     by a LOCAL stand-in in this process (a Phoenix broadcast hub: phx_join, heartbeat, broadcast to the others on the same
//     topic), so pvp.js and server.js's fallback to phone to phone still meet and play, but no channel is ever opened on the
//     public project. Counted ("served locally"), not fatal.
//   - Supabase HTTP (rest, auth, storage, functions: match reports, the leaderboard, accounts) not already answered by the
//     test's own page.route (tests that fake Supabase keep doing so: page routes come before these context routes): aborted
//     and counted. Not fatal by default: the game makes these anonymous calls in the background on any page (leaderboard,
//     match reports) and aborting them is the protection; with NO_PUBLIC_STRICT=1 they are fatal too. No test in the
//     release list needs the real Supabase REST service (the ones that use Supabase fake it with page.route).
// In Node (the test process itself, an in-process game server, child processes): net/tls connect, http(s).request, fetch
// and the global WebSocket to those hosts throw or fail at once. FATAL.
//
// A fatal attempt is logged at once ("NO-PUBLIC BLOCKED ...") and at exit the process prints
// "FAIL (no-public: n attempts to reach a public service)" and exits 1 whatever the test itself decided.
// NO_PUBLIC_LOG=<file>: every event (blocked, served locally) appended as JSON lines, for the runner's summary.
// NO_PUBLIC_OFF=1 turns it off (never in a release run; the runner refuses it).
'use strict';
if (!process.env.NO_PUBLIC_OFF && !global.__noPublic) {
  const fs = require('fs'), path = require('path');
  const S = global.__noPublic = { fatal: [], local: 0, aborted: 0, events: [] };
  const STRICT = !!process.env.NO_PUBLIC_STRICT;
  const GAME_HOST = /(^|\.)red-horizon-rts\.fly\.dev$/i, SUPA_HOST = /(^|\.)supabase\.co$/i;
  const GAME_URL = /^[a-z]+:\/\/([^/?#]*\.)?red-horizon-rts\.fly\.dev([:/?#]|$)/i;
  const SUPA_URL = /^[a-z]+:\/\/([^/?#]*\.)?supabase\.co([:/?#]|$)/i;
  const SUPA_RT = /^wss?:\/\/([^/?#]*\.)?supabase\.co(:\d+)?\/realtime\//i;
  const SUPA_WS = /^wss?:\/\/([^/?#]*\.)?supabase\.co([:/?#]|$)/i;
  const short = (u) => String(u).replace(/([?&](apikey|token|key)=)[^&]+/gi, '$1…').slice(0, 160);
  function note(kind, where, url, fatal) {
    const e = { kind, where, url: short(url), fatal: !!fatal, at: new Date().toISOString(), pid: process.pid };
    S.events.push(e);
    if (fatal) { S.fatal.push(e); console.log(`NO-PUBLIC BLOCKED ${kind} (${where}): ${e.url}`); }
    if (process.env.NO_PUBLIC_LOG) { try { fs.appendFileSync(process.env.NO_PUBLIC_LOG, JSON.stringify(e) + '\n'); } catch (_) {} }
  }
  process.on('exit', (code) => {
    if (S.fatal.length) {
      console.log(`NO-PUBLIC: ${S.fatal.length} attempt(s) to reach a public service were blocked: ${[...new Set(S.fatal.map((e) => e.kind + ' ' + e.url))].slice(0, 5).join(' | ')}`);
      console.log(`FAIL (no-public: ${S.fatal.length} attempts to reach a public service)`);
      process.exitCode = code || 1;
      if (!process.exitCode) process.exitCode = 1;
    }
    if (S.local || S.aborted) console.log(`no-public: ${S.local} Supabase Realtime connection(s) served by the local stand-in, ${S.aborted} Supabase HTTP request(s) aborted`);
  });

  // ---- Node: net, tls, http(s), fetch, WebSocket ----
  const hostOf = (o, a) => {
    if (typeof o === 'string' && /^[a-z]+:\/\//i.test(o)) { try { return new URL(o).hostname; } catch (_) { return ''; } }
    if (o instanceof URL) return o.hostname;
    if (o && typeof o === 'object') return o.hostname || o.host || o.servername || '';
    if (typeof a === 'string') return a;   // net.connect(port, host)
    return '';
  };
  const publicHost = (h) => { h = String(h || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, ''); return GAME_HOST.test(h) ? 'game-server' : SUPA_HOST.test(h) ? 'supabase' : null; };
  const guard = (where, h) => { const k = publicHost(h); if (k) { note(k, where, h, true); const e = new Error(`no-public: ${where} to ${h} refused (private test run: see tools/sim/no-public.js)`); e.code = 'ENOPUBLIC'; throw e; } };
  const net = require('net'), tls = require('tls'), http = require('http'), https = require('https');
  for (const [mod, names, tag] of [[net, ['connect', 'createConnection'], 'net'], [tls, ['connect'], 'tls']]) {
    for (const n of names) { const orig = mod[n]; mod[n] = function (o, a) { guard(tag + '.' + n, hostOf(o, a)); return orig.apply(this, arguments); }; }
  }
  for (const [mod, tag] of [[http, 'http'], [https, 'https']]) {
    for (const n of ['request', 'get']) { const orig = mod[n]; mod[n] = function (o) { guard(tag + '.' + n, hostOf(o)); return orig.apply(this, arguments); }; }
  }
  if (typeof global.fetch === 'function') {
    const orig = global.fetch;
    global.fetch = function (u) { const url = typeof u === 'string' ? u : u && (u.url || u.href) || String(u); try { guard('fetch', new URL(url).hostname); } catch (e) { if (e.code === 'ENOPUBLIC') return Promise.reject(e); } return orig.apply(this, arguments); };
  }
  if (typeof global.WebSocket === 'function') {
    const Orig = global.WebSocket;
    global.WebSocket = class extends Orig { constructor(u, p) { let h = ''; try { h = new URL(String(u)).hostname; } catch (_) {} guard('WebSocket', h); super(u, p); } };
  }

  // ---- The browser: every Playwright context ----
  // The local stand-in for Supabase Realtime: one hub per process, shared by every page (two pages of one test meet here).
  const hub = new Map();   // topic -> Set of sockets
  function realtime(ws) {
    S.local++; note('supabase-realtime', 'browser (local stand-in)', ws.url(), false);
    const joined = new Set();
    const out = (o) => { try { ws.send(JSON.stringify(o)); } catch (_) {} };
    ws.onMessage((m) => {
      let d; try { d = JSON.parse(String(m)); } catch (_) { return; }
      if (d.event === 'phx_join') {
        joined.add(d.topic);
        let set = hub.get(d.topic); if (!set) hub.set(d.topic, set = new Set());
        set.add(ws);
        out({ topic: d.topic, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: d.ref, join_ref: d.join_ref });
      } else if (d.event === 'heartbeat') out({ topic: 'phoenix', event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: d.ref });
      else if (d.event === 'phx_leave') { const set = hub.get(d.topic); if (set) set.delete(ws); joined.delete(d.topic); }
      else if (d.event === 'broadcast' && joined.has(d.topic)) {
        const self = false;   // (net.js joins with broadcast.self false)
        for (const o of hub.get(d.topic) || []) if (o !== ws || self) { try { o.send(JSON.stringify({ topic: d.topic, event: 'broadcast', payload: d.payload, ref: null })); } catch (_) {} }
      }
    });
    ws.onClose(() => { for (const t of joined) { const set = hub.get(t); if (set) set.delete(ws); } });
  }
  const guarded = new WeakSet();
  async function guardContext(ctx) {
    if (!ctx || guarded.has(ctx)) return ctx;
    guarded.add(ctx);
    await ctx.routeWebSocket(GAME_URL, (ws) => { note('game-server', 'browser WebSocket', ws.url(), true); ws.close({ code: 1008, reason: 'no-public' }).catch(() => {}); });
    await ctx.routeWebSocket(SUPA_WS, (ws) => {
      if (SUPA_RT.test(ws.url())) realtime(ws);
      else { note('supabase', 'browser WebSocket', ws.url(), true); ws.close({ code: 1008, reason: 'no-public' }).catch(() => {}); }
    });
    await ctx.route(GAME_URL, (r) => { note('game-server', 'browser HTTP', r.request().url(), true); return r.abort('blockedbyclient').catch(() => {}); });
    await ctx.route(SUPA_URL, (r) => { S.aborted++; note('supabase-http', 'browser HTTP', r.request().url(), STRICT); return r.abort('blockedbyclient').catch(() => {}); });
    return ctx;
  }
  function wrapBrowser(b) {
    if (!b || b.__noPublic) return b;
    b.__noPublic = true;
    const nc = b.newContext.bind(b);
    b.newContext = async function (...a) { return guardContext(await nc(...a)); };
    const np = b.newPage.bind(b);   // (Playwright's newPage makes its context through this.newContext, guarded above; guarded again here in case)
    b.newPage = async function (...a) { const p = await np(...a); await guardContext(p.context()); return p; };
    for (const c of b.contexts ? b.contexts() : []) guardContext(c);
    return b;
  }
  function wrapType(t) {
    if (!t || t.__noPublic) return;
    t.__noPublic = true;
    const L = t.launch.bind(t);
    t.launch = async function (...a) { return wrapBrowser(await L(...a)); };
    if (t.launchPersistentContext) { const P = t.launchPersistentContext.bind(t); t.launchPersistentContext = async function (...a) { return guardContext(await P(...a)); }; }
    if (t.connect) { const C = t.connect.bind(t); t.connect = async function (...a) { return wrapBrowser(await C(...a)); }; }
    if (t.connectOverCDP) { const C = t.connectOverCDP.bind(t); t.connectOverCDP = async function (...a) { return wrapBrowser(await C(...a)); }; }
  }
  // Patch whichever playwright the test will load: the same module (same resolved file) the test's require finds.
  const tryPatch = (name) => {
    const from = [process.argv[1] ? path.dirname(path.resolve(process.argv[1])) : null, process.cwd(), __dirname].filter(Boolean);
    for (const dir of from) {
      let f; try { f = require.resolve(name, { paths: [dir] }); } catch (_) { continue; }
      try { const m = require(f); for (const k of ['chromium', 'firefox', 'webkit']) wrapType(m[k]); if (m._electron) { const E = m._electron, L = E.launch.bind(E); if (!E.__noPublic) { E.__noPublic = true; E.launch = async (...a) => { const app = await L(...a); await guardContext(app.context()); return app; }; } } } catch (_) {}
    }
  };
  tryPatch('playwright'); tryPatch('playwright-core');
  S.guardContext = guardContext;   // (for a test that makes contexts some other way)
}
