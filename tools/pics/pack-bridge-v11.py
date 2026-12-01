#!/usr/bin/env python3
"""Pack the V11 HD bridge modules (Red_Horizon_V11_HD_Bridge_Pack, the owner's ChatGPT artwork, 2026-12-01) into one lossless
WebP sheet per run and a JSON index: python3 tools/pics/pack-bridge-v11.py <unzipped pack dir> <repo> [name].
Revision 2 (2026-12-01, no manifest of its own: revision 1's, same canvases): name bridge-v11r2. Revision 3: bridge-v11r3.
Each module layer is cut to its visible box and shelf-packed into a sheet 1024 wide. tpack/bridge-v11.json: per run, each
module's canvas size, origin and length (delivery scale 4x zoom 1), and each layer's part: [x, y, w, h in the sheet, its
x, y in the module's canvas]."""
import json, sys, os
from PIL import Image
src, repo = sys.argv[1], sys.argv[2]
name = sys.argv[3] if len(sys.argv) > 3 else 'bridge-v11'   # (output name: bridge-v11 for revision 1, bridge-v11r2 for revision 2)
mp = os.path.join(src, 'manifest-v1schema.json')   # (revision 3's own manifest has another schema; this is it translated)
man = json.load(open(mp if os.path.exists(mp) else os.path.join(src, 'manifest.json')))
MODS = ['start', 'mid1', 'mid2', 'midp1', 'midp2', 'end']; LAYS = ['supports', 'shadow', 'deck', 'railfar', 'railnear']
out = {'scale': 4, 'mods': MODS, 'layers': LAYS, 'sequence': man['sequence'], 'runs': {}}
SW = 1024   # (sheet width: pieces cut to their visible box and shelf-packed, so the decoded sheet stays small)
def pack(pieces, path):
    pieces.sort(key=lambda q: -q[2].height)
    x = y = rowh = 0; place = []
    for q in pieces:
        w, h = q[2].size
        if x + w > SW: x, y, rowh = 0, y + rowh + 2, 0
        place.append((q, x, y)); x += w + 2; rowh = max(rowh, h)
    sheet = Image.new('RGBA', (SW, y + rowh), (0, 0, 0, 0))
    for (m, L, im, dx, dy), px, py in place: sheet.paste(im, (px, py))
    sheet.save(path, lossless=True, quality=100, method=6)
    print(os.path.basename(path), sheet.size, os.path.getsize(path))
    return {(m, L): [px, py, im.width, im.height, dx, dy] for (m, L, im, dx, dy), px, py in place}
for run in 'xy':
    info, main, ends = {}, [], []
    for f in man['files']:
        if f['run'] != run: continue
        im = Image.open(os.path.join(src, f['file'])).convert('RGBA')
        assert list(im.size) == f['canvas'], f['file']
        info.setdefault(f['module'], {'w': f['canvas'][0], 'h': f['canvas'][1], 'ox': f['origin'][0], 'oy': f['origin'][1], 'len': f['length_world'], 'parts': {}})
        bb = im.getbbox()
        if not bb: continue
        x0, y0, x1, y1 = max(0, bb[0] - 1), max(0, bb[1] - 1), min(im.width, bb[2] + 1), min(im.height, bb[3] + 1)   # (1 px of clear edge kept)
        (ends if f['module'].startswith('end-p') else main).append((f['module'], f['layer'], im.crop((x0, y0, x1, y1)), x0, y0))
    for (m, L), part in pack(main, os.path.join(repo, 'pics', name + '-%s.webp' % run)).items(): info[m]['parts'][L] = part
    if ends:   # (revision 4's END variants for other bridge lengths: a sheet of their own, loaded only when a bridge needs one)
        for (m, L), part in pack(ends, os.path.join(repo, 'pics', name + '-%s-ends.webp' % run)).items(): info[m]['parts'][L] = part; info[m]['sheet'] = 'ends'
    out['runs'][run] = info
json.dump(out, open(os.path.join(repo, 'tpack', name + '.json'), 'w'), indent=1)
