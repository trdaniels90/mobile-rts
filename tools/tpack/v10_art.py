#!/usr/bin/env python3
"""V10 Phase 2 resource pieces (Red_Horizon_V10_Resource_Asset_Pack: 33 RGBA pieces at 4x, manifest.json with anchors),
built for the game (Copper Bluffs only, src/tpack.js tpackV10Load) into pics/res-v10.webp (one strip, lossless) and
tpack/res-v10.json: { items: [[x, w, h, ox, oy]], cats: { gold_large, gold_medium, gold_small, gem_large, gem_medium,
gem_cluster }, names, n: [pieces in each, 1 or the cluster's gem count] }; ox, oy: the top left from the anchor, screen px.
The pieces are clean renders: nothing is changed. A cluster's gem count is set by eye (its gems touch).
    python3 -I tools/tpack/v10_art.py <pack folder> <repo>
"""
import sys, os, json
import numpy as np
from PIL import Image
from scipy import ndimage as nd
src, repo = sys.argv[1], sys.argv[2]
man = json.load(open(os.path.join(src, 'manifest.json')))['assets']
tiles, items, names, cats, ns, X = [], [], [], {}, [], 0
for m in man:
    im = Image.open(os.path.join(src, m['file'])).convert('RGBA'); a = np.asarray(im)
    ax, ay = m['anchor']
    cat = m['category'] if m['category'].startswith('gold') else 'gem_' + m['id'].split('_')[-1]
    k = 1
    if cat == 'gem_cluster':   # (the gems in each cluster touch, so counted by eye from the pack's sheet)
        k = {'red': 3, 'blue': 2, 'green': 3, 'yellow': 2, 'violet': 3}[m['id'].split('_')[1]]
    items.append([X, im.width, im.height, round(-ax / 4, 2), round(-ay / 4, 2)])
    cats.setdefault(cat, []).append(len(names)); names.append(m['id']); ns.append(k); tiles.append(im); X += im.width + 2
strip = Image.new('RGBA', (X, max(t.height for t in tiles)))
for t, it in zip(tiles, items): strip.paste(t, (it[0], 0))
strip.save(os.path.join(repo, 'pics', 'res-v10.webp'), lossless=True, method=6)
json.dump({'items': items, 'cats': cats, 'names': names, 'n': ns}, open(os.path.join(repo, 'tpack', 'res-v10.json'), 'w'))
print('res-v10.webp', strip.size, os.path.getsize(os.path.join(repo, 'pics', 'res-v10.webp')), {c: len(v) for c, v in cats.items()}, 'cluster gems', [ (names[i], ns[i]) for i in cats['gem_cluster']])
