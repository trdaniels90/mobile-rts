"""Team-colour check for a pre-rendered vehicle: its picture recoloured through its team-colour mask exactly as src/rhveh.js
does it (sheetFor: the team pixels' lightness, between the 4th and 97th percentile, mapped onto a side's palette deep ->
dark -> main -> light; blended by the mask), for every side's colours in data.js FACTIONS.
    python3 tools/blender/preview/team_check.py <picture.png> <mask.png> <out.png> [--native soviets]
--native: the side whose colours the masters are rendered in, shown as they are (rhveh.js's 'native'); the others are
recoloured. Also reports the share of the picture that is team colour and the team pixels' lightness range."""
import sys, re, os
from PIL import Image, ImageDraw
import numpy as np

a = sys.argv[1:]; pic, msk, out = a[0], a[1], a[2]
native = a[a.index('--native') + 1] if '--native' in a else None
src = open(os.path.join(os.path.dirname(__file__), '..', '..', '..', 'src', 'data.js')).read()
fac = src[src.index('const FACTIONS'):src.index('};', src.index('const FACTIONS'))]
PALS = []
for side in ('allies', 'soviets'):
    blk = fac[fac.index(side + ':'):]
    for k in ('pal', 'alt', 'alt2'):
        m = re.search(k + r": \{ main: '(#\w+)', light: '(#\w+)', dark: '(#\w+)', deep: '(#\w+)' \}", blk)
        PALS.append(('%s %s' % (side, {'pal': 'main', 'alt': 'teammate', 'alt2': 'third'}[k]), side if k == 'pal' else None,
                     [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in (m.group(4), m.group(3), m.group(1), m.group(2))]))
im = np.asarray(Image.open(pic).convert('RGBA')).astype(float); mk = np.asarray(Image.open(msk).convert('L').resize(Image.open(pic).size)).astype(float) / 255
L = im[..., 0] * 0.299 + im[..., 1] * 0.587 + im[..., 2] * 0.114
team = (mk > 200 / 255) & (im[..., 3] > 200)
lo, hi = np.percentile(L[team], 4), np.percentile(L[team], 97)
print('team colour: %.1f%% of the picture; lightness %d..%d' % (100 * team.sum() / (im[..., 3] > 200).sum(), lo, hi))
def recolour(stops):
    t = np.clip((L - lo) / max(1, hi - lo), 0, 1); st = [0, 0.35, 0.7, 1]; c = np.zeros(L.shape + (3,))
    for j in range(3):
        f = np.clip((t - st[j]) / (st[j + 1] - st[j]), 0, 1); sel = (t >= st[j]) & ((t <= st[j + 1]) if j == 2 else (t < st[j + 1]))
        for ch in range(3): c[..., ch] = np.where(sel, stops[j][ch] * (1 - f) + stops[j + 1][ch] * f, c[..., ch])
    o = im.copy()
    for ch in range(3): o[..., ch] = im[..., ch] + (c[..., ch] - im[..., ch]) * mk * (im[..., 3] > 0)
    return Image.fromarray(o.clip(0, 255).astype('uint8'))
base = Image.open(pic).convert('RGBA'); bb = base.getbbox(); pad = 8
tiles = [('as rendered' + (' (%s: native)' % native if native else ''), base)]
for name, side, stops in PALS:
    if side and side == native: continue
    tiles.append((name + ' (recoloured)', recolour(stops)))
tiles.append(('team-colour mask', Image.open(msk).convert('RGBA').resize(base.size)))
W, H = bb[2] - bb[0] + 2 * pad, bb[3] - bb[1] + 2 * pad + 18
sheet = Image.new('RGB', (W * len(tiles), H), (20, 20, 22))
for i, (n, t) in enumerate(tiles):
    g = Image.new('RGBA', (W, H - 18), (110, 122, 60, 255)); g.alpha_composite(t.crop((bb[0] - pad, bb[1] - pad, bb[2] + pad, bb[3] + pad)))
    sheet.paste(g.convert('RGB'), (i * W, 18)); ImageDraw.Draw(sheet).text((i * W + 4, 3), n, fill=(236, 236, 236))
sheet.save(out); print('wrote', out, sheet.size)
