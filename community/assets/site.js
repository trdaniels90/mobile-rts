'use strict';
// Red Horizon community site: shared header, footer and data helpers. Plain JavaScript, no build step.
// Data sources (see community/README.md):
//   - Game updates: ../src/version.js (RELEASES), the same notes as What's New in the game.
//   - Downloads: GitHub Releases of trdaniels90/mobile-rts, made by .github/workflows/desktop.yml.
//   - Leaderboard: Supabase rpc get_leaderboard (supabase/schema.sql), the same one the game shows.
//   - Public profiles and the bug board: Supabase functions in supabase/community.sql. Until they are applied the
//     pages say so instead of failing.
const RH = (() => {
  const SB_URL = 'https://yorrgemlhoxbxvyvzcwe.supabase.co/';
  const SB_KEY = 'sb_publishable_FkCzdcgsEyqNy_UwmajBiQ_kp8V2Vi6';   // the game's public key (src/report.js)
  const REPO = 'trdaniels90/mobile-rts';
  const GAME = '../?play';   // the browser game, one level up (GitHub Pages: /mobile-rts/, Cloudflare Pages: /). ?play: on
  // playredhorizon.com a bare / opens this site instead (index.html), so links to the game carry a query

  const PAGES = [
    // Links have no .html: Cloudflare Pages redirects foo.html to foo, and the game's service worker (sw.js) used to turn
    // that redirect into "page cannot be reached". GitHub Pages and Cloudflare both serve foo as foo.html.
    ['./', 'Home', 'index'], ['gallery', 'Gallery'], ['updates', 'Updates'],
    ['windows', 'Windows'], ['mac', 'macOS'], ['bugs', 'Bug board'],
    ['leaderboard', 'Leaderboard'], ['stats', 'Stats'], ['replays', 'Replays'], ['players', 'Players'],
  ];

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (sel, root) => (root || document).querySelector(sel);

  function chrome() {
    const here = document.body.dataset.page;
    const nav = PAGES.map(([href, label, id]) =>
      `<a href="${href}"${(id || href) === here ? ' aria-current="page"' : ''}>${label}</a>`).join('');
    document.body.insertAdjacentHTML('afterbegin', `<a class="skip" href="#main">Skip to content</a>
      <header class="top"><div class="wrap">
        <a class="brand" href="./"><img src="../icons/icon-192.png" alt="">Red Horizon</a>
        <button class="menu-btn" type="button" aria-expanded="false" aria-controls="nav">Menu</button>
        <nav class="nav" id="nav" aria-label="Community">${nav}</nav>
        <a class="btn small play" href="${GAME}">Play in your browser</a>
      </div></header>`);
    document.body.insertAdjacentHTML('beforeend', `<footer><div class="wrap">
        <span>Red Horizon is a fan-made real-time strategy game. All art, sound and music are original (see
        <a href="https://github.com/${REPO}/blob/main/CREDITS.md">credits</a>).</span>
        <span><a href="${GAME}">Play</a> · <a href="https://github.com/${REPO}">Source</a></span>
      </div></footer>`);
    const btn = $('.menu-btn'), navEl = $('#nav');
    btn.addEventListener('click', () => { const o = navEl.classList.toggle('open'); btn.setAttribute('aria-expanded', o); });
  }

  // ---- Supabase ----
  // A function that is not in the database yet answers 404 (PGRST202): callers show an empty state for that.
  class Missing extends Error {}
  async function rpc(name, args, token) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 9000);
    try {
      const r = await fetch(SB_URL + 'rest/v1/rpc/' + name, {
        method: 'POST', signal: ctl.signal,
        headers: { apikey: SB_KEY, Authorization: 'Bearer ' + (token || SB_KEY), 'Content-Type': 'application/json' },
        body: JSON.stringify(args || {}),
      });
      const body = await r.json().catch(() => null);
      if (r.status === 404 || (body && body.code === 'PGRST202')) throw new Missing(name);
      if (!r.ok) throw new Error((body && (body.message || body.msg)) || 'HTTP ' + r.status);
      return body;
    } finally { clearTimeout(t); }
  }

  // The game's sign-in (src/profile.js keeps it in localStorage as 'ps-auth'; same origin as the game). Refreshed here
  // the same way the game does it, and written back in the game's format so both stay signed in.
  async function session() {
    let s; try { s = JSON.parse(localStorage.getItem('ps-auth') || 'null'); } catch (_) { s = null; }
    if (!s || !s.access) return null;
    if (s.exp && s.exp - Date.now() > 60000) return s;
    try {
      const r = await fetch(SB_URL + 'auth/v1/token?grant_type=refresh_token', {
        method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: s.refresh }),
      });
      if (!r.ok) return null;
      const d = await r.json();
      s = { ...s, access: d.access_token, refresh: d.refresh_token, exp: Date.now() + (d.expires_in || 3600) * 1000 };
      localStorage.setItem('ps-auth', JSON.stringify(s));
      return s;
    } catch (_) { return null; }
  }
  const myName = () => { try { return JSON.parse(localStorage.getItem('ps-profile-name') || 'null') || ''; } catch (_) { return ''; } };

  async function upload(bucket, path, file, token) {
    const r = await fetch(SB_URL + 'storage/v1/object/' + bucket + '/' + path, {
      method: 'POST', headers: { apikey: SB_KEY, Authorization: 'Bearer ' + token, 'Content-Type': file.type || 'image/png', 'x-upsert': 'false' }, body: file,
    });
    if (r.status === 404 || r.status === 400) { const b = await r.json().catch(() => ({})); if (/bucket/i.test(b.message || b.error || '')) throw new Missing(bucket); throw new Error(b.message || 'Upload failed'); }
    if (!r.ok) throw new Error('Upload failed (' + r.status + ')');
    return SB_URL + 'storage/v1/object/public/' + bucket + '/' + path;
  }

  // Screenshots are shrunk on the page before upload (longest side 1600 px, JPEG, about 400 KB at most) so the Supabase
  // storage and the data served stay small. The buckets refuse anything over 1 MB (supabase/community.sql). Bug board, gallery.
  const MAX_SIDE = 1600, TARGET = 400 * 1024, LIMIT = 1024 * 1024;
  async function shrink(file) {
    const img = await createImageBitmap(file);
    let scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height)), blob = null;
    for (let tries = 0; tries < 6; tries++) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale));
      const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      for (const q of [0.82, 0.7, 0.6]) {
        blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', q));
        if (blob && blob.size <= TARGET) break;
      }
      if (blob && blob.size <= TARGET) break;
      scale *= 0.8;
    }
    img.close && img.close();
    if (!blob || blob.size > LIMIT) throw new Error('Could not make ' + file.name + ' small enough.');
    return blob;
  }

  // ---- GitHub Releases (made by the desktop workflow) ----
  let relCache = null;
  function releases() {
    if (!relCache) relCache = fetch('https://api.github.com/repos/' + REPO + '/releases?per_page=30', { headers: { Accept: 'application/vnd.github+json' } })
      .then((r) => { if (!r.ok) throw new Error('GitHub ' + r.status); return r.json(); })
      .then((list) => list.filter((x) => !x.draft && !x.prerelease));
    return relCache;
  }
  // The newest release that carries an asset matching the test, with that asset.
  async function newestAsset(test) {
    for (const rel of await releases()) { const a = rel.assets.find((x) => test(x.name)); if (a) return { rel, asset: a }; }
    return null;
  }
  // 'v2026.1202.5' -> '2026.12.02.5' (the app version is YEAR.MMDD.N because semver cannot hold the game's dates).
  function gameVersion(tag) {
    const m = /^v?(\d{4})\.(\d{1,2})(\d{2})\.(\d+)$/.exec(tag || '');
    if (!m) return (tag || '').replace(/^v/, '');
    return `${m[1]}.${m[2].padStart(2, '0')}.${m[3]}${m[4] !== '0' ? '.' + m[4] : ''}`;
  }

  const mb = (n) => (n / 1048576).toFixed(0) + ' MB';
  const when = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const mins = (s) => s == null ? '–' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  // Map names by id (src/maps.js MAPS: keep in step when a map is added). A custom map from the editor has its own id.
  const MAP_NAMES = { bridge: 'A Bridge Too Far', river: 'Three Crossings', snowbound: 'Snowbound', lakes: 'Lakeside', twinlakes: 'Twin Lakes',
    village: 'Crossroads Village', city: 'Rivergate City', frost: 'Frostlight Valley', marsh: 'Heron Fen', berlin: 'Berlin', isles: 'Twin Isles' };
  const mapName = (id) => !id ? '–' : MAP_NAMES[id] || 'Custom map';
  const hours = (s) => { s = Number(s) || 0; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h.toLocaleString()}h ${m}m` : `${m}m`; };
  // Online battle kinds (src/maps.js BATTLES) and the game server (src/net.js): its /rooms lists the battles under way.
  const MODES = { skirmish: 'Skirmish', '1v1': '1 v 1', '2v2': '2 v 2', coop: '2 v AI', '3v3': '3 v 3', coop3: '3 v AI', pve: 'Online co-op', pvp: 'Online battle' };
  const SERVER = 'https://red-horizon-rts.fly.dev/';
  // The game in a window on the page (a live battle or a replay: the game's ?watch= and ?replay= links, src/ui.js).
  // The game only loads when this opens: a live battle has two spectator places (server.js SPEC_MAX).
  function watch(query, title) {
    let box = document.getElementById('watchBox');
    if (!box) {
      document.body.insertAdjacentHTML('beforeend', `<div class="watchbox" id="watchBox" role="dialog" aria-modal="true" aria-label="Watch">
        <div class="watch-bar"><b class="watch-title"></b><a class="watch-tab" target="_blank" rel="noopener">Open full screen</a>
        <button type="button" class="watch-close" aria-label="Close">×</button></div><div class="watch-frame"></div></div>`);
      box = document.getElementById('watchBox');
      const close = () => { box.classList.remove('open'); box.querySelector('.watch-frame').innerHTML = ''; document.body.style.overflow = ''; };
      box.querySelector('.watch-close').addEventListener('click', close);
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.classList.contains('open')) close(); });
    }
    const src = GAME + '&' + query;
    box.querySelector('.watch-title').textContent = title || 'Watching';
    box.querySelector('.watch-tab').href = src;
    box.querySelector('.watch-frame').innerHTML = `<iframe src="${esc(src)}" title="${esc(title || 'Red Horizon')}" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
    box.classList.add('open'); document.body.style.overflow = 'hidden';
  }
  async function liveRooms() {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
    try { const r = await fetch(SERVER + 'rooms', { signal: ctl.signal, cache: 'no-store' }); if (!r.ok) throw new Error(r.status); return await r.json(); }
    finally { clearTimeout(t); }
  }
  const cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : '';

  function empty(title, html) { return `<div class="empty"><strong>${esc(title)}</strong>${html || ''}</div>`; }

  document.addEventListener('DOMContentLoaded', chrome);
  return { SB_URL, REPO, GAME, esc, $, rpc, Missing, session, myName, upload, shrink, releases, newestAsset, gameVersion, mb, when, mins, cap, empty, mapName, hours, MODES, SB_KEY, watch, liveRooms };
})();
