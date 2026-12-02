#!/usr/bin/env python3
"""Ore and gem fields from the terrain pack V2 (one picture per depletion stage: <kind>_30/55/80/100.png, 816 x 456, an
8 x 8 cell diamond, north corner (408, 48), 102 px a cell across at 3x; every stage has the same crystal positions):
each stage cut into cell tiles by tools/pics/cut-field.py (CLEAR, DIL=0, CORNERS) and its full row taken as that level.
    python3 -I tools/tpack/fields.py <pack folder> <repo> [suffix]   writes pics/ore<suffix>.webp, pics/gems<suffix>.webp
In use: pics/gems-pack2.webp (suffix -pack2) on Copper Bluffs. The V2 ore was tested and not used (orange, thin flakes).
"""
import sys, os, subprocess, tempfile
from PIL import Image
src, repo = sys.argv[1], sys.argv[2]
suf = sys.argv[3] if len(sys.argv) > 3 else ''
N, TH = 8, 132
for kind in ('ore', 'gems'):
    rows = []
    for lv, pct in enumerate((30, 55, 80, 100)):
        tmp = tempfile.mktemp(suffix='.webp')
        r = subprocess.run([sys.executable, '-I', os.path.join(repo, 'tools/pics/cut-field.py'), os.path.join(src, '%s_%d.png' % (kind, pct)), tmp, str(N), '3'],
                           env=dict(os.environ, CLEAR='1', DIL='0', CORNERS='408,48,816,252,0,252'), capture_output=True, text=True)
        if r.returncode: sys.exit(r.stderr)
        im = Image.open(tmp); rows.append(im.crop((0, 3 * TH, im.width, 4 * TH))); os.remove(tmp)
    out = Image.new('RGBA', (rows[0].width, 4 * TH))
    for lv, rw in enumerate(rows): out.paste(rw, (0, lv * TH))
    out.save(os.path.join(repo, 'pics', kind + suf + '.webp'), lossless=True, method=6)
    print(kind, out.size)
