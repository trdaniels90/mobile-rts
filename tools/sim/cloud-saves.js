const { chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path');
// Saved games in the account: a phone (signed in) plays, autosaves and saves to slot 2; a computer signed in to the
// same account sees both, from the account, and continues slot 2 where the phone left it; winning there clears the
// autosave from the account, and the phone's own older copy of it goes too. Supabase is faked (rows and files in memory).
// node tools/sim/cloud-saves.js <repo>
(async () => {
  const [root] = process.argv.slice(2);
  const b = await chromium.launch();
  const UID = '11111111-2222-3333-4444-555555555555';
  const tok = 'x.' + Buffer.from(JSON.stringify({ sub: UID })).toString('base64url') + '.y';
  const rows = {}, files = {}, log = [];
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/json', '.png': 'image/png' };
  async function device(name, dev) {
    const ctx = await b.newContext({ ...dev, serviceWorkers: 'block' });
    const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(name + ': ' + e.message));
    await p.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
    await p.route('https://rh.test/**', (r) => {
      const f = path.join(root, new URL(r.request().url()).pathname.replace(/^\/$/, '/index.html'));
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
      r.fulfill({ status: 200, body: fs.readFileSync(f), contentType: types[path.extname(f)] || 'application/octet-stream' });
    });
    await p.route(/supabase\.co/, async (r) => {
      const q = r.request(), u = new URL(q.url()), m = q.method();
      const hdr = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: hdr });
      const authed = (q.headers().authorization || '') === 'Bearer ' + tok;
      let f = u.pathname.match(/storage\/v1\/object\/(?:authenticated\/)?saves\/(.+)$/);
      if (f) {
        if (!authed || !f[1].startsWith(UID + '/')) return r.fulfill({ status: 403, headers: hdr, body: '{}' });
        log.push(name + ' ' + m + ' file ' + f[1].slice(37));
        if (m === 'POST') { files[f[1]] = q.postDataBuffer(); return r.fulfill({ status: 200, headers: hdr, body: '{}' }); }
        if (m === 'DELETE') { delete files[f[1]]; return r.fulfill({ status: 200, headers: hdr, body: '[]' }); }
        return files[f[1]] ? r.fulfill({ status: 200, headers: hdr, contentType: 'application/octet-stream', body: files[f[1]] }) : r.fulfill({ status: 400, headers: hdr, body: '{}' });
      }
      if (/rest\/v1\/saves/.test(u.pathname)) {
        if (!authed) return r.fulfill({ status: 401, headers: hdr, body: '{}' });
        if (m === 'POST') { const x = JSON.parse(q.postData()); rows[x.slot] = x.meta; log.push(name + ' row ' + x.slot + (x.meta.gone ? ' gone' : '')); return r.fulfill({ status: 201, headers: hdr, body: '' }); }
        return r.fulfill({ status: 200, headers: hdr, contentType: 'application/json', body: JSON.stringify(Object.keys(rows).map((s) => ({ slot: s, meta: rows[s] }))) });
      }
      return r.fulfill({ status: 200, headers: hdr, contentType: 'application/json', body: '[]' });
    });
    await p.goto('https://rh.test/index.html');
    await p.evaluate(([t, uid]) => localStorage.setItem('ps-auth', JSON.stringify({ access: t, refresh: 'r', exp: Date.now() + 36e5, email: 'a@b.c', uid })), [tok, UID]);
    await p.reload(); await p.waitForTimeout(1200);
    return p;
  }
  const until = (p, f, ms = 15000) => p.waitForFunction(f, null, { timeout: ms });
  const phone = await device('phone', devices['iPhone 13 landscape']);
  await phone.tap('#startBtn'); await phone.tap('#maps [data-map-go]'); await until(phone, () => { const m = document.getElementById('maps'); return !m || m.hidden || getComputedStyle(m).display === 'none'; }, 60000);
  await phone.evaluate(() => { G.teams[0].isAI = true; for (let i = 0; i < 3 * 60 * 30 && !G.over; i++) { G.paused = false; update(1 / 30); } G.teams[0].isAI = false; });
  await phone.evaluate(() => document.getElementById('menuBtn').click());   // pause: autosaves, uploads
  await phone.waitForTimeout(2500);
  await phone.tap('#savesBtn'); await until(phone, () => document.querySelectorAll('#savesList li').length === 4);
  await phone.tap('#savesList li[data-slot="2"] [data-sv="save"]');
  await until(phone, () => /Saved to slot 2/.test(document.getElementById('savesNote').textContent));
  await phone.waitForTimeout(2500);
  const phoneT = await phone.evaluate(() => Math.round(G.t));
  const sizes = Object.fromEntries(Object.entries(files).map(([k, v]) => [k.slice(37), Math.round(v.length / 1024) + ' KB']));

  const pc = await device('pc', { viewport: { width: 1280, height: 800 } });
  const cont = await pc.evaluate(() => { const c = document.getElementById('continueBtn'); return c.hidden ? null : c.textContent; });
  await pc.click('#savesBtn'); await until(pc, () => document.querySelectorAll('#savesList [data-sv="load"]').length === 2);
  const pcList = await pc.evaluate(() => [...document.querySelectorAll('#savesList li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()));
  await pc.click('#savesList li[data-slot="2"] [data-sv="load"]');
  await until(pc, () => document.getElementById('menu').hidden, 30000);
  const pcT = await pc.evaluate(() => Math.round(G.t));
  // Win on the computer.
  await pc.evaluate(() => { for (const e of G.entities) if (e.alive && G.teams[e.team].ally === 1 && (PRODUCTION.includes(e.type) || e.def.deploys === 'cy')) damage(e, 1e7, 'HE', null); for (let i = 0; i < 40; i++) update(1 / 30); });
  await pc.waitForTimeout(3000);
  const autoRow = rows.auto && (rows.auto.gone ? 'gone' : 'live');
  // The phone, opened again: its autosave of that battle is gone; slot 2 stays.
  await phone.reload(); await phone.waitForTimeout(2500);
  const phoneCont = await phone.evaluate(() => !document.getElementById('continueBtn').hidden);
  // Delete slot 2 on the phone (two taps).
  await phone.tap('#savesBtn'); await until(phone, () => document.querySelectorAll('#savesList li').length === 4);
  await phone.tap('#savesList li[data-slot="2"] [data-sv="del"]'); await phone.tap('#savesList li[data-slot="2"] [data-sv="del"]');
  await phone.waitForTimeout(2000);
  console.log(JSON.stringify({ phoneT, sizes, pcContinue: cont, pcList, pcT, sameTime: phoneT === pcT, autoAfterWin: autoRow, phoneContinueAfter: phoneCont,
    slot2After: rows['2'] && rows['2'].gone ? 'gone' : 'live', filesLeft: Object.keys(files).map((k) => k.slice(37)), log, errs: phone.errs.concat(pc.errs).slice(0, 6) }, null, 1));
  await b.close();
})();
