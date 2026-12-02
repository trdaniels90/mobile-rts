#!/usr/bin/env python3
"""V9 Phase 4 replacement rocks (Red_Horizon_V9_Final_Rock_Pack: 9 RGBA pieces at 4x, manifest.json), built for the game
(Copper Bluffs only, src/tpack.js tpackV9Load) into pics/rocks-v9f.webp and tpack/rocks-v9f.json, laid out as rocks-v9.json
({ items: [[x, w, h, ox, oy]], cats, names }). These are clean cut-outs, so only light repairs: single stray see-through
texels inside the rock (holes of up to 4 px) filled from their neighbours; highlights over 215 eased; the anchor moved to the
measured front contact when the manifest's is more than 4 px off. Nothing trimmed, sharpened or resized.
    python3 -I tools/tpack/v9f_art.py <pack folder> <repo> [rejected names...]
"""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as nd

src, repo, reject = sys.argv[1], sys.argv[2], set(sys.argv[3:])
man = json.load(open(os.path.join(src, 'manifest.json')))['assets']
CAT = {'large angular': 'L', 'rounded inland': 'RI', 'mossy large': 'ML', 'formation': 'F'}
tiles, items, names, cats, X = [], [], [], {}, 0
for m in man:
    name = m['file'][:-4]
    if name in reject: continue
    a = np.asarray(Image.open(os.path.join(src, m['file'])).convert('RGBA')).astype(float)
    al = a[..., 3]; L = a[..., :3] @ [0.3, 0.59, 0.11]
    body = (al > 200) & (L > 55)
    filled = nd.binary_fill_holes(nd.binary_closing(body, iterations=2))
    lab, n = nd.label(filled & (al < 200))
    for k in range(1, n + 1):
        h = lab == k
        if h.sum() > 4: continue
        ring = nd.binary_dilation(h, iterations=1) & ~h & (al > 200)
        if ring.any(): a[h, :3] = a[ring, :3].mean(0); a[h, 3] = 255
    Lo = a[..., :3] @ [0.3, 0.59, 0.11]; hi = (Lo > 215) & (a[..., 3] > 0)
    a[hi, :3] *= (215 + (Lo[hi] - 215) * 0.4)[:, None] / Lo[hi][:, None]
    ax, ay = m['anchor']
    ys, xs = np.nonzero(body); col = np.abs(xs - ax) < 14
    fy = ys[col].max() if col.any() else ys.max()
    moved = abs(fy - ay) > 4
    if moved: ay = int(fy)
    ys2, xs2 = np.nonzero(a[..., 3] > 6)
    x0, x1, y0, y1 = xs2.min(), xs2.max() + 1, ys2.min(), ys2.max() + 1
    pm = a[y0:y1, x0:x1].copy(); pm[..., :3] *= pm[..., 3:4] / 255
    t = Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8), 'RGBa').convert('RGBA')
    items.append([X, t.width, t.height, round((x0 - ax) / 4, 2), round((y0 - ay) / 4, 2)])
    cats.setdefault(CAT[m['category']], []).append(len(names)); names.append(name); tiles.append(t); X += t.width + 2
    print(name, 'anchor y', m['anchor'][1], '->', ay if moved else 'kept')
strip = Image.new('RGBA', (X, max(t.height for t in tiles)))
for t, it in zip(tiles, items): strip.paste(t, (it[0], 0))
strip.save(os.path.join(repo, 'pics', 'rocks-v9f.webp'), lossless=True, method=6)
json.dump({'items': items, 'cats': cats, 'names': names}, open(os.path.join(repo, 'tpack', 'rocks-v9f.json'), 'w'))
print('rocks-v9f.webp', strip.size, os.path.getsize(os.path.join(repo, 'pics', 'rocks-v9f.webp')), {k: len(v) for k, v in cats.items()})
