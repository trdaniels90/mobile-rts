'use strict';
// Share a screenshot (2026-12-02, owner): from the battle menu, the battlefield as it is (no sidebar, no menus) goes to the
// community site's gallery (community/gallery.html), where it waits for the owner's approval. The picture is taken by ui.js
// right after a fresh frame (the WebGL layer keeps no picture between frames), shrunk here to at most 1600 px and about
// 400 KB JPEG, uploaded into the player's own folder of the Supabase bucket `gallery`, and listed with submit_gallery_shot
// (supabase/community.sql). Needs a signed-in player with a commander name (Account, profile.js).
const ShareShot = (() => {
  const MAX_SIDE = 1600, TARGET = 400 * 1024, LIMIT = 1024 * 1024, TIMEOUT = 20000;
  const GALLERY = 'https://trdaniels90.github.io/mobile-rts/community/gallery';

  // The layers of the battlefield, drawn one over the other into one picture: the WebGL layer (#gl, when it is in use)
  // under the page's canvas (#game). Call in the same step as the frame was drawn.
  function grab(layers) {
    const base = layers[layers.length - 1];
    const w = base.width, h = base.height; if (!w || !h) return null;
    const k = Math.min(1, MAX_SIDE / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    for (const l of layers) if (l.width && l.height) g.drawImage(l, 0, 0, c.width, c.height);
    return c;
  }
  // The picture as a JPEG small enough for the gallery: lower quality first, then smaller.
  async function jpeg(c) {
    let blob = null;
    for (let tries = 0; tries < 5; tries++) {
      for (const q of [0.85, 0.75, 0.65]) {
        blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', q));
        if (blob && blob.size <= TARGET) return blob;
      }
      const d = document.createElement('canvas'); d.width = Math.round(c.width * 0.8); d.height = Math.round(c.height * 0.8);
      d.getContext('2d').drawImage(c, 0, 0, d.width, d.height); c = d;
    }
    return blob && blob.size <= LIMIT ? blob : null;
  }
  function timed(url, opts) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), TIMEOUT);
    return fetch(url, Object.assign({ signal: ctl.signal }, opts)).finally(() => clearTimeout(t));
  }
  // Resolves 'ok', 'signed out', 'no name', 'too many', 'offline' or 'failed'.
  async function send(blob, caption, map) {
    if (!Account.signedIn) return 'signed out';
    if (!Account.name) return 'no name';
    try {
      const t = await Account.ready(); if (!t) return 'signed out';
      const uid = Account.uid; if (!uid) return 'signed out';
      const path = uid + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
      const h = { apikey: SUPABASE.key, Authorization: 'Bearer ' + t };
      const up = await timed(SUPABASE.url + 'storage/v1/object/gallery/' + path, { method: 'POST', headers: Object.assign({ 'Content-Type': 'image/jpeg', 'x-upsert': 'false' }, h), body: blob });
      if (!up.ok) return up.status === 401 || up.status === 403 ? 'signed out' : 'failed';
      const url = SUPABASE.url + 'storage/v1/object/public/gallery/' + path;
      const r = await timed(SUPABASE.url + 'rest/v1/rpc/submit_gallery_shot', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, h),
        body: JSON.stringify({ p_url: url, p_caption: String(caption || '').slice(0, 120), p_map: map ? String(map).slice(0, 40) : null }) });
      if (!r.ok) return 'failed';
      const v = await r.json();
      return v === 'ok' || v === 'too many' || v === 'no name' || v === 'signed out' ? v : 'failed';
    } catch (_) { return navigator.onLine === false ? 'offline' : 'failed'; }
  }
  return { grab, jpeg, send, GALLERY };
})();
