#!/usr/bin/env python3
"""The V3 vegetation (red_horizon_v3: 15 trees drawn for the game, straight RGBA at 4x, shadows painted in, trunk-foot
anchors in its manifest.json) packed into pics/trees.webp with its table in tpack/defs.json. Each tree is used as
delivered: no clean-up, no added shadow (it has its own), the manifest's anchor. For varied woods, each conifer is packed at
three sizes (0.82, 1, 1.15) and each deciduous tree at two (0.85, 1).
    python3 -I tools/tpack/trees_v3.py <V3 folder> <repo>
"""
import sys, os, json
from PIL import Image
src, repo = sys.argv[1], sys.argv[2]
man = json.load(open(os.path.join(src, 'manifest.json')))
SIZES = {'conifer': (1.0, 0.82, 1.15), 'deciduous': (1.0, 0.85)}
tiles, items, pine, tree, X = [], [], [], [], 0
for e in man:
    im = Image.open(os.path.join(src, e['file'])).convert('RGBA')
    x0, y0, x1, y1 = im.getbbox(); ax, ay = e['anchor']; k = e['scale']
    crop = im.crop((x0, y0, x1, y1))
    for sc in SIZES[e['type']]:
        w, h = max(1, round(crop.width * sc)), max(1, round(crop.height * sc))
        # (resized premultiplied, so the see-through shadow's edge takes no colour from the transparent pixels)
        t = crop if sc == 1 else crop.convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')
        (pine if e['type'] == 'conifer' else tree).append(len(items))
        items.append([X, w, h, round((x0 - ax) * sc / k, 2), round((y0 - ay) * sc / k, 2)])
        tiles.append(t); X += w + 2
strip = Image.new('RGBA', (X, max(t.height for t in tiles)))
for t, m in zip(tiles, items): strip.paste(t, (m[0], 0))
strip.save(os.path.join(repo, 'pics', 'trees.webp'), lossless=True, method=6)
d = json.load(open(os.path.join(repo, 'tpack', 'defs.json')))
d.update({'trees': items, 'pine': pine, 'tree': tree, 'treeSource': 'v3'})
json.dump(d, open(os.path.join(repo, 'tpack', 'defs.json'), 'w'))
print(strip.size, len(items), 'pines', len(pine), 'trees', len(tree))
