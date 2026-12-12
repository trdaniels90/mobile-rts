// Round 18 human A/B harness (PRIVATE TEST PACKAGE ONLY: never loaded by index.html or the game). The package's ab.html is the
// single-file build with this script added last. It:
//  - keeps the ore gone (no regrowth: the saves were made with the map's ore taken away at depletion), as the headless runs did;
//  - scales every secondary-income payout by ?inc= (0 off, 1 the game's rate; 0.5 is the harness-only half rate), as
//    tools/sim/bridge-hold-r18.js does: incPay wrapped here, nothing in the game's code changes;
//  - adds a panel on the main menu that puts one of the package's A/B saves (ab-saves/index.json) into save slot 1.
// Then: Saved games -> Slot 1 -> Load. Each save starts at the moment the ore ran out, you in the seat its name gives.
(() => {
  const q = new URLSearchParams(location.search), K = q.has('inc') ? Math.max(0, +q.get('inc') || 0) : 1;
  if (typeof growOre === 'function') { growOre = function () {}; spreadOre = function () {}; }
  if (typeof incPay === 'function') {
    const pay = incPay;
    incPay = function (team, src, amt, at) {
      team._k = (team._k || 0) + amt * K; const n = Math.floor(team._k + 1e-9); team._k -= n;
      if (n > 0) pay(team, src, n, at); else if (at && at.inc) at.inc.paid = null;
    };
  }
  const put = (k, v) => new Promise((res) => {
    const r = indexedDB.open('red-horizon', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('save');
    r.onsuccess = () => { const t = r.result.transaction('save', 'readwrite'); t.objectStore('save').put(v, k); t.oncomplete = () => res(true); t.onerror = () => res(false); };
    r.onerror = () => res(false);
  });
  async function panel() {
    let list = [];
    try { list = await (await fetch('ab-saves/index.json')).json(); } catch (_) {}
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;background:#111c;color:#eee;font:12px sans-serif;padding:8px;border:1px solid #c84;max-height:60vh;overflow:auto';
    d.innerHTML = `<b>Round 18 A/B</b> · secondary income <b>${K === 0 ? 'OFF' : K === 1 ? 'ON ($600/min)' : 'x' + K + ' (harness-only)'}</b> · ore stays gone<br>` +
      list.map((s, i) => `<button data-i="${i}" style="margin:2px 0;display:block">${s.label}</button>`).join('') + '<span id="abmsg"></span>';
    d.addEventListener('click', async (e) => {
      const b = e.target.closest('button[data-i]'); if (!b) return;
      const s = list[+b.dataset.i], rec = await (await fetch('ab-saves/' + s.file)).json();
      rec.meta.at = Date.now(); rec.meta.version = VERSION; rec.meta.slot = '1';
      const ok = (await put('slot1', { meta: rec.meta, state: rec.state, cam: rec.cam, ms: 0 })) && (await put('slot1-meta', rec.meta));
      d.querySelector('#abmsg').textContent = ok ? `In slot 1: ${s.label}. Saved games -> Slot 1 -> Load.` : 'Could not write the save.';
    });
    document.body.appendChild(d);
    const hide = () => { d.style.display = document.getElementById('menu') && !document.getElementById('menu').hidden ? '' : 'none'; };
    setInterval(hide, 500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', panel); else panel();
})();
