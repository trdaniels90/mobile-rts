#!/usr/bin/env python3
"""V9 Phase 2 rocks (Red_Horizon_V9_Rock_Asset_Pack: 38 RGBA pieces at 4x, manifest.json with categories and anchors),
built for the game (Copper Bluffs only, src/tpack.js tpackV9Load):
- pics/rocks-v9.webp: the kept pieces in one strip at 4 px a screen px (lossless, alpha), cleaned.
- tpack/rocks-v9.json: { items: [[x, w, h, ox, oy]], cats: { L: [...], M, F, S, ML, MM, R }, names: [...] }; ox, oy: the
  top left from the anchor (the rock's front ground contact), screen px.
Clean-up (the pieces are concept-sheet extractions, README): the rock's solid body is labelled and any piece of it not
joined to the main mass (shards of neighbouring rocks the cut-out caught) is dropped with its shadow; specks go; the
supplied cast shadow is kept as it is (one, soft, down and right); highlights over 215 are eased toward it. The anchor is
the manifest's, moved to the measured front contact (the lowest solid row near it) when they differ by more than 4 px.
Nothing is sharpened or resized.
    python3 -I tools/tpack/v9_art.py <pack folder> <repo> [rejected names...]
"""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as nd

src, repo, reject = sys.argv[1], sys.argv[2], set(sys.argv[3:])
man = json.load(open(os.path.join(src, 'manifest.json')))['sprites']
K = 4
tiles, items, names, cats, report = [], [], [], {}, []
X = 0
for m in man:
    name = os.path.basename(m['file'])[:-4]
    if name in reject: continue
    a = np.asarray(Image.open(os.path.join(src, m['file'])).convert('RGBA')).astype(float)
    al = a[..., 3]; L = a[..., :3] @ [0.3, 0.59, 0.11]
    solid = (al > 200) & (L > 55)   # the rock (the cast shadow is dark and see-through)
    solid0 = solid.copy()
    # thin ragged fringes the cut-out left on the edges (under about 6 px thick at 4x, 1.5 on screen) taken off: an opening of
    # the solid body, kept where the opened body (grown back a little) reaches
    op = nd.binary_opening(solid, structure=np.ones((3, 3)), iterations=3)
    solid = solid & nd.binary_dilation(op, iterations=2)
    lab, n = nd.label(nd.binary_dilation(solid, iterations=1))
    sz = nd.sum(solid, lab, range(1, n + 1)) if n else []
    keep_lab = [i + 1 for i, s in enumerate(sz) if s >= 0.12 * max(sz)] if n else []
    body = np.isin(lab, keep_lab) & (al > 8) & (nd.binary_dilation(solid, iterations=2) | ((al <= 200) & (L <= 55)))   # (the fringe's see-through edge pixels go with it)
    dropped = int(sum(s for i, s in enumerate(sz) if i + 1 not in keep_lab)) if n else 0
    # the shadow kept where it lies near the kept body (below and to the right of it)
    near = nd.binary_dilation(body, iterations=26)
    fringe = solid0 & ~solid
    edgeband = nd.binary_dilation(fringe, iterations=2) & ~nd.binary_dilation(solid, iterations=1)   # (the fringe's soft edge)
    keep = (body & ~fringe & ~edgeband) | ((al > 8) & ~solid0 & ~edgeband & near & (L <= 70))   # (the shadow: dark, never the rock's own fringe)
    out = a.copy(); out[~keep, 3] = 0
    # highlights over 215 eased toward it
    Lo = out[..., :3] @ [0.3, 0.59, 0.11]; hi = Lo > 215
    out[hi, :3] *= (215 + (Lo[hi] - 215) * 0.4)[:, None] / Lo[hi][:, None]
    # the anchor: the manifest's, or the measured front contact
    ax, ay = m['anchor']
    ys, xs = np.nonzero(body & (al > 200))
    col = np.abs(xs - ax) < 12
    fy = ys[col].max() if col.any() else ys.max()
    if abs(fy - ay) > 4: ay = int(fy)
    ys2, xs2 = np.nonzero(out[..., 3] > 6)
    x0, x1, y0, y1 = xs2.min(), xs2.max() + 1, ys2.min(), ys2.max() + 1
    crop = out[y0:y1, x0:x1]
    pm = crop.copy(); pm[..., :3] *= pm[..., 3:4] / 255
    t = Image.fromarray(np.clip(pm, 0, 255).astype(np.uint8), 'RGBa').convert('RGBA')
    items.append([X, t.width, t.height, round((x0 - ax) / K, 2), round((y0 - ay) / K, 2)])
    cats.setdefault(m['category'], []).append(len(names)); names.append(name); tiles.append(t); X += t.width + 2
    report.append((name, dropped, (m['anchor'][1], ay)))
strip = Image.new('RGBA', (X, max(t.height for t in tiles)))
for t, it in zip(tiles, items): strip.paste(t, (it[0], 0))
strip.save(os.path.join(repo, 'pics', 'rocks-v9.webp'), lossless=True, method=6)
json.dump({'items': items, 'cats': cats, 'names': names}, open(os.path.join(repo, 'tpack', 'rocks-v9.json'), 'w'))
print('rocks-v9.webp', strip.size, os.path.getsize(os.path.join(repo, 'pics', 'rocks-v9.webp')), {k: len(v) for k, v in cats.items()})
for r in report:
    if r[1] or r[2][0] != r[2][1]: print('  ', r[0], 'shard px dropped', r[1], 'anchor y', r[2][0], '->', r[2][1])
