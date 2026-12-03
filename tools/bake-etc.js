// Bakes the phones' compressed ground (gl.js resStart, "the whole ground on the GPU, compressed"): each baked ground sheet
// (grounds/<map>/<i>.webp, tools/bake-ground.js) as ETC2 blocks, grounds/<map>/<i>.etc, made by gl.js's own etcEncode
// from the sheet as a phone decodes it (edges carried on to whole blocks as gl.js does). A phone then loads these instead
// of compressing the whole map itself while the battle starts: on the owner's iPhone that took 20-30 s on every core on
// the large maps, the phone got hot and iOS killed the page (3 v AI, 2026-11-29). Each map's entry in grounds/manifest.json
// gets `etc`: the sheets' key and the encoder's hash; a ground rebake rewrites the manifest without it (the game compresses
// on the phone again, as before) until this is run again.
//   node tools/bake-etc.js <repo>           bake (after every ground rebake)
//   node tools/bake-etc.js <repo> --check   exit 1 if any map's .etc files are missing or stale
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const HDB = process.argv.includes('--hd'); if (HDB) process.argv.splice(process.argv.indexOf('--hd'), 1);   // (--hd: grounds-hd/, the V13 pilot's HD sheets at the manifest's k)
const [root, flag] = process.argv.slice(2);
const dir = path.join(root, HDB ? 'grounds-hd' : 'grounds'), manPath = path.join(dir, 'manifest.json');
const glSrc = fs.readFileSync(path.join(root, 'src/gl.js'), 'utf8');
// gl.js's etcEncode, as its workers get it (the function's own text).
const etcSrc = (() => {
  const a = glSrc.indexOf('function etcEncode(');
  if (a < 0) throw new Error('etcEncode not found in src/gl.js');
  let d = 0, i = glSrc.indexOf('{', a);
  for (; i < glSrc.length; i++) { if (glSrc[i] === '{') d++; else if (glSrc[i] === '}' && --d === 0) break; }
  return glSrc.slice(a, i + 1);
})();
const ENC = crypto.createHash('sha1').update(etcSrc).update('edge-v1').digest('hex').slice(0, 12);
const man = JSON.parse(fs.readFileSync(manPath, 'utf8'));
const want = (id) => man.maps[id].key + '.' + man.code + '.' + ENC;

if (flag === '--check') {
  const stale = Object.keys(man.maps).filter((id) => man.maps[id].etc !== want(id)
    || Array.from({ length: man.maps[id].files }, (_, i) => i).some((i) => !fs.existsSync(path.join(dir, id, i + '.etc'))));
  console.log(stale.length ? 'etc grounds STALE (' + stale.join(', ') + '): run node tools/bake-etc.js <repo>' : 'etc grounds up to date');
  process.exit(stale.length ? 1 : 0);
}

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + path.resolve(root) + '/' + (HDB ? 'grounds-hd' : 'grounds') + '/manifest.json');
  await p.evaluate((s) => { window.etcEncode = (0, eval)('(' + s + ')'); }, etcSrc);
  let total = 0;
  for (const id of Object.keys(man.maps)) {
    const m = man.maps[id], per = Math.ceil(m.size / m.sheet);
    for (const f of fs.readdirSync(path.join(dir, id))) if (f.endsWith('.etc')) fs.rmSync(path.join(dir, id, f));
    for (let i = 0; i < m.files; i++) {
      const b64 = await p.evaluate(async ([webp, i, per, SH, WORLD, K]) => {
        const u = Uint8Array.from(atob(webp), (c) => c.charCodeAt(0));
        const bmp = await createImageBitmap(new Blob([u], { type: 'image/webp' }));
        const sx = (i % per) * SH, sy = Math.floor(i / per) * SH, w = Math.min(SH, WORLD - sx) * K, h = Math.min(SH, WORLD - sy) * K, w4 = (w + 3) & ~3, h4 = (h + 3) & ~3;   // (K: the sheet's pixels per world pixel, as gl.js resStart)
        const c = new OffscreenCanvas(w4, h4), x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(bmp, 0, 0);
        if (w4 > w) x.drawImage(c, w - 1, 0, 1, h, w, 0, w4 - w, h);   // (as gl.js resStart)
        if (h4 > h) x.drawImage(c, 0, h - 1, w4, 1, 0, h, w4, h4 - h);
        const d = etcEncode(new Uint8Array(x.getImageData(0, 0, w4, h4).data.buffer), w4, h4);
        let s = ''; for (let k = 0; k < d.length; k += 0x8000) s += String.fromCharCode(...d.subarray(k, k + 0x8000));
        return btoa(s);
      }, [fs.readFileSync(path.join(dir, id, i + '.webp')).toString('base64'), i, per, m.sheet, m.size, man.k || 1]);
      const buf = Buffer.from(b64, 'base64'); fs.writeFileSync(path.join(dir, id, i + '.etc'), buf); total += buf.length;
    }
    m.etc = want(id);
    console.log(id, m.files, 'sheets');
  }
  fs.writeFileSync(manPath, JSON.stringify(man));
  console.log('total', (total / 1e6).toFixed(1), 'MB; encoder', ENC);
  await b.close();
})();
