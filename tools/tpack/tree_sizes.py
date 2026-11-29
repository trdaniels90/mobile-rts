#!/usr/bin/env python3
"""Size variants of the trees in pics/trees.webp (V3 test, 2026-11-29: varied woods; V3's own trees were not used): from a
strip and its table (defs.json: trees [x, w, h, ox, oy] at 4 px a screen px, pine, tree), each pine at 0.82, 1 and 1.15 of
its size and each leafy tree at 0.85 and 1, anchored at the same foot. Writes pics/trees.webp and tpack/defs.json.
    python3 -I tools/tpack/tree_sizes.py <strip.webp> <defs.json> <repo>
"""
import sys, os, json
from PIL import Image
strip_p, defs_p, repo = sys.argv[1:4]
S = Image.open(strip_p).convert('RGBA'); d = json.load(open(defs_p))
pines = set(d['pine'])
tiles, items, pine, tree, X = [], [], [], [], 0
for i, (x, w, h, ox, oy) in enumerate(d['trees']):
    if i not in pines and i not in d['tree']: continue
    crop = S.crop((x, 0, x + w, h))
    for sc in ((1.0, 0.82, 1.15) if i in pines else (1.0, 0.85)):
        t = crop if sc == 1 else crop.convert('RGBa').resize((max(1, round(w * sc)), max(1, round(h * sc))), Image.LANCZOS).convert('RGBA')
        (pine if i in pines else tree).append(len(items))
        items.append([X, t.width, t.height, round(ox * sc, 2), round(oy * sc, 2)]); tiles.append(t); X += t.width + 2
out = Image.new('RGBA', (X, max(t.height for t in tiles)))
for t, m in zip(tiles, items): out.paste(t, (m[0], 0))
out.save(os.path.join(repo, 'pics', 'trees.webp'), lossless=True, method=6)
d.update({'trees': items, 'pine': pine, 'tree': tree, 'treeSource': 'v2 sized'})
json.dump(d, open(os.path.join(repo, 'tpack', 'defs.json'), 'w'))
print(out.size, len(items), 'pines', len(pine), 'trees', len(tree))
