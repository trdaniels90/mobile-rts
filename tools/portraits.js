#!/usr/bin/env node
// Puts one finished portrait into the HUD (round 4.1): no HUD rebuild, no code change. Takes the artist's picture (PNG, JPEG or
// WebP, any size; the spec is 1600 x 1000, portraits/README.md), crops it to 16:10 from the centre if it is another shape,
// scales it to 640 x 400, writes portraits/<faction>/<type>.webp (WebP, quality 88), marks it final in
// portraits/manifest.json (with a version stamp, so browsers fetch the new picture rather than a cached one) and refreshes
// portraits/STATUS.md. The game reads the manifest when a battle starts: the next battle shows the new portrait.
//   node tools/portraits.js <repo> add <picture> <faction>/<type>[-strip]     e.g. ... add ~/art/htank.png soviets/htank
//   node tools/portraits.js <repo> remove <faction>/<type>[-strip]            (back to the fallback: the production picture)
// Framing (Phase 2.4, illustrated infantry), both optional, after the key:
//   --crop cx,cy,zoom  cut the 16:10 picture from the master around (cx, cy) (fractions of the master) at zoom >= 1 (1 = whole)
//   --focus fx,fy      the face (fractions of the runtime picture): where narrower HUD boxes (queue, group tiles) centre their
//                      crop (CSS object-position, ui.js Portraits.pos); no effect on the 16:10 production cards
//   --master <dir>     also keep the untouched original there (<faction>-<type>.<ext>, byte for byte)
// To publish to the diagnostics build, send the new portraits/<faction>/<type>.webp and portraits/manifest.json only.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const root = path.resolve(process.argv[2] || '.'), cmd = process.argv[3];
const manPath = path.join(root, 'portraits/manifest.json');
const man = JSON.parse(fs.readFileSync(manPath, 'utf8'));
const KEY = /^(allies|soviets|rebels|any)\/[a-z0-9]+(-strip|-tile)?$/;   // (-tile, Phase 2.5: a close crop for the group tiles and queue thumbnails, 320 x 274)
const save = () => { fs.writeFileSync(manPath, JSON.stringify(man, null, 1) + '\n'); execFileSync(process.execPath, [path.join(__dirname, 'portrait-status.js'), root], { stdio: 'inherit' }); };

(async () => {
  if (cmd === 'remove') {
    const key = process.argv[4]; if (!KEY.test(key || '')) throw new Error('key: <faction>/<type>[-strip]');
    const e = man.items[key]; if (!e) { console.log('no portrait for', key); return; }
    delete man.items[key]; const f = path.join(root, 'portraits', e.file); if (fs.existsSync(f)) fs.unlinkSync(f);
    save(); console.log('removed', key); return;
  }
  if (cmd !== 'add') throw new Error('usage: portraits.js <repo> add <picture> <faction>/<type>[-strip] | remove <key>');
  const pic = path.resolve(process.argv[4] || ''), key = process.argv[5], argv = process.argv.slice(6);
  const flag = (k) => { const i = argv.indexOf(k); return i < 0 ? null : argv[i + 1]; };
  const crop = (flag('--crop') || '0.5,0.5,1').split(',').map(Number), focus = flag('--focus') ? flag('--focus').split(',').map(Number) : null;
  if (crop.length !== 3 || crop.some((v) => !(v > 0)) || crop[2] < 1) throw new Error('--crop cx,cy,zoom (fractions, zoom >= 1)');
  if (!fs.existsSync(pic)) throw new Error('no such picture: ' + pic);
  if (!KEY.test(key || '')) throw new Error('key: <faction>/<type>[-strip], e.g. soviets/htank');
  const type = key.split('/')[1].replace(/-(strip|tile)$/, ''), TILE = /-tile$/.test(key), OW = TILE ? 320 : 640, OH = TILE ? 274 : 400;
  const src = fs.readFileSync(path.join(root, 'src/data.js'), 'utf8');
  const { UNIT_DEFS, BUILD_DEFS } = new Function('location', src + ';return { UNIT_DEFS, BUILD_DEFS };')({ search: '' });
  if (!UNIT_DEFS[type] && !BUILD_DEFS[type]) throw new Error(`no unit or structure called "${type}" in src/data.js (see portraits/STATUS.md for the names)`);
  const ext = path.extname(pic).toLowerCase(), mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const { chromium } = require('playwright');
  const b = await chromium.launch(), p = await b.newPage();
  const out = await p.evaluate(async ([url, crop, W, H]) => {
    const im = new Image(); im.src = url; await im.decode();
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const k = Math.max(W / im.width, H / im.height) * crop[2], sw = W / k, sh = H / k;
    const sx = Math.min(im.width - sw, Math.max(0, crop[0] * im.width - sw / 2)), sy = Math.min(im.height - sh, Math.max(0, crop[1] * im.height - sh / 2));
    g.imageSmoothingQuality = 'high'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.drawImage(im, sx, sy, sw, sh, 0, 0, W, H);
    return { w: im.width, h: im.height, data: c.toDataURL('image/webp', 0.88) };
  }, [`data:${mime};base64,` + fs.readFileSync(pic).toString('base64'), crop, OW, OH]);
  await b.close();
  const buf = Buffer.from(out.data.split(',')[1], 'base64'), file = key + '.webp';
  fs.mkdirSync(path.join(root, 'portraits', key.split('/')[0]), { recursive: true });
  fs.writeFileSync(path.join(root, 'portraits', file), buf);
  man.items[key] = { file, w: OW, h: OH, src: 'final', v: crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8) };
  if (crop[2] !== 1 || crop[0] !== 0.5 || crop[1] !== 0.5) man.items[key].crop = crop;
  if (focus) man.items[key].focus = focus;
  if (flag('--master') && !TILE) { const md = path.resolve(root, flag('--master')); fs.mkdirSync(md, { recursive: true }); fs.copyFileSync(pic, path.join(md, key.replace('/', '-') + ext)); man.items[key].master = path.relative(root, path.join(md, key.replace('/', '-') + ext)); }
  if (!TILE && Math.abs(out.w / out.h - 1.6) > 0.02) console.log(`note: the picture is ${out.w} x ${out.h}, not 16:10; its centre was used`);
  if (out.w < 1280) console.log(`note: the picture is only ${out.w} px wide; 1600 is asked for (portraits/README.md)`);
  save(); console.log('added', key, '->', 'portraits/' + file, `(${Math.round(buf.length / 1024)} KB)`);
})().catch((e) => { console.error(e.message); process.exit(1); });
