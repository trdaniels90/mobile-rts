// Save replay on a player's copy (a skirmish), interrupted and tried again, against a stand-in for Supabase (the page's
// requests are answered here): storage keeps replays/c/<id>/<k>.rhr once (again: 409 Duplicate), replay_add_chunked lists
// only when every chunk is stored. First try: chunk 1 is stored but its answer is lost (the connection cut), and from chunk
// LOSE_FROM on the connection is down. The button must say it failed and nothing may be listed. Second try, the connection
// back: only the missing chunks go, and the replay is listed once. A third press does nothing (the button says Saved).
// Serve the repo (python3 -m http.server 8765), then   node tools/look/replay-save-retry.js [minutes] [map]
const { chromium } = require('playwright');
const [MIN = '4', map = 'village'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const store = new Map(), listed = new Map(), posts = [];
  let lostOnce = new Set([1]), downFrom = 3, lists = 0;
  await p.route(/fonts/, (r) => r.abort());
  await p.route(/supabase/, async (r) => {
    const u = r.request().url(), m = u.match(/storage\/v1\/object\/replays\/c\/([0-9a-f-]{36})\/(\d+)\.rhr$/);
    if (m && r.request().method() === 'POST') {
      const k = +m[2], key = m[1] + '/' + k; posts.push(k);
      if (k >= downFrom) return r.abort('connectionreset');
      if (store.has(key)) return r.fulfill({ status: 409, body: '{"statusCode":"409","error":"Duplicate","message":"The resource already exists"}' });
      store.set(key, r.request().postDataBuffer());
      if (lostOnce.has(k)) { lostOnce.delete(k); return r.abort('connectionreset'); }
      return r.fulfill({ status: 200, body: '{"Key":"x"}' });
    }
    if (/rpc\/replay_add_chunked/.test(u)) {
      lists++; const q = JSON.parse(r.request().postData()).p;
      for (let k = 0; k < q.chunks; k++) if (!store.has(q.id + '/' + k)) return r.fulfill({ status: 400, body: '{"message":"missing chunk"}' });
      if (!listed.has(q.id)) listed.set(q.id, q);
      return r.fulfill({ status: 200, body: JSON.stringify(q.id) });
    }
    return r.abort();
  });
  await p.goto('http://localhost:8765/index.html'); await p.waitForTimeout(4000);
  const fails = [], check = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) fails.push(what); };
  const chunks = await p.evaluate(async ([map, min]) => {
    __ps.mapId = map;
    __ps.startGame(11, Array.from({ length: 4 }, (_, i) => ({ faction: i % 2 ? 'soviets' : 'allies', ally: i % 2, ai: true, diff: 'normal' })));
    for (const t of G.teams) { t.isAI = true; t.auto = true; }
    Replay.start('skirmish');
    for (let i = 0; i < min * 60 * 30; i++) { __ps.update(1 / 30); Replay.tick(); }
    await Replay.finish();
    const el = Replay.saveBox(); el.id = 'sb'; el.style.cssText = 'position:fixed;left:20px;top:20px;z-index:99999;background:#000;padding:8px';
    document.body.appendChild(el);
    return Replay.kept.parts.length;
  }, [map, +MIN]);
  const press = async () => {
    await p.click('#sb button');
    await p.waitForFunction(() => { const t = document.querySelector('#sb button').textContent; return t === 'Save replay' || t === 'Replay saved'; }, null, { timeout: 120000, polling: 100 });
    return p.evaluate(() => ({ button: document.querySelector('#sb button').textContent, msg: document.querySelector('#sb .rp-msg').textContent }));
  };
  const a = await press(), p1 = posts.length;
  check(a.button === 'Save replay' && /connection/i.test(a.msg), `the first try fails and says so: "${a.msg}"`);
  check(listed.size === 0, `nothing listed (${listed.size})`);
  check(store.size === downFrom, `chunks 0-${downFrom - 1} stored, 1 although its answer was lost (${store.size})`);
  downFrom = Infinity;
  const c = await press(), sent2 = posts.slice(p1);
  check(c.button === 'Replay saved', `the second try saves: "${c.msg}"`);
  check(sent2.every((k) => k >= 3) && new Set(sent2).size === chunks - 3, `only the missing chunks sent (${sent2.join(',')})`);
  check(listed.size === 1 && [...listed.values()][0].chunks === chunks, `listed once, ${chunks} chunks`);
  const disabled = await p.evaluate(() => document.querySelector('#sb button').disabled);
  check(disabled && posts.length === p1 + sent2.length, 'a third press is not possible (saved)');
  console.log(JSON.stringify({ chunks, firstTryPosts: posts.slice(0, p1), secondTryPosts: sent2, listCalls: lists, errs: errs.slice(0, 3) }));
  console.log(fails.length ? fails.length + ' FAILED' : 'all passed');
  await b.close(); process.exit(fails.length ? 1 : 0);
})();
