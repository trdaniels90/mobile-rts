#!/usr/bin/env python3
"""The V6 shoreline and water package built for the game (Copper Bluffs; loaded only for a map with `v6Art: true`):
    python3 -I tools/tpack/v6_art.py <V6 folder> <repo>
Expects in the folder (names may differ: pass them in manifest.json or rename): shore*.png (seamless 1024 x 1024 embankment,
opaque), water*.png (seamless 1024 x 1024 slate water, opaque), boulder*.png (8-10 transparent, about 180 x 140) and,
optionally, abut*.png (transparent stone abutments, about 200 x 160). Writes:
- tpack/v6_art.js: TPACK_V6 = { shore: { w, h, b64 } (256 x 256 RGB, laid 160 world px a repeat), water: { w, h, b64 }
  (512 x 512 RGB, the water slot's size), boulders: [[x, w, h, ox, oy]...], abut: [...] }
- pics/boulders-v6.webp, pics/abut-v6.webp: strips at 4 px a screen px, each cut to its largest piece, foot anchored, a soft
  shadow down and right added (V5 boulders' recipe, tools/tpack/v5_phase2.py).
Then set `v6Art: true` on the map (src/maps.js and tools/map-entry-bluffs.py), add the files to sw.js ART, rebake the map's
ground and check the seams, the colours (no painted shadows that fight the light from the upper left) and the scale.
"""
import sys, os, json, base64, glob
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
src, repo = sys.argv[1], sys.argv[2]
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).astype(np.uint8).tobytes()).decode()
pick = lambda pat: sorted(glob.glob(os.path.join(src, pat)))
out = {}
if pick('shore*.png'): out['shore'] = {'w': 256, 'h': 256, 'b64': b64(np.asarray(Image.open(pick('shore*.png')[0]).convert('RGB').resize((256, 256), Image.LANCZOS)))}
if pick('water*.png'): out['water'] = {'w': 512, 'h': 512, 'b64': b64(np.asarray(Image.open(pick('water*.png')[0]).convert('RGB').resize((512, 512), Image.LANCZOS)))}
def strip(files, name, widest):
    K, items, tiles, X = 4, [], [], 0
    crops = []
    for f in files:
        a = np.asarray(Image.open(f).convert('RGBA')).copy(); m = a[..., 3] > 20
        lab, n = nd.label(nd.binary_dilation(m, iterations=4)); sz = nd.sum(m, lab, range(1, n + 1))
        a[..., 3] = np.where((lab == 1 + int(np.argmax(sz))) & m, a[..., 3], 0); im = Image.fromarray(a, 'RGBA'); crops.append(im.crop(im.getbbox()))
    sc = widest * K / max(c.width for c in crops)
    for c in crops:
        a = np.asarray(c).astype(float); al = a[..., 3] / 255; H, W = al.shape
        big = np.zeros((H + int(H * 0.2), W + int(W * 0.35), 4)); big[:H, :W] = a; sh = np.zeros(big.shape[:2])
        ys, xs = np.nonzero(al > 0.5); fy = ys.max()
        for k in range(1, 12):
            dx, dy = int(k * W * 0.022), int(k * H * 0.012); sh[dy:dy + H, dx:dx + W] = np.maximum(sh[dy:dy + H, dx:dx + W], al * (1 - k / 13))
        sh = np.asarray(Image.fromarray((sh * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))).astype(float) / 255 * 0.5
        A = big[..., 3] / 255; S = sh * (1 - A); big[..., :3] *= (A / np.maximum(A + S, 1e-6))[..., None]; big[..., 3] = (A + S) * 255
        pm = big.copy(); pm[..., :3] *= pm[..., 3:4] / 255
        w, h = max(1, round(big.shape[1] * sc)), max(1, round(big.shape[0] * sc))
        t = Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8), 'RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')
        fx = float(np.median(xs[ys > fy - H * 0.06]))
        items.append([X, w, h, round(-fx * sc / K, 2), round(-fy * sc / K, 2)]); tiles.append(t); X += w + 2
    S_ = Image.new('RGBA', (X, max(t.height for t in tiles)))
    for t, m in zip(tiles, items): S_.paste(t, (m[0], 0))
    S_.save(os.path.join(repo, 'pics', name + '-v6.webp'), lossless=True, method=6)
    return items
if pick('boulder*.png'): out['boulders'] = strip(pick('boulder*.png'), 'boulders', 46)
# abutments: flat ground pieces, painted into the ground (art.js groundPainter, abutDecal), not standing sprites: each as
# RGBA (4 px a screen px, cropped) with its anchor, the middle of its stone edge facing the deck (left piece: its right edge;
# right piece: its left edge). abut_01 is the west (left) piece, abut_02 the east.
dec = []
for i, f in enumerate(pick('abut*.png')):
    im = Image.open(f).convert('RGBA'); im = im.crop(im.getbbox()); a = np.asarray(im); al = a[..., 3] > 128
    cols = np.nonzero(al.any(0))[0]; edge = cols.max() if i == 0 else cols.min()
    band = al[:, max(0, edge - 6):edge + 1].any(1) if i == 0 else al[:, edge:edge + 7].any(1)
    ys = np.nonzero(band)[0]
    dec.append({'w': im.width, 'h': im.height, 'ax': int(edge), 'ay': int((ys.min() + ys.max()) / 2), 'span': int(ys.max() - ys.min()), 'b64': b64(a)})
if dec: out['abutDecal'] = dec
open(os.path.join(repo, 'tpack', 'v6_art.js'), 'w').write("'use strict';\n// The V6 shoreline and water package (tools/tpack/v6_art.py).\nconst TPACK_V6 = " + json.dumps(out) + ";\n")
print({k: (len(v) if isinstance(v, list) else v['w']) for k, v in out.items()})
